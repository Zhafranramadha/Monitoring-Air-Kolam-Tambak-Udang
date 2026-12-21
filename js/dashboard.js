/**
 * TAMBAKGUARD - Dashboard Controller (js/dashboard.js)
 * Menampilkan ringkasan status 3 pilar, banner peringatan darurat, dan kartu petak tambak
 */

let isPondFormSubmitting = false;
let currentModalSortOrder = "asc"; // "asc" (Hari 1 -> Terakhir) | "desc" (Hari Terakhir -> 1)

function initDashboard() {
  const user = requireAuth();
  if (user && isAdminUser(user)) {
    window.location.href = "admin.html";
    return;
  }
  initNavbar("dashboard");
  loadDashboardView();

  // Muat ulang tampilan secara halus saat data terbaru dari cloud selesai disinkronkan
  window.addEventListener("tg:data-synced", () => {
    loadDashboardView();
  });

  // Sinkronkan langsung dengan cloud Supabase secara paksa saat halaman dibuka agar data lintas perangkat segera tampil
  const triggerSync = () => {
    if (typeof syncAllWithSupabase === "function") {
      syncAllWithSupabase(true).catch(() => {});
    }
  };
  window.addEventListener("tg:sync-ready", triggerSync);
  triggerSync();
}

function loadDashboardView() {
  updateUserGreeting();
  updateDateInfo();

  const currentUser = getCurrentUser();
  const isOwner = typeof isOwnerUser === "function" && isOwnerUser(currentUser);
  const quickActions = document.querySelector(".section-header-bar .quick-actions");
  if (quickActions) {
    quickActions.style.display = isOwner ? "none" : "flex";
  }

  const ponds = getStorePonds();
  const allMeasurements = getStoreMeasurements();
  // Dashboard teknisi menampilkan hasil ukur akunnya sendiri; pemilik melihat semua teknisi satu farm_code
  const measurements = (!isOwner && typeof isMeasurementOwnedByUser === "function")
    ? allMeasurements.filter(m => isMeasurementOwnedByUser(m, currentUser))
    : allMeasurements;

  let safeCount = 0;
  let warnCount = 0;
  let dangerCount = 0;
  const activeAlerts = [];

  const pondsWithLatest = ponds.map(pond => {
    const pondMeas = measurements.filter(m => {
      if (typeof matchMeasurementToPond === "function") {
        return matchMeasurementToPond(m, pond, ponds);
      }
      const matchId = (m.pond_id !== undefined && m.pond_id !== null && pond.id !== undefined && pond.id !== null) && String(m.pond_id) === String(pond.id);
      const matchName = m.pond_name && pond.name && String(m.pond_name).trim().toLowerCase() === String(pond.name).trim().toLowerCase();
      const matchCode = m.pond_code && pond.code && String(m.pond_code).trim().toUpperCase() === String(pond.code).trim().toUpperCase();
      return matchId || matchName || matchCode;
    });
    const sorted = [...pondMeas].sort((a, b) => {
      return typeof compareMeasurementsByDay === "function"
        ? compareMeasurementsByDay(a, b, false)
        : new Date(b.measured_at).getTime() - new Date(a.measured_at).getTime();
    });
    const latest = sorted.length > 0 ? sorted[0] : null;

    let status = latest ? latest.status_category : "AMAN";
    if (status === "AMAN") safeCount++;
    else if (status === "WASPADA") {
      warnCount++;
      activeAlerts.push({ pond_name: pond.name, status: "WASPADA" });
    } else if (status === "BAHAYA") {
      dangerCount++;
      activeAlerts.push({ pond_name: pond.name, status: "BAHAYA" });
    }

    return {
      ...pond,
      last_measurement: latest
    };
  });

  // Tampilkan angka ringkasan 3 pilar
  document.getElementById("summary-safe").textContent = safeCount;
  document.getElementById("summary-warning").textContent = warnCount;
  document.getElementById("summary-danger").textContent = dangerCount;

  // Banner Peringatan Dini Aktif
  const alertBox = document.getElementById("active-alert-box");
  const alertText = document.getElementById("alert-banner-text");

  if (dangerCount > 0 || warnCount > 0) {
    const dangerPonds = activeAlerts.filter(a => a.status === "BAHAYA").map(a => a.pond_name);
    const warnPonds = activeAlerts.filter(a => a.status === "WASPADA").map(a => a.pond_name);

    let msg = "";
    if (dangerPonds.length > 0) {
      msg += `DARURAT OPERASIONAL: ${dangerPonds.join(", ")} berada dalam status BAHAYA! Segera nyalakan kincir dan tangani air! `;
    }
    if (warnPonds.length > 0) {
      msg += `WASPADA: ${warnPonds.join(", ")} mengalami penurunan parameter kualitas air.`;
    }
    alertText.textContent = msg;
    alertBox.classList.remove("hidden");
  } else {
    alertBox.classList.add("hidden");
  }

  // Tampilkan Jumlah & Grid Kartu
  document.getElementById("total-ponds-badge").textContent = `${ponds.length} Kolam Terpantau`;
  renderPondsGrid(pondsWithLatest);
}

