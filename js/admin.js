
let allUsersCache = [];
let pendingSingleDeleteUser = null;

function initAdminPage() {
  const currentUser = requireAdmin();
  if (!currentUser) return;

  purgeLegacyDangerElements();
  initNavbar("admin");
  loadAdminDashboard();

  window.addEventListener("tg:data-synced", () => {
    loadAdminDashboard();
  });
}

function purgeLegacyDangerElements() {
  const legacyElements = document.querySelectorAll(
    ".admin-danger-card, #modal-confirm-delete-all, [onclick*='openDeleteAllModal'], [onclick*='executeDeleteAllUsers']"
  );
  legacyElements.forEach(el => {
    try { el.remove(); } catch (e) {}
  });
}


function loadAdminDashboard() {
  const allUsers = getStoreUsers();
  // Saring agar akun admin tidak dimunculkan di dashboard daftar akun
  const users = allUsers.filter(u => {
    if (!u) return false;
    const r = u.role ? u.role.toLowerCase() : "";
    const username = (u.username || "").toLowerCase().trim();
    return username !== "admin" && r !== "admin";
  });
  allUsersCache = users;

  renderAdminStats(users);
  renderUsersTable(users);
}


function renderAdminStats(users) {
  const totalCount = users.length;
  const registeredCount = users.length;
  const teknisiCount = users.filter(u => u.role && u.role.toLowerCase() === "teknisi").length;
  const pemilikCount = users.filter(u => u.role && (u.role.toLowerCase().includes("pemilik") || u.role.toLowerCase().includes("owner"))).length;

  const statTotal = document.getElementById("stat-total-users");
  const statRegistered = document.getElementById("stat-registered-users");
  const statTeknisi = document.getElementById("stat-teknisi-users");
  const statPemilik = document.getElementById("stat-pemilik-users");

  if (statTotal) statTotal.textContent = totalCount;
  if (statRegistered) statRegistered.textContent = registeredCount;
  if (statTeknisi) statTeknisi.textContent = teknisiCount;
  if (statPemilik) statPemilik.textContent = pemilikCount;
}


function handleFilterUsers() {
  const searchInput = document.getElementById("admin-search-input")?.value.trim().toLowerCase() || "";
  const roleFilter = document.getElementById("admin-role-filter")?.value || "all";

  let filtered = allUsersCache.filter(u => {
    const r = u.role ? u.role.toLowerCase() : "";
    const username = (u.username || "").toLowerCase().trim();
    if (username === "admin" || r === "admin") return false;

    const matchName = u.name && u.name.toLowerCase().includes(searchInput);
    const matchUsername = u.username && u.username.toLowerCase().includes(searchInput);
    const matchSearch = !searchInput || matchName || matchUsername;

    let matchRole = true;
    if (roleFilter !== "all") {
      if (roleFilter === "pemilik") matchRole = r.includes("pemilik") || r.includes("owner");
      else if (roleFilter === "teknisi") matchRole = !r.includes("pemilik") && !r.includes("owner");
    }

    return matchSearch && matchRole;
  });

  renderUsersTable(filtered);
}


function resetAdminFilter() {
  const searchInput = document.getElementById("admin-search-input");
  const roleFilter = document.getElementById("admin-role-filter");
  if (searchInput) searchInput.value = "";
  if (roleFilter) roleFilter.value = "all";
  handleFilterUsers();
}


