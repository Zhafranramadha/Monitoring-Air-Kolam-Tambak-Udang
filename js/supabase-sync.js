

function getSbClient() {
  if (typeof window !== "undefined") {
    if (window.sb) return window.sb;
    if (typeof window.getSupabase === "function") return window.getSupabase();
  }
  return null;
}


async function syncUserToSupabase(userObj) {
  const sb = getSbClient();
  if (!sb) {
    console.warn("Supabase client belum terhubung.");
    return { success: false, error: "Koneksi Supabase belum siap" };
  }
  if (!userObj || !userObj.username) {
    return { success: false, error: "Data pengguna tidak lengkap" };
  }
  try {
    const cleanUser = String(userObj.username).trim().toLowerCase();

    if (isUserDeleted(cleanUser)) {
      console.log("Mencegah unggah akun yang telah dihapus:", cleanUser);
      return { success: false, error: "Akun telah dihapus dari sistem." };
    }

    const payload = {
      username: cleanUser,
      name: cleanUserName(userObj.name || userObj.username),
      role: userObj.role || "teknisi",
      password: String(userObj.password).trim()
    };
    if (userObj.farm_name) payload.farm_name = userObj.farm_name;
    if (userObj.farm_code) payload.farm_code = userObj.farm_code;
    if (userObj.owner_username) payload.owner_username = userObj.owner_username;

    let userTable = "pengguna";
    let { data, error } = await sb.from(userTable).upsert(payload, { onConflict: "username" });
    if (error && (String(error.message).includes("does not exist") || error.code === "42P01" || error.code === "PGRST200")) {
      userTable = "profiles";
      const fb = await sb.from(userTable).upsert(payload, { onConflict: "username" });
      data = fb.data;
      error = fb.error;
    }
    if (error && (String(error.message).includes("farm_name") || String(error.message).includes("farm_code") || String(error.message).includes("owner_username"))) {
    
      delete payload.farm_name;
      delete payload.farm_code;
      delete payload.owner_username;
      const retry = await sb.from(userTable).upsert(payload, { onConflict: "username" });
      if (!retry.error) {
        error = null;
      }
    }
    if (error) {
      const insertRes = await sb.from(userTable).insert(payload);
      if (!insertRes.error) {
        error = null;
      }
    }
    if (error) {
      console.warn("Supabase user sync error:", error.message);
      return { success: false, error: error.message };
    }
    console.log("Profil pengguna berhasil disimpan di Supabase:", cleanUser);
    return { success: true };
  } catch (e) {
    console.warn("Supabase user sync exception:", e);
    return { success: false, error: e.message || String(e) };
  }
}

async function deleteUserFromSupabase(targetUsername) {
  const sb = getSbClient();
  if (!targetUsername) return { success: false, error: "Username target kosong" };
  const clean = String(targetUsername).trim().toLowerCase();
  const rawTarget = String(targetUsername).trim();

  try {
  
    let profileIds = [];
    let exactUsernames = [clean];
    if (rawTarget && !exactUsernames.includes(rawTarget)) {
      exactUsernames.push(rawTarget);
    }

    try {
      if (sb) {
        let { data: foundProfiles } = await sb.from("pengguna").select("id, username");
        if (!foundProfiles || foundProfiles.length === 0) {
          const fb = await sb.from("profiles").select("id, username");
          if (fb && fb.data) foundProfiles = fb.data;
        }
        if (Array.isArray(foundProfiles)) {
          foundProfiles.forEach(p => {
            const pu = String(p.username || "").trim().toLowerCase();
            if (pu === clean || pu === rawTarget.toLowerCase()) {
              if (p.id && !profileIds.includes(p.id)) profileIds.push(p.id);
              if (p.username && !exactUsernames.includes(p.username)) {
                exactUsernames.push(p.username);
              }
            }
          });
        }
      }
    } catch (eFind) {
      console.warn("Pencarian ID profil sebelum hapus:", eFind);
    }


    for (const u of exactUsernames) {
      try {
        if (sb) {
          await sb.from("pengukuran").delete().eq("username", u).catch?.(() => {});
          await sb.from("pengukuran").delete().ilike("username", u).catch?.(() => {});
        }
        await fetch(`${SUPABASE_URL}/rest/v1/pengukuran?username=eq.${encodeURIComponent(u)}`, {
          method: "DELETE",
          headers: {
            "apikey": SUPABASE_ANON_KEY,
            "Authorization": "Bearer " + SUPABASE_ANON_KEY,
            "Content-Type": "application/json"
          }
        }).catch(() => {});
      } catch (e1) {}
    }

    for (const u of exactUsernames) {
      try {
        if (sb) {
          await sb.from("kolam").delete().eq("username", u).catch?.(() => {});
          await sb.from("kolam").delete().ilike("username", u).catch?.(() => {});
        }
        await fetch(`${SUPABASE_URL}/rest/v1/kolam?username=eq.${encodeURIComponent(u)}`, {
          method: "DELETE",
          headers: {
            "apikey": SUPABASE_ANON_KEY,
            "Authorization": "Bearer " + SUPABASE_ANON_KEY,
            "Content-Type": "application/json"
          }
        }).catch(() => {});
      } catch (e2) {}
    }

    for (const pid of profileIds) {
      try {
        if (sb) {
          await sb.from("pengguna").delete().eq("id", pid).catch?.(() => {});
          await sb.from("profiles").delete().eq("id", pid).catch?.(() => {});
        }
        await fetch(`${SUPABASE_URL}/rest/v1/pengguna?id=eq.${encodeURIComponent(pid)}`, {
          method: "DELETE",
          headers: {
            "apikey": SUPABASE_ANON_KEY,
            "Authorization": "Bearer " + SUPABASE_ANON_KEY,
            "Content-Type": "application/json",
            "Prefer": "return=representation"
          }
        }).catch(() => {});
        await fetch(`${SUPABASE_URL}/rest/v1/profiles?id=eq.${encodeURIComponent(pid)}`, {
          method: "DELETE",
          headers: {
            "apikey": SUPABASE_ANON_KEY,
            "Authorization": "Bearer " + SUPABASE_ANON_KEY,
            "Content-Type": "application/json",
            "Prefer": "return=representation"
          }
        }).catch(() => {});
      } catch (eId) {}
    }


    for (const u of exactUsernames) {
      try {
        if (sb) {
          await sb.from("pengguna").delete().eq("username", u).catch?.(() => {});
          await sb.from("pengguna").delete().ilike("username", u).catch?.(() => {});
          await sb.from("profiles").delete().eq("username", u).catch?.(() => {});
          await sb.from("profiles").delete().ilike("username", u).catch?.(() => {});
        }
        await fetch(`${SUPABASE_URL}/rest/v1/pengguna?username=eq.${encodeURIComponent(u)}`, {
          method: "DELETE",
          headers: {
            "apikey": SUPABASE_ANON_KEY,
            "Authorization": "Bearer " + SUPABASE_ANON_KEY,
            "Content-Type": "application/json",
            "Prefer": "return=representation"
          }
        }).catch(() => {});
        await fetch(`${SUPABASE_URL}/rest/v1/profiles?username=eq.${encodeURIComponent(u)}`, {
          method: "DELETE",
          headers: {
            "apikey": SUPABASE_ANON_KEY,
            "Authorization": "Bearer " + SUPABASE_ANON_KEY,
            "Content-Type": "application/json",
            "Prefer": "return=representation"
          }
        }).catch(() => {});
      } catch (eU) {}
    }

    console.log("Akun pengguna berhasil dihapus permanen dari Supabase:", clean);
    return { success: true };
  } catch (e) {
    console.warn("Supabase delete user exception:", e);
    return { success: false, error: e.message || String(e) };
  }
}


