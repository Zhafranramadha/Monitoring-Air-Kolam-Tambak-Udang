

function cleanUserName(name) {
  if (!name) return "Petambak";
  return String(name)
    .replace(/\s*\((Teknisi Lapangan|Pemilik Tambak|Operator|Administrator|Admin)\)/gi, "")
    .trim();
}

var DEFAULT_USERS = [
  { username: "admin", password: "admin123", name: "Administrator Tambak", role: "admin", farm_name: "Pusat Tambak", farm_code: "TBK-PUSAT-000", created_at: "2026-01-01T00:00:00.000Z" }
];

// Helper Pendekatan A: Pembuatan & Pencarian Kode Tambak Unik
function generateFarmCode(farmName) {
  const clean = String(farmName || "TAMBAK")
    .trim()
    .toUpperCase()
    .replace(/^(TAMBAK|KOLAM|PT|CV|UD)\s+/i, "")
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, 8) || "TAMBAK";
  const rand = Math.floor(100 + Math.random() * 900);
  return `TBK-${clean}-${rand}`;
}

function findFarmOwnerByCode(farmCode) {
  if (!farmCode) return null;
  const cleanCode = String(farmCode).trim().toUpperCase();
  const users = getStoreUsers();
  return users.find(u => u.farm_code && String(u.farm_code).trim().toUpperCase() === cleanCode) || null;
}

async function findFarmByCodeAsync(farmCode) {
  if (!farmCode) return null;
  const local = findFarmOwnerByCode(farmCode);
  if (local) return local;

  const cleanCode = String(farmCode).trim().toUpperCase();
  const sb = typeof getSbClient === "function" ? getSbClient() : null;
  if (sb) {
    try {
      let { data } = await sb.from("pengguna").select("*").ilike("farm_code", cleanCode).maybeSingle();
      if (!data) {
        const fb = await sb.from("profiles").select("*").ilike("farm_code", cleanCode).maybeSingle();
        if (fb && fb.data) data = fb.data;
      }
      if (data) return data;
    } catch (e) {}
  }
  return null;
}

// Mengambil seluruh username anggota tambak (Pemilik dan seluruh Teknisi yang terhubung)
function getFarmUsernames(userOrUsername = null) {
  let user = null;
  if (!userOrUsername) {
    user = typeof getCurrentUser === "function" ? getCurrentUser() : null;
  } else if (typeof userOrUsername === "string") {
    const fromStore = typeof findUserByUsername === "function" ? findUserByUsername(userOrUsername) : null;
    const active = typeof getCurrentUser === "function" ? getCurrentUser() : null;
    const fromActive = (active && active.username && active.username.trim().toLowerCase() === userOrUsername.trim().toLowerCase()) ? active : null;
    user = { ...(fromStore || {}), ...(fromActive || {}), username: userOrUsername };
  } else {
    user = userOrUsername;
  }

  if (!user || !user.username) return [];

  const cleanCurrent = String(user.username).trim().toLowerCase();
  const allUsers = typeof getStoreUsers === "function" ? getStoreUsers() : [];
  const farmCode = user.farm_code ? String(user.farm_code).trim().toUpperCase() : null;
  const farmName = user.farm_name ? String(user.farm_name).trim().toLowerCase() : null;
  const ownerUser = user.owner_username ? String(user.owner_username).trim().toLowerCase() : null;
  const role = user.role ? String(user.role).trim().toLowerCase() : "";

  const matching = new Set();
  matching.add(cleanCurrent);

  allUsers.forEach(u => {
    if (!u || !u.username) return;
    const uClean = String(u.username).trim().toLowerCase();
    const uCode = u.farm_code ? String(u.farm_code).trim().toUpperCase() : null;
    const uName = u.farm_name ? String(u.farm_name).trim().toLowerCase() : null;
    const uOwner = u.owner_username ? String(u.owner_username).trim().toLowerCase() : null;
    const uRole = u.role ? String(u.role).trim().toLowerCase() : "";

    // 1. Cocok berdasarkan farm_code
    if (farmCode && uCode && farmCode === uCode) {
      matching.add(uClean);
      return;
    }

    // 2. Cocok berdasarkan relasi owner_username
    if (ownerUser && (uClean === ownerUser || uOwner === ownerUser)) {
      matching.add(uClean);
      return;
    }
    if (uOwner && uOwner === cleanCurrent) {
      matching.add(uClean);
      return;
    }

    // 3. Cocok berdasarkan nama tambak (fallback aman)
    if (farmName && uName && farmName === uName) {
      matching.add(uClean);
      return;
    }

    // 4. Jika akun saat ini adalah Pemilik Tambak:
    //    Hubungkan dengan seluruh teknisi yang terdaftar di bawah tambak ini
    if (role === "pemilik" && uRole === "teknisi") {
      if (!uCode || !farmCode || uCode === farmCode || !uOwner || uOwner === cleanCurrent) {
        matching.add(uClean);
        return;
      }
    }

    // 5. Jika akun saat ini adalah Teknisi:
    //    Hubungkan dengan akun pemilik tambak
    if (role === "teknisi" && (uRole === "pemilik" || uRole === "owner")) {
      if (!uCode || !farmCode || uCode === farmCode || uOwner === uClean) {
        matching.add(uClean);
        return;
      }
    }
  });

  return Array.from(matching);
}

// Seluruh petak kolam ditambahkan manual oleh petambak/user
var DEFAULT_PONDS = [];

// Riwayat pengukuran dimulai dari kondisi kosong dan bersih
var DEFAULT_MEASUREMENTS = [];

var STORE_VERSION = "tg_v5_user_isolated_data";

// Kunci penyimpanan LocalStorage terisolasi per-akun pengguna
function getUserStorageKey(type, targetUsername = null) {
  let user = targetUsername;
  if (!user) {
    const active = getCurrentUser();
    user = active ? active.username : null;
  }
  const clean = user ? String(user).trim().toLowerCase() : "default";
  return `tg_${type}_${clean}`;
}

// ============================================================
// MANAJEMEN TOMBSTONE (Mencegah Data Terhapus Bangkit Kembali)
// ============================================================
function getDeletedPonds(targetUsername = null) {
  const key = getUserStorageKey("tombstones_ponds", targetUsername);
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : [];
  } catch (e) {
    return [];
  }
}

function recordDeletedPond(pondId, pondName, targetUsername = null) {
  const key = getUserStorageKey("tombstones_ponds", targetUsername);
  let list = getDeletedPonds(targetUsername);
  const entry = {
    id: pondId !== undefined && pondId !== null ? String(pondId) : null,
    name: pondName ? String(pondName).trim().toLowerCase() : null,
    deleted_at: new Date().toISOString()
  };
  list.push(entry);
  try {
    localStorage.setItem(key, JSON.stringify(list));
    sessionStorage.setItem(key, JSON.stringify(list));
  } catch (e) {}
}

function removeDeletedPondTombstone(pondName, targetUsername = null, pondId = null) {
  if (!pondName && pondId === null && pondId === undefined) return;
  const key = getUserStorageKey("tombstones_ponds", targetUsername);
  let list = getDeletedPonds(targetUsername);
  const cleanName = pondName ? String(pondName).trim().toLowerCase() : null;
  const pIdStr = pondId !== undefined && pondId !== null ? String(pondId) : null;
  list = list.filter(item => {
    if (cleanName && item.name && String(item.name).trim().toLowerCase() === cleanName) return false;
    if (pIdStr && item.id && String(item.id) === pIdStr) return false;
    return true;
  });
  try {
    localStorage.setItem(key, JSON.stringify(list));
    sessionStorage.setItem(key, JSON.stringify(list));
  } catch (e) {}
}

function isPondDeleted(pondId, pondName, targetUsername = null) {
  const list = getDeletedPonds(targetUsername);
  if (!list || list.length === 0) return false;
  const pIdStr = pondId !== undefined && pondId !== null ? String(pondId) : null;
  const pNameClean = pondName ? String(pondName).trim().toLowerCase() : null;

  // Kolam TIDAK boleh dianggap terhapus jika kolam tersebut aktif di daftar kolam pengguna
  const key = getUserStorageKey("ponds", targetUsername);
  try {
    const raw = localStorage.getItem(key);
    if (raw) {
      const activePonds = JSON.parse(raw) || [];
      const isActive = activePonds.some(p => {
        if (!p) return false;
        if (pIdStr && String(p.id) === pIdStr) return true;
        if (pNameClean && p.name && String(p.name).trim().toLowerCase() === pNameClean) return true;
        return false;
      });
      if (isActive) {
        removeDeletedPondTombstone(pNameClean, targetUsername, pIdStr);
        return false;
      }
    }
  } catch (e) {}

  return list.some(item => {
    if (pIdStr && item.id && String(item.id) === pIdStr) return true;
    if (pNameClean && item.name && String(item.name).trim().toLowerCase() === pNameClean) return true;
    return false;
  });
}

