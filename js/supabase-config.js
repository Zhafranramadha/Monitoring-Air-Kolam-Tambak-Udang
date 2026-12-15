const SUPABASE_URL = "https://fkgwztmdhdsrtthyqdqa.supabase.co";
const SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZrZ3d6dG1kaGRzcnR0aHlxZHFhIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTE3Mjg2NjEsImV4cCI6MjEwNzMwNDY2MX0.r2w47uMINtocD5Px2ibO_yceBPV4nmWr7GinvMMbrpo";

const DB_TABLES = {
  PONDS: "kolam",
  PROFILES: "pengguna",
  MEASUREMENTS: "pengukuran"
};

function resolveDbTable(name) {
  if (!name) return name;
  const clean = String(name).trim().toLowerCase();
  if (clean === "ponds" || clean === "kolam") return "kolam";
  if (clean === "profiles" || clean === "pengguna") return "pengguna";
  if (clean === "measurements" || clean === "pengukuran") return "pengukuran";
  return name;
}

function getFallbackDbTable(name) {
  if (!name) return name;
  const clean = String(name).trim().toLowerCase();
  if (clean === "ponds" || clean === "kolam") return "kolam";
  if (clean === "profiles" || clean === "pengguna") return "pengguna";
  if (clean === "measurements" || clean === "pengukuran") return "pengukuran";
  return name;
}

function wrapClientWithTableSupport(client) {
  if (!client || client._isWrappedForIdTables) return client;
  const originalFrom = client.from.bind(client);
  client.from = function(table) {
    const targetTable = resolveDbTable(table);
    return originalFrom(targetTable);
  };
  client._isWrappedForIdTables = true;
  return client;
}

let supabaseClient = null;

