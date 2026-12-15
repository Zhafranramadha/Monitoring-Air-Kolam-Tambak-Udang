
function getUserRoleIcon(role) {
  return "";
}


function updateUserPassword(username, oldPassword, newPassword, newName = null) {
  if (!username) {
    return { success: false, error: "Identitas pengguna tidak ditemukan." };
  }

  const users = getStoreUsers();
  const cleanUser = username.trim().toLowerCase();
  const userIndex = users.findIndex(u => u.username.trim().toLowerCase() === cleanUser);

  if (userIndex === -1) {
    return { success: false, error: "Akun pengguna tidak ditemukan di sistem." };
  }

  const currentUserData = users[userIndex];

  if (String(currentUserData.password).trim() !== String(oldPassword).trim()) {
    return { success: false, error: "Kata sandi saat ini tidak cocok. Silakan coba lagi." };
  }


  const cleanNewPass = String(newPassword).trim();
  if (!cleanNewPass) {
    return { success: false, error: "Kata sandi baru tidak boleh kosong." };
  }
  if (cleanNewPass.length < 5) {
    return { success: false, error: "Kata sandi baru minimal 5 karakter." };
  }
  if (cleanNewPass === String(oldPassword).trim()) {
    return { success: false, error: "Kata sandi baru tidak boleh sama dengan kata sandi saat ini." };
  }
  users[userIndex].password = cleanNewPass;
  if (newName && newName.trim()) {
    users[userIndex].name = cleanUserName(newName.trim());
  }
  saveStoreUsers(users);

  const activeUser = getCurrentUser();
  if (activeUser && activeUser.username.trim().toLowerCase() === cleanUser) {
    activeUser.password = cleanNewPass;
    if (newName && newName.trim()) {
      activeUser.name = cleanUserName(newName.trim());
    }
    setCurrentUser(activeUser);
  }
  try {
    const lastRegRaw = localStorage.getItem("tg_last_registered");
    if (lastRegRaw) {
      const lastReg = JSON.parse(lastRegRaw);
      if (lastReg && lastReg.username && lastReg.username.trim().toLowerCase() === cleanUser) {
        lastReg.password = cleanNewPass;
        if (newName && newName.trim()) lastReg.name = cleanUserName(newName.trim());
        localStorage.setItem("tg_last_registered", JSON.stringify(lastReg));
      }
    }
  } catch (e) {}

  syncUserPasswordToSupabase(cleanUser, cleanNewPass, newName);

  return {
    success: true,
    user: users[userIndex],
    message: "Kata sandi berhasil diperbarui dan langsung tersimpan!"
  };
}

function updateUserProfileName(username, newName) {
  if (!username) {
    return { success: false, error: "Identitas pengguna tidak ditemukan." };
  }
  if (!newName || !newName.trim()) {
    return { success: false, error: "Nama profil tidak boleh kosong." };
  }

  const users = getStoreUsers();
  const cleanUser = username.trim().toLowerCase();
  const userIndex = users.findIndex(u => u.username.trim().toLowerCase() === cleanUser);

  if (userIndex === -1) {
    return { success: false, error: "Akun pengguna tidak ditemukan di sistem." };
  }

  const clean = cleanUserName(newName.trim());
  users[userIndex].name = clean;
  saveStoreUsers(users);

  const activeUser = getCurrentUser();
  if (activeUser && activeUser.username.trim().toLowerCase() === cleanUser) {
    activeUser.name = clean;
    setCurrentUser(activeUser);
  }

  return {
    success: true,
    user: users[userIndex],
    message: "Nama profil berhasil diperbarui!"
  };
}