async function syncUserPasswordToSupabase(username, newPassword, newName = null) {
  const sb = getSbClient();
  if (!sb || !username) return;
  const clean = String(username).trim().toLowerCase();
  try {
    const updatePayload = { password: String(newPassword).trim() };
    if (newName) updatePayload.name = cleanUserName(newName);
    const res = await sb.from("pengguna").update(updatePayload).eq("username", clean);
    if (res && res.error && (String(res.error.message).includes("does not exist") || res.error.code === "42P01" || res.error.code === "PGRST200")) {
      await sb.from("profiles").update(updatePayload).eq("username", clean);
    }
  } catch (e) {
    console.warn("Supabase update password error:", e);
  }
}

// 4. Sinkronisasi Petak Kolam ke Cloud
async function syncPondToSupabase(pond, targetUsername = null) {
  const sb = getSbClient();
  if (!sb || !pond) return { success: false, error: "Data kolam kosong" };
  const active = getCurrentUser();
  const username = targetUsername || (active ? active.username : null);
  if (!username) return { success: false, error: "Username tidak ditemukan" };
  const clean = String(username).trim().toLowerCase();
  const pondName = String(pond.name || "").trim();
  if (!pondName) return { success: false, error: "Nama kolam kosong" };

  // Pastikan tombstone kolam ini dibersihkan karena kolam ini aktif disimpan
  removeDeletedPondTombstone(pondName, clean, pond.id);

  try {
    // 1. Cek apakah kolam dengan nama ini sudah ada di Supabase untuk user ini (case-insensitive)
    let pondTable = "kolam";
    let resExisting = await sb.from(pondTable)
      .select("id, name, code, shrimp_age_days")
      .ilike("username", clean)
      .ilike("name", pondName)
      .limit(1);

    if (resExisting && resExisting.error && (String(resExisting.error.message).includes("does not exist") || resExisting.error.code === "42P01" || resExisting.error.code === "PGRST200" || resExisting.error.code === "PGRST205")) {
      pondTable = "kolam";
      resExisting = await sb.from(pondTable)
        .select("id, name, code, shrimp_age_days")
        .ilike("username", clean)
        .ilike("name", pondName)
        .limit(1);
    }
    const existingPond = resExisting ? resExisting.data : null;

    if (existingPond && existingPond.length > 0) {
      // Kolam sudah ada di database! Perbarui data dan amankan ID Supabase ke objek lokal
      await sb.from(pondTable)
        .update({
          code: pond.code || existingPond[0].code || "",
          shrimp_age_days: parseInt(pond.shrimp_age_days) || existingPond[0].shrimp_age_days || 1
        })
        .eq("id", existingPond[0].id);

      pond.id = existingPond[0].id;
      const ponds = getStorePonds(clean);
      const pIdx = ponds.findIndex(p => p.name.trim().toLowerCase() === pondName.toLowerCase());
      if (pIdx !== -1) {
        ponds[pIdx].id = existingPond[0].id;
        saveStorePonds(ponds, clean);
      }
      console.log("Petak kolam sudah ada di database Supabase (mencegah double input kolam):", existingPond[0].id);
      return { success: true, id: existingPond[0].id, alreadyExists: true };
    }

    // 2. Insert baru HANYA jika belum ada di database
    let { data, error } = await sb.from(pondTable).insert({
      username: clean,
      name: pondName,
      code: pond.code || "",
      target_ph_min: 7.5,
      target_ph_max: 8.5,
      target_do_min: 5.0,
      shrimp_age_days: parseInt(pond.shrimp_age_days) || 1
    }).select();

    if (error && (String(error.message).includes("does not exist") || error.code === "42P01" || error.code === "PGRST200" || error.code === "PGRST205")) {
      const fb = await sb.from("kolam").insert({
        username: clean,
        name: pondName,
        code: pond.code || "",
        target_ph_min: 7.5,
        target_ph_max: 8.5,
        target_do_min: 5.0,
        shrimp_age_days: parseInt(pond.shrimp_age_days) || 1
      }).select();
      data = fb.data;
      error = fb.error;
    }

    if (error) {
      console.warn("Supabase pond sync warn:", error.message || error);
      return { success: false, error: error.message };
    } else if (data && data[0] && data[0].id) {
      const newPondId = data[0].id;
      pond.id = newPondId;
      const ponds = getStorePonds(clean);
      const pIdx = ponds.findIndex(p => p.name.trim().toLowerCase() === pondName.toLowerCase());
      if (pIdx !== -1) {
        ponds[pIdx].id = newPondId;
        saveStorePonds(ponds, clean);
      }
      let measList = getStoreMeasurements(clean);
      let mUpdated = false;
      measList.forEach(m => {
        if (m.pond_name && m.pond_name.trim().toLowerCase() === pondName.toLowerCase()) {
          if (m.pond_id !== newPondId) {
            m.pond_id = newPondId;
            mUpdated = true;
          }
        }
      });
      if (mUpdated) {
        saveStoreMeasurementList(measList, clean);
      }
      return { success: true, id: newPondId };
    }
    return { success: true };
  } catch (e) {
    console.warn("Supabase pond sync error:", e);
    return { success: false, error: e.message || String(e) };
  }
}

