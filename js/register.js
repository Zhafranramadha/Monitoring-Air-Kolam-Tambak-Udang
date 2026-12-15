/**
 * TAMBAKGUARD - Register Controller (js/register.js)
 * Menangani pendaftaran akun baru orang tambak dan menyimpannya di LocalStorage melalui JS
 * sebelum dialihkan ke halaman login.
 */

function initRegisterPage() {
  const form = document.getElementById("register-form");
  if (form && !form.dataset.initialized) {
    form.addEventListener("submit", handleRegister);
    form.dataset.initialized = "true";
  }
  initRoleToggle();
}

function initRoleToggle() {
  const roleRadios = document.querySelectorAll('input[name="reg-role"]');
  const groupFarmName = document.getElementById("group-farm-name");
  const groupFarmCode = document.getElementById("group-farm-code");

  function updateFields() {
    const selected = document.querySelector('input[name="reg-role"]:checked')?.value;
    if (selected === "pemilik") {
      if (groupFarmName) groupFarmName.classList.remove("hidden");
      if (groupFarmCode) groupFarmCode.classList.add("hidden");
    } else {
      if (groupFarmName) groupFarmName.classList.add("hidden");
      if (groupFarmCode) groupFarmCode.classList.remove("hidden");
    }
  }

  roleRadios.forEach(r => r.addEventListener("change", updateFields));
  updateFields();
}