function renderUsersTable(users) {
  const tbody = document.getElementById("admin-users-table-body");
  const counterText = document.getElementById("admin-user-count");
  if (!tbody) return;

  const displayUsers = users.filter(u => {
    if (!u) return false;
    const r = u.role ? u.role.toLowerCase() : "";
    const username = (u.username || "").toLowerCase().trim();
    return username !== "admin" && r !== "admin";
  });

  const defaultKeys = DEFAULT_USERS.map(u => u.username.toLowerCase());

  if (counterText) {
    counterText.textContent = `Total ${displayUsers.length} Pengguna Terdaftar`;
  }

  if (displayUsers.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="6" style="text-align: center; padding: 42px 16px; color: var(--text-muted);">
          <div style="max-width: 380px; margin: 0 auto;">
            <svg width="42" height="42" fill="none" stroke="currentColor" stroke-width="1.8" viewBox="0 0 24 24" style="color: #94a3b8; margin-bottom: 12px;"><circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line></svg>
            <h4 style="font-size: 1.05rem; color: var(--primary-navy); margin-bottom: 6px; font-weight: 800;">Tidak Ditemukan Pengguna</h4>
            <p style="font-size: 0.84rem; margin: 0; line-height: 1.5;">Tidak ada akun yang cocok dengan kata kunci pencarian atau filter peran yang dipilih.</p>
            <button type="button" class="btn-reset-filter" onclick="resetAdminFilter()">
              Reset Pencarian
            </button>
          </div>
        </td>
      </tr>
    `;
    return;
  }

  tbody.innerHTML = displayUsers.map((u, idx) => {
    const isDefault = defaultKeys.includes(u.username.toLowerCase().trim());
    const roleText = formatUserRole(u.role);
    const isAdmin = u.role && u.role.toLowerCase() === "admin" || u.username.toLowerCase() === "admin";
    const isOwner = roleText === "Pemilik Tambak";

    
    const initials = (u.name || u.username).substring(0, 2).toUpperCase();

   
    let avatarClass = "";
    if (isAdmin) avatarClass = "avatar-admin";
    else if (isOwner) avatarClass = "avatar-owner";

    // Style Badge Peran
    let roleBadgeClass = "role-teknisi";
    if (isAdmin) roleBadgeClass = "role-admin";
    else if (isOwner) roleBadgeClass = "role-pemilik";

    
    const ponds = getStorePonds(u.username);
    const measurements = getStoreMeasurements(u.username);
    const pondCount = ponds.length;
    const measCount = measurements.length;

   
    let accountStatusBadge = "";
    if (isDefault) {
      accountStatusBadge = `
        <span class="tag-account-type tag-type-default">
          <svg width="12" height="12" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect><path d="M7 11V7a5 5 0 0 1 10 0v4"></path></svg>
          Akun Bawaan
        </span>
      `;
    } else {
      let dateStr = "Pendaftar Baru";
      if (u.created_at) {
        try {
          const d = new Date(u.created_at);
          dateStr = d.toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" });
        } catch (e) {}
      }
      accountStatusBadge = `
        <span class="tag-account-type tag-type-new">
          <svg width="12" height="12" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect><line x1="16" y1="2" x2="16" y2="6"></line><line x1="8" y1="2" x2="8" y2="6"></line><line x1="3" y1="10" x2="21" y2="10"></line></svg>
          ${dateStr}
        </span>
      `;
    }

   
    let actionContent = "";
    if (isDefault) {
      actionContent = `
        <span class="badge-protected" title="Akun sistem bawaan terproteksi dan tidak dapat dihapus">
          <svg width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect><path d="M7 11V7a5 5 0 0 1 10 0v4"></path></svg>
          Terproteksi
        </span>
      `;
    } else {
      actionContent = `
        <button type="button" class="btn-delete-single-user" onclick="openDeleteSingleModal('${encodeURIComponent(u.username)}')">
          <svg width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>
          Hapus Akun
        </button>
      `;
    }

    return `
      <tr>
        <td style="text-align: center; color: #94a3b8; font-weight: 700;">${idx + 1}</td>
        <td>
          <div class="user-identity-cell">
            <div class="user-avatar-circle ${avatarClass}">${initials}</div>
            <div class="user-names-wrap">
              <strong>${escapeHtml(cleanUserName(u.name))}</strong>
              <span class="user-username-tag">@${escapeHtml(u.username)}</span>
            </div>
          </div>
        </td>
        <td>
          <span class="badge-role ${roleBadgeClass}">${roleText}</span>
        </td>
        <td>
          ${accountStatusBadge}
        </td>
        <td>
          <div class="user-data-chips">
            <span class="chip-pond">
              <svg width="12" height="12" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><rect x="3" y="3" width="7" height="7"></rect><rect x="14" y="3" width="7" height="7"></rect><rect x="14" y="14" width="7" height="7"></rect><rect x="3" y="14" width="7" height="7"></rect></svg>
              ${pondCount} Kolam
            </span>
            <span class="chip-measure">
              <svg width="12" height="12" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"></polyline></svg>
              ${measCount} Data Ukur
            </span>
          </div>
        </td>
        <td style="text-align: center;">
          ${actionContent}
        </td>
      </tr>
    `;
  }).join("");
}


function openDeleteSingleModal(encodedUsername) {
  const username = decodeURIComponent(encodedUsername);
  pendingSingleDeleteUser = username;

  const targetUser = findUserByUsername(username);
  const displayName = targetUser ? (cleanUserName(targetUser.name) || targetUser.username) : username;

  const modal = document.getElementById("modal-confirm-delete-single");
  const targetNameEl = document.getElementById("delete-single-target-name");
  const targetUserEl = document.getElementById("delete-single-target-username");
  const targetIdInput = document.getElementById("delete-single-target-id");

  if (targetNameEl) targetNameEl.textContent = displayName;
  if (targetUserEl) targetUserEl.textContent = `@${username}`;
  if (targetIdInput) targetIdInput.value = username;

  if (modal) modal.classList.remove("hidden");
}

function closeDeleteSingleModal() {
  const modal = document.getElementById("modal-confirm-delete-single");
  if (modal) modal.classList.add("hidden");
  pendingSingleDeleteUser = null;
}

async function executeDeleteSingleUser() {
  const username = pendingSingleDeleteUser || document.getElementById("delete-single-target-id")?.value;
  if (!username) {
    closeDeleteSingleModal();
    return;
  }

  const btn = document.getElementById("btn-execute-delete-single");
  const originalHtml = btn ? btn.innerHTML : "Ya, Hapus Akun Ini";
  if (btn) {
    btn.disabled = true;
    btn.textContent = "Menghapus akun...";
  }

  try {
    const result = await adminDeleteSingleUser(username);

    closeDeleteSingleModal();

    if (result.success) {
      showGlobalAlert(result.message, "success");
      loadAdminDashboard();
      if (typeof syncAllWithSupabase === "function") {
        syncAllWithSupabase().then(() => {
          loadAdminDashboard();
        }).catch(() => {});
      }
    } else {
      showGlobalAlert(result.error || "Gagal menghapus akun pengguna.", "error");
    }
  } catch (err) {
    closeDeleteSingleModal();
    showGlobalAlert("Terjadi kendala saat menghapus akun: " + (err.message || String(err)), "error");
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = originalHtml;
    }
  }
}


function handleBackdropClick(event, modalId) {
  if (event.target && event.target.id === modalId) {
    if (modalId === "modal-confirm-delete-single") closeDeleteSingleModal();
  }
}


function showGlobalAlert(message, type = "success") {
  const alertEl = document.getElementById("admin-global-alert");
  if (!alertEl) return;

  alertEl.textContent = message;
  alertEl.className = `admin-alert-banner ${type === "error" ? "admin-alert-error" : "admin-alert-success"}`;
  alertEl.classList.remove("hidden");

  window.scrollTo({ top: 0, behavior: "smooth" });

  setTimeout(() => {
    alertEl.classList.add("hidden");
  }, 4500);
}


async function triggerManualSupabaseSync() {
  const btn = document.getElementById("btn-sync-supabase");
  if (btn) {
    btn.disabled = true;
    btn.innerHTML = "<span>Menyinkronkan...</span>";
  }

  try {
    if (typeof syncAllWithSupabase === "function") {
      await syncAllWithSupabase();
    }
    const localUsers = getStoreUsers();
    let sentCount = 0;
    for (const u of localUsers) {
      if (typeof isUserDeleted === "function" && isUserDeleted(u.username)) continue;
      if (typeof syncUserToSupabase === "function") {
        const res = await syncUserToSupabase(u);
        if (res && res.success) sentCount++;
      }
    }
    showGlobalAlert(`Sinkronisasi selesai! ${sentCount} akun aktif disinkronkan ke Supabase.`, "success");
  } catch (err) {
    showGlobalAlert("Gagal sinkronisasi: " + (err.message || String(err)), "error");
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = `<svg width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24"><path d="M21.5 2v6h-6M21.34 15.57a10 10 0 1 1-.57-8.38l5.67-5.67"/></svg><span>Sinkronkan ke Supabase</span>`;
    }
    loadAdminDashboard();
  }
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initAdminPage);
} else {
  initAdminPage();
}