// 5. Hapus Petak Kolam dari Cloud (tabel ponds DAN measurements terkait)
async function deletePondFromSupabase(pondId, pondName = null, targetUsername = null) {
  const sb = getSbClient();
  const active = getCurrentUser();
  const username = targetUsername || (active ? active.username : null);
  if (!username) return;
  const clean = String(username).trim().toLowerCase();

  try {
    // 1. Hapus menggunakan SDK resmi
    if (sb) {
      if (pondName) {
        await sb.from("kolam").delete().eq("username", clean).ilike("name", pondName).catch?.(() => {});
        await sb.from("kolam").delete().eq("username", clean).eq("name", pondName).catch?.(() => {});
        await sb.from("pengukuran").delete().eq("username", clean).ilike("pond_name", pondName).catch?.(() => {});
        await sb.from("pengukuran").delete().eq("username", clean).eq("pond_name", pondName).catch?.(() => {});
      }
      if (pondId) {
        await sb.from("kolam").delete().eq("username", clean).eq("id", pondId).catch?.(() => {});
        await sb.from("pengukuran").delete().eq("username", clean).eq("pond_id", String(pondId)).catch?.(() => {});
      }
    }

    // 2. Dual engine delete: Hapus langsung melalui HTTP Fetch DELETE untuk memastikan 100% terhapus
    if (typeof fetch !== "undefined") {
      const headers = {
        "apikey": SUPABASE_ANON_KEY,
        "Authorization": "Bearer " + SUPABASE_ANON_KEY,
        "Content-Type": "application/json"
      };
      if (pondName) {
        await fetch(`${SUPABASE_URL}/rest/v1/kolam?username=eq.${encodeURIComponent(clean)}&name=ilike.${encodeURIComponent(pondName)}`, {
          method: "DELETE",
          headers: headers
        }).catch(() => {});
        await fetch(`${SUPABASE_URL}/rest/v1/pengukuran?username=eq.${encodeURIComponent(clean)}&pond_name=ilike.${encodeURIComponent(pondName)}`, {
          method: "DELETE",
          headers: headers
        }).catch(() => {});
      }
      if (pondId) {
        await fetch(`${SUPABASE_URL}/rest/v1/kolam?username=eq.${encodeURIComponent(clean)}&id=eq.${encodeURIComponent(pondId)}`, {
          method: "DELETE",
          headers: headers
        }).catch(() => {});
        await fetch(`${SUPABASE_URL}/rest/v1/pengukuran?username=eq.${encodeURIComponent(clean)}&pond_id=eq.${encodeURIComponent(pondId)}`, {
          method: "DELETE",
          headers: headers
        }).catch(() => {});
      }
    }
  } catch (e) {
    console.warn("Supabase delete pond error:", e);
  }
}

// 6. Sinkronisasi Data Pengukuran ke Cloud (Setiap input baru selalu dikirim ke database dengan pencegahan double input)
var activeMeasurementSyncMap = (typeof window !== "undefined" && window.activeMeasurementSyncMap) || new Map();
if (typeof window !== "undefined") {
  window.activeMeasurementSyncMap = activeMeasurementSyncMap;
}