async function handleRegister(e) {
  e.preventDefault();

  const nameInput = document.getElementById("reg-name").value.trim();
  const usernameInput = document.getElementById("reg-username").value.trim();
  const roleInput = document.querySelector('input[name="reg-role"]:checked');
  const passwordInput = document.getElementById("reg-password").value.trim();
  const confirmPasswordInput = document.getElementById("reg-confirm-password").value.trim();
  const farmNameInput = document.getElementById("reg-farm-name") ? document.getElementById("reg-farm-name").value.trim() : "";
  const farmCodeInput = document.getElementById("reg-farm-code") ? document.getElementById("reg-farm-code").value.trim().toUpperCase() : "";

  const errorBox = document.getElementById("register-error");
  const successBox = document.getElementById("register-success");
  const btnSubmit = document.getElementById("btn-submit-register");

  errorBox.classList.add("hidden");
  errorBox.textContent = "";
  successBox.classList.add("hidden");
  successBox.textContent = "";

  // Validasi Input
  if (!nameInput) {
    showError("Nama lengkap wajib diisi!");
    return;
  }

  if (usernameInput.length < 3) {
    showError("Username minimal terdiri dari 3 karakter!");
    return;
  }

  if (!roleInput) {
    showError("Silakan pilih peran tambak Anda (Teknisi Lapangan atau Pemilik Tambak)!");
    return;
  }

  const roleVal = roleInput.value;
  let finalFarmName = "";
  let finalFarmCode = "";
  let farmOwnerUser = "";

  // Validasi Berdasarkan Peran (Pendekatan A)
  if (roleVal === "pemilik") {
    if (!farmNameInput) {
      showError("Nama tambak wajib diisi untuk akun Pemilik Tambak!");
      return;
    }
    finalFarmName = farmNameInput;
    finalFarmCode = typeof generateFarmCode === "function" ? generateFarmCode(farmNameInput) : `TBK-${Date.now().toString().slice(-6)}`;
  } else {
    // Role Teknisi: Wajib menyertakan Kode Tambak Pemilik
    if (!farmCodeInput) {
      showError("Kode tambak pemilik wajib diisi untuk akun Teknisi Lapangan!");
      return;
    }

    btnSubmit.disabled = true;
    btnSubmit.textContent = "Memverifikasi kode tambak...";

    let owner = null;
    if (typeof findFarmByCodeAsync === "function") {
      owner = await findFarmByCodeAsync(farmCodeInput);
    } else if (typeof findFarmOwnerByCode === "function") {
      owner = findFarmOwnerByCode(farmCodeInput);
    }

    if (!owner) {
      btnSubmit.disabled = false;
      btnSubmit.textContent = "Daftar Akun & Lanjut ke Login";
      showError(`Kode tambak "${farmCodeInput}" tidak ditemukan! Pastikan pemilik tambak Anda sudah mendaftar dan memberikan kode tambak yang valid.`);
      return;
    }

    finalFarmName = owner.farm_name || "Tambak Terdaftar";
    finalFarmCode = owner.farm_code || farmCodeInput;
    farmOwnerUser = owner.username || "";
  }

  if (passwordInput.length < 4) {
    btnSubmit.disabled = false;
    btnSubmit.textContent = "Daftar Akun & Lanjut ke Login";
    showError("Kata sandi minimal 4 karakter!");
    return;
  }

  if (passwordInput !== confirmPasswordInput) {
    btnSubmit.disabled = false;
    btnSubmit.textContent = "Daftar Akun & Lanjut ke Login";
    showError("Konfirmasi kata sandi tidak cocok! Mohon periksa kembali.");
    return;
  }

  btnSubmit.disabled = true;
  btnSubmit.textContent = "Menyimpan akun...";

  // Simpan akun ke LocalStorage & SessionStorage via store.js
  const result = registerStoreUser({
    name: nameInput,
    username: usernameInput,
    role: roleVal,
    password: passwordInput,
    farm_name: finalFarmName,
    farm_code: finalFarmCode,
    owner_username: farmOwnerUser
  });

  if (!result.success) {
    btnSubmit.disabled = false;
    btnSubmit.textContent = "Daftar Akun & Lanjut ke Login";
    showError(result.error || "Gagal membuat akun.");
    return;
  }

  // Sinkronisasi langsung ke database Supabase
  let cloudNote = "";
  if (typeof syncUserToSupabase === "function") {
    btnSubmit.textContent = "Menyinkronkan ke Cloud Supabase...";
    const syncRes = await syncUserToSupabase({
      name: nameInput,
      username: usernameInput,
      role: roleVal,
      password: passwordInput,
      farm_name: finalFarmName,
      farm_code: finalFarmCode,
      owner_username: farmOwnerUser
    });

    if (!syncRes.success) {
      console.warn("Peringatan sinkronisasi Supabase:", syncRes.error);
      cloudNote = `<br><span style="color:#b45309; font-size:12px; display:inline-block; margin-top:4px;">Catatan: Akun tersimpan di peramban, namun belum masuk ke cloud database (${syncRes.error}).</span>`;
    } else {
      cloudNote = `<br><span style="color:#059669; font-size:12px; display:inline-block; margin-top:4px;">Berhasil tersimpan di Database Cloud Supabase!</span>`;
    }
  }

  // Simpan kredensial pendaftaran terakhir agar login.html dapat langsung mengisi otomatis
  try {
    localStorage.setItem("tg_last_registered", JSON.stringify({
      username: usernameInput,
      password: passwordInput,
      farm_name: finalFarmName,
      farm_code: finalFarmCode,
      role: roleVal
    }));
  } catch (err) {}

  // Hapus sesi lama agar tidak terjadi redirect otomatis ke akun sebelumnya
  localStorage.removeItem("tg_active_user");

  btnSubmit.textContent = result.updated ? "Akun Disinkronkan..." : "Akun Berhasil Dibuat...";

  let message = "";
  if (roleVal === "pemilik") {
    message = `Akun Pemilik Tambak <strong>${usernameInput}</strong> berhasil didaftarkan!<br>
      <div class="farm-code-box">
        <span class="farm-code-label">Kode Tambak Anda:</span>
        <span class="farm-code-val">${finalFarmCode}</span>
        <span class="farm-code-hint">Bagikan kode ini kepada para teknisi Anda agar terhubung ke ${finalFarmName}.</span>
      </div>
      ${cloudNote}<span style="display:block; margin-top:6px;">Mengalihkan ke Halaman Login...</span>`;
  } else {
    message = `Akun Teknisi Lapangan <strong>${usernameInput}</strong> berhasil didaftarkan!<br>
      <span style="display:block; margin:6px 0; color:var(--primary-navy); font-weight:700;">Terhubung ke: ${finalFarmName} (Kode: ${finalFarmCode})</span>
      ${cloudNote}<span style="display:block; margin-top:6px;">Mengalihkan ke Halaman Login...</span>`;
  }

  successBox.innerHTML = `<span>${message}</span>`;
  successBox.classList.remove("hidden");

  // Alihkan ke halaman login membawa username
  const delayMs = (typeof syncRes !== "undefined" && syncRes && !syncRes.success) ? 5000 : 2500;
  setTimeout(() => {
    window.location.href = `login.html?registered=1&user=${encodeURIComponent(usernameInput)}`;
  }, delayMs);
}

function showError(msg) {
  const errorBox = document.getElementById("register-error");
  errorBox.textContent = msg;
  errorBox.classList.remove("hidden");
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initRegisterPage);
} else {
  initRegisterPage();
}

