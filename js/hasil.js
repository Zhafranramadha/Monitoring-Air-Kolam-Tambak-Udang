

let currentRecord = null;

function initHasilPage() {
  const user = requireAuth();
  if (user && isAdminUser(user)) {
    window.location.href = "admin.html";
    return;
  }
  initNavbar("input");
  if (user && typeof isOwnerUser === "function" && isOwnerUser(user)) {
    document.querySelectorAll('a[href="input.html"]').forEach(el => {
      el.style.display = "none";
    });
  }
  loadResultView();

  if (typeof syncAllWithSupabase === "function") {
    syncAllWithSupabase(true).catch(() => {});
  }
}

async function loadResultView() {
  const urlParams = new URLSearchParams(window.location.search);
  const idParam = urlParams.get("id");

  let measurements = getStoreMeasurements();

  if (idParam) {
    currentRecord = measurements.find(m => String(m.id) === String(idParam));
  }

  // Jika belum ditemukan di localStorage (misal baru dibuat di Supabase atau beda tipe ID)
  if (!currentRecord && idParam) {
    const sb = typeof getSbClient === "function" ? getSbClient() : null;
    if (sb) {
      try {
        let resMeas = await sb.from("pengukuran").select("*").eq("id", idParam).maybeSingle();
        if (resMeas && resMeas.error && (String(resMeas.error.message).includes("does not exist") || resMeas.error.code === "42P01" || resMeas.error.code === "PGRST200")) {
          resMeas = await sb.from("measurements").select("*").eq("id", idParam).maybeSingle();
        }
        const remoteRow = resMeas ? resMeas.data : null;
        if (remoteRow) {
          const user = getCurrentUser();
          const cleanUser = user ? user.username.trim().toLowerCase() : null;
          const rDate = remoteRow.measurement_date || remoteRow.date || new Date().toISOString().split("T")[0];
          const rTime = remoteRow.measurement_time ? remoteRow.measurement_time.slice(0, 5) : "06:00";
          const rDoc = remoteRow.shrimp_age_days || remoteRow.doc_days || 1;
          const rSeason = remoteRow.weather_season || "PENGHUJAN";

          const evalResult = evaluateWaterQuality(
            parseFloat(remoteRow.ph_val) || 0,
            parseFloat(remoteRow.temp_val) || 0,
            parseFloat(remoteRow.do_val) || 0,
            rSeason
          );

          const formatted = {
            id: remoteRow.id,
            username: remoteRow.username ? String(remoteRow.username).trim().toLowerCase() : "",
            pond_id: remoteRow.pond_id,
            pond_name: remoteRow.pond_name || "Petak Tambak",
            date: rDate,
            time: rTime,
            measured_at: `${rDate} ${rTime}:00`,
            session_period: String(remoteRow.session_period || (rTime.startsWith("17") ? "SORE" : "PAGI")).toUpperCase(),
            season: rSeason,
            doc_days: rDoc,
            shrimp_age_days: rDoc,
            ph_val: parseFloat(remoteRow.ph_val),
            temp_val: parseFloat(remoteRow.temp_val),
            do_val: parseFloat(remoteRow.do_val),
            status_category: remoteRow.status_category || evalResult.status_category,
            ph_status: evalResult.ph_status,
            temp_status: evalResult.temp_status,
            do_status: evalResult.do_status,
            early_warning: evalResult.early_warning,
            action_aeration: evalResult.action_aeration,
            action_feeding: evalResult.action_feeding,
            action_treatment: evalResult.action_treatment,
            notes: remoteRow.notes || "",
            operator_name: remoteRow.operator_name || (user ? `${user.name} (${typeof formatUserRole === "function" ? formatUserRole(user.role) : (user.role || "Teknisi Lapangan")})` : "Teknisi Lapangan")
          };
          currentRecord = formatted;
          measurements.unshift(formatted);
          saveStoreMeasurementList(measurements, cleanUser);
        }
      } catch (eRemote) {
        console.warn("Gagal mengambil data dari Supabase:", eRemote);
      }
    }
  }

  // Fallback pengaman: gunakan rekaman pertama yang tersedia jika ID spesifik tidak ditemukan
  if (!currentRecord && measurements.length > 0) {
    currentRecord = measurements[0];
  }

  if (!currentRecord) {
    alert("Data pengukuran tidak ditemukan!");
    window.location.href = "dashboard.html";
    return;
  }

  // Jika rekaman ini masih memakai ID lokal (timestamp > 1e9), pastikan segera terkirim ke Supabase
  if (Number(currentRecord.id) >= 1000000000 && typeof syncMeasurementToSupabase === "function") {
    syncMeasurementToSupabase(currentRecord).catch(() => {});
  }

  displayResult(currentRecord);
}