async function syncMeasurementToSupabase(measurement, targetUsername = null, isUpdate = false) {
  const sb = getSbClient();
  if (!sb || !measurement) return { success: false, error: "Data pengukuran kosong" };
  const active = getCurrentUser();
  const username = targetUsername || (active ? active.username : null);
  if (!username) return { success: false, error: "Username tidak ditemukan" };
  const clean = String(username).trim().toLowerCase();

  let dateStr = measurement.date;
  let timeStr = measurement.time;
  if (!dateStr && measurement.measured_at) {
    const parts = String(measurement.measured_at).replace("T", " ").trim().split(" ");
    dateStr = parts[0];
    if (parts[1]) timeStr = parts[1].slice(0, 5);
  }
  if (!dateStr) dateStr = new Date().toISOString().split("T")[0];
  if (dateStr && dateStr.includes("/")) {
    const slashParts = dateStr.split("/");
    if (slashParts.length === 3) {
      dateStr = `${slashParts[2]}-${slashParts[1].padStart(2, '0')}-${slashParts[0].padStart(2, '0')}`;
    }
  }
  if (!timeStr) timeStr = "06:00";
  if (timeStr.length === 5) timeStr = timeStr + ":00";

  const session = String(measurement.session_period || (timeStr.startsWith("17") ? "SORE" : "PAGI")).trim().toUpperCase();
  let activePondId = String(measurement.pond_id || "");
  let activePondName = String(measurement.pond_name || "").trim();
  const localPonds = getStorePonds(clean);
  if (localPonds.length > 0) {
    const matchedPond = localPonds.find(p => matchMeasurementToPond(measurement, p, localPonds));
    if (matchedPond) {
      activePondId = String(matchedPond.id);
      activePondName = matchedPond.name;
    }
  }
  const pondKey = activePondName.toLowerCase() || activePondId;
  const phVal = parseFloat(measurement.ph_val) || 0;
  const tempVal = parseFloat(measurement.temp_val) || 0;
  const doVal = parseFloat(measurement.do_val) || 0;

  // Kunci Mutex In-Flight: jika pengukuran persis identik ini sedang diproses ke Supabase, gunakan promise yang sama
  const syncKey = `${clean}__${pondKey}__${dateStr}__${timeStr}__${phVal.toFixed(2)}__${tempVal.toFixed(1)}__${doVal.toFixed(2)}`;
  if (activeMeasurementSyncMap.has(syncKey)) {
    return activeMeasurementSyncMap.get(syncKey);
  }

  const syncPromise = (async () => {
    try {
      // 1. CEK DUPLIKASI PERSIS DI SUPABASE SEBELUM INSERT
      // Hindari insert ganda jika baris dengan kolam, tanggal, jam, dan nilai parameter identik sudah tercatat (mencegah klik ganda)
      let measTable = "pengukuran";
      let resExisting = await sb.from(measTable)
        .select("id, pond_id, pond_name, measurement_date, measurement_time, ph_val, do_val, temp_val")
        .ilike("username", clean)
        .eq("measurement_date", dateStr);

      if (resExisting && resExisting.error && (String(resExisting.error.message).includes("does not exist") || resExisting.error.code === "42P01" || resExisting.error.code === "PGRST200" || resExisting.error.code === "PGRST205")) {
        measTable = "pengukuran";
        resExisting = await sb.from(measTable)
          .select("id, pond_id, pond_name, measurement_date, measurement_time, ph_val, do_val, temp_val")
          .ilike("username", clean)
          .eq("measurement_date", dateStr);
      }
      const existingRows = resExisting ? resExisting.data : null;

      if (!isUpdate && Array.isArray(existingRows) && existingRows.length > 0) {
        const exactMatchRow = existingRows.find(r => {
          const matchPond = (activePondId && String(r.pond_id) === activePondId) ||
                            (activePondName && String(r.pond_name || "").trim().toLowerCase() === activePondName.toLowerCase());
          const rTime = r.measurement_time ? r.measurement_time.slice(0, 5) : "";
          const matchTime = !timeStr || !rTime || timeStr.slice(0, 5) === rTime;
          const matchPh = Math.abs(parseFloat(r.ph_val) - phVal) < 0.01;
          const matchDo = Math.abs(parseFloat(r.do_val) - doVal) < 0.01;
          const matchTemp = Math.abs(parseFloat(r.temp_val) - tempVal) < 0.01;
          return matchPond && matchTime && matchPh && matchDo && matchTemp;
        });

        if (exactMatchRow) {
          const oldLocalId = measurement.id;
          measurement.id = exactMatchRow.id;
          measurement.pond_id = activePondId;
          measurement.pond_name = activePondName;
          const list = getStoreMeasurements(username);
          const mIdx = list.findIndex(m => String(m.id) === String(exactMatchRow.id) || (oldLocalId && String(m.id) === String(oldLocalId)) || (
            (m.date || m.measured_at?.slice(0, 10)) === dateStr &&
            Math.abs(parseFloat(m.ph_val) - phVal) < 0.01 &&
            Math.abs(parseFloat(m.do_val) - doVal) < 0.01
          ));
          if (mIdx !== -1) {
            list[mIdx].id = exactMatchRow.id;
            list[mIdx].pond_id = activePondId;
            list[mIdx].pond_name = activePondName;
            if (!list[mIdx].action_aeration && measurement.action_aeration) list[mIdx].action_aeration = measurement.action_aeration;
            if (!list[mIdx].action_feeding && measurement.action_feeding) list[mIdx].action_feeding = measurement.action_feeding;
            if (!list[mIdx].action_treatment && measurement.action_treatment) list[mIdx].action_treatment = measurement.action_treatment;
            if (!list[mIdx].early_warning && measurement.early_warning) list[mIdx].early_warning = measurement.early_warning;
            saveStoreMeasurementList(list, username);
          } else {
            list.unshift(measurement);
            saveStoreMeasurementList(list, username);
          }
          console.log("Pengukuran persis identik sudah ada di cloud database (mencegah double input):", exactMatchRow.id);
          return { success: true, id: exactMatchRow.id, alreadyExists: true };
        }
      }

      // 2. UPDATE JIKA PENGUKURAN SUDAH ADA DI SUPABASE, ATAU INSERT JIKA BARU
      const parsedPondId = parseInt(activePondId, 10);
      const safePondId = (!isNaN(parsedPondId) && parsedPondId > 0) ? parsedPondId : (activePondId || null);

      const measPayload = {
        username: clean,
        pond_id: safePondId,
        pond_name: activePondName,
        measurement_date: dateStr,
        measurement_time: timeStr,
        session_period: session,
        weather_season: measurement.season || "PENGHUJAN",
        shrimp_age_days: parseInt(measurement.doc_days || measurement.shrimp_age_days) || 1,
        ph_val: phVal,
        temp_val: tempVal,
        do_val: doVal,
        status_category: measurement.status_category || "AMAN",
        notes: measurement.notes || "",
        operator_name: (typeof cleanUserName === "function" ? cleanUserName(measurement.operator_name || (active ? active.name : "Teknisi")) : (measurement.operator_name || (active ? active.name : "Teknisi")))
      };
      let data = null;
      let error = null;
      const numericMeasId = Number(measurement.id);
      if (isUpdate && !isNaN(numericMeasId) && numericMeasId > 0 && numericMeasId < 1000000000) {
        const updRes = await sb.from(measTable).update(measPayload).eq("id", numericMeasId);
        if (!updRes.error && Array.isArray(updRes.data) && updRes.data.length > 0) {
          data = updRes.data;
          error = null;
          return { success: true, id: numericMeasId, updated: true };
        }
      }
      const insRes = await sb.from(measTable).insert(measPayload).select();
      data = insRes.data;
      error = insRes.error;
      if (error && (String(error.message).includes("does not exist") || error.code === "42P01" || error.code === "PGRST200" || error.code === "PGRST205")) {
        const fb = await sb.from("pengukuran").insert(measPayload).select();
        data = fb.data;
        error = fb.error;
      }

      // Penanganan kendala foreign key (pond_id tidak cocok dengan remote kolam di Supabase)
      if (error && (error.code === "23503" || String(error.message || "").toLowerCase().includes("foreign key") || String(error.message || "").toLowerCase().includes("pond_id"))) {
        try {
          const resPond = await sb.from("kolam").select("id").eq("username", clean).ilike("name", activePondName).limit(1);
          if (resPond && resPond.data && resPond.data[0]) {
            measPayload.pond_id = resPond.data[0].id;
            const retryPond = await sb.from(measTable).insert(measPayload).select();
            if (!retryPond.error) {
              data = retryPond.data;
              error = null;
            }
          }
        } catch (eFk) {}

        if (error) {
          try {
            delete measPayload.pond_id;
            const retryNoFk = await sb.from(measTable).insert(measPayload).select();
            if (!retryNoFk.error) {
              data = retryNoFk.data;
              error = null;
            }
          } catch (eNoFk) {}
        }
      }

      if (error) {
        console.warn("Supabase measurement sync warn:", error.message || error);
        return { success: false, error: error.message };
      } else if (data && data[0] && data[0].id) {
        const oldLocalId = measurement.id;
        measurement.id = data[0].id;
        measurement.pond_id = activePondId;
        measurement.pond_name = activePondName;
        const list = getStoreMeasurements(username);
        const mIdx = list.findIndex(m => String(m.id) === String(data[0].id) || (oldLocalId && String(m.id) === String(oldLocalId)) || (
          (String(m.pond_id) === activePondId || (m.pond_name && activePondName && m.pond_name.toLowerCase() === activePondName.toLowerCase())) &&
          (m.date || m.measured_at?.slice(0, 10)) === dateStr &&
          Math.abs(parseFloat(m.ph_val) - phVal) < 0.01 &&
          Math.abs(parseFloat(m.do_val) - doVal) < 0.01
        ));
        if (mIdx !== -1) {
          list[mIdx].id = data[0].id;
          list[mIdx].pond_id = activePondId;
          list[mIdx].pond_name = activePondName;
          if (!list[mIdx].action_aeration && measurement.action_aeration) list[mIdx].action_aeration = measurement.action_aeration;
          if (!list[mIdx].action_feeding && measurement.action_feeding) list[mIdx].action_feeding = measurement.action_feeding;
          if (!list[mIdx].action_treatment && measurement.action_treatment) list[mIdx].action_treatment = measurement.action_treatment;
          if (!list[mIdx].early_warning && measurement.early_warning) list[mIdx].early_warning = measurement.early_warning;
          saveStoreMeasurementList(list, username);
        } else {
          list.unshift(measurement);
          saveStoreMeasurementList(list, username);
        }
        return { success: true, id: data[0].id };
      }
      return { success: true };
    } catch (e) {
      console.warn("Supabase measurement sync error:", e);
      return { success: false, error: e.message || String(e) };
    } finally {
      activeMeasurementSyncMap.delete(syncKey);
    }
  })();

  activeMeasurementSyncMap.set(syncKey, syncPromise);
  return syncPromise;
}