function getDeletedMeasurements(targetUsername = null) {
  const key = getUserStorageKey("tombstones_meas", targetUsername);
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : [];
  } catch (e) {
    return [];
  }
}

function recordDeletedMeasurement(item, targetUsername = null) {
  if (!item) return;
  const key = getUserStorageKey("tombstones_meas", targetUsername);
  let list = getDeletedMeasurements(targetUsername);

  let dateStr = item.date || item.measurement_date;
  let timeStr = item.time || item.measurement_time;
  if ((!dateStr || !timeStr) && item.measured_at) {
    const parts = String(item.measured_at).replace("T", " ").trim().split(" ");
    if (!dateStr && parts[0]) dateStr = parts[0];
    if (!timeStr && parts[1]) timeStr = parts[1].slice(0, 5);
  }
  if (timeStr && timeStr.length > 5) timeStr = timeStr.slice(0, 5);

  const entry = {
    id: item.id !== undefined && item.id !== null ? String(item.id) : null,
    pond_id: item.pond_id !== undefined && item.pond_id !== null ? String(item.pond_id) : "",
    pond_name: item.pond_name ? String(item.pond_name).trim().toLowerCase() : "",
    date: dateStr || "",
    time: timeStr || "",
    doc: parseInt(item.doc_days || item.shrimp_age_days) || null,
    session: String(item.session_period || (timeStr && timeStr.startsWith("17") ? "SORE" : "PAGI")).toUpperCase(),
    deleted_at: new Date().toISOString()
  };
  list.push(entry);
  try {
    localStorage.setItem(key, JSON.stringify(list));
    sessionStorage.setItem(key, JSON.stringify(list));
  } catch (e) {}
}

function removeDeletedMeasurementTombstone(item, targetUsername = null) {
  if (!item) return;
  const key = getUserStorageKey("tombstones_meas", targetUsername);
  let list = getDeletedMeasurements(targetUsername);
  if (!list || list.length === 0) return;

  const mIdStr = item.id !== undefined && item.id !== null ? String(item.id) : null;
  let dateStr = item.date || item.measurement_date;
  let timeStr = item.time || item.measurement_time;
  if ((!dateStr || !timeStr) && item.measured_at) {
    const parts = String(item.measured_at).replace("T", " ").trim().split(" ");
    if (!dateStr && parts[0]) dateStr = parts[0];
    if (!timeStr && parts[1]) timeStr = parts[1].slice(0, 5);
  }
  if (timeStr && timeStr.length > 5) timeStr = timeStr.slice(0, 5);
  const pName = item.pond_name ? String(item.pond_name).trim().toLowerCase() : "";
  const pId = item.pond_id !== undefined && item.pond_id !== null ? String(item.pond_id) : "";

  list = list.filter(del => {
    if (mIdStr && del.id && String(del.id) === mIdStr) return false;
    if (dateStr && timeStr && del.date === dateStr && del.time === timeStr) {
      if (pName && del.pond_name && pName === del.pond_name) return false;
      if (pId && del.pond_id && pId === del.pond_id) return false;
    }
    return true;
  });

  try {
    localStorage.setItem(key, JSON.stringify(list));
    sessionStorage.setItem(key, JSON.stringify(list));
  } catch (e) {}
}

function isMeasurementDeleted(item, targetUsername = null) {
  if (!item) return false;
  const list = getDeletedMeasurements(targetUsername);
  if (!list || list.length === 0) return false;

  const mIdStr = item.id !== undefined && item.id !== null ? String(item.id) : null;
  if (!mIdStr) return false;

  // Hanya anggap terhapus jika ID spesifik tersebut tercatat dalam tombstone
  return list.some(del => del.id && String(del.id) === mIdStr);
}

function getDeletedUsers() {
  const key = "tg_tombstones_users";
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : [];
  } catch (e) {
    return [];
  }
}

function recordDeletedUser(username) {
  if (!username) return;
  const key = "tg_tombstones_users";
  let list = getDeletedUsers();
  const clean = String(username).trim().toLowerCase();
  if (!list.includes(clean)) {
    list.push(clean);
  }
  try {
    localStorage.setItem(key, JSON.stringify(list));
    sessionStorage.setItem(key, JSON.stringify(list));
  } catch (e) {}
}

function removeDeletedUserTombstone(username) {
  if (!username) return;
  const key = "tg_tombstones_users";
  let list = getDeletedUsers();
  const clean = String(username).trim().toLowerCase();
  list = list.filter(u => u !== clean);
  try {
    localStorage.setItem(key, JSON.stringify(list));
    sessionStorage.setItem(key, JSON.stringify(list));
  } catch (e) {}
}

function isUserDeleted(username) {
  if (!username) return false;
  const list = getDeletedUsers();
  if (!list || list.length === 0) return false;
  const clean = String(username).trim().toLowerCase();
  return list.includes(clean);
}

// Migrasi data legacy global ke akun yang bersangkutan (membersihkan kunci lama agar tidak mencemari akun baru)
function migrateLegacyDataToUserIsolation() {
  try {
    // Bersihkan legacy global agar akun baru dan aktif 100% mandiri
    localStorage.removeItem("tg_ponds");
    localStorage.removeItem("tg_measurements");
    sessionStorage.removeItem("tg_ponds");
    sessionStorage.removeItem("tg_measurements");
  } catch (e) {
    console.error("Migration error:", e);
  }
}

// Reset total semua akun: menghapus akun terdaftar dan mengembalikan ke akun & kata sandi bawaan
function resetAllAccounts() {
  localStorage.removeItem("tg_users");
  localStorage.removeItem("tg_active_user");
  localStorage.removeItem("tg_last_registered");
  localStorage.removeItem("tg_ponds");
  localStorage.removeItem("tg_measurements");

  try {
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const k = localStorage.key(i);
      if (k && (k.startsWith("tg_ponds") || k.startsWith("tg_measurements") || k.startsWith("tg_tombstones"))) {
        localStorage.removeItem(k);
      }
    }
    sessionStorage.clear();
  } catch (e) {}

  saveStoreUsers(DEFAULT_USERS);
  localStorage.setItem("tg_store_version", STORE_VERSION);
  return DEFAULT_USERS;
}

// Bersihkan akun demo ("teknisi" & "pemilik") dari seluruh penyimpanan lokal dan cloud
function purgeDemoAccounts() {
  const demoUsernames = ["teknisi", "pemilik"];
  let users = [];
  try {
    const raw = localStorage.getItem("tg_users") || sessionStorage.getItem("tg_users");
    if (raw) users = JSON.parse(raw);
  } catch (e) {}

  if (Array.isArray(users)) {
    const originalLen = users.length;
    users = users.filter(u => {
      if (!u || !u.username) return false;
      const uClean = String(u.username).trim().toLowerCase();
      return !demoUsernames.includes(uClean);
    });
    if (users.length !== originalLen) {
      saveStoreUsers(users);
    }
  }

  // Rekam ke tombstone dan bersihkan storage lokal
  demoUsernames.forEach(du => {
    recordDeletedUser(du);
    localStorage.removeItem(`tg_ponds_${du}`);
    localStorage.removeItem(`tg_measurements_${du}`);
    localStorage.removeItem(`tg_tombstones_ponds_${du}`);
    localStorage.removeItem(`tg_tombstones_meas_${du}`);
    try {
      sessionStorage.removeItem(`tg_ponds_${du}`);
      sessionStorage.removeItem(`tg_measurements_${du}`);
      sessionStorage.removeItem(`tg_tombstones_ponds_${du}`);
      sessionStorage.removeItem(`tg_tombstones_meas_${du}`);
    } catch (e) {}

    // Hapus dari cloud Supabase jika ada
    if (typeof deleteUserFromSupabase === "function") {
      deleteUserFromSupabase(du).catch(() => {});
    }
  });

  // Jika akun aktif kebetulan adalah akun demo yang dihapus, bersihkan sesi aktif
  try {
    const active = JSON.parse(localStorage.getItem("tg_active_user") || "null");
    if (active && active.username && demoUsernames.includes(active.username.toLowerCase().trim())) {
      localStorage.removeItem("tg_active_user");
      sessionStorage.removeItem("tg_active_user");
    }
  } catch (e) {}
}