function createFetchClient(url, key) {
  const baseHeaders = {
    "apikey": key,
    "Authorization": "Bearer " + key,
    "Content-Type": "application/json"
  };

  return {
    from: (table) => {
      let queryParams = [];
      let selectFields = "*";

      const builder = {
        select: (fields = "*") => {
          selectFields = fields;
          queryParams.push("select=" + encodeURIComponent(fields));
          return builder;
        },
        eq: (col, val) => {
          queryParams.push(col + "=eq." + encodeURIComponent(val));
          return builder;
        },
        ilike: (col, val) => {
          queryParams.push(col + "=ilike." + encodeURIComponent(val));
          return builder;
        },
        order: (col, opts = {}) => {
          const dir = opts.ascending ? "asc" : "desc";
          queryParams.push("order=" + col + "." + dir);
          return builder;
        },
        limit: (num) => {
          queryParams.push("limit=" + encodeURIComponent(num));
          return builder;
        },
        maybeSingle: async () => {
          const res = await builder;
          if (res.data && res.data.length > 0) {
            return { data: res.data[0], error: null };
          }
          return { data: null, error: res.error };
        },
        single: async () => {
          const res = await builder;
          if (res.data && res.data.length > 0) {
            return { data: res.data[0], error: null };
          }
          return { data: null, error: res.error || { message: "No rows found" } };
        },
        insert: (records) => {
          const runInsert = async () => {
            try {
              const body = Array.isArray(records) ? records : [records];
              const resp = await fetch(url + "/rest/v1/" + table, {
                method: "POST",
                headers: { ...baseHeaders, "Prefer": "return=representation" },
                body: JSON.stringify(body)
              });
              const text = await resp.text();
              let data = null;
              try { data = JSON.parse(text); } catch (e) {}
              if (!resp.ok) return { data: null, error: { message: text } };
              return { data, error: null };
            } catch (err) {
              return { data: null, error: err };
            }
          };
          const p = runInsert();
          p.select = () => p;
          return p;
        },
        upsert: (records, options = {}) => {
          const runUpsert = async () => {
            try {
              const onConflict = options.onConflict ? "?on_conflict=" + options.onConflict : "";
              const body = Array.isArray(records) ? records : [records];
              const resp = await fetch(url + "/rest/v1/" + table + onConflict, {
                method: "POST",
                headers: { ...baseHeaders, "Prefer": "resolution=merge-duplicates,return=representation" },
                body: JSON.stringify(body)
              });
              const text = await resp.text();
              let data = null;
              try { data = JSON.parse(text); } catch (e) {}
              if (!resp.ok) return { data: null, error: { message: text } };
              return { data, error: null };
            } catch (err) {
              return { data: null, error: err };
            }
          };
          const p = runUpsert();
          p.select = () => p;
          return p;
        },
        update: (values) => {
          return {
            eq: async (col, val) => {
              try {
                const resp = await fetch(url + "/rest/v1/" + table + "?" + col + "=eq." + encodeURIComponent(val), {
                  method: "PATCH",
                  headers: { ...baseHeaders, "Prefer": "return=representation" },
                  body: JSON.stringify(values)
                });
                const text = await resp.text();
                let data = null;
                try { data = JSON.parse(text); } catch (e) {}
                if (!resp.ok) return { data: null, error: { message: text } };
                return { data, error: null };
              } catch (err) {
                return { data: null, error: err };
              }
            }
          };
        },
        delete: () => {
          let deleteParams = [];
          const delBuilder = {
            eq: (col, val) => {
              deleteParams.push(col + "=eq." + encodeURIComponent(val));
              return delBuilder;
            },
            ilike: (col, val) => {
              deleteParams.push(col + "=ilike." + encodeURIComponent(val));
              return delBuilder;
            },
            then: (onfulfilled, onrejected) => {
              const qs = deleteParams.length > 0 ? "?" + deleteParams.join("&") : "";
              return fetch(url + "/rest/v1/" + table + qs, {
                method: "DELETE",
                headers: baseHeaders
              })
              .then(async resp => {
                if (!resp.ok) {
                  const text = await resp.text();
                  return { error: { message: text } };
                }
                return { error: null };
              })
              .catch(err => ({ error: err }))
              .then(onfulfilled, onrejected);
            }
          };
          return delBuilder;
        },
        then: (onfulfilled, onrejected) => {
          const qs = queryParams.length > 0 ? "?" + queryParams.join("&") : "?select=" + selectFields;
          return fetch(url + "/rest/v1/" + table + qs, {
            headers: baseHeaders
          })
          .then(async resp => {
            const text = await resp.text();
            let data = null;
            try { data = JSON.parse(text); } catch (e) {}
            if (!resp.ok) return { data: null, error: { message: text } };
            return { data, error: null };
          })
          .catch(err => ({ data: null, error: err }))
          .then(onfulfilled, onrejected);
        }
      };

      return builder;
    }
  };
}

function initSupabase() {
  if (supabaseClient) return supabaseClient;
  if (typeof window !== "undefined" && window.supabase && typeof window.supabase.createClient === "function") {
    try {
      const rawClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
        auth: { persistSession: true, autoRefreshToken: true }
      });
      supabaseClient = wrapClientWithTableSupport(rawClient);
      window.sb = supabaseClient;
      console.log("Koneksi Supabase JS SDK TambakGuard aktif.");
      return supabaseClient;
    } catch (err) {
      console.warn("Gagal inisialisasi Supabase SDK, mengaktifkan REST Client bawaan:", err);
    }
  }


  supabaseClient = wrapClientWithTableSupport(createFetchClient(SUPABASE_URL, SUPABASE_ANON_KEY));
  if (typeof window !== "undefined") {
    window.sb = supabaseClient;
  }
  console.log("Koneksi Supabase REST Client bawaan aktif.");
  return supabaseClient;
}
initSupabase();

if (typeof window !== "undefined") {
  window.sb = supabaseClient;
  window.getSupabase = initSupabase;
  window.DB_TABLES = DB_TABLES;
  window.resolveDbTable = resolveDbTable;
  window.getFallbackDbTable = getFallbackDbTable;
}