function updateUserGreeting() {
  const user = getCurrentUser();
  if (!user) return;

  const roleText = formatUserRole(user.role);
  const isOwner = roleText === "Pemilik Tambak";

  const nameEl = document.getElementById("dashboard-user-name");
  const avatarEl = document.getElementById("dashboard-user-avatar");
  const badgeEl = document.getElementById("dashboard-role-badge");
  const descEl = document.getElementById("dashboard-role-desc");

  const cleanName = typeof cleanUserName === "function" 
    ? cleanUserName(user.name) 
    : (user.name || "Petambak").replace(/\s*\((Teknisi Lapangan|Pemilik Tambak|Operator)\)/gi, "").trim();

  if (nameEl) nameEl.textContent = cleanName;
  if (avatarEl) avatarEl.remove();
  if (badgeEl) {
    badgeEl.innerHTML = `<span>${roleText}</span>`;
    badgeEl.className = `greeting-role-badge ${isOwner ? 'badge-pemilik' : 'badge-teknisi'}`;
  }
  if (descEl) {
    if (isOwner) {
      descEl.textContent = "Mode Pengawasan Pemilik: Memantau ringkasan kualitas air seluruh petak tambak dan memastikan rekomendasi mitigasi operasional telah dijalankan.";
    } else {
      descEl.textContent = "Mode Teknisi Lapangan: Siap mencatat parameter (pH, Suhu, DO), mengevaluasi kondisi kolam, dan mengeksekusi tindakan operasional pencegahan penyakit.";
    }
  }
}

function updateDateInfo() {
  // Baris informasi tanggal/masuk sebagai telah dihapus agar halaman atas bersih hanya judul dashboard
  const infoEl = document.getElementById("dashboard-date-info");
  if (infoEl) {
    infoEl.remove();
  }
}