// Inisialisasi awal LocalStorage
function initStore() {
  purgeDemoAccounts();
  if (!localStorage.getItem("tg_users")) {
    saveStoreUsers(DEFAULT_USERS);
  }
  migrateLegacyDataToUserIsolation();
  localStorage.setItem("tg_store_version", STORE_VERSION);

  // Bersihkan sisa tombstone lama jika ada agar kolam 1 bebas digunakan oleh semua akun
  try {
    removeDeletedPondTombstone("kolam 1", "budi");
  } catch (e) {}
}

// Simpan daftar pengguna ke localStorage dan sessionStorage (cadangan ganda)
function saveStoreUsers(users) {
  try {
    localStorage.setItem("tg_users", JSON.stringify(users));
  } catch (e) {
    console.error("Gagal simpan ke localStorage:", e);
  }
  try {
    sessionStorage.setItem("tg_users", JSON.stringify(users));
  } catch (e) {}
}

// Utilitas Pengambilan Data Pengguna
function getStoreUsers() {
  let users = [];
  try {
    const raw = localStorage.getItem("tg_users") || sessionStorage.getItem("tg_users");
    if (raw) {
      users = JSON.parse(raw);
    }
  } catch (e) {
    console.error("Gagal memuat pengguna:", e);
  }

  if (!Array.isArray(users) || users.length === 0) {
    users = [...DEFAULT_USERS];
    saveStoreUsers(users);
  } else {
    // Saring akun demo dan akun yang telah dicatat dihapus (tombstone) agar tidak pernah muncul kembali
    users = users.filter(u => {
      if (!u || !u.username) return false;
      const cleanU = u.username.toLowerCase().trim();
      if (cleanU === "teknisi" || cleanU === "pemilik") return false;
      const isDef = DEFAULT_USERS.some(d => d.username.toLowerCase() === cleanU);
      if (isDef) return true;
      return !isUserDeleted(u.username);
    });

    let modified = false;
    // Pastikan akun default bawaan sistem (admin) tetap tersedia dan bersih dari embel-embel role
    for (const def of DEFAULT_USERS) {
      const idx = users.findIndex(u => u.username.toLowerCase() === def.username.toLowerCase());
      if (idx === -1) {
        users.unshift(def);
        modified = true;
      } else {
        const cleanedName = cleanUserName(users[idx].name);
        if (users[idx].name !== cleanedName) {
          users[idx].name = cleanedName;
          modified = true;
        }
      }
    }
    users.forEach(u => {
      const c = cleanUserName(u.name);
      if (u.name !== c) {
        u.name = c;
        modified = true;
      }
    });
    if (modified) {
      saveStoreUsers(users);
    }
  }
  return users;
}

// Cari pengguna berdasarkan username (Case-Insensitive & Trimmed)
function findUserByUsername(username) {
  if (!username) return null;
  const users = getStoreUsers();
  const clean = username.trim().toLowerCase();
  return users.find(u => u.username.trim().toLowerCase() === clean) || null;
}

// Autentikasi username & password (Case-Insensitive username, Trimmed password)
function authenticateUser(username, password) {
  if (!username || !password) return null;
  const users = getStoreUsers();
  const cleanUser = username.trim().toLowerCase();
  const cleanPass = String(password).trim();

  return users.find(u =>
    u.username.trim().toLowerCase() === cleanUser &&
    String(u.password).trim() === cleanPass
  ) || null;
}

// Pendaftaran / Sinkronisasi Pengguna
function registerStoreUser(newUser) {
  const users = getStoreUsers();
  const cleanUsername = newUser.username.trim();
  const cleanPassword = String(newUser.password).trim();
  const cleanName = newUser.name ? newUser.name.trim() : cleanUsername;
  const role = newUser.role || "teknisi";
  const cleanUserKey = cleanUsername.toLowerCase();

  const existingIndex = users.findIndex(u => u.username.toLowerCase().trim() === cleanUserKey);

  if (existingIndex !== -1) {
    // Jika akun sudah pernah dibuat, perbarui kata sandi dan profil agar akun tetap sinkron
    // Data kolam dan pengukuran yang sudah ada tetap dipertahankan
    users[existingIndex].password = cleanPassword;
    if (cleanName) users[existingIndex].name = cleanName;
    if (role) users[existingIndex].role = role;
    if (newUser.farm_name) users[existingIndex].farm_name = newUser.farm_name;
    if (newUser.farm_code) users[existingIndex].farm_code = newUser.farm_code;
    if (newUser.owner_username) users[existingIndex].owner_username = newUser.owner_username;
    saveStoreUsers(users);
    if (typeof syncUserToSupabase === "function") {
      syncUserToSupabase(users[existingIndex]);
    }

    // Bersihkan tombstone kolam lama yang mungkin tersimpan agar pembuatan kolam bebas tanpa hambatan
    localStorage.setItem(`tg_tombstones_ponds_${cleanUserKey}`, JSON.stringify([]));
    localStorage.setItem(`tg_tombstones_meas_${cleanUserKey}`, JSON.stringify([]));
    try {
      sessionStorage.setItem(`tg_tombstones_ponds_${cleanUserKey}`, JSON.stringify([]));
      sessionStorage.setItem(`tg_tombstones_meas_${cleanUserKey}`, JSON.stringify([]));
    } catch (e) {}

    return {
      success: true,
      updated: true,
      user: users[existingIndex],
      message: `Akun "${cleanUsername}" sudah pernah dibuat. Kata sandi telah diperbarui dan langsung siap digunakan untuk login!`
    };
  }

  // Jika username ini pernah dihapus, bersihkan dari tombstone agar akun baru dapat dibuat
  removeDeletedUserTombstone(cleanUsername);

  // Jika akun baru, tambahkan ke daftar
  const userObj = {
    username: cleanUsername,
    password: cleanPassword,
    name: cleanName,
    role: role,
    farm_name: newUser.farm_name || "",
    farm_code: newUser.farm_code || "",
    owner_username: newUser.owner_username || "",
    created_at: new Date().toISOString()
  };
  users.push(userObj);
  saveStoreUsers(users);
  if (typeof syncUserToSupabase === "function") {
    syncUserToSupabase(userObj);
  }

  // KOSONGKAN TOTAL DATA KOLAM DAN PENGUKURAN UNTUK AKUN BARU
  // Akun baru tidak boleh mengikuti atau mewarisi data dari akun lain
  localStorage.setItem(`tg_ponds_${cleanUserKey}`, JSON.stringify([]));
  localStorage.setItem(`tg_measurements_${cleanUserKey}`, JSON.stringify([]));
  localStorage.setItem(`tg_tombstones_ponds_${cleanUserKey}`, JSON.stringify([]));
  localStorage.setItem(`tg_tombstones_meas_${cleanUserKey}`, JSON.stringify([]));
  try {
    sessionStorage.setItem(`tg_ponds_${cleanUserKey}`, JSON.stringify([]));
    sessionStorage.setItem(`tg_measurements_${cleanUserKey}`, JSON.stringify([]));
    sessionStorage.setItem(`tg_tombstones_ponds_${cleanUserKey}`, JSON.stringify([]));
    sessionStorage.setItem(`tg_tombstones_meas_${cleanUserKey}`, JSON.stringify([]));
  } catch (e) {}

  return {
    success: true,
    updated: false,
    user: userObj,
    message: `Akun "${cleanUsername}" berhasil didaftarkan!`
  };
}