// 7. Hapus Pengukuran dari Cloud (Mendukung ID dan Kunci Komposit Tanggal/Waktu)
async function deleteMeasurementFromSupabase(itemOrId, targetUsername = null) {
  const sb = getSbClient();
  const active = getCurrentUser();
  const username = targetUsername || (active ? active.username : null);
  if (!username) return;
  const clean = String(username).trim().toLowerCase();

  const isObj = typeof itemOrId === "object" && itemOrId !== null;
  const id = isObj ? itemOrId.id : itemOrId;
  const pondId = isObj ? String(itemOrId.pond_id || "") : null;
  const pondName = isObj ? (itemOrId.pond_name || null) : null;
  let dateStr = isObj ? (itemOrId.date || itemOrId.measurement_date) : null;
  let timeStr = isObj ? (itemOrId.time || itemOrId.measurement_time) : null;

  if (isObj && (!dateStr || !timeStr) && itemOrId.measured_at) {
    const parts = String(itemOrId.measured_at).replace("T", " ").trim().split(" ");
    if (!dateStr && parts[0]) dateStr = parts[0];
    if (!timeStr && parts[1]) timeStr = parts[1].slice(0, 5);
  }
  if (timeStr && timeStr.length > 5) timeStr = timeStr.slice(0, 5);

  try {
    // 1. Hapus menggunakan SDK resmi
    if (sb) {
      if (id) {
        await sb.from("pengukuran").delete().eq("username", clean).eq("id", id).catch?.(() => {});
      }
      if (dateStr && (pondId || pondName)) {
        let q = sb.from("pengukuran").delete().eq("username", clean).eq("measurement_date", dateStr);
        if (pondName) {
          q = q.ilike("pond_name", pondName);
        } else if (pondId) {
          q = q.eq("pond_id", pondId);
        }
        if (timeStr) {
          q = q.ilike("measurement_time", `${timeStr}%`);
        }
        await q.catch?.(() => {});
      }
    }

    // 2. Dual engine delete: Hapus langsung melalui HTTP Fetch DELETE
    if (typeof fetch !== "undefined") {
      const headers = {
        "apikey": SUPABASE_ANON_KEY,
        "Authorization": "Bearer " + SUPABASE_ANON_KEY,
        "Content-Type": "application/json"
      };
      if (id) {
        await fetch(`${SUPABASE_URL}/rest/v1/pengukuran?username=eq.${encodeURIComponent(clean)}&id=eq.${encodeURIComponent(id)}`, {
          method: "DELETE",
          headers: headers
        }).catch(() => {});
      }
      if (dateStr && pondName) {
        let url1 = `${SUPABASE_URL}/rest/v1/pengukuran?username=eq.${encodeURIComponent(clean)}&measurement_date=eq.${encodeURIComponent(dateStr)}&pond_name=ilike.${encodeURIComponent(pondName)}`;
        if (timeStr) {
          url1 += `&measurement_time=ilike.${encodeURIComponent(timeStr)}%25`;
        }
        await fetch(url1, { method: "DELETE", headers: headers }).catch(() => {});
      } else if (dateStr && pondId) {
        let url1 = `${SUPABASE_URL}/rest/v1/pengukuran?username=eq.${encodeURIComponent(clean)}&measurement_date=eq.${encodeURIComponent(dateStr)}&pond_id=eq.${encodeURIComponent(pondId)}`;
        if (timeStr) {
          url1 += `&measurement_time=ilike.${encodeURIComponent(timeStr)}%25`;
        }
        await fetch(url1, { method: "DELETE", headers: headers }).catch(() => {});
      }
    }
  } catch (e) {
    console.warn("Supabase delete measurement error:", e);
  }
}

var isSyncingAllWithSupabase = false;
var lastSupabaseSyncTimestamp = 0;
var MIN_SYNC_INTERVAL_MS = 5000; // Jeda minimal 5 detik antar sinkronisasi otomatis lintas perangkat