function renderPondsGrid(ponds) {
  const gridContainer = document.getElementById("ponds-card-grid");
  if (!gridContainer) return;
  const isOwner = typeof isOwnerUser === "function" && isOwnerUser();

  if (ponds.length === 0) {
    if (isOwner) {
      gridContainer.innerHTML = `
        <div class="empty-state-card">
          <h3>Belum Ada Petak Tambak</h3>
          <p>Belum ada petak tambak yang terdaftar pada unit tambak ini. Data petak kolam dan hasil pengukuran akan tampil otomatis setelah ditambahkan oleh Teknisi Lapangan.</p>
        </div>
      `;
      return;
    }
    gridContainer.innerHTML = `
      <div class="empty-state-card">
        <h3>Belum Ada Petak Tambak</h3>
        <p>Belum ada petak tambak yang terdaftar untuk akun Anda. Silakan tambahkan petak kolam tambak Anda secara manual untuk mulai memantau dan mencatat parameter kualitas air.</p>
        <button type="button" class="btn-action-primary btn-action-green" onclick="openAddPondModal()" style="display: inline-flex; align-items: center; gap: 8px; margin: 0 auto;">
          <svg width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"></path></svg>
          Tambah Petak Kolam Pertama
        </button>
      </div>
    `;
    return;
  }

  gridContainer.innerHTML = ponds.map(pond => {
    const m = pond.last_measurement;
    const status = m ? m.status_category : "AMAN";

    let statusLabel = "AMAN";
    let statusClass = "status-AMAN";
    let snippetClass = "snippet-safe";

    if (!m) {
      statusLabel = "Belum Diukur";
      statusClass = "status-AMAN";
      snippetClass = "snippet-safe";
    } else if (status === "WASPADA") {
      statusLabel = "WASPADA";
      statusClass = "status-WASPADA";
      snippetClass = "snippet-warn";
    } else if (status === "BAHAYA") {
      statusLabel = "BAHAYA";
      statusClass = "status-BAHAYA";
      snippetClass = "snippet-danger";
    }

    const doVal = m ? formatParamVal(m.do_val) : "--";
    const phVal = m ? formatParamVal(m.ph_val) : "--";
    const tempVal = m ? formatParamVal(m.temp_val) : "--";
    const timeStr = m ? formatDateTime(m.measured_at) : "Belum pernah dicatat";
    const isKemarau = m && (m.season && String(m.season).toUpperCase() === "KEMARAU");
    const seasonTag = m ? (isKemarau ? ' • Kemarau' : ' • Penghujan') : '';
    const sessionTag = m ? ` (Sesi ${m.session_period === 'SORE' ? 'Sore' : 'Pagi'}${seasonTag})` : '';
    const warningNote = m ? m.early_warning : "Petak kolam baru siap dicatat parameter airnya (pH, Suhu, DO).";
    const areaText = (pond.area_m2 !== undefined && pond.area_m2 !== null && String(pond.area_m2).trim() !== "" && String(pond.area_m2).trim() !== "undefined")
      ? `${pond.area_m2} m²`
      : ((pond.area !== undefined && pond.area !== null && String(pond.area).trim() !== "" && String(pond.area).trim() !== "undefined") ? `${pond.area} m²` : "- m²");
    const ageText = (pond.shrimp_age_days !== undefined && pond.shrimp_age_days !== null && String(pond.shrimp_age_days).trim() !== "" && String(pond.shrimp_age_days).trim() !== "undefined")
      ? `${pond.shrimp_age_days} hari`
      : ((pond.age !== undefined && pond.age !== null && String(pond.age).trim() !== "" && String(pond.age).trim() !== "undefined") ? `${pond.age} hari` : "- hari");

    return `
      <div class="pond-card">
        <div class="pond-card-header">
          <div>
            <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
              <h4 class="pond-name">${escapeHtml(pond.name)}</h4>
              ${isOwner ? '' : `<div style="display: flex; gap: 4px;">
                <button type="button" class="btn-edit-pond" title="Edit Kolam Ini" onclick="openEditPondModal('${pond.id}')">Edit</button>
                <button type="button" class="btn-delete-pond" title="Hapus Kolam Ini" onclick="handleDeletePond('${pond.id}')">Hapus</button>
              </div>`}
            </div>
            <span class="pond-meta">Kode: ${escapeHtml(pond.code || '-')} | Luas: ${areaText} | Umur Udang (DOC): ${ageText}</span>
          </div>
          <span class="status-badge ${statusClass}">${statusLabel}</span>
        </div>

        <div class="pond-metrics-row">
          <div class="metric-pill">
            <span class="p-label">DO</span>
            <span class="p-val">${doVal}</span>
            <span class="p-unit">mg/L</span>
          </div>
          <div class="metric-pill">
            <span class="p-label">pH</span>
            <span class="p-val">${phVal}</span>
            <span class="p-unit">skala</span>
          </div>
          <div class="metric-pill">
            <span class="p-label">Suhu</span>
            <span class="p-val">${tempVal}</span>
            <span class="p-unit">°C</span>
          </div>
        </div>

        <div class="pond-footer">
          <span style="min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; margin-right: 6px;" title="${timeStr}${sessionTag}">${timeStr}${sessionTag}</span>
          <div style="display: flex; gap: 6px; align-items: center; flex-shrink: 0;">
            ${m ? `<button type="button" class="btn-card-action" style="color:#0284c7; font-weight:700; white-space:nowrap; cursor:pointer;" onclick="openPondActionLogModal('${pond.id}')">Lihat Log</button>` : ''}
            ${isOwner ? '' : `<a href="input.html?pond=${pond.id}" class="btn-card-icon-add" title="Catat Kualitas Air" aria-label="Catat Kualitas Air">
              <svg width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"></path></svg>
            </a>`}
          </div>
        </div>
      </div>
    `;
  }).join("");
}