function getStorePonds(targetUsername = null) {
  const currentUser = typeof getCurrentUser === "function" ? getCurrentUser() : null;
  const lookupUser = targetUsername || (currentUser ? currentUser.username : null);
  const cleanTarget = lookupUser ? String(lookupUser).trim().toLowerCase() : null;

  // Gabungkan seluruh petak kolam yang dimiliki oleh anggota tambak yang sama
  const farmUsers = getFarmUsernames(lookupUser);
  if (farmUsers.length > 1) {
    let combined = [];
    const seenNames = new Set();
    const seenCodes = new Set();
    const seenIds = new Set();
    for (const u of farmUsers) {
      const key = getUserStorageKey("ponds", u);
      const raw = localStorage.getItem(key);
      if (raw) {
        try {
          const list = JSON.parse(raw) || [];
          for (const p of list) {
            if (!p || isPondDeleted(p.id, p.name, u)) continue;
            const pName = String(p.name || "").trim().toLowerCase();
            const pCode = String(p.code || "").trim().toUpperCase();
            const pId = p.id !== undefined && p.id !== null ? String(p.id) : null;
            if (pId && seenIds.has(pId)) continue;
            if (pCode && seenCodes.has(pCode)) continue;
            if (pName && seenNames.has(pName)) continue;
            if (pId) seenIds.add(pId);
            if (pCode) seenCodes.add(pCode);
            if (pName) seenNames.add(pName);
            combined.push(p);
          }
        } catch (e) {}
      }
    }
    return combined;
  }

  const key = getUserStorageKey("ponds", cleanTarget);
  const raw = localStorage.getItem(key);
  if (raw === null) {
    localStorage.setItem(key, JSON.stringify([]));
    return [];
  }
  try {
    let list = JSON.parse(raw) || [];
    const filtered = list.filter(p => p && !isPondDeleted(p.id, p.name, cleanTarget));
    if (filtered.length !== list.length) {
      localStorage.setItem(key, JSON.stringify(filtered));
      try { sessionStorage.setItem(key, JSON.stringify(filtered)); } catch (e) {}
    }
    return filtered;
  } catch (e) {
    return [];
  }
}

function saveStorePonds(ponds, targetUsername = null) {
  const key = getUserStorageKey("ponds", targetUsername);
  localStorage.setItem(key, JSON.stringify(ponds));
  try {
    sessionStorage.setItem(key, JSON.stringify(ponds));
  } catch (e) {}
}

function addStorePond(pondData, targetUsername = null) {
  const cleanUser = targetUsername || (getCurrentUser() ? getCurrentUser().username.trim().toLowerCase() : null);
  const name = pondData && pondData.name ? pondData.name.trim() : "";
  if (!name) {
    return { success: false, error: "Nama petak kolam wajib diisi!" };
  }

  // Jika nama kolam ini pernah tercatat di tombstone, bersihkan terlebih dahulu sebelum membaca daftar kolam
  if (cleanUser) {
    removeDeletedPondTombstone(name, cleanUser);
  }

  const ponds = getStorePonds(cleanUser);

  // Cegah pembuatan petak kolam duplikat dengan nama yang sama PADA AKUN YANG SAMA
  const existingPond = ponds.find(p => p.name.trim().toLowerCase() === name.toLowerCase());
  if (existingPond) {
    console.log("Petak kolam dengan nama ini sudah ada, menggunakan data yang ada:", existingPond.name);
    return { success: true, pond: existingPond, alreadyExists: true };
  }

  // Bersihkan kembali dari daftar tombstone jika nama kolam pernah dihapus sebelumnya
  if (cleanUser) {
    removeDeletedPondTombstone(name, cleanUser);
  }

  const newPond = {
    id: Date.now(),
    code: pondData.code && pondData.code.trim() ? pondData.code.trim().toUpperCase() : `KOLAM-${ponds.length + 1}`,
    name: name,
    area_m2: (pondData.area_m2 !== undefined && pondData.area_m2 !== "" && !isNaN(parseFloat(pondData.area_m2))) ? parseFloat(pondData.area_m2) : (pondData.area_m2 ? parseFloat(pondData.area_m2) : 0),
    shrimp_age_days: parseInt(pondData.shrimp_age_days) || 1,
    created_at: new Date().toISOString()
  };

  ponds.push(newPond);
  saveStorePonds(ponds, cleanUser);
  const farmUsers = getFarmUsernames(cleanUser);
  for (const fu of farmUsers) {
    if (fu !== cleanUser) {
      const uPonds = getStorePonds(fu);
      const exists = uPonds.some(p => p.name.trim().toLowerCase() === name.toLowerCase());
      if (!exists) {
        uPonds.push({ ...newPond });
        saveStorePonds(uPonds, fu);
      }
    }
  }
  let syncPromise = null;
  if (typeof syncPondToSupabase === "function") {
    syncPromise = syncPondToSupabase(newPond, cleanUser);
  }
  return { success: true, pond: newPond, syncPromise };
}

function getStorePondById(pondId, targetUsername = null) {
  const ponds = getStorePonds(targetUsername);
  const targetIdStr = String(pondId);
  const targetIdNum = parseInt(pondId);
  return ponds.find(p => String(p.id) === targetIdStr || p.id === targetIdNum) || null;
}

function updateStorePond(pondId, updatedData, targetUsername = null) {
  const ponds = getStorePonds(targetUsername);
  const idNum = parseInt(pondId);
  const targetIdStr = String(pondId);
  const index = ponds.findIndex(p => p.id === idNum || String(p.id) === targetIdStr);
  if (index === -1) {
    return { success: false, error: "Petak kolam tidak ditemukan!" };
  }

  const name = updatedData.name ? updatedData.name.trim() : "";
  if (!name) {
    return { success: false, error: "Nama petak kolam wajib diisi!" };
  }

  // Bersihkan dari daftar tombstone jika nama baru pernah dihapus sebelumnya
  removeDeletedPondTombstone(name, targetUsername);

  ponds[index].name = name;
  if (updatedData.code !== undefined) {
    ponds[index].code = updatedData.code.trim().toUpperCase();
  }
  if (updatedData.area_m2 !== undefined) {
    ponds[index].area_m2 = (updatedData.area_m2 !== "" && !isNaN(parseFloat(updatedData.area_m2))) ? parseFloat(updatedData.area_m2) : (updatedData.area_m2 ? parseFloat(updatedData.area_m2) : 0);
  }
  if (updatedData.shrimp_age_days !== undefined) {
    ponds[index].shrimp_age_days = parseInt(updatedData.shrimp_age_days) || 1;
  }
  ponds[index].updated_at = new Date().toISOString();

  saveStorePonds(ponds, targetUsername);
  let syncPromise = null;
  if (typeof syncPondToSupabase === "function") {
    syncPromise = syncPondToSupabase(ponds[index], targetUsername);
  }

  // Perbarui juga nama kolam pada seluruh riwayat pengukuran yang merujuk kolam ini
  let measurements = getStoreMeasurements(targetUsername);
  let measUpdated = false;
  measurements.forEach(m => {
    if (m.pond_id === idNum || String(m.pond_id) === targetIdStr) {
      m.pond_name = name;
      measUpdated = true;
    }
  });
  if (measUpdated) {
    saveStoreMeasurementList(measurements, targetUsername);
  }

  return { success: true, pond: ponds[index], syncPromise };
}

async function deleteStorePond(pondId, targetUsername = null) {
  let ponds = getStorePonds(targetUsername);
  const targetIdStr = String(pondId);
  const targetIdNum = parseInt(pondId);
  const foundPond = ponds.find(p => String(p.id) === targetIdStr || p.id === targetIdNum);
  const pondName = foundPond ? foundPond.name : null;

  ponds = ponds.filter(p => String(p.id) !== targetIdStr && p.id !== targetIdNum);
  saveStorePonds(ponds, targetUsername);

  // Bersihkan juga seluruh riwayat pengukuran yang terkait dengan kolam ini
  let measurements = getStoreMeasurements(targetUsername);
  const cleanName = pondName ? String(pondName).trim().toLowerCase() : "";
  const removedMeasurements = measurements.filter(m => {
    const mPId = String(m.pond_id !== undefined && m.pond_id !== null ? m.pond_id : "");
    const mName = String(m.pond_name || "").trim().toLowerCase();
    return mPId === targetIdStr || (cleanName && mName === cleanName);
  });
  measurements = measurements.filter(m => {
    const mPId = String(m.pond_id !== undefined && m.pond_id !== null ? m.pond_id : "");
    const mName = String(m.pond_name || "").trim().toLowerCase();
    const isTarget = mPId === targetIdStr || (cleanName && mName === cleanName);
    return !isTarget;
  });
  saveStoreMeasurementList(measurements, targetUsername);

  // Catat tombstone agar sinkronisasi cloud tidak membangkitkan kembali kolam atau pengukurannya
  recordDeletedPond(pondId, pondName, targetUsername);
  removedMeasurements.forEach(m => recordDeletedMeasurement(m, targetUsername));

  // Sebarkan penghapusan ke seluruh anggota tambak yang sama
  const farmUsers = getFarmUsernames(targetUsername);
  const currentClean = targetUsername ? String(targetUsername).trim().toLowerCase() : (getCurrentUser() ? getCurrentUser().username.trim().toLowerCase() : null);
  for (const fu of farmUsers) {
    if (fu !== currentClean) {
      let uPonds = getStorePonds(fu).filter(p => String(p.id) !== targetIdStr && p.id !== targetIdNum && (!pondName || p.name.toLowerCase() !== pondName.toLowerCase()));
      saveStorePonds(uPonds, fu);
      let uMeas = getStoreMeasurements(fu).filter(m => {
        const mPId = String(m.pond_id !== undefined && m.pond_id !== null ? m.pond_id : "");
        const mName = String(m.pond_name || "").trim().toLowerCase();
        return mPId !== targetIdStr && (!cleanName || mName !== cleanName);
      });
      saveStoreMeasurementList(uMeas, fu);
      recordDeletedPond(pondId, pondName, fu);
      removedMeasurements.forEach(m => recordDeletedMeasurement(m, fu));
    }
  }

  // Hapus permanen dari Supabase Cloud (tabel ponds DAN tabel measurements)
  if (typeof deletePondFromSupabase === "function") {
    await deletePondFromSupabase(pondId, pondName, targetUsername);
    for (const fu of farmUsers) {
      if (fu !== currentClean) {
        await deletePondFromSupabase(pondId, pondName, fu);
      }
    }
  }

  return { success: true };
}

