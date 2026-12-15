

function purgeObsoleteResetElements() {
  try {
    document.querySelectorAll(".reset-account-wrap, .btn-reset-accounts, .role-selector-box, .btn-quick-role, [onclick*='quickLogin'], [onclick*='handleResetAccounts'], [onclick*='resetAllAccounts']").forEach(el => el.remove());
    document.querySelectorAll("button, a, span, p, div").forEach(el => {
      if (el.children.length === 0 && el.textContent && (
        el.textContent.includes("Hapus Semua Akun Pendaftaran") ||
        el.textContent.includes("Reset ke Akun Bawaan")
      )) {
        const wrap = el.closest(".reset-account-wrap") || el;
        wrap.remove();
      }
    });
  } catch (e) {}
}

function initLoginPage() {
  purgeObsoleteResetElements();
  const urlParams = new URLSearchParams(window.location.search);
  const isRegistered = urlParams.get("registered") === "1";
  const regUser = urlParams.get("user");
  const isSwitch = urlParams.get("switch") === "1";
  const isLogout = urlParams.get("logout") === "1";

  // Jika baru mendaftar atau sengaja membuka halaman login untuk ganti akun,
  // hapus sesi lama agar tidak terjadi redirect otomatis ke akun sebelumnya
  if (isRegistered || isSwitch || isLogout) {
    localStorage.removeItem("tg_active_user");
  } else {
    // Hanya auto-redirect jika pengguna sudah aktif dan tidak sedang mencoba login akun lain
    const activeUser = getCurrentUser();
    if (activeUser) {
      const isAdmin = activeUser.role && activeUser.role.toLowerCase() === "admin" || activeUser.username.toLowerCase() === "admin";
      window.location.href = isAdmin ? "admin.html" : "dashboard.html";
      return;
    }
  }

  // Cek kredensial pendaftaran terakhir jika datang dari halaman register
  const userInput = document.getElementById("login-username");
  const passInput = document.getElementById("login-password");
  const successBox = document.getElementById("login-success");

  let lastReg = null;
  try {
    lastReg = JSON.parse(localStorage.getItem("tg_last_registered") || "null");
  } catch (e) {}

  const targetUsername = regUser || (lastReg ? lastReg.username : "");

  if (targetUsername) {
    if (userInput) userInput.value = targetUsername;

    // Jika username cocok dengan akun yang baru didaftarkan, isi juga kata sandinya
    if (lastReg && passInput && lastReg.username.toLowerCase() === targetUsername.toLowerCase()) {
      passInput.value = lastReg.password;
    }

    if (successBox && isRegistered) {
      const farmInfo = (lastReg && lastReg.farm_name)
        ? ` untuk <strong>${lastReg.farm_name}</strong> (Kode: ${lastReg.farm_code || '-'})`
        : "";
      successBox.innerHTML = `<strong>Akun "${targetUsername}" siap digunakan!</strong> Terdaftar${farmInfo}. Silakan klik tombol <em>"Masuk ke Sistem Tambak"</em> di bawah untuk langsung masuk.`;
      successBox.classList.remove("hidden");
    }

    // Fokus ke tombol masuk jika password sudah terisi, atau ke field password jika belum
    if (passInput && passInput.value) {
      document.getElementById("btn-submit-login")?.focus();
    } else if (passInput) {
      passInput.focus();
    }
  }

  const form = document.getElementById("login-form");
  if (form && !form.dataset.initialized) {
    form.addEventListener("submit", handleLogin);
    form.dataset.initialized = "true";
  }
}

window.addEventListener("pageshow", purgeObsoleteResetElements);
window.addEventListener("load", purgeObsoleteResetElements);