// Modal Handlers (Tambah & Edit)
function openAddPondModal() {
  if (typeof isOwnerUser === "function" && isOwnerUser()) return;
  const modal = document.getElementById("modal-add-pond");
  if (!modal) return;
  document.getElementById("modal-pond-title").textContent = "+ Tambah Petak Kolam Baru";
  document.getElementById("btn-save-pond").textContent = "Simpan Petak Kolam";
  document.getElementById("pond-id-input").value = "";
  document.getElementById("pond-name-input").value = "";
  document.getElementById("pond-code-input").value = "";
  document.getElementById("pond-area-input").value = "";
  document.getElementById("pond-age-input").value = "30";
  modal.classList.remove("hidden");
  document.getElementById("pond-name-input").focus();
}

function openEditPondModal(pondId) {
  if (typeof isOwnerUser === "function" && isOwnerUser()) return;
  const pond = getStorePondById(pondId);
  if (!pond) {
    alert("Data petak kolam tidak ditemukan!");
    return;
  }
  const modal = document.getElementById("modal-add-pond");
  if (!modal) return;
  document.getElementById("modal-pond-title").textContent = "Edit Data Petak Kolam";
  document.getElementById("btn-save-pond").textContent = "Simpan Perubahan";
  document.getElementById("pond-id-input").value = pond.id;
  document.getElementById("pond-name-input").value = pond.name;
  document.getElementById("pond-code-input").value = pond.code || "";
  document.getElementById("pond-area-input").value = pond.area_m2 !== undefined ? pond.area_m2 : "";
  document.getElementById("pond-age-input").value = pond.shrimp_age_days !== undefined ? pond.shrimp_age_days : 30;
  modal.classList.remove("hidden");
  document.getElementById("pond-name-input").focus();
}

function closeAddPondModal() {
  const modal = document.getElementById("modal-add-pond");
  if (modal) {
    modal.classList.add("hidden");
  }
}

function handleBackdropClick(e) {
  if (e.target.id === "modal-add-pond") {
    closeAddPondModal();
  }
}

async function handlePondFormSubmit(e) {
  e.preventDefault();
  if (typeof isOwnerUser === "function" && isOwnerUser()) return;

  if (isPondFormSubmitting) return;

  const saveBtn = document.getElementById("btn-save-pond") || (e.target ? e.target.querySelector('button[type="submit"]') : null);
  if (saveBtn) {
    saveBtn.disabled = true;
    saveBtn.dataset.originalText = saveBtn.textContent;
    saveBtn.textContent = "Menyimpan Kolam...";
  }
  isPondFormSubmitting = true;

  const restorePondBtn = () => {
    isPondFormSubmitting = false;
    if (saveBtn) {
      saveBtn.disabled = false;
      saveBtn.textContent = saveBtn.dataset.originalText || "Simpan Kolam";
    }
  };

  const pondId = document.getElementById("pond-id-input").value;
  const name = document.getElementById("pond-name-input").value.trim();
  const code = document.getElementById("pond-code-input").value.trim();
  const area = document.getElementById("pond-area-input").value;
  const age = document.getElementById("pond-age-input").value;

  if (!name) {
    alert("Silakan masukkan nama petak kolam!");
    restorePondBtn();
    return;
  }

  const user = getCurrentUser();
  const cleanUser = user ? user.username.trim().toLowerCase() : null;

  let res;
  if (pondId) {
    // Mode Update / Edit
    res = updateStorePond(pondId, {
      name: name,
      code: code,
      area_m2: area,
      shrimp_age_days: age
    }, cleanUser);
  } else {
    // Mode Tambah Baru
    res = addStorePond({
      name: name,
      code: code,
      area_m2: area,
      shrimp_age_days: age
    }, cleanUser);
  }

  if (res.success) {
    if (res.syncPromise) {
      try {
        await Promise.race([
          res.syncPromise.catch(() => {}),
          new Promise(resolve => setTimeout(resolve, 4000))
        ]);
      } catch (eSync) {}
    }
    closeAddPondModal();
    loadDashboardView();
  } else {
    alert(res.error || "Gagal menyimpan data petak kolam.");
  }
  restorePondBtn();
}