function updateStorePondDoc(pondId, docDays, targetUsername = null) {
  const ponds = getStorePonds(targetUsername);
  const idNum = parseInt(pondId);
  const idStr = String(pondId);
  const index = ponds.findIndex(p => p.id === idNum || String(p.id) === idStr);
  if (index === -1) {
    return { success: false, error: "Petak kolam tidak ditemukan!" };
  }
  const age = parseInt(docDays);
  if (isNaN(age) || age < 1) {
    return { success: false, error: "Umur udang (DOC) harus berupa angka minimal 1 hari!" };
  }
  ponds[index].shrimp_age_days = age;
  ponds[index].updated_at = new Date().toISOString();
  saveStorePonds(ponds, targetUsername);

  // Perbarui juga ke seluruh anggota tambak
  const farmUsers = getFarmUsernames(targetUsername);
  const currentClean = targetUsername ? String(targetUsername).trim().toLowerCase() : (getCurrentUser() ? getCurrentUser().username.trim().toLowerCase() : null);
  for (const fu of farmUsers) {
    if (fu !== currentClean) {
      const uPonds = getStorePonds(fu);
      const uIdx = uPonds.findIndex(p => p.id === idNum || String(p.id) === idStr || (ponds[index].code && p.code && p.code.toUpperCase() === ponds[index].code.toUpperCase()) || (ponds[index].name && p.name && p.name.toLowerCase() === ponds[index].name.toLowerCase()));
      if (uIdx !== -1) {
        uPonds[uIdx].shrimp_age_days = age;
        uPonds[uIdx].updated_at = ponds[index].updated_at;
        saveStorePonds(uPonds, fu);
      }
    }
  }

  return { success: true, pond: ponds[index] };
}

// ============================================================
// PENCOCOKAN & DEDUPLIKASI PENGUKURAN
// ============================================================

// Fungsi pencocokan cerdas pengukuran dengan kolam berdasarkan ID, Kode Kolam, dan Nama Kolam
function matchMeasurementToPond(m, pond, allPonds = []) {
  if (!m || !pond) return false;

  const targetId = pond.id !== undefined && pond.id !== null ? String(pond.id).trim() : "";
  const targetName = String(pond.name || "").trim().toLowerCase();
  const targetCode = String(pond.code || "").trim().toUpperCase();

  const mId = m.pond_id !== undefined && m.pond_id !== null ? String(m.pond_id).trim() : "";
  const mName = String(m.pond_name || "").trim().toLowerCase();
  const mCode = String(m.pond_code || m.code || "").trim().toUpperCase();

  // 1. Cocok persis berdasarkan ID kolam
  if (targetId && mId && targetId === mId) return true;

  // 2. Cocok persis berdasarkan Kode Kolam (misal: "A3", "KOLAM-3")
  if (targetCode) {
    if (mCode && targetCode === mCode) return true;
    if (mName && targetCode.toLowerCase() === mName) return true;
    if (mId && targetCode === mId.toUpperCase()) return true;
  }

  // 3. Cocok persis berdasarkan Nama Kolam
  if (targetName && mName && targetName === mName) return true;

  // 4. Normalisasi string nama kolam (abaikan spasi, garis bawah, tanda hubung)
  const normTarget = targetName.replace(/[\s\-_]/g, "");
  const normMName = mName.replace(/[\s\-_]/g, "");
  if (normTarget && normMName && normTarget === normMName) return true;

  // 5. Pencocokan silang melalui referensi allPonds:
  //    Jika m.pond_id adalah ID kolam teknisi, temukan kolam tersebut dan periksa apakah kodenya sama dengan targetCode
  if (mId && Array.isArray(allPonds) && allPonds.length > 0) {
    const originPond = allPonds.find(p => String(p.id).trim() === mId);
    if (originPond) {
      const origCode = String(originPond.code || "").trim().toUpperCase();
      const origName = String(originPond.name || "").trim().toLowerCase();
      if (targetCode && origCode && targetCode === origCode) return true;
      if (targetName && origName && targetName === origName) return true;
      if (normTarget && origName.replace(/[\s\-_]/g, "") === normTarget) return true;
    }
  }

  // 6. Pencocokan angka kolam (misal kolam 3 dengan kode A3)
  const extractNum = str => {
    const match = str ? str.match(/\d+/) : null;
    return match ? match[0] : null;
  };
  const targetNum = extractNum(targetName) || extractNum(targetCode);
  const mNum = extractNum(mName) || extractNum(mCode);
  if (targetNum && mNum && targetNum === mNum) {
    if (targetCode && mCode && targetCode === mCode) return true;
    if (targetName && mName && targetName.includes(targetNum) && mName.includes(mNum)) return true;
  }

  return false;
}

function deduplicateMeasurements(list, targetUsername = null) {
  if (!Array.isArray(list) || list.length === 0) return [];

  const rawPonds = getStorePonds(targetUsername);

  const seenExact = new Set();
  const seenIds = new Set();
  const result = [];

  for (const m of list) {
    if (!m) continue;
    if (isPondDeleted(m.pond_id, m.pond_name, targetUsername) || isMeasurementDeleted(m, targetUsername)) {
      continue;
    }

    // Normalisasikan ke kolam kanonik jika ada kolam yang cocok (berdasarkan ID, Kode, atau Nama)
    if (Array.isArray(rawPonds) && rawPonds.length > 0) {
      const matchedCanonical = rawPonds.find(p => matchMeasurementToPond(m, p, rawPonds));
      if (matchedCanonical) {
        m.pond_id = matchedCanonical.id;
        m.pond_name = matchedCanonical.name;
        m.pond_code = matchedCanonical.code || "";
      }
    }

    const pName = String(m.pond_name || "").trim().toLowerCase();
    const pId = m.pond_id !== undefined && m.pond_id !== null ? String(m.pond_id) : "";
    const pCode = String(m.pond_code || "").trim().toUpperCase();
    const canonicalPond = pCode || pName || pId || "kolam";

    let d = m.date || "";
    let t = m.time || "";
    if ((!d || !t) && m.measured_at) {
      const parts = String(m.measured_at).replace("T", " ").trim().split(" ");
      if (!d && parts[0]) d = parts[0];
      if (!t && parts[1]) t = parts[1].slice(0, 5);
    }
    if (t && t.length > 5) t = t.slice(0, 5);

    // Normalisasi format tanggal dd/mm/yyyy ke yyyy-mm-dd
    if (d && d.includes("/")) {
      const slashParts = d.split("/");
      if (slashParts.length === 3) {
        d = `${slashParts[2]}-${slashParts[1].padStart(2, '0')}-${slashParts[0].padStart(2, '0')}`;
      }
    }

    const session = String(m.session_period || (t.startsWith("17") ? "SORE" : "PAGI")).trim().toUpperCase();
    const doc = parseInt(m.doc_days || m.shrimp_age_days) || 1;

    const ph = (parseFloat(m.ph_val) || 0).toFixed(2);
    const temp = (parseFloat(m.temp_val) || 0).toFixed(1);
    const doVal = (parseFloat(m.do_val) || 0).toFixed(2);

    const exactKey = `${canonicalPond}__${d}__${t}__${ph}__${temp}__${doVal}`;
    const idKey = m.id ? `id_${String(m.id)}` : null;

    if (idKey && seenIds.has(idKey)) continue;

    if (seenExact.has(exactKey)) {
      // Wariskan ID resmi Supabase jika baris duplikat persis ini memiliki ID numerik yang valid
      const existingRecord = result.find(r => {
        const rName = String(r.pond_name || "").trim().toLowerCase();
        const rId = r.pond_id !== undefined && r.pond_id !== null ? String(r.pond_id) : "";
        const rPond = rName || rId;
        const rD = r.date || (r.measured_at ? String(r.measured_at).split(" ")[0] : "");
        const rT = r.time || (r.measured_at ? String(r.measured_at).split(" ")[1]?.slice(0, 5) : "");
        const rPh = (parseFloat(r.ph_val) || 0).toFixed(2);
        const rTemp = (parseFloat(r.temp_val) || 0).toFixed(1);
        const rDo = (parseFloat(r.do_val) || 0).toFixed(2);
        return `${rPond}__${rD}__${rT}__${rPh}__${rTemp}__${rDo}` === exactKey;
      });
      if (existingRecord && m.id && typeof m.id === "number" && m.id < 1000000000) {
        existingRecord.id = m.id;
      }
      continue;
    }

    if (idKey) seenIds.add(idKey);
    seenExact.add(exactKey);

    if (!m.date) m.date = d;
    if (!m.time) m.time = t;
    if (!m.session_period) m.session_period = session;
    if (!m.doc_days) m.doc_days = doc;
    if (!m.shrimp_age_days) m.shrimp_age_days = doc;
    if (!m.measured_at && d && t) m.measured_at = `${d} ${t}:00`;

    result.push(m);
  }

  return result;
}