function getUserProfileModalHTML() {
  return `
  <div id="modal-user-profile" class="modal-backdrop hidden" onclick="handleUserProfileBackdropClick(event)">
    <div class="modal-card modal-card-profile" style="max-width: 440px;">
      <div class="modal-header">
        <h3 style="margin: 0; font-size: 1.12rem; font-weight: 800;">Profil Pengguna</h3>
        <button type="button" class="modal-close-btn" onclick="closeUserProfileModal()"><svg width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" viewBox="0 0 24 24"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg></button>
      </div>

      <form id="form-user-profile" onsubmit="handleSaveUserProfile(event)" style="display: flex; flex-direction: column; margin: 0;">
        <div class="modal-body" style="display: flex; flex-direction: column; gap: 14px;">
          
          <!-- Kartu Identitas Akun Ringkas & Simpel -->
          <div class="profile-hero-card">
            <div class="profile-avatar-circle">
              <svg width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path><circle cx="12" cy="7" r="4"></circle></svg>
            </div>
            <div class="profile-hero-details">
              <h4 id="modal-profile-name" class="profile-hero-name">-</h4>
              <div class="profile-hero-badges">
                <span id="modal-profile-username" class="profile-hero-username">@-</span>
                <span id="modal-profile-role" class="badge-role">Operator</span>
              </div>
            </div>
          </div>

          <!-- Alert message box inside modal -->
          <div id="profile-alert-msg" class="profile-alert hidden"></div>

          <!-- Edit Nama Lengkap -->
          <div class="form-group" style="margin-bottom: 0;">
            <label for="profile-input-name" style="display: block; font-size: 0.8rem; font-weight: 700; color: #475569; margin-bottom: 6px;">
              Nama Lengkap
            </label>
            <input type="text" id="profile-input-name" class="form-input" placeholder="Masukkan nama Anda" required style="width: 100%; padding: 10px 12px; border: 1px solid #cbd5e1; border-radius: 8px; font-size: 0.88rem; box-sizing: border-box;">
          </div>

          <!-- Accordion Ganti Kata Sandi (Opsional) -->
          <details class="profile-pwd-accordion" id="profile-pwd-details">
            <summary class="profile-pwd-summary">
              <span>Ganti Kata Sandi (Opsional)</span>
              <svg class="pwd-chevron" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><polyline points="6 9 12 15 18 9"></polyline></svg>
            </summary>
            <div class="profile-pwd-body">
              <!-- Kata Sandi Lama -->
              <div class="form-group" style="margin-bottom: 0;">
                <label for="profile-old-password" style="display: block; font-size: 0.78rem; font-weight: 700; color: #475569; margin-bottom: 5px;">
                  Kata Sandi Saat Ini
                </label>
                <div class="password-input-wrap" style="position: relative;">
                  <input type="password" id="profile-old-password" class="form-input" placeholder="Masukkan kata sandi saat ini" autocomplete="current-password" style="width: 100%; padding: 9px 38px 9px 12px; border: 1px solid #cbd5e1; border-radius: 8px; font-size: 0.88rem; box-sizing: border-box;">
                  <button type="button" class="btn-toggle-pwd" onclick="togglePasswordVisibility('profile-old-password', this)" title="Lihat/Sembunyikan Kata Sandi" style="position: absolute; right: 8px; top: 50%; transform: translateY(-50%); background: none; border: none; cursor: pointer; color: #64748b; padding: 4px; display: flex; align-items: center;">
                    <svg width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg>
                  </button>
                </div>
              </div>

              <!-- Kata Sandi Baru -->
              <div class="form-group" style="margin-bottom: 0;">
                <label for="profile-new-password" style="display: block; font-size: 0.78rem; font-weight: 700; color: #475569; margin-bottom: 5px;">
                  Kata Sandi Baru
                </label>
                <div class="password-input-wrap" style="position: relative;">
                  <input type="password" id="profile-new-password" class="form-input" placeholder="Minimal 5 karakter" autocomplete="new-password" style="width: 100%; padding: 9px 38px 9px 12px; border: 1px solid #cbd5e1; border-radius: 8px; font-size: 0.88rem; box-sizing: border-box;">
                  <button type="button" class="btn-toggle-pwd" onclick="togglePasswordVisibility('profile-new-password', this)" title="Lihat/Sembunyikan Kata Sandi" style="position: absolute; right: 8px; top: 50%; transform: translateY(-50%); background: none; border: none; cursor: pointer; color: #64748b; padding: 4px; display: flex; align-items: center;">
                    <svg width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg>
                  </button>
                </div>
              </div>

              <!-- Konfirmasi Kata Sandi Baru -->
              <div class="form-group" style="margin-bottom: 0;">
                <label for="profile-confirm-password" style="display: block; font-size: 0.78rem; font-weight: 700; color: #475569; margin-bottom: 5px;">
                  Ulangi Kata Sandi Baru
                </label>
                <div class="password-input-wrap" style="position: relative;">
                  <input type="password" id="profile-confirm-password" class="form-input" placeholder="Ketik ulang kata sandi baru" autocomplete="new-password" style="width: 100%; padding: 9px 38px 9px 12px; border: 1px solid #cbd5e1; border-radius: 8px; font-size: 0.88rem; box-sizing: border-box;">
                  <button type="button" class="btn-toggle-pwd" onclick="togglePasswordVisibility('profile-confirm-password', this)" title="Lihat/Sembunyikan Kata Sandi" style="position: absolute; right: 8px; top: 50%; transform: translateY(-50%); background: none; border: none; cursor: pointer; color: #64748b; padding: 4px; display: flex; align-items: center;">
                    <svg width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg>
                  </button>
                </div>
              </div>
            </div>
          </details>

        </div>

        <div class="modal-footer">
          <button type="button" class="btn-secondary" onclick="closeUserProfileModal()">Batal</button>
          <button type="submit" id="btn-save-profile" class="btn-action-primary btn-action-blue">Simpan Perubahan</button>
        </div>
      </form>
    </div>
  </div>`;
}