async function handleDeletePond(pondId) {
  if (typeof isOwnerUser === "function" && isOwnerUser()) return;
  const user = getCurrentUser();
  const cleanUser = user ? user.username.trim().toLowerCase() : null;
  const pond = getStorePondById(pondId, cleanUser);
  const pondName = pond ? pond.name : "Petak Kolam";
  if (confirm(`Apakah Anda yakin ingin menghapus "${pondName}" beserta seluruh riwayat pengukurannya?\n\nData kolam dan seluruh pengukurannya akan dihapus secara permanen dari sistem dan database cloud.`)) {
    await deleteStorePond(pondId, cleanUser);
    loadDashboardView();
  }
}

// ============================================================
// MODAL LIHAT AKSI & DATA LOG PER KOLAM (DENGAN DOC / HARI KE-)
// ============================================================

function openPondActionLogModal(pondId) {
  const modal = document.getElementById("modal-pond-action-log");
  const bodyEl = document.getElementById("modal-action-log-body");
  const titleEl = document.getElementById("modal-action-log-title");
  const metaEl = document.getElementById("modal-action-log-meta");
  const btnRecord = document.getElementById("btn-modal-record-today");
  if (!modal || !bodyEl) return;

  const pond = getStorePondById(pondId);
  if (!pond) {
    alert("Data petak kolam tidak ditemukan.");
    return;
  }

  const currentUser = getCurrentUser();
  const isOwner = typeof isOwnerUser === "function" && isOwnerUser(currentUser);
  const rawMeasurements = getStoreMeasurements();
  const allMeasurements = (!isOwner && typeof isMeasurementOwnedByUser === "function")
    ? rawMeasurements.filter(m => isMeasurementOwnedByUser(m, currentUser))
    : rawMeasurements;
  const allPonds = getStorePonds();
  const pondMeasurements = allMeasurements.filter(m => {
    if (typeof matchMeasurementToPond === "function") {
      return matchMeasurementToPond(m, pond, allPonds);
    }
    const mPondId = String(m.pond_id !== undefined && m.pond_id !== null ? m.pond_id : "");
    const matchId = mPondId === String(pondId) || (pond && String(pond.id) === mPondId);
    const matchName = m.pond_name && pond.name && String(m.pond_name).trim().toLowerCase() === String(pond.name).trim().toLowerCase();
    const matchCode = m.pond_code && pond.code && String(m.pond_code).trim().toUpperCase() === String(pond.code).trim().toUpperCase();
    return matchId || matchName || matchCode;
  });

  // Urutkan data pengukuran kolam dari yang terbaru di atas untuk kartu status rekomendasi
  const latestMeasurements = [...pondMeasurements].sort((a, b) => {
    return typeof compareMeasurementsByDay === "function"
      ? compareMeasurementsByDay(a, b, false)
      : new Date(b.measured_at).getTime() - new Date(a.measured_at).getTime();
  });
  const latest = latestMeasurements.length > 0 ? latestMeasurements[0] : null;

  // Urutkan data tabel log otomatis dari hari pertama ke hari terakhir (Hari 1 -> Terakhir)
  const sortedMeasurements = [...pondMeasurements].sort((a, b) => {
    return typeof compareMeasurementsByDay === "function"
      ? compareMeasurementsByDay(a, b, true)
      : new Date(a.measured_at).getTime() - new Date(b.measured_at).getTime();
  });

  if (titleEl) titleEl.textContent = `Data Log Pengukuran: ${pond.name}`;
  const currentDoc = latest ? (latest.doc_days || latest.shrimp_age_days) : (pond.shrimp_age_days || 1);
  if (metaEl) {
    metaEl.innerHTML = `Kode: ${escapeHtml(pond.code || '-')} | Luas: ${pond.area_m2} m² | Umur Udang Terkini: <strong style="color:var(--primary-blue);">DOC ${currentDoc} hari</strong> | Total: <strong>${sortedMeasurements.length} pencatatan</strong>`;
  }
  if (btnRecord) {
    if (isOwner) {
      btnRecord.style.display = "none";
    } else {
      btnRecord.style.display = "";
      btnRecord.href = `input.html?pond=${pond.id}`;
      btnRecord.textContent = "+ Catat Kualitas Air";
    }
  }

  let html = "";

  if (sortedMeasurements.length === 0) {
    html += `
      <div style="background: #f8fafc; border: 1.5px dashed #cbd5e1; border-radius: 10px; padding: 24px 16px; text-align: center; margin-bottom: 12px;">
        <strong style="color: var(--primary-navy);">Belum ada catatan pengukuran untuk ${escapeHtml(pond.name)}</strong>
        <p style="font-size: 0.82rem; color: var(--text-muted); margin-top: 4px;">${isOwner ? "Belum ada data pengukuran dari Teknisi Lapangan untuk petak kolam ini." : "Lakukan pencatatan kualitas air pertama untuk mulai melihat histori dan log pengukuran."}</p>
        ${isOwner ? "" : `<a href="input.html?pond=${pond.id}" class="btn-action-primary btn-action-outline-green" style="display: inline-flex; margin-top: 10px; font-size: 0.84rem; padding: 8px 16px; text-decoration: none;">
          + Catat Kualitas Air Sekarang
        </a>`}
      </div>
    `;
    bodyEl.innerHTML = html;
    modal.classList.remove("hidden");
    return;
  }

  // TABEL DATA LOG PENGUKURAN
  html += `
    <div class="modal-log-table-wrapper">
      <table class="modal-log-table">
        <thead>
          <tr>
            <th class="th-center">Hari ke- (DOC)</th>
            <th>Waktu Pengukuran</th>
            <th>Sesi & Musim</th>
            <th class="th-center">DO (mg/L)</th>
            <th class="th-center">pH</th>
            <th class="th-center">Suhu (°C)</th>
            <th class="th-center">Status</th>
            <th class="th-center">Aksi & Detail</th>
          </tr>
        </thead>
        <tbody>
  `;

    sortedMeasurements.forEach(m => {
      const docDays = m.doc_days || m.shrimp_age_days || pond.shrimp_age_days || 1;
      let statusBadge = `<span class="status-badge status-AMAN">AMAN</span>`;
      if (m.status_category === "WASPADA") {
        statusBadge = `<span class="status-badge status-WASPADA">WASPADA</span>`;
      } else if (m.status_category === "BAHAYA") {
        statusBadge = `<span class="status-badge status-BAHAYA">BAHAYA</span>`;
      }

      const isKemarau = (m.season && String(m.season).toUpperCase() === "KEMARAU");
      const seasonTag = isKemarau
        ? `<span class="badge-season season-kemarau" style="font-size:0.68rem; padding: 1px 5px;">Kemarau</span>`
        : `<span class="badge-season season-penghujan" style="font-size:0.68rem; padding: 1px 5px;">Penghujan</span>`;

      html += `
        <tr>
          <td class="td-center"><span class="badge-doc">Hari ke-${docDays}</span></td>
          <td><strong>${formatDateTime(m.measured_at)}</strong></td>
          <td>
            <div style="display: flex; flex-direction: column; gap: 2px;">
              <span style="font-weight: 700; font-size: 0.76rem;">${m.session_period === 'SORE' ? 'Sore' : 'Pagi'}</span>
              ${seasonTag}
            </div>
          </td>
          <td class="td-center"><strong>${formatParamVal(m.do_val)}</strong></td>
          <td class="td-center">${formatParamVal(m.ph_val)}</td>
          <td class="td-center">${formatParamVal(m.temp_val)}°C</td>
          <td class="td-center">${statusBadge}</td>
          <td class="td-center">
            <div style="display: flex; align-items: center; justify-content: center; gap: 5px; flex-wrap: nowrap;">
              ${isOwner ? "" : `<button type="button" class="btn-table-edit" title="Edit Data Pengukuran Hari Ini" onclick="openEditMeasurementModal('${m.id}')">Edit</button>
              <button type="button" class="btn-table-delete" title="Hapus Data Pengukuran Ini" onclick="handleDeleteMeasurement('${m.id}', '${pond.id}')">Hapus</button>`}
              <a href="hasil.html?id=${m.id}" class="btn-table-sop" title="Rincian Instruksi SOP">SOP →</a>
            </div>
          </td>
        </tr>
      `;
    });

    html += `
          </tbody>
        </table>
      </div>
    `;

  bodyEl.innerHTML = html;
  modal.classList.remove("hidden");
}