function getStoreMeasurements(targetUsername = null) {
  const currentUser = typeof getCurrentUser === "function" ? getCurrentUser() : null;
  const lookupUser = targetUsername || (currentUser ? currentUser.username : null);
  const cleanTarget = lookupUser ? String(lookupUser).trim().toLowerCase() : null;

  // Gabungkan seluruh pengukuran dari seluruh anggota tambak yang sama (Pemilik & Teknisi)
  const farmUsers = getFarmUsernames(lookupUser);
  if (farmUsers.length > 1) {
    let combined = [];
    for (const u of farmUsers) {
      const key = getUserStorageKey("measurements", u);
      const raw = localStorage.getItem(key);
      if (raw) {
        try {
          const list = JSON.parse(raw) || [];
          const valid = list.filter(m => m && !isPondDeleted(m.pond_id, m.pond_name, u) && !isMeasurementDeleted(m, u));
          combined.push(...valid);
        } catch (e) {}
      }
    }
    return deduplicateMeasurements(combined, cleanTarget);
  }

  const key = getUserStorageKey("measurements", cleanTarget);
  const raw = localStorage.getItem(key);
  if (raw === null) {
    localStorage.setItem(key, JSON.stringify([]));
    return [];
  }
  let parsed = [];
  try {
    parsed = JSON.parse(raw) || [];
  } catch (e) {
    parsed = [];
  }
  const clean = deduplicateMeasurements(parsed, cleanTarget);
  if (clean.length !== parsed.length) {
    localStorage.setItem(key, JSON.stringify(clean));
    try {
      sessionStorage.setItem(key, JSON.stringify(clean));
    } catch (e) {}
  }
  return clean;
}

function saveStoreMeasurementList(list, targetUsername = null) {
  const clean = deduplicateMeasurements(list, targetUsername);
  const key = getUserStorageKey("measurements", targetUsername);
  localStorage.setItem(key, JSON.stringify(clean));
  try {
    sessionStorage.setItem(key, JSON.stringify(clean));
  } catch (e) {}
}

async function saveStoreMeasurement(measurement, targetUsername = null) {
  let list = getStoreMeasurements(targetUsername);

  if (!measurement.date && measurement.measured_at) {
    measurement.date = String(measurement.measured_at).replace("T", " ").trim().split(" ")[0];
  }
  if (!measurement.time && measurement.measured_at) {
    const parts = String(measurement.measured_at).replace("T", " ").trim().split(" ");
    if (parts[1]) measurement.time = parts[1].slice(0, 5);
  }

  const pId = String(measurement.pond_id !== undefined && measurement.pond_id !== null ? measurement.pond_id : "");
  const pName = String(measurement.pond_name || "").trim().toLowerCase();
  const dStr = measurement.date || "";
  const tStr = measurement.time ? measurement.time.slice(0, 5) : "";
  const session = String(measurement.session_period || (tStr.startsWith("17") ? "SORE" : "PAGI")).toUpperCase();
  const doc = parseInt(measurement.doc_days || measurement.shrimp_age_days) || 1;

  const ph = parseFloat(measurement.ph_val) || 0;
  const temp = parseFloat(measurement.temp_val) || 0;
  const doVal = parseFloat(measurement.do_val) || 0;

  // Bersihkan dari daftar tombstone jika ada sisa penghapusan sebelumnya
  removeDeletedMeasurementTombstone(measurement, targetUsername);

  // Pastikan parameter evaluasi dan SOP terisi lengkap sebelum disimpan
  if (!measurement.action_aeration || !measurement.action_feeding || !measurement.action_treatment || !measurement.early_warning) {
    const evalRes = evaluateWaterQuality(ph, temp, doVal, measurement.season || "PENGHUJAN");
    if (!measurement.status_category) measurement.status_category = evalRes.status_category;
    if (!measurement.ph_status) measurement.ph_status = evalRes.ph_status;
    if (!measurement.temp_status) measurement.temp_status = evalRes.temp_status;
    if (!measurement.do_status) measurement.do_status = evalRes.do_status;
    if (!measurement.early_warning) measurement.early_warning = evalRes.early_warning;
    if (!measurement.action_aeration) measurement.action_aeration = evalRes.action_aeration;
    if (!measurement.action_feeding) measurement.action_feeding = evalRes.action_feeding;
    if (!measurement.action_treatment) measurement.action_treatment = evalRes.action_treatment;
  }

  // Cek duplikasi persis: hanya tolak jika ID sama atau seluruh parameter, waktu, dan kolam identik (klik ganda)
  const existingDup = list.find(existing => {
    if (existing.id && measurement.id && String(existing.id) === String(measurement.id)) return true;
    const existingPId = String(existing.pond_id !== undefined && existing.pond_id !== null ? existing.pond_id : "");
    const existingPName = String(existing.pond_name || "").trim().toLowerCase();
    const existingDate = existing.date || (existing.measured_at ? String(existing.measured_at).split(" ")[0] : "");
    const existingTime = existing.time ? existing.time.slice(0, 5) : "";
    const existingPh = parseFloat(existing.ph_val) || 0;
    const existingTemp = parseFloat(existing.temp_val) || 0;
    const existingDo = parseFloat(existing.do_val) || 0;

    const samePond = (pId && existingPId && pId === existingPId) || (pName && existingPName && pName === existingPName);
    const sameDate = dStr && existingDate && dStr === existingDate;
    const sameTime = tStr && existingTime && tStr === existingTime;
    const sameValues = Math.abs(ph - existingPh) < 0.001 && Math.abs(temp - existingTemp) < 0.001 && Math.abs(doVal - existingDo) < 0.001;

    return samePond && sameDate && sameTime && sameValues;
  });

  if (!existingDup) {
    list.unshift(measurement);
    saveStoreMeasurementList(list, targetUsername);

    // Sinkronkan juga langsung ke penyimpanan lokal seluruh akun anggota tambak (termasuk Pemilik Tambak)
    const farmUsers = getFarmUsernames(targetUsername);
    for (const u of farmUsers) {
      const uClean = String(u).trim().toLowerCase();
      const currentClean = targetUsername ? String(targetUsername).trim().toLowerCase() : (getCurrentUser() ? getCurrentUser().username.trim().toLowerCase() : null);
      if (uClean !== currentClean) {
        let uList = getStoreMeasurements(uClean);
        const existingIdxInU = uList.findIndex(item => (
          (item.id && measurement.id && String(item.id) === String(measurement.id)) ||
          (matchMeasurementToPond(item, { id: measurement.pond_id, name: measurement.pond_name, code: measurement.pond_code }) &&
           (item.date || item.measured_at?.slice(0, 10)) === (measurement.date || measurement.measured_at?.slice(0, 10)) &&
           item.session_period === measurement.session_period)
        ));
        if (existingIdxInU !== -1) {
          uList[existingIdxInU] = { ...uList[existingIdxInU], ...measurement };
          saveStoreMeasurementList(uList, uClean);
        } else {
          uList.unshift({ ...measurement });
          saveStoreMeasurementList(uList, uClean);
        }
      }
    }

    // Sinkronisasi ke database cloud Supabase dengan timeout pengaman 6 detik agar jaringan seluler sempat mengirim data
    try {
      if (typeof syncMeasurementToSupabase === "function") {
        const syncPromise = syncMeasurementToSupabase(measurement, targetUsername);
        const timeoutPromise = new Promise(resolve => setTimeout(() => resolve({ timeout: true }), 6000));
        const syncRes = await Promise.race([syncPromise, timeoutPromise]);
        if (syncRes && syncRes.id) {
          measurement.id = syncRes.id;
          const freshList = getStoreMeasurements(targetUsername);
          const idx = freshList.findIndex(m => m === measurement || String(m.id) === String(syncRes.id) || (m.measured_at && m.measured_at === measurement.measured_at));
          if (idx !== -1) {
            freshList[idx].id = syncRes.id;
            saveStoreMeasurementList(freshList, targetUsername);
          }
          // Perbarui ID Supabase juga di seluruh anggota tambak
          for (const u of farmUsers) {
            const uClean = String(u).trim().toLowerCase();
            if (uClean !== (currentClean || "").toLowerCase()) {
              const uList = getStoreMeasurements(uClean);
              const uIdx = uList.findIndex(m => String(m.id) === String(measurement.id) || (m.measured_at && m.measured_at === measurement.measured_at));
              if (uIdx !== -1) {
                uList[uIdx].id = syncRes.id;
                saveStoreMeasurementList(uList, uClean);
              }
            }
          }
        }
      }
    } catch (err) {
      if (typeof console !== "undefined" && typeof console.warn === "function") {
        console.warn("Sinkronisasi cloud Supabase tertunda/offline:", err);
      }
    }
    return { success: true, id: measurement.id, measurement };
  } else {
    console.log("Pengukuran duplikat persis diabaikan di lokal:", existingDup.id);
    return { success: true, id: existingDup.id, alreadyExists: true, measurement: existingDup };
  }
}