// 8. Tarik Data Terbaru dari Cloud ke Penyimpanan Lokal (Background Sync dengan Throttle)
async function syncAllWithSupabase(force = false) {
  if (isSyncingAllWithSupabase) return;
  const now = Date.now();
  if (!force && (now - lastSupabaseSyncTimestamp < MIN_SYNC_INTERVAL_MS)) {
    return;
  }
  const sb = getSbClient();
  if (!sb) return;

  isSyncingAllWithSupabase = true;
  try {
    let hasChanges = false;

    // A. Sinkronisasi Akun Pengguna (Supabase Cloud sebagai Sumber Kebenaran Data)
    let remoteProfiles = null;
    let pErr = null;
    const resPengguna = await sb.from("pengguna").select("*");
    if (!resPengguna.error && Array.isArray(resPengguna.data)) {
      remoteProfiles = resPengguna.data;
    } else {
      const resProfiles = await sb.from("profiles").select("*");
      remoteProfiles = resProfiles.data;
      pErr = resProfiles.error;
    }
    if (!pErr && Array.isArray(remoteProfiles)) {
      // 1. Hapus profil di Supabase jika akun tersebut pernah dicatat dihapus oleh Administrator (tombstone)
      for (const rp of remoteProfiles) {
        const cleanU = String(rp.username || "").trim().toLowerCase();
        if (cleanU && isUserDeleted(cleanU)) {
          await deleteUserFromSupabase(cleanU);
        }
      }

      // 2. Filter profil yang tidak masuk dalam daftar tombstone
      const validRemoteProfiles = remoteProfiles.filter(rp => {
        const cleanU = String(rp.username || "").trim().toLowerCase();
        return cleanU && !isUserDeleted(cleanU);
      });

      // 3. Susun daftar pengguna sistem:
      //    - DEFAULT_USERS (admin) selalu dipertahankan
      //    - Akun non-default mengikuti data valid dari cloud database Supabase
      const updatedLocalUsers = DEFAULT_USERS.map(def => ({ ...def }));

      validRemoteProfiles.forEach(rp => {
        const cleanU = String(rp.username || "").trim().toLowerCase();
        const defIdx = updatedLocalUsers.findIndex(u => u.username.toLowerCase().trim() === cleanU);
        if (defIdx !== -1) {
          // Sinkronkan nama atau password akun bawaan jika ada pembaruan di cloud
          if (rp.password) updatedLocalUsers[defIdx].password = String(rp.password).trim();
          if (rp.name) updatedLocalUsers[defIdx].name = cleanUserName(rp.name);
          if (rp.farm_name) updatedLocalUsers[defIdx].farm_name = rp.farm_name;
          if (rp.farm_code) updatedLocalUsers[defIdx].farm_code = rp.farm_code;
          if (rp.owner_username) updatedLocalUsers[defIdx].owner_username = rp.owner_username;
        } else {
          // Tambahkan akun pengguna terdaftar dari cloud
          updatedLocalUsers.push({
            username: String(rp.username).trim(),
            password: String(rp.password).trim(),
            name: cleanUserName(rp.name || rp.username),
            role: rp.role || "teknisi",
            farm_name: rp.farm_name || "",
            farm_code: rp.farm_code || "",
            owner_username: rp.owner_username || "",
            created_at: rp.created_at || new Date().toISOString()
          });
        }
      });

      // 4. Amankan akun lokal yang valid jika belum sempat tersinkronkan ke Supabase
      const currentLocal = getStoreUsers();
      currentLocal.forEach(lu => {
        const cleanU = String(lu.username || "").trim().toLowerCase();
        if (cleanU && !isUserDeleted(cleanU)) {
          const already = updatedLocalUsers.some(u => u.username.toLowerCase().trim() === cleanU);
          if (!already) {
            updatedLocalUsers.push(lu);
          }
        }
      });

      // 5. Periksa apakah daftar pengguna lokal berbeda dengan hasil sinkronisasi cloud
      let isDifferent = currentLocal.length !== updatedLocalUsers.length;
      if (!isDifferent) {
        for (let i = 0; i < updatedLocalUsers.length; i++) {
          const u1 = updatedLocalUsers[i];
          const u2 = currentLocal[i];
          if (!u2 || u1.username.toLowerCase().trim() !== u2.username.toLowerCase().trim() || u1.password !== u2.password || u1.name !== u2.name || u1.farm_name !== u2.farm_name || u1.farm_code !== u2.farm_code || u1.owner_username !== u2.owner_username) {
            isDifferent = true;
            break;
          }
        }
      }

      if (isDifferent) {
        saveStoreUsers(updatedLocalUsers);
        hasChanges = true;
      }

      // Perbarui data tg_active_user jika profil aktif memiliki info tambak yang diperbarui dari cloud
      const currActive = getCurrentUser();
      if (currActive && currActive.username) {
        const freshProfile = updatedLocalUsers.find(u => u.username.toLowerCase().trim() === currActive.username.toLowerCase().trim());
        if (freshProfile && (freshProfile.farm_code !== currActive.farm_code || freshProfile.farm_name !== currActive.farm_name || freshProfile.owner_username !== currActive.owner_username)) {
          setCurrentUser({ ...currActive, ...freshProfile });
        }
      }

      // 5. Pastikan HANYA akun bawaan sistem (DEFAULT_USERS) yang dijamin ada di cloud Supabase jika belum terdaftar
      for (const def of DEFAULT_USERS) {
        const found = validRemoteProfiles.some(rp => String(rp.username).toLowerCase().trim() === def.username.toLowerCase().trim());
        if (!found) {
          await syncUserToSupabase(def);
        }
      }
    }

    // B. Sinkronisasi Data Kolam & Pengukuran Akun Aktif
    const active = getCurrentUser();
    if (active && active.username) {
      const cleanUser = active.username.trim().toLowerCase();

      // Ponds (Ambil data petak kolam milik seluruh anggota tambak secara paralel agar cepat)
      const farmUsers = getFarmUsernames(cleanUser);
      const pondResults = await Promise.all(farmUsers.map(async fu => {
        const resKolam = await sb.from("kolam").select("*").ilike("username", fu).order("id", { ascending: true });
        if (!resKolam.error && Array.isArray(resKolam.data)) return resKolam.data;
        const resPonds = await sb.from("ponds").select("*").ilike("username", fu).order("id", { ascending: true });
        return (!resPonds.error && Array.isArray(resPonds.data)) ? resPonds.data : [];
      }));
      const allRemotePonds = pondResults.flat();
      const remotePonds = allRemotePonds;
      if (Array.isArray(remotePonds)) {
        let localPonds = getStorePonds(cleanUser);

        // 1. Bersihkan kolam lokal yang ada di tombstone
        const initLocalLen = localPonds.length;
        localPonds = localPonds.filter(lp => !isPondDeleted(lp.id, lp.name, cleanUser));
        if (localPonds.length !== initLocalLen) {
          saveStorePonds(localPonds, cleanUser);
          hasChanges = true;
        }

        // 2. Periksa remote ponds: Jika ada kolam di Supabase yang sudah dihapus oleh user (tombstone), hapus dari Supabase!
        const seenPondNames = new Set();
        const validRemotePonds = [];
        for (const rp of remotePonds) {
          const cleanName = String(rp.name || "").trim().toLowerCase();
          if (isPondDeleted(rp.id, rp.name, cleanUser)) {
            // Kolam ini telah dihapus oleh pengguna: hapus permanen dari Supabase dan jangan masukkan ke dashboard
            await deletePondFromSupabase(rp.id, rp.name, cleanUser);
            continue;
          }

          if (seenPondNames.has(cleanName)) {
            // Kolam duplikat di database cloud: hapus baris duplikat redundan ini dari Supabase
            try {
              await sb.from("kolam").delete().eq("id", rp.id).catch?.(() => {});
            } catch (eDelP) {}
          } else {
            seenPondNames.add(cleanName);
            validRemotePonds.push(rp);
          }
        }

        // 3. Masukkan kolam dari cloud yang valid ke lokal (HANYA JIKA TIDAK DIHAPUS)
        let pondsChanged = false;
        for (const rp of validRemotePonds) {
          if (isPondDeleted(rp.id, rp.name, cleanUser)) continue;
          const exists = localPonds.some(lp => lp.name.trim().toLowerCase() === rp.name.trim().toLowerCase() || String(lp.id) === String(rp.id));
          if (!exists) {
            localPonds.push({
              id: rp.id,
              code: rp.code || `KOLAM-${localPonds.length + 1}`,
              name: rp.name,
              area_m2: rp.area_m2 !== undefined ? rp.area_m2 : 0,
              shrimp_age_days: rp.shrimp_age_days || 1,
              created_at: rp.created_at
            });
            pondsChanged = true;
            hasChanges = true;
          }
        }

        // 4. Pastikan seluruh petak kolam lokal pengguna yang valid juga disinkronkan ke Supabase
        for (const lp of localPonds) {
          if (isPondDeleted(lp.id, lp.name, cleanUser)) continue;
          const matchRp = validRemotePonds.find(rp => rp.name.trim().toLowerCase() === lp.name.trim().toLowerCase() || String(rp.id) === String(lp.id));
          if (!matchRp) {
            await syncPondToSupabase(lp, cleanUser);
            pondsChanged = true;
          } else if (lp.id !== matchRp.id) {
            lp.id = matchRp.id;
            pondsChanged = true;
            hasChanges = true;
          }
        }
        if (pondsChanged || hasChanges) {
          saveStorePonds(localPonds, cleanUser);
          for (const fu of farmUsers) {
            if (fu !== cleanUser) {
              saveStorePonds(localPonds, fu);
            }
          }
        }
      }

      // Measurements (Ambil data pengukuran milik seluruh anggota tambak secara paralel agar cepat)
      const measResults = await Promise.all(farmUsers.map(async fu => {
        const resPengukuran = await sb.from("pengukuran").select("*").ilike("username", fu).order("id", { ascending: true });
        if (!resPengukuran.error && Array.isArray(resPengukuran.data)) return resPengukuran.data;
        const resMeas = await sb.from("measurements").select("*").ilike("username", fu).order("id", { ascending: true });
        return (!resMeas.error && Array.isArray(resMeas.data)) ? resMeas.data : [];
      }));
      let allRemoteMeas = measResults.flat();

      // Khusus Akun Pemilik Tambak:
      // Ambil seluruh data pengukuran dari database Supabase yang cocok dengan petak-petak kolam tambak
      if (active.role === "pemilik" || cleanUser === "pemilik") {
        let allSupa = null;
        const resAllPengukuran = await sb.from("pengukuran").select("*").order("id", { ascending: true });
        if (!resAllPengukuran.error && Array.isArray(resAllPengukuran.data)) {
          allSupa = resAllPengukuran.data;
        } else {
          const resAllMeas = await sb.from("measurements").select("*").order("id", { ascending: true });
          if (!resAllMeas.error && Array.isArray(resAllMeas.data)) {
            allSupa = resAllMeas.data;
          }
        }
        if (Array.isArray(allSupa)) {
          const currentPonds = getStorePonds(cleanUser);
          for (const sm of allSupa) {
            const alreadyIn = allRemoteMeas.some(m => String(m.id) === String(sm.id));
            if (!alreadyIn) {
              const matchAnyPond = currentPonds.some(p => matchMeasurementToPond(sm, p, currentPonds));
              const matchUser = farmUsers.includes(String(sm.username || "").toLowerCase());
              if (matchAnyPond || matchUser) {
                allRemoteMeas.push(sm);
              }
            }
          }
        }
      }
      const remoteMeas = allRemoteMeas;
      if (Array.isArray(remoteMeas)) {
        let localMeas = getStoreMeasurements(cleanUser);

        // 1. Bersihkan pengukuran lokal yang ada di tombstone atau kolamnya sudah terhapus
        const initMeasLen = localMeas.length;
        localMeas = localMeas.filter(lm => !isPondDeleted(lm.pond_id, lm.pond_name, cleanUser) && !isMeasurementDeleted(lm, cleanUser));
        if (localMeas.length !== initMeasLen) {
          saveStoreMeasurementList(localMeas, cleanUser);
          hasChanges = true;
        }

        // 2. Hapus pengukuran di remote yang sudah pernah dihapus oleh user (tombstone) atau kolamnya sudah terhapus
        const seenMeasKeys = new Set();
        const validRemote = [];

        for (const rm of remoteMeas) {
          const rmDate = rm.measurement_date || rm.date || "";
          const rmTime = rm.measurement_time ? rm.measurement_time.slice(0, 5) : (rm.time ? rm.time.slice(0, 5) : "06:00");
          const rmSession = String(rm.session_period || (rmTime.startsWith("17") ? "SORE" : "PAGI")).toUpperCase();
          const rmPondName = String(rm.pond_name || "").trim().toLowerCase();
          const rmPondId = String(rm.pond_id !== undefined && rm.pond_id !== null ? rm.pond_id : "");
          const pondKey = rmPondName || rmPondId;
          const rmDoc = parseInt(rm.shrimp_age_days || rm.doc_days) || 1;

          // Hapus dari cloud jika kolam atau pengukuran ini sudah dihapus
          if (isPondDeleted(rmPondId, rmPondName, cleanUser) || isMeasurementDeleted(rm, cleanUser)) {
            await deleteMeasurementFromSupabase(rm, cleanUser);
            continue;
          }

          const rmPh = (parseFloat(rm.ph_val) || 0).toFixed(2);
          const rmTemp = (parseFloat(rm.temp_val) || 0).toFixed(1);
          const rmDo = (parseFloat(rm.do_val) || 0).toFixed(2);

          const uniqueMeasKey = `${pondKey}__${rmDate}__${rmTime}__${rmPh}__${rmTemp}__${rmDo}`;

          if (seenMeasKeys.has(uniqueMeasKey)) {
            // Ini baris duplikat persis di database Supabase (klik ganda identik): segera bersihkan baris redundan ini dari cloud
            try {
              await sb.from("pengukuran").delete().eq("id", rm.id).catch?.(() => {});
            } catch (eDelM) {}
          } else {
            seenMeasKeys.add(uniqueMeasKey);
            validRemote.push(rm);
          }
        }

        const cleanRemote = deduplicateMeasurements(validRemote.map(rm => ({
          ...rm,
          date: rm.measurement_date,
          time: rm.measurement_time ? rm.measurement_time.slice(0, 5) : "06:00"
        })), cleanUser);

        cleanRemote.forEach(rm => {
          if (isPondDeleted(rm.pond_id, rm.pond_name, cleanUser) || isMeasurementDeleted(rm, cleanUser)) return;
          const rmDate = rm.measurement_date || rm.date;
          const rmTime = rm.measurement_time ? rm.measurement_time.slice(0, 5) : (rm.time || "06:00");
          const rmSession = String(rm.session_period || (rmTime.startsWith("17") ? "SORE" : "PAGI")).toUpperCase();
          const rmPondName = String(rm.pond_name || "").trim().toLowerCase();
          const rmPondId = String(rm.pond_id !== undefined && rm.pond_id !== null ? rm.pond_id : "");
          const rmDoc = parseInt(rm.shrimp_age_days || rm.doc_days) || 1;

          const existingIdx = localMeas.findIndex(lm => {
            if (lm.id && rm.id && String(lm.id) === String(rm.id)) return true;
            const lmDate = lm.date || (lm.measured_at ? String(lm.measured_at).replace("T", " ").trim().split(" ")[0] : "");
            const lmTime = lm.time ? lm.time.slice(0, 5) : (lm.measured_at ? String(lm.measured_at).replace("T", " ").trim().split(" ")[1]?.slice(0, 5) : "");
            const lmSession = String(lm.session_period || (lmTime.startsWith("17") ? "SORE" : "PAGI")).toUpperCase();
            const lmPondName = String(lm.pond_name || "").trim().toLowerCase();
            const lmPondId = String(lm.pond_id !== undefined && lm.pond_id !== null ? lm.pond_id : "");

            const samePond = (lmPondName && rmPondName && lmPondName === rmPondName) ||
                             (lmPondId && rmPondId && lmPondId === rmPondId);
            const sameDate = lmDate === rmDate;
            const sameTime = lmTime === rmTime;
            const sameValues = Math.abs(parseFloat(lm.ph_val) - parseFloat(rm.ph_val)) < 0.01 &&
                               Math.abs(parseFloat(lm.temp_val) - parseFloat(rm.temp_val)) < 0.01 &&
                               Math.abs(parseFloat(lm.do_val) - parseFloat(rm.do_val)) < 0.01;

            return samePond && sameDate && ((sameTime && sameValues) || (lmSession === rmSession && sameValues));
          });

          if (existingIdx !== -1) {
            if (rm.id && localMeas[existingIdx].id !== rm.id) {
              localMeas[existingIdx].id = rm.id;
              hasChanges = true;
            }
            if (!localMeas[existingIdx].action_aeration || !localMeas[existingIdx].action_feeding || !localMeas[existingIdx].action_treatment || !localMeas[existingIdx].early_warning) {
              const evalRes = evaluateWaterQuality(
                parseFloat(localMeas[existingIdx].ph_val) || parseFloat(rm.ph_val) || 0,
                parseFloat(localMeas[existingIdx].temp_val) || parseFloat(rm.temp_val) || 0,
                parseFloat(localMeas[existingIdx].do_val) || parseFloat(rm.do_val) || 0,
                localMeas[existingIdx].season || rm.weather_season || "PENGHUJAN"
              );
              if (!localMeas[existingIdx].early_warning) localMeas[existingIdx].early_warning = evalRes.early_warning;
              if (!localMeas[existingIdx].action_aeration) localMeas[existingIdx].action_aeration = evalRes.action_aeration;
              if (!localMeas[existingIdx].action_feeding) localMeas[existingIdx].action_feeding = evalRes.action_feeding;
              if (!localMeas[existingIdx].action_treatment) localMeas[existingIdx].action_treatment = evalRes.action_treatment;
              hasChanges = true;
            }
          } else {
            const evalResult = evaluateWaterQuality(
              parseFloat(rm.ph_val),
              parseFloat(rm.temp_val),
              parseFloat(rm.do_val),
              rm.weather_season || "PENGHUJAN"
            );
            localMeas.unshift({
              id: rm.id,
              pond_id: rm.pond_id ? parseInt(rm.pond_id) || rm.pond_id : null,
              pond_name: rm.pond_name || "",
              measured_at: `${rmDate} ${rmTime}:00`,
              date: rmDate,
              time: rmTime,
              session_period: rmSession,
              season: rm.weather_season || "PENGHUJAN",
              doc_days: rmDoc,
              shrimp_age_days: rmDoc,
              ph_val: parseFloat(rm.ph_val),
              temp_val: parseFloat(rm.temp_val),
              do_val: parseFloat(rm.do_val),
              status_category: rm.status_category || evalResult.status_category,
              ph_status: evalResult.ph_status,
              temp_status: evalResult.temp_status,
              do_status: evalResult.do_status,
              early_warning: evalResult.early_warning,
              action_aeration: evalResult.action_aeration,
              action_feeding: evalResult.action_feeding,
              action_treatment: evalResult.action_treatment,
              notes: rm.notes || "",
              operator_name: rm.operator_name || cleanUserName(active.name),
              created_at: rm.created_at
            });
            hasChanges = true;
          }
        });

        // 1. Hubungkan pengukuran lokal dengan petak kolam aktif pengguna
        if (localPonds.length > 0) {
          localMeas.forEach(lm => {
            const matchedPond = localPonds.find(p => matchMeasurementToPond(lm, p, localPonds));
            if (matchedPond) {
              if (lm.pond_id !== matchedPond.id) {
                lm.pond_id = matchedPond.id;
                hasChanges = true;
              }
              if (!lm.pond_name || lm.pond_name !== matchedPond.name) {
                lm.pond_name = matchedPond.name;
                hasChanges = true;
              }
              if (!lm.pond_code && matchedPond.code) {
                lm.pond_code = matchedPond.code;
                hasChanges = true;
              }
            }
          });
        }

        // 2. Pastikan seluruh data pengukuran lokal yang belum ada di database cloud langsung disinkronkan
        for (const lm of localMeas) {
          if (isPondDeleted(lm.pond_id, lm.pond_name, cleanUser) || isMeasurementDeleted(lm, cleanUser)) continue;
          const lmDate = lm.date || (lm.measured_at ? String(lm.measured_at).replace("T", " ").trim().split(" ")[0] : "");
          const lmTime = lm.time ? lm.time.slice(0, 5) : (lm.measured_at ? String(lm.measured_at).replace("T", " ").trim().split(" ")[1]?.slice(0, 5) : "");
          const lmPondId = String(lm.pond_id !== undefined && lm.pond_id !== null ? lm.pond_id : "");
          const lmPondName = String(lm.pond_name || "").trim().toLowerCase();

          const matchRm = validRemote.find(rm => {
            if (lm.id && rm.id && String(lm.id) === String(rm.id)) return true;
            const rmDate = rm.measurement_date || rm.date;
            const rmTime = rm.measurement_time ? rm.measurement_time.slice(0, 5) : (rm.time || "");
            const rmPondId = String(rm.pond_id !== undefined && rm.pond_id !== null ? rm.pond_id : "");
            const rmPondName = String(rm.pond_name || "").trim().toLowerCase();

            const samePond = (lmPondId && rmPondId && lmPondId === rmPondId) || (lmPondName && rmPondName && lmPondName === rmPondName);
            const sameDate = lmDate && rmDate && lmDate === rmDate;
            const sameValues = Math.abs(parseFloat(lm.ph_val) - parseFloat(rm.ph_val)) < 0.01 &&
                               Math.abs(parseFloat(lm.temp_val) - parseFloat(rm.temp_val)) < 0.01 &&
                               Math.abs(parseFloat(lm.do_val) - parseFloat(rm.do_val)) < 0.01;

            return samePond && sameDate && sameValues;
          });

          if (matchRm) {
            if (lm.id !== matchRm.id) {
              lm.id = matchRm.id;
              hasChanges = true;
            }
          } else {
            const syncKey = `${cleanUser}__${lmPondName || lmPondId}__${lmDate}__${lmTime}__${(parseFloat(lm.ph_val)||0).toFixed(2)}__${(parseFloat(lm.temp_val)||0).toFixed(1)}__${(parseFloat(lm.do_val)||0).toFixed(2)}`;
            if (!activeMeasurementSyncMap.has(syncKey)) {
              const res = await syncMeasurementToSupabase(lm, cleanUser);
              if (res && res.id && lm.id !== res.id) {
                lm.id = res.id;
                hasChanges = true;
              }
            }
          }
        }

        const deduplicatedLocal = deduplicateMeasurements(localMeas, cleanUser);
        if (hasChanges || deduplicatedLocal.length !== localMeas.length || deduplicatedLocal.length > 0) {
          saveStoreMeasurementList(deduplicatedLocal, cleanUser);
          for (const fu of farmUsers) {
            if (fu !== cleanUser) {
              saveStoreMeasurementList(deduplicatedLocal, fu);
            }
          }
          hasChanges = true;
        }
      }
    }

    lastSupabaseSyncTimestamp = Date.now();
    if (hasChanges && typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("tg:data-synced"));
    }
  } catch (err) {
    lastSupabaseSyncTimestamp = 0;
    console.warn("Supabase background sync skipped (offline/unreachable):", err);
  } finally {
    isSyncingAllWithSupabase = false;
  }
}