function closePondActionLogModal() {
  const modal = document.getElementById("modal-pond-action-log");
  if (modal) modal.classList.add("hidden");
}

function handleActionLogBackdropClick(event) {
  if (event.target.id === "modal-pond-action-log") {
    closePondActionLogModal();
  }
}

// ============================================================
// LOGIKA EDIT & HAPUS PENGUKURAN KUALITAS AIR
// ============================================================
async function handleDeleteMeasurement(measId, pondId) {
  if (typeof isOwnerUser === "function" && isOwnerUser()) return;
  const m = getStoreMeasurementById(measId);
  const docText = m ? `Hari ke-${m.doc_days || m.shrimp_age_days || 1}` : "";
  const timeText = m ? formatDateTime(m.measured_at) : "";

  if (confirm(`Apakah Anda yakin ingin menghapus data pengukuran ${docText} (${timeText})?\n\nPerhatian: Data ini akan otomatis terhapus dari log kolam, dashboard, serta grafik riwayat secara menyeluruh.`)) {
    const res = await deleteStoreMeasurement(measId);
    if (res.success) {
      // Refresh modal log kolam jika sedang terbuka
      if (pondId) {
        openPondActionLogModal(pondId);
      }
      // Refresh kartu dashboard & ringkasan
      loadDashboardView();
    } else {
      alert(res.error || "Gagal menghapus data pengukuran.");
    }
  }
}