function updateStoreAction(id, targetUsername = null) {
  const list = getStoreMeasurements(targetUsername);
  const item = list.find(m => m.id === id || String(m.id) === String(id));
  if (item) {
    item.action_taken = 1;
    saveStoreMeasurementList(list, targetUsername);
    const farmUsers = getFarmUsernames(targetUsername);
    const currentClean = targetUsername ? String(targetUsername).trim().toLowerCase() : (getCurrentUser() ? getCurrentUser().username.trim().toLowerCase() : null);
    for (const fu of farmUsers) {
      if (fu !== currentClean) {
        let uList = getStoreMeasurements(fu);
        const uIdx = uList.findIndex(m => m.id === id || String(m.id) === String(id));
        if (uIdx !== -1) {
          uList[uIdx].action_taken = 1;
          saveStoreMeasurementList(uList, fu);
        }
      }
    }
  }
}

function getStoreMeasurementById(id, targetUsername = null) {
  const list = getStoreMeasurements(targetUsername);
  const targetId = Number(id);
  return list.find(m => m.id === targetId || String(m.id) === String(id)) || null;
}

async function deleteStoreMeasurement(id, targetUsername = null) {
  let list = getStoreMeasurements(targetUsername);
  const targetId = Number(id);
  const item = list.find(m => m.id === targetId || String(m.id) === String(id));
  if (!item) {
    return { success: false, error: "Data pengukuran tidak ditemukan!" };
  }

  const pondId = item.pond_id;
  list = list.filter(m => m.id !== targetId && String(m.id) !== String(id));
  saveStoreMeasurementList(list, targetUsername);

  // Catat tombstone agar background sync tidak memunculkannya lagi
  recordDeletedMeasurement(item, targetUsername);

  // Sebarkan penghapusan ke seluruh anggota tambak yang sama
  const farmUsers = getFarmUsernames(targetUsername);
  const currentClean = targetUsername ? String(targetUsername).trim().toLowerCase() : (getCurrentUser() ? getCurrentUser().username.trim().toLowerCase() : null);
  for (const fu of farmUsers) {
    if (fu !== currentClean) {
      let uMeas = getStoreMeasurements(fu).filter(m => m.id !== targetId && String(m.id) !== String(id));
      saveStoreMeasurementList(uMeas, fu);
      recordDeletedMeasurement(item, fu);
    }
  }

  // Hapus dari Supabase Cloud (berdasarkan ID dan fallback kunci komposit)
  if (typeof deleteMeasurementFromSupabase === "function") {
    await deleteMeasurementFromSupabase(item, targetUsername);
    for (const fu of farmUsers) {
      if (fu !== currentClean) {
        await deleteMeasurementFromSupabase(item, fu);
      }
    }
  }

  // Sinkronkan DOC kolam dengan data pengukuran terbaru yang tersisa (jika ada)
  if (pondId) {
    const pondMeas = list
      .filter(m => String(m.pond_id) === String(pondId))
      .sort((a, b) => compareMeasurementsByDay(a, b, false));
    if (pondMeas.length > 0) {
      const latestDoc = pondMeas[0].doc_days || pondMeas[0].shrimp_age_days;
      if (latestDoc) {
        updateStorePondDoc(pondId, latestDoc, targetUsername);
      }
    }
  }

  return { success: true };
}

function updateStoreMeasurement(id, updatedData, targetUsername = null) {
  let list = getStoreMeasurements(targetUsername);
  const targetId = Number(id);
  const index = list.findIndex(m => m.id === targetId || String(m.id) === String(id));
  if (index === -1) {
    return { success: false, error: "Data pengukuran tidak ditemukan!" };
  }

  const round3 = n => Math.round(n * 1000) / 1000;
  const doVal = round3(parseFloat(updatedData.do_val));
  const phVal = round3(parseFloat(updatedData.ph_val));
  const tempVal = round3(parseFloat(updatedData.temp_val));
  const docVal = parseInt(updatedData.doc_days) || 1;
  const season = (updatedData.season && String(updatedData.season).toUpperCase() === "KEMARAU") ? "KEMARAU" : "PENGHUJAN";
  const session = updatedData.session_period === "SORE" ? "SORE" : "PAGI";

  if (isNaN(doVal) || isNaN(phVal) || isNaN(tempVal)) {
    return { success: false, error: "Nilai DO, pH, dan Suhu harus berupa angka valid!" };
  }

  const evalResult = evaluateWaterQuality(phVal, tempVal, doVal, season);

  list[index].do_val = doVal;
  list[index].ph_val = phVal;
  list[index].temp_val = tempVal;
  list[index].doc_days = docVal;
  list[index].shrimp_age_days = docVal;
  list[index].season = season;
  list[index].session_period = session;
  if (updatedData.measured_at) {
    list[index].measured_at = updatedData.measured_at;
  }
  if (updatedData.notes !== undefined) {
    list[index].notes = updatedData.notes;
  }
  if (updatedData.action_taken !== undefined) {
    list[index].action_taken = updatedData.action_taken;
  }

  list[index].status_category = evalResult.status_category;
  list[index].ph_status = evalResult.ph_status;
  list[index].temp_status = evalResult.temp_status;
  list[index].do_status = evalResult.do_status;
  list[index].early_warning = evalResult.early_warning;
  list[index].action_aeration = evalResult.action_aeration;
  list[index].action_feeding = evalResult.action_feeding;
  list[index].action_treatment = evalResult.action_treatment;

  saveStoreMeasurementList(list, targetUsername);

  // Sebarkan perubahan ke seluruh anggota tambak yang sama
  const farmUsers = getFarmUsernames(targetUsername);
  const currentClean = targetUsername ? String(targetUsername).trim().toLowerCase() : (getCurrentUser() ? getCurrentUser().username.trim().toLowerCase() : null);
  for (const fu of farmUsers) {
    if (fu !== currentClean) {
      let uList = getStoreMeasurements(fu);
      const uIdx = uList.findIndex(m => m.id === targetId || String(m.id) === String(id));
      if (uIdx !== -1) {
        uList[uIdx] = { ...uList[uIdx], ...list[index] };
        saveStoreMeasurementList(uList, fu);
      }
    }
  }

  // Sinkronkan perubahan ke Supabase Cloud (mode update)
  if (typeof syncMeasurementToSupabase === "function") {
    syncMeasurementToSupabase(list[index], targetUsername, true).catch(() => {});
  }

  // Sinkronkan DOC kolam
  const pondId = list[index].pond_id;
  if (pondId) {
    const pondMeas = list
      .filter(m => String(m.pond_id) === String(pondId))
      .sort((a, b) => compareMeasurementsByDay(a, b, false));
    if (pondMeas.length > 0) {
      const latestDoc = pondMeas[0].doc_days || pondMeas[0].shrimp_age_days;
      if (latestDoc) {
        updateStorePondDoc(pondId, latestDoc, targetUsername);
      }
    }
  }

  return { success: true, measurement: list[index] };
}