function ensureUserProfileModal() {
  if (!document.getElementById("modal-user-profile")) {
    document.body.insertAdjacentHTML("beforeend", getUserProfileModalHTML());
  }
}


function openUserProfileModal() {
  ensureUserProfileModal();
  const user = getCurrentUser();
  if (!user) return;

  const storedUser = findUserByUsername(user.username) || user;

  const modal = document.getElementById("modal-user-profile");
  const nameEl = document.getElementById("modal-profile-name");
  const userEl = document.getElementById("modal-profile-username");
  const roleEl = document.getElementById("modal-profile-role");
  const inputName = document.getElementById("profile-input-name");
  const oldPass = document.getElementById("profile-old-password");
  const newPass = document.getElementById("profile-new-password");
  const confPass = document.getElementById("profile-confirm-password");
  const alertBox = document.getElementById("profile-alert-msg");
  const btnSubmit = document.getElementById("btn-save-profile");

  if (nameEl) nameEl.textContent = cleanUserName(storedUser.name);
  if (userEl) userEl.textContent = `@${storedUser.username}`;
  if (roleEl) {
    const isOwner = formatUserRole(storedUser.role) === "Pemilik Tambak";
    roleEl.textContent = formatUserRole(storedUser.role);
    roleEl.className = `badge-role ${isOwner ? 'role-pemilik' : 'role-teknisi'}`;
  }
  if (inputName) inputName.value = cleanUserName(storedUser.name);
  if (oldPass) {
    oldPass.value = "";
    oldPass.type = "password";
  }
  if (newPass) {
    newPass.value = "";
    newPass.type = "password";
  }
  if (confPass) {
    confPass.value = "";
    confPass.type = "password";
  }
  if (alertBox) {
    alertBox.className = "profile-alert hidden";
    alertBox.textContent = "";
  }
  const pwdDetails = document.getElementById("profile-pwd-details");
  if (pwdDetails) pwdDetails.open = false;
  if (btnSubmit) {
    btnSubmit.disabled = false;
    btnSubmit.textContent = "Simpan Perubahan";
  }

  document.querySelectorAll(".btn-toggle-pwd").forEach(btn => {
    btn.innerHTML = `<svg width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg>`;
    btn.title = "Lihat kata sandi";
  });

  if (modal) {
    modal.classList.remove("hidden");
    setTimeout(() => {
      inputName?.focus();
    }, 100);
  }
}


function closeUserProfileModal() {
  const modal = document.getElementById("modal-user-profile");
  if (modal) {
    modal.classList.add("hidden");
  }
}


function handleUserProfileBackdropClick(e) {
  if (e.target && e.target.id === "modal-user-profile") {
    closeUserProfileModal();
  }
}


function togglePasswordVisibility(inputId, btn) {
  const input = document.getElementById(inputId);
  if (!input) return;
  const isPass = input.type === "password";
  input.type = isPass ? "text" : "password";

  if (isPass) {
    btn.innerHTML = `<svg width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"></path><line x1="1" y1="1" x2="23" y2="23"></line></svg>`;
    btn.title = "Sembunyikan kata sandi";
  } else {
    btn.innerHTML = `<svg width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg>`;
    btn.title = "Lihat kata sandi";
  }
}