async function handleLogin(e) {
  e.preventDefault();
  const usernameInput = document.getElementById("login-username").value.trim();
  const passwordInput = document.getElementById("login-password").value.trim();
  const errorBox = document.getElementById("login-error");
  const successBox = document.getElementById("login-success");
  const btnSubmit = document.getElementById("btn-submit-login");

  errorBox.classList.add("hidden");
  errorBox.textContent = "";
  if (successBox) {
    successBox.classList.add("hidden");
    successBox.innerHTML = "";
  }

  if (!usernameInput) {
    errorBox.textContent = "Silakan masukkan username Anda.";
    errorBox.classList.remove("hidden");
    return;
  }

  if (!passwordInput) {
    errorBox.textContent = "Silakan masukkan kata sandi Anda.";
    errorBox.classList.remove("hidden");
    return;
  }

  btnSubmit.disabled = true;
  btnSubmit.textContent = "Memverifikasi...";

  // 1. Cek lokal terlebih dahulu
  let match = authenticateUser(usernameInput, passwordInput);

  // 2. Jika tidak ditemukan di lokal, cek langsung ke database Supabase
  if (!match && window.sb) {
    try {
      const cleanUser = usernameInput.toLowerCase();
      // Jangan pulihkan jika akun sudah dihapus oleh Administrator
      if (typeof isUserDeleted === "function" && isUserDeleted(cleanUser)) {
        errorBox.textContent = "Akun ini telah dihapus oleh Administrator.";
        errorBox.classList.remove("hidden");
        btnSubmit.disabled = false;
        btnSubmit.textContent = "Masuk ke Sistem";
        return;
      }

      let resUser = await window.sb
        .from("pengguna")
        .select("*")
        .ilike("username", cleanUser)
        .maybeSingle();

      if (resUser && resUser.error && (String(resUser.error.message).includes("does not exist") || resUser.error.code === "42P01" || resUser.error.code === "PGRST200")) {
        resUser = await window.sb
          .from("profiles")
          .select("*")
          .ilike("username", cleanUser)
          .maybeSingle();
      }

      const data = resUser ? resUser.data : null;

      if (data && String(data.password).trim() === passwordInput) {
        registerStoreUser({
          username: data.username,
          password: data.password,
          name: data.name,
          role: data.role || "teknisi",
          farm_name: data.farm_name || "",
          farm_code: data.farm_code || "",
          owner_username: data.owner_username || ""
        });
        match = data;
      }
    } catch (err) {
      console.warn("Supabase auth lookup error:", err);
    }
  }

  if (match) {
    // Simpan akun aktif
    setCurrentUser(match);
    localStorage.removeItem("tg_last_registered");

    btnSubmit.textContent = "Berhasil Masuk...";

    const isAdmin = match.role && match.role.toLowerCase() === "admin" || match.username.toLowerCase() === "admin";
    if (successBox) {
      successBox.classList.add("hidden");
      successBox.innerHTML = "";
    }

    // Sinkronkan seluruh data pengguna, kolam, dan pengukuran dari Supabase sebelum berpindah halaman
    if (typeof syncAllWithSupabase === "function") {
      try {
        await Promise.race([
          syncAllWithSupabase(true).catch(() => {}),
          new Promise(resolve => setTimeout(resolve, 4500))
        ]);
      } catch (eSync) {}
    }

    // Alihkan langsung ke halaman yang sesuai
    window.location.href = isAdmin ? "admin.html" : "dashboard.html";

  } else {
    btnSubmit.disabled = false;
    btnSubmit.textContent = "Masuk ke Sistem Tambak";

    // Berikan pesan kesalahan yang informatif
    const userExists = findUserByUsername(usernameInput);
    if (userExists) {
      errorBox.textContent = `Kata sandi salah untuk username "${usernameInput}". Silakan periksa kembali kata sandi Anda.`;
    } else {
      errorBox.innerHTML = `Username "<strong>${usernameInput}</strong>" belum terdaftar! Silakan <a href="register.html" style="color:#0284c7; font-weight:700; text-decoration:underline;">Daftar Akun Baru</a> terlebih dahulu.`;
    }
    errorBox.classList.remove("hidden");
  }
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initLoginPage);
} else {
  initLoginPage();
}