// Otentikasi
function getCurrentUser() {
  const u = localStorage.getItem("tg_active_user");
  if (!u) return null;
  try {
    const user = JSON.parse(u);
    if (user && user.name) {
      user.name = cleanUserName(user.name);
    }
    return user;
  } catch {
    return null;
  }
}

function setCurrentUser(user) {
  if (user && user.name) {
    user.name = cleanUserName(user.name);
  }
  localStorage.setItem("tg_active_user", JSON.stringify(user));
}

function logoutUser() {
  if (confirm("Apakah Anda yakin ingin keluar dari sistem TambakGuard?")) {
    localStorage.removeItem("tg_active_user");
    window.location.href = "login.html?logout=1";
  }
}

function requireAuth() {
  const u = getCurrentUser();
  if (!u) {
    window.location.href = "login.html";
  }
  return u;
}

function formatUserRole(role) {
  if (!role) return "Teknisi Lapangan";
  const r = role.toLowerCase();
  if (r.includes("admin")) {
    return "Administrator";
  }
  if (r.includes("pemilik") || r.includes("owner") || r.includes("kepala")) {
    return "Pemilik Tambak";
  }
  return "Teknisi Lapangan";
}

function isAdminUser(user = null) {
  const target = user || getCurrentUser();
  if (!target || !target.role) return false;
  return target.role.toLowerCase().includes("admin") || (target.username && target.username.toLowerCase() === "admin");
}

function requireAdmin() {
  const u = getCurrentUser();
  if (!u) {
    window.location.href = "login.html";
    return null;
  }
  if (!isAdminUser(u)) {
    alert("Akses Terbatas: Halaman ini hanya dapat diakses oleh Administrator.");
    window.location.href = "dashboard.html";
    return null;
  }
  return u;
}

async function adminDeleteAllRegisteredUsers(adminPassword = null) {
  const currentUser = getCurrentUser();
  if (!currentUser || !isAdminUser(currentUser)) {
    return {
      success: false,
      error: "Akses Ditolak: Hanya Administrator yang berwenang menghapus semua akun terdaftar!"
    };
  }

  if (adminPassword !== null && adminPassword !== undefined) {
    const adminAccount = findUserByUsername(currentUser.username);
    if (!adminAccount || String(adminAccount.password).trim() !== String(adminPassword).trim()) {
      return {
        success: false,
        error: "Kata sandi Administrator salah. Penghapusan akun dibatalkan demi keamanan."
      };
    }
  }

  const users = getStoreUsers();
  const defaultKeys = DEFAULT_USERS.map(u => u.username.toLowerCase());

  
  const registeredUsers = users.filter(u => !defaultKeys.includes(u.username.toLowerCase().trim()));
  const removedCount = registeredUsers.length;

  if (removedCount === 0) {
    return {
      success: true,
      count: 0,
      message: "Tidak ada akun pendaftaran baru yang perlu dihapus. Seluruh akun saat ini adalah akun bawaan sistem."
    };
  }

  for (const u of registeredUsers) {
    const cleanKey = u.username.toLowerCase().trim();
    recordDeletedUser(cleanKey);
    localStorage.removeItem(`tg_ponds_${cleanKey}`);
    localStorage.removeItem(`tg_measurements_${cleanKey}`);
    localStorage.removeItem(`tg_tombstones_ponds_${cleanKey}`);
    localStorage.removeItem(`tg_tombstones_meas_${cleanKey}`);
    try {
      sessionStorage.removeItem(`tg_ponds_${cleanKey}`);
      sessionStorage.removeItem(`tg_measurements_${cleanKey}`);
      sessionStorage.removeItem(`tg_tombstones_ponds_${cleanKey}`);
      sessionStorage.removeItem(`tg_tombstones_meas_${cleanKey}`);
    } catch (e) {}

    if (typeof deleteUserFromSupabase === "function") {
      await deleteUserFromSupabase(cleanKey);
    }
  }


  saveStoreUsers(DEFAULT_USERS);
  localStorage.removeItem("tg_last_registered");

  return {
    success: true,
    count: removedCount,
    message: `Berhasil menghapus ${removedCount} akun terdaftar beserta seluruh data petak kolam dan riwayatnya. Akun bawaan sistem tetap aman.`
  };
}
async function adminDeleteSingleUser(username) {
  const currentUser = getCurrentUser();
  if (!currentUser || !isAdminUser(currentUser)) {
    return {
      success: false,
      error: "Akses Ditolak: Hanya Administrator yang berwenang menghapus akun pengguna!"
    };
  }

  const cleanTarget = String(username).toLowerCase().trim();
  const defaultKeys = DEFAULT_USERS.map(u => u.username.toLowerCase());
  if (defaultKeys.includes(cleanTarget)) {
    return {
      success: false,
      error: `Akun bawaan sistem ("${cleanTarget}") terproteksi dan tidak dapat dihapus.`
    };
  }

  const users = getStoreUsers();
  const index = users.findIndex(u => u.username.toLowerCase().trim() === cleanTarget);
  const targetUserObj = index !== -1 ? users[index] : { username: cleanTarget, name: cleanTarget };
  recordDeletedUser(cleanTarget);


  if (index !== -1) {
    users.splice(index, 1);
  }
  saveStoreUsers(users);

 
  localStorage.removeItem(`tg_ponds_${cleanTarget}`);
  localStorage.removeItem(`tg_measurements_${cleanTarget}`);
  localStorage.removeItem(`tg_tombstones_ponds_${cleanTarget}`);
  localStorage.removeItem(`tg_tombstones_meas_${cleanTarget}`);
  try {
    sessionStorage.removeItem(`tg_ponds_${cleanTarget}`);
    sessionStorage.removeItem(`tg_measurements_${cleanTarget}`);
    sessionStorage.removeItem(`tg_tombstones_ponds_${cleanTarget}`);
    sessionStorage.removeItem(`tg_tombstones_meas_${cleanTarget}`);
  } catch (e) {}

  const delRes = typeof deleteUserFromSupabase === "function" ? await deleteUserFromSupabase(cleanTarget) : { success: false };

  return {
    success: true,
    user: targetUserObj,
    cloudDeleted: delRes ? delRes.success : false,
    message: `Akun "${cleanUserName(targetUserObj.name)}" (@${targetUserObj.username}) beserta seluruh datanya berhasil dihapus permanen dari sistem dan database cloud.`
  };
}

initStore();

if (typeof window !== "undefined") {
  window.cleanUserName = cleanUserName;
  window.getFarmUsernames = getFarmUsernames;
  window.matchMeasurementToPond = matchMeasurementToPond;
  window.getStoreMeasurements = getStoreMeasurements;
  window.saveStoreMeasurement = saveStoreMeasurement;
  window.saveStoreMeasurementList = saveStoreMeasurementList;
  window.getStorePonds = getStorePonds;
  window.saveStorePonds = saveStorePonds;
  window.getStorePondById = getStorePondById;
  window.addStorePond = addStorePond;
  window.updateStorePond = updateStorePond;
  window.deleteStorePond = deleteStorePond;
  window.updateStorePondDoc = updateStorePondDoc;
  window.getCurrentUser = getCurrentUser;
  window.setCurrentUser = setCurrentUser;
  window.getStoreUsers = getStoreUsers;
  window.saveStoreUsers = saveStoreUsers;
  window.requireAuth = requireAuth;
  window.logoutUser = logoutUser;
  window.formatUserRole = formatUserRole;
  window.deduplicateMeasurements = deduplicateMeasurements;
  window.isPondDeleted = isPondDeleted;
  window.isMeasurementDeleted = isMeasurementDeleted;
  window.isUserDeleted = isUserDeleted;
}