function handleSaveUserProfile(e) {
  e.preventDefault();
  const user = getCurrentUser();
  if (!user) {
    alert("Sesi telah berakhir. Silakan login kembali.");
    window.location.href = "login.html";
    return;
  }

  const inputName = document.getElementById("profile-input-name")?.value.trim() || "";
  const oldPass = document.getElementById("profile-old-password")?.value.trim() || "";
  const newPass = document.getElementById("profile-new-password")?.value.trim() || "";
  const confPass = document.getElementById("profile-confirm-password")?.value.trim() || "";
  const alertBox = document.getElementById("profile-alert-msg");
  const btnSubmit = document.getElementById("btn-save-profile");

  function showAlert(text, type = "error") {
    if (!alertBox) return;
    alertBox.textContent = text;
    alertBox.className = `profile-alert alert-${type}`;
  }

  if (!inputName) {
    showAlert("Nama profil tidak boleh kosong.", "error");
    return;
  }

  const isChangingPassword = oldPass !== "" || newPass !== "" || confPass !== "";

  if (isChangingPassword) {
    const pwdDetails = document.getElementById("profile-pwd-details");
    if (pwdDetails) pwdDetails.open = true;
    if (!oldPass) {
      showAlert("Kata sandi saat ini wajib diisi untuk verifikasi keamanan.", "error");
      document.getElementById("profile-old-password")?.focus();
      return;
    }
    if (!newPass) {
      showAlert("Kata sandi baru tidak boleh kosong.", "error");
      document.getElementById("profile-new-password")?.focus();
      return;
    }
    if (newPass.length < 5) {
      showAlert("Kata sandi baru minimal 5 karakter.", "error");
      document.getElementById("profile-new-password")?.focus();
      return;
    }
    if (newPass !== confPass) {
      showAlert("Konfirmasi kata sandi baru tidak cocok. Periksa kembali pengetikan Anda.", "error");
      document.getElementById("profile-confirm-password")?.focus();
      return;
    }
    if (newPass === oldPass) {
      showAlert("Kata sandi baru tidak boleh sama dengan kata sandi saat ini.", "error");
      document.getElementById("profile-new-password")?.focus();
      return;
    }


    const res = updateUserPassword(user.username, oldPass, newPass, inputName);
    if (!res.success) {
      showAlert(res.error || "Gagal mengubah kata sandi.", "error");
      return;
    }

    showAlert(res.message || "Kata sandi berhasil diperbarui dan langsung tersimpan!", "success");


    document.getElementById("profile-old-password").value = "";
    document.getElementById("profile-new-password").value = "";
    document.getElementById("profile-confirm-password").value = "";


    const modalName = document.getElementById("modal-profile-name");
    if (modalName) modalName.textContent = cleanUserName(inputName);

    const displayName = cleanUserName(inputName);
    const navName = document.getElementById("user-name");
    if (navName) navName.textContent = displayName;
    const dashName = document.getElementById("dashboard-user-name");
    if (dashName) dashName.textContent = displayName;
    const riwayatName = document.getElementById("riwayat-user-name");
    if (riwayatName) riwayatName.textContent = displayName;
    const activeOpName = document.getElementById("active-operator-name");
    if (activeOpName) activeOpName.textContent = displayName;

    if (btnSubmit) {
      btnSubmit.textContent = "Tersimpan!";
      setTimeout(() => {
        btnSubmit.textContent = "Simpan Perubahan";
        closeUserProfileModal();
      }, 1200);
    }
  } else {

    const res = updateUserProfileName(user.username, inputName);
    if (!res.success) {
      showAlert(res.error || "Gagal memperbarui profil.", "error");
      return;
    }

    showAlert(res.message || "Nama profil berhasil diperbarui!", "success");

    const modalName = document.getElementById("modal-profile-name");
    if (modalName) modalName.textContent = cleanUserName(inputName);

    const displayName = cleanUserName(inputName);
    const navName = document.getElementById("user-name");
    if (navName) navName.textContent = displayName;
    const dashName = document.getElementById("dashboard-user-name");
    if (dashName) dashName.textContent = displayName;
    const riwayatName = document.getElementById("riwayat-user-name");
    if (riwayatName) riwayatName.textContent = displayName;
    const activeOpName = document.getElementById("active-operator-name");
    if (activeOpName) activeOpName.textContent = displayName;

    if (btnSubmit) {
      btnSubmit.textContent = "Tersimpan!";
      setTimeout(() => {
        btnSubmit.textContent = "Simpan Perubahan";
        closeUserProfileModal();
      }, 1000);
    }
  }
}