function displayResult(data) {
  if (!data) return;

  // Pastikan parameter evaluasi dan SOP terisi lengkap dan sinkron dengan matriks SOP terbaru
  const evalRes = evaluateWaterQuality(
    parseFloat(data.ph_val) || 0,
    parseFloat(data.temp_val) || 0,
    parseFloat(data.do_val) || 0,
    data.season || "PENGHUJAN"
  );
  data.status_category = evalRes.status_category;
  data.ph_status = evalRes.ph_status;
  data.temp_status = evalRes.temp_status;
  data.do_status = evalRes.do_status;
  data.early_warning = evalRes.early_warning;
  data.action_aeration = evalRes.action_aeration;
  data.action_feeding = evalRes.action_feeding;
  data.action_treatment = evalRes.action_treatment;
  document.getElementById("result-pond-name").textContent = data.pond_name || "Petak Tambak";
  const sessionName = data.session_period === "SORE" ? "Sore" : "Pagi";
  document.getElementById("result-time-info").textContent = `${formatDateTime(data.measured_at)} • Sesi ${sessionName}`;

  const bannerEl = document.getElementById("result-status-banner");
  const statusIconEl = document.getElementById("result-status-icon");
  const statusTitleEl = document.getElementById("result-status-title");
  const statusDescEl = document.getElementById("result-status-desc");

  bannerEl.classList.remove("banner-safe", "banner-warning", "banner-danger");

  if (data.status_category === "AMAN") {
    bannerEl.classList.add("banner-safe");
    if (statusIconEl) statusIconEl.textContent = "";
    statusTitleEl.textContent = "Status Tambak: Aman";
    if (statusDescEl) statusDescEl.textContent = "Kualitas air berada dalam rentang ideal untuk metabolisme dan pertumbuhan udang.";
  } else if (data.status_category === "WASPADA") {
    bannerEl.classList.add("banner-warning");
    if (statusIconEl) statusIconEl.textContent = "";
    statusTitleEl.textContent = "Status Tambak: Waspada";
    if (statusDescEl) statusDescEl.textContent = "Terjadi pergeseran parameter air. Segera lakukan penyesuaian kincir dan pakan untuk mencegah stres.";
  } else {
    bannerEl.classList.add("banner-danger");
    if (statusIconEl) statusIconEl.textContent = "";
    statusTitleEl.textContent = "Status Tambak: Bahaya";
    if (statusDescEl) statusDescEl.textContent = "Kondisi air membahayakan udang secara akut! Segera eksekusi tindakan darurat di bawah ini.";
  }

  // 3 Nilai Parameter & Ambang Batas Musim Aktif
  const seasonKey = data.season || "PENGHUJAN";
  const rules = typeof getSeasonRules === "function" ? getSeasonRules(seasonKey) : null;

  const seasonBadgeEl = document.getElementById("result-season-badge");
  if (seasonBadgeEl) {
    if (seasonKey === "KEMARAU") {
      seasonBadgeEl.className = "badge-season season-kemarau";
      seasonBadgeEl.textContent = "Musim Kemarau";
    } else {
      seasonBadgeEl.className = "badge-season season-penghujan";
      seasonBadgeEl.textContent = "Musim Penghujan";
    }
  }

  document.getElementById("result-val-do").textContent = formatParamVal(data.do_val);
  document.getElementById("result-val-ph").textContent = formatParamVal(data.ph_val);
  document.getElementById("result-val-temp").textContent = formatParamVal(data.temp_val);

  renderMetricTag("result-tag-do", data.do_status);
  renderMetricTag("result-tag-ph", data.ph_status);
  renderMetricTag("result-tag-temp", data.temp_status);

  // Tampilkan keterangan ambang batas aktif musim
  const ruleHintDo = document.getElementById("result-rule-hint-do");
  const ruleHintPh = document.getElementById("result-rule-hint-ph");
  const ruleHintTemp = document.getElementById("result-rule-hint-temp");

  if (rules) {
    if (ruleHintDo) ruleHintDo.textContent = `Batas ${rules.name}: ${rules.do.guideSafe.replace(/^[^\w\d\s]+\s*/, '')}`;
    if (ruleHintPh) ruleHintPh.textContent = `Batas ${rules.name}: ${rules.ph.guideSafe.replace(/^[^\w\d\s]+\s*/, '')}`;
    if (ruleHintTemp) ruleHintTemp.textContent = `Batas ${rules.name}: ${rules.temp.guideSafe.replace(/^[^\w\d\s]+\s*/, '')}`;
  }

  // Peringatan Dini Lingkungan
  document.getElementById("result-warning-text").textContent = data.early_warning;

  // 3 Rekomendasi Tindakan Operasional
  document.getElementById("result-action-aeration").textContent = data.action_aeration;
  document.getElementById("result-action-feeding").textContent = data.action_feeding;
  document.getElementById("result-action-treatment").textContent = data.action_treatment;

  // Status Checklist Tindakan
  updateActionUI(data.action_taken);

  // Tampilkan Umur Udang (DOC)
  const docBadgeEl = document.getElementById("result-doc-badge");
  const docDays = data.doc_days || data.shrimp_age_days || 1;
  if (docBadgeEl) {
    docBadgeEl.textContent = `Hari ke-${docDays} (DOC)`;
  }

  // Tampilkan Identitas Petugas Pencatat
  const opDisplay = document.getElementById("result-operator-display");
  const opAvatar = document.getElementById("result-operator-avatar");
  const user = getCurrentUser();

  let opName = data.operator_name || (user ? `${user.name} (${formatUserRole(user.role)})` : "Teknisi Lapangan");
  opName = opName.replace(/\((Teknisi Lapangan|Pemilik Tambak)\)\s*\(\1\)/gi, "($1)");
  if (opDisplay) opDisplay.textContent = opName;
  if (opAvatar) opAvatar.remove();

  // Render Log Riwayat Kolam Ini Berdasarkan DOC
  renderPondLogTable(data.pond_id, data.id);
}