function openEditMeasurementModal(measId) {
  if (typeof isOwnerUser === "function" && isOwnerUser()) return;
  const m = getStoreMeasurementById(measId);
  if (!m) {
    alert("Data pengukuran tidak ditemukan.");
    return;
  }

  const modal = document.getElementById("modal-edit-measurement");
  if (!modal) return;

  document.getElementById("edit-meas-id").value = m.id;
  document.getElementById("edit-meas-pond-id").value = m.pond_id || "";
  document.getElementById("modal-edit-meas-title").textContent = `Edit Data Pengukuran: ${m.pond_name || 'Kolam'}`;
  document.getElementById("modal-edit-meas-meta").textContent = `Waktu: ${formatDateTime(m.measured_at)} | Hari ke-${m.doc_days || m.shrimp_age_days || 1}`;

  document.getElementById("edit-meas-doc").value = m.doc_days || m.shrimp_age_days || 1;
  document.getElementById("edit-meas-session").value = m.session_period === "SORE" ? "SORE" : "PAGI";

  // Parse tanggal & jam dari m.measured_at
  let dateVal = "";
  let timeVal = "06:00";
  try {
    const d = new Date(m.measured_at);
    if (!isNaN(d.getTime())) {
      const yyyy = d.getFullYear();
      const mm = String(d.getMonth() + 1).padStart(2, '0');
      const dd = String(d.getDate()).padStart(2, '0');
      dateVal = `${yyyy}-${mm}-${dd}`;
      const hh = String(d.getHours()).padStart(2, '0');
      const min = String(d.getMinutes()).padStart(2, '0');
      timeVal = `${hh}:${min}`;
    }
  } catch (e) {}

  if (!dateVal) {
    const now = new Date();
    dateVal = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  }

  document.getElementById("edit-meas-date").value = dateVal;
  document.getElementById("edit-meas-time").value = timeVal;

  const autoSeason = typeof getAutoSeason === "function"
    ? getAutoSeason(dateVal ? new Date(dateVal + "T12:00:00") : new Date())
    : "PENGHUJAN";
  const seasonInput = document.getElementById("edit-meas-season");
  if (seasonInput) seasonInput.value = autoSeason;

  document.getElementById("edit-meas-do").value = m.do_val;
  document.getElementById("edit-meas-ph").value = m.ph_val;
  document.getElementById("edit-meas-temp").value = m.temp_val;

  modal.classList.remove("hidden");
}