function initNavbar(activePage) {
  const user = getCurrentUser();
  if (!user) return;

  const roleText = formatUserRole(user.role);
  const isOwner = roleText === "Pemilik Tambak";
  const isAdmin = roleText === "Administrator";
  const displayName = cleanUserName(user.name);


  const nameEl = document.getElementById("user-name");
  const roleEl = document.getElementById("user-role-badge");
  const avatarEl = document.getElementById("nav-user-avatar");
  const logoutBtn = document.getElementById("btn-logout");

  if (nameEl) nameEl.textContent = displayName;
  if (roleEl) {
    roleEl.textContent = roleText;
    let badgeClass = 'role-teknisi';
    if (isAdmin) badgeClass = 'role-admin';
    else if (isOwner) badgeClass = 'role-pemilik';
    roleEl.className = `badge-role ${badgeClass}`;
  }
  if (avatarEl) avatarEl.remove();


  const activeOpName = document.getElementById("active-operator-name");
  const activeOpRole = document.getElementById("active-operator-role");
  const activeOpAvatar = document.getElementById("active-operator-avatar");

  if (activeOpName) activeOpName.textContent = displayName;
  if (activeOpRole) {
    activeOpRole.textContent = roleText;
    let tagClass = 'tag-teknisi';
    if (isAdmin) tagClass = 'tag-admin';
    else if (isOwner) tagClass = 'tag-pemilik';
    activeOpRole.className = `operator-role-tag ${tagClass}`;
  }
  if (activeOpAvatar) activeOpAvatar.remove();

  if (logoutBtn) {
    logoutBtn.addEventListener("click", logoutUser);
  }


  const navLinks = document.querySelector(".nav-links");
  if (navLinks && isAdmin) {
    if (activePage === 'admin') {
      navLinks.innerHTML = `
        <a href="admin.html" class="nav-btn active" data-page="admin" id="nav-link-admin">
          <svg width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path d="M12 2a5 5 0 0 1 5 5v3a5 5 0 0 1-10 0V7a5 5 0 0 1 5-5z"></path><path d="M3 21v-2a7 7 0 0 1 14 0v2"></path><circle cx="19" cy="11" r="2"></circle><path d="M19 13v2"></path></svg>
          Dashboard Pemantauan Admin
        </a>
      `;
    }
  }

  ensureUserProfileModal();

  const userProfileWrap = document.querySelector(".user-profile");
  let profileBtn = document.getElementById("btn-user-profile");
  if (userProfileWrap && !profileBtn && logoutBtn) {
    profileBtn = document.createElement("button");
    profileBtn.type = "button";
    profileBtn.id = "btn-user-profile";
    profileBtn.className = "btn-profile-trigger";
    profileBtn.title = "Profil Pengguna & Ganti Kata Sandi";
    profileBtn.innerHTML = `<svg width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path><circle cx="12" cy="7" r="4"></circle></svg><span>Profil</span>`;
    userProfileWrap.insertBefore(profileBtn, logoutBtn);
  }

  if (profileBtn) {
    profileBtn.removeEventListener("click", openUserProfileModal);
    profileBtn.addEventListener("click", openUserProfileModal);
  }

  const userMetaEl = document.querySelector(".user-meta");
  if (userMetaEl) {
    userMetaEl.style.cursor = "pointer";
    userMetaEl.title = "Klik untuk membuka Profil & Ganti Kata Sandi";
    userMetaEl.removeEventListener("click", openUserProfileModal);
    userMetaEl.addEventListener("click", openUserProfileModal);
  }


  document.querySelectorAll(".nav-btn").forEach(btn => {
    if (btn.getAttribute("data-page") === activePage) {
      btn.classList.add("active");
    } else {
      btn.classList.remove("active");
    }
  });
}

if (typeof window !== "undefined") {
  window.getUserRoleIcon = getUserRoleIcon;
  window.updateUserPassword = updateUserPassword;
  window.updateUserProfileName = updateUserProfileName;
  window.getUserProfileModalHTML = getUserProfileModalHTML;
  window.ensureUserProfileModal = ensureUserProfileModal;
  window.openUserProfileModal = openUserProfileModal;
  window.closeUserProfileModal = closeUserProfileModal;
  window.handleUserProfileBackdropClick = handleUserProfileBackdropClick;
  window.togglePasswordVisibility = togglePasswordVisibility;
  window.handleSaveUserProfile = handleSaveUserProfile;
  window.initNavbar = initNavbar;
}