function renderPondLogTable(pondId, currentMeasId) {
  const tableWrap = document.getElementById("result-pond-log-table-wrap");
  const titleEl = document.getElementById("result-log-pond-title");
  if (!tableWrap) return;

  const pond = typeof getStorePondById === "function" ? getStorePondById(pondId) : null;
  if (titleEl && pond) {
    titleEl.textContent = `Log Pengukuran Petak ${pond.name}`;
  }

  const allMeasurements = getStoreMeasurements();
  const list = allMeasurements.filter(m => {
    const mPondId = String(m.pond_id !== undefined && m.pond_id !== null ? m.pond_id : "");
    return mPondId === String(pondId);
  });
  const sorted = [...list].sort((a, b) => {
    return typeof compareMeasurementsByDay === "function"
      ? compareMeasurementsByDay(a, b, false)
      : new Date(b.measured_at).getTime() - new Date(a.measured_at).getTime();
  });

  if (sorted.length === 0) {
    tableWrap.innerHTML = `<p style="font-size:0.85rem; color:var(--text-muted); padding:12px 0;">Belum ada riwayat pengukuran lain pada kolam ini.</p>`;
    return;
  }

  let html = `
    <table class="data-table" style="width:100%; font-size:0.82rem;">
      <thead>
        <tr>
          <th>Hari ke- (DOC)</th>
          <th>Waktu Pengukuran</th>
          <th>Sesi</th>
          <th>DO (mg/L)</th>
          <th>pH</th>
          <th>Suhu (°C)</th>
          <th>Status</th>
          <th>Tindakan Lapangan</th>
          <th>Keterangan</th>
        </tr>
      </thead>
      <tbody>
  `;

  sorted.forEach(m => {
    const isCurrent = String(m.id) === String(currentMeasId);
    const mDoc = m.doc_days || m.shrimp_age_days || (pond ? pond.shrimp_age_days : 1);

    let statusBadge = `<span class="status-badge status-AMAN">AMAN</span>`;
    if (m.status_category === "WASPADA") {
      statusBadge = `<span class="status-badge status-WASPADA">WASPADA</span>`;
    } else if (m.status_category === "BAHAYA") {
      statusBadge = `<span class="status-badge status-BAHAYA">BAHAYA</span>`;
    }

    const actionTag = m.action_taken === 1
      ? `<span class="badge-done" style="font-size:0.7rem; padding:2px 6px;">Selesai</span>`
      : `<span class="badge-pending" style="font-size:0.7rem; padding:2px 6px;">Belum</span>`;

    const rowStyle = isCurrent ? "background: #f0fdf4; font-weight: 600;" : "";
    const noteTag = isCurrent
      ? `<span style="color:#059669; font-weight:800; font-size:0.75rem;">Sesi Ini</span>`
      : `<a href="hasil.html?id=${m.id}" style="color:#0284c7; font-weight:700; text-decoration:none;">Buka SOP →</a>`;

    const isOwner = typeof isOwnerUser === "function" && isOwnerUser();
    html += `
      <tr style="${rowStyle}">
        <td><span class="badge-doc" style="font-size:0.72rem; padding:2px 6px;">Hari ke-${mDoc}</span></td>
        <td><strong>${formatDateTime(m.measured_at)}</strong></td>
        <td>${m.session_period === 'SORE' ? 'Sore' : 'Pagi'}</td>
        <td><strong>${formatParamVal(m.do_val)}</strong></td>
        <td>${formatParamVal(m.ph_val)}</td>
        <td>${formatParamVal(m.temp_val)}°C</td>
        <td>${statusBadge}</td>
        <td>${actionTag}</td>
        <td>
          <div style="display:flex; align-items:center; gap:4px;">
            ${noteTag}
            ${isOwner ? '' : `<button type="button" class="btn-table-delete" style="padding:2px 6px; font-size:0.68rem;" title="Hapus Pengukuran Ini" onclick="handleDeleteMeasurementInResult('${m.id}', '${pondId}')">Hapus</button>`}
          </div>
        </td>
      </tr>
    `;
  });

  html += `
      </tbody>
    </table>
  `;

  tableWrap.innerHTML = html;
}