function closeEditMeasurementModal() {
  const modal = document.getElementById("modal-edit-measurement");
  if (modal) modal.classList.add("hidden");
}

function handleEditMeasurementBackdropClick(event) {
  if (event.target.id === "modal-edit-measurement") {
    closeEditMeasurementModal();
  }
}

function handleEditMeasurementSubmit(event) {
  event.preventDefault();
  if (typeof isOwnerUser === "function" && isOwnerUser()) return;

  const id = document.getElementById("edit-meas-id").value;
  const pondId = document.getElementById("edit-meas-pond-id").value;

  const docVal = parseInt(document.getElementById("edit-meas-doc").value, 10);
  
  // Sesi pengukuran terkunci (fix) mengikuti data pengukuran awal
  const origMeas = typeof getStoreMeasurementById === "function" ? getStoreMeasurementById(id) : null;
  const session = (origMeas && origMeas.session_period)
    ? (origMeas.session_period === "SORE" ? "SORE" : "PAGI")
    : ((document.getElementById("edit-meas-session") && document.getElementById("edit-meas-session").value) || "PAGI");

  const dateStr = document.getElementById("edit-meas-date").value;
  const timeStr = document.getElementById("edit-meas-time").value || "06:00";

  // Musim diatur otomatis mengikuti rules berbasis tanggal ukur (April-Agustus = Kemarau, September-Maret = Penghujan)
  const season = typeof getAutoSeason === "function"
    ? getAutoSeason(dateStr ? new Date(dateStr + "T12:00:00") : new Date())
    : "PENGHUJAN";

  const doVal = parseFloat(String(document.getElementById("edit-meas-do").value).replace(',', '.'));
  const phVal = parseFloat(String(document.getElementById("edit-meas-ph").value).replace(',', '.'));
  const tempVal = parseFloat(String(document.getElementById("edit-meas-temp").value).replace(',', '.'));

  if (isNaN(docVal) || docVal < 1) {
    alert("Umur udang (DOC) harus berupa angka minimal 1!");
    return;
  }
  if (isNaN(doVal) || isNaN(phVal) || isNaN(tempVal)) {
    alert("Mohon masukkan angka valid untuk DO, pH, dan Suhu air!");
    return;
  }

  const measuredAt = `${dateStr} ${timeStr}:00`;

  const updatedData = {
    doc_days: docVal,
    shrimp_age_days: docVal,
    season: season,
    session_period: session,
    measured_at: measuredAt,
    do_val: doVal,
    ph_val: phVal,
    temp_val: tempVal
  };

  const res = updateStoreMeasurement(id, updatedData);
  if (res.success) {
    closeEditMeasurementModal();
    // Refresh modal log kolam jika sedang dibuka
    if (pondId) {
      openPondActionLogModal(pondId);
    }
    // Refresh dashboard
    loadDashboardView();
  } else {
    alert(res.error || "Gagal memperbarui data pengukuran.");
  }
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initDashboard);
} else {
  initDashboard();
}