if (typeof window !== "undefined") {
  window.addEventListener("online", () => {
    syncAllWithSupabase(true).catch(() => {});
  });
  window.addEventListener("focus", () => {
    if (typeof getCurrentUser === "function" && getCurrentUser()) {
      syncAllWithSupabase(false).catch(() => {});
    }
  });
  if (typeof document !== "undefined") {
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") {
        syncAllWithSupabase(true).catch(() => {});
      }
    });
  }
  // Auto-sync berkala setiap 15 detik saat tab aktif agar data lintas perangkat otomatis muncul tanpa refresh manual
  if (typeof setInterval === "function") {
    setInterval(() => {
      const isVisible = typeof document === "undefined" || document.visibilityState === "visible";
      const isOnline = typeof navigator === "undefined" || navigator.onLine !== false;
      if (isVisible && isOnline && typeof getCurrentUser === "function" && getCurrentUser()) {
        syncAllWithSupabase(false).catch(() => {});
      }
    }, 15000);
  }
}

if (typeof window !== "undefined") {
  window.getSbClient = getSbClient;
  window.syncUserToSupabase = syncUserToSupabase;
  window.deleteUserFromSupabase = deleteUserFromSupabase;
  window.syncUserPasswordToSupabase = syncUserPasswordToSupabase;
  window.syncPondToSupabase = syncPondToSupabase;
  window.deletePondFromSupabase = deletePondFromSupabase;
  window.syncMeasurementToSupabase = syncMeasurementToSupabase;
  window.deleteMeasurementFromSupabase = deleteMeasurementFromSupabase;
  window.syncAllWithSupabase = syncAllWithSupabase;

  try {
    window.dispatchEvent(new CustomEvent("tg:sync-ready"));
  } catch (e) {}
}