async function handleDeleteMeasurementInResult(measId, pondId) {
  if (typeof isOwnerUser === "function" && isOwnerUser()) return;
  const m = getStoreMeasurementById(measId);
  const docText = m ? `Hari ke-${m.doc_days || m.shrimp_age_days || 1}` : "";
  const timeText = m ? formatDateTime(m.measured_at) : "";

  if (confirm(`Apakah Anda yakin ingin menghapus data pengukuran ${docText} (${timeText})?\n\nData ini akan otomatis terhapus dari log kolam, dashboard, serta grafik riwayat.`)) {
    const res = await deleteStoreMeasurement(measId);
    if (res.success) {
      if (currentRecord && String(currentRecord.id) === String(measId)) {
        alert("Pengukuran yang sedang dilihat telah dihapus. Mengalihkan ke Dashboard.");
        window.location.href = "dashboard.html";
      } else {
        renderPondLogTable(pondId, currentRecord ? currentRecord.id : null);
      }
    } else {
      alert(res.error || "Gagal menghapus data pengukuran.");
    }
  }
}

function renderMetricTag(elId, status) {
  const el = document.getElementById(elId);
  if (!el) return;

  el.className = "metric-status-tag";
  if (status === "AMAN") {
    el.classList.add("tag-safe");
    el.textContent = "Optimal";
  } else if (status === "WASPADA") {
    el.classList.add("tag-warn");
    el.textContent = "Waspada";
  } else {
    el.classList.add("tag-danger");
    el.textContent = "Kritis";
  }
}

function updateActionUI(actionTaken) {
  const actionLabel = document.getElementById("action-status-label");
  const btnMark = document.getElementById("btn-mark-action");
  if (!actionLabel || !btnMark) return;
  const user = getCurrentUser();

  if (actionTaken === 1) {
    const executedBy = currentRecord && currentRecord.operator_name
      ? currentRecord.operator_name
      : (user ? `${user.name} (${formatUserRole(user.role)})` : "Operator");

    actionLabel.textContent = `Selesai Dijalankan oleh ${executedBy}`;
    actionLabel.className = "badge-done";
    btnMark.disabled = true;
    btnMark.textContent = "Tindakan Operasional Sudah Dikonfirmasi";
  } else {
    actionLabel.textContent = "Belum Dikonfirmasi";
    actionLabel.className = "badge-pending";
    btnMark.disabled = false;
    btnMark.innerHTML = `
      <svg width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24"><polyline points="20 6 9 17 4 12"></polyline></svg>
      Tandai Tindakan Operasional Sudah Dilaksanakan
    `;
  }
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initHasilPage);
} else {
  initHasilPage();
}

