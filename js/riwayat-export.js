// ============================================================
// FITUR EKSPOR LAPORAN DATA (PDF & EXCEL)
// Unduh data isian kualitas air per 7 hari, 14 hari, 30 hari, atau semua data
// ============================================================

function openExportModal(initialPondId = null, initialRange = null) {
  const modal = document.getElementById("modal-export-report");
  if (!modal) return;

  const ponds = getStorePonds();
  const pondSelect = document.getElementById("export-pond-select");
  if (pondSelect) {
    let opts = `<option value="">Semua Petak Kolam (Seluruh Tambak)</option>`;
    ponds.forEach(p => {
      opts += `<option value="${p.id}">${escapeHtml(p.name)}</option>`;
    });
    pondSelect.innerHTML = opts;

    // Sinkronkan pilihan awal kolam dengan filter halaman aktif
    const currentFilterVal = document.getElementById("filter-pond-select")?.value || "";
    pondSelect.value = initialPondId !== null ? String(initialPondId) : currentFilterVal;
  }

  // Sinkronkan pilihan awal rentang waktu
  const targetRange = initialRange || currentTimeRange || "all";
  selectedExportTimeRange = targetRange;

  document.querySelectorAll(".export-range-btn").forEach(btn => {
    if (btn.getAttribute("data-range") === targetRange) {
      btn.classList.add("active");
    } else {
      btn.classList.remove("active");
    }
  });

  updateExportModalPreview();
  modal.classList.remove("hidden");
}

function closeExportModal() {
  const modal = document.getElementById("modal-export-report");
  if (modal) modal.classList.add("hidden");
}

function handleExportBackdropClick(event) {
  if (event.target.id === "modal-export-report") {
    closeExportModal();
  }
}

function setExportTimeRange(rangeKey) {
  selectedExportTimeRange = rangeKey;
  document.querySelectorAll(".export-range-btn").forEach(btn => {
    if (btn.getAttribute("data-range") === rangeKey) {
      btn.classList.add("active");
    } else {
      btn.classList.remove("active");
    }
  });
  updateExportModalPreview();
}

function getFilteredMeasurementsForExport(pondId, rangeKey) {
  let records = typeof deduplicateMeasurements === "function"
    ? deduplicateMeasurements(getStoreMeasurements())
    : getStoreMeasurements();
  if (pondId) {
    const allPonds = typeof getStorePonds === "function" ? getStorePonds() : [];
    const activePond = allPonds.find(p => String(p.id) === String(pondId) || (p.code && String(p.code).trim().toUpperCase() === String(pondId).trim().toUpperCase()));
    records = records.filter(m => {
      if (typeof matchMeasurementToPond === "function" && activePond) {
        return matchMeasurementToPond(m, activePond, allPonds);
      }
      const mPondId = String(m.pond_id !== undefined && m.pond_id !== null ? m.pond_id : "");
      return mPondId === String(pondId) || (activePond && m.pond_name && String(m.pond_name).trim().toLowerCase() === String(activePond.name).trim().toLowerCase());
    });
  }
  records = filterRecordsByTimeRange(records, rangeKey);
  // Urutkan kronologis (hari terlama ke terbaru) untuk kerapian urutan pembukuan
  return [...records].sort((a, b) => {
    return typeof compareMeasurementsByDay === "function"
      ? compareMeasurementsByDay(a, b, true)
      : new Date(a.measured_at).getTime() - new Date(b.measured_at).getTime();
  });
}

function getExportPondInfo(pondId) {
  if (!pondId) {
    return {
      name: "Semua Petak Kolam",
      code: "SEMUA",
      area_m2: "-",
      shrimp_age_days: "-"
    };
  }
  const ponds = getStorePonds();
  const found = ponds.find(p => String(p.id) === String(pondId) || String(p.name).trim().toLowerCase() === String(pondId).trim().toLowerCase());
  if (found) return found;
  return {
    name: "Kolam ID #" + pondId,
    code: "-",
    area_m2: "-",
    shrimp_age_days: "-"
  };
}

function getRangeLabelText(rangeKey) {
  if (rangeKey === "7") return "7 Hari Terakhir";
  if (rangeKey === "14") return "14 Hari Terakhir";
  if (rangeKey === "30") return "30 Hari Terakhir";
  return "Semua Data Riwayat";
}

function updateExportModalPreview() {
  const pondId = document.getElementById("export-pond-select")?.value || "";
  const records = getFilteredMeasurementsForExport(pondId, selectedExportTimeRange);
  const pondInfo = getExportPondInfo(pondId);
  const rangeLabel = getRangeLabelText(selectedExportTimeRange);

  const titleEl = document.getElementById("export-preview-title");
  const subEl = document.getElementById("export-preview-subtitle");
  const boxEl = document.getElementById("export-preview-box");
  const btnExcel = document.getElementById("btn-export-exec-excel");
  const btnPdf = document.getElementById("btn-export-exec-pdf");

  if (records.length > 0) {
    const groupedDays = groupMeasurementsByDay(records, pondInfo.name);
    if (titleEl) titleEl.textContent = `Ditemukan ${groupedDays.length} Hari Pengukuran (${records.length} Sesi Catatan)`;
    if (subEl) subEl.textContent = `Siap diekspor untuk ${pondInfo.name} (${rangeLabel}). Sesi Pagi & Sore disatukan per baris, urut Hari ke-1, 2, dst.`;
    if (boxEl) boxEl.className = "export-preview-card has-data";
    if (btnExcel) btnExcel.disabled = false;
    if (btnPdf) btnPdf.disabled = false;
  } else {
    if (titleEl) titleEl.textContent = "Tidak Ada Data Pengukuran";
    if (subEl) subEl.textContent = `Belum ada catatan untuk ${pondInfo.name} pada rentang ${rangeLabel}.`;
    if (boxEl) boxEl.className = "export-preview-card empty-data";
    if (btnExcel) btnExcel.disabled = true;
    if (btnPdf) btnPdf.disabled = true;
  }
}

function executeExport(formatType) {
  const pondId = document.getElementById("export-pond-select")?.value || "";
  const records = getFilteredMeasurementsForExport(pondId, selectedExportTimeRange);
  if (records.length === 0) {
    alert("Tidak ada data pengukuran yang cocok untuk diunduh pada rentang dan kolam yang dipilih.");
    return;
  }

  if (formatType === "excel") {
    generateExcelReport(records, pondId, selectedExportTimeRange);
  } else if (formatType === "pdf") {
    generatePDFReport(records, pondId, selectedExportTimeRange);
  }
  closeExportModal();
}

// ------------------------------------------------------------
// PENGELOMPOKAN DATA PER HARI (DOC) & PENGGABUNGAN SESI PAGI-SORE
// ------------------------------------------------------------
function groupMeasurementsByDay(records, defaultPondName = "Semua Kolam", defaultUserName = "Operator") {
  const map = new Map();

  records.forEach(r => {
    const pondId = r.pond_id || 0;
    const pondName = r.pond_name || defaultPondName;
    const docDays = parseInt(r.doc_days || r.shrimp_age_days) || 1;
    const cleanPond = String(pondName).trim().toLowerCase();
    const groupKey = `${cleanPond}_${docDays}`;

    if (!map.has(groupKey)) {
      map.set(groupKey, {
        pondId,
        pondName,
        docDays,
        season: r.season || "KEMARAU",
        dateStr: r.measured_at,
        pagi: null,
        sore: null,
        operator: r.recorded_by_name || defaultUserName,
        actionTaken: 0,
        rawRecords: []
      });
    }

    const item = map.get(groupKey);
    item.rawRecords.push(r);

    if (r.measured_at && (!item.dateStr || new Date(r.measured_at) < new Date(item.dateStr))) {
      item.dateStr = r.measured_at;
    }
    if (r.season) {
      item.season = r.season;
    }
    if (r.recorded_by_name) {
      item.operator = r.recorded_by_name;
    }

    const session = String(r.session_period || "").trim().toUpperCase();
    if (session === "PAGI") {
      if (!item.pagi || new Date(r.measured_at) >= new Date(item.pagi.measured_at)) {
        item.pagi = r;
      }
    } else if (session === "SORE") {
      if (!item.sore || new Date(r.measured_at) >= new Date(item.sore.measured_at)) {
        item.sore = r;
      }
    } else {
      const hr = r.measured_at ? new Date(r.measured_at).getHours() : 7;
      if (hr < 12) {
        if (!item.pagi) item.pagi = r;
        else item.sore = r;
      } else {
        if (!item.sore) item.sore = r;
        else item.pagi = r;
      }
    }

    if (r.action_taken === 1) {
      item.actionTaken = 1;
    }
  });

  const list = Array.from(map.values());

  // Urutkan petak kolam, lalu urutkan HARI secara berurutan: Hari ke-1, Hari ke-2, Hari ke-3, dst.
  list.sort((a, b) => {
    if (String(a.pondName) !== String(b.pondName)) {
      return String(a.pondName).localeCompare(String(b.pondName), undefined, { numeric: true });
    }
    return a.docDays - b.docDays;
  });

  return list;
}

// ------------------------------------------------------------
// GENERATOR EXCEL (.XLS - FORMAT RESMI DENGAN WARNA & BORDER)
// ------------------------------------------------------------
function generateExcelReport(records, pondId, rangeKey) {
  const pondInfo = getExportPondInfo(pondId);
  const rangeLabel = getRangeLabelText(rangeKey);
  const currentUser = getCurrentUser();
  const userName = currentUser ? currentUser.name : "Operator TambakGuard";
  const userRole = currentUser ? formatUserRole(currentUser.role) : "Teknisi";
  const printDate = new Date().toLocaleString("id-ID", { dateStyle: "long", timeStyle: "short" });
  const fileDate = new Date().toISOString().slice(0, 10);

  // Kelompokkan sesi pagi dan sore ke dalam satu baris per hari (DOC) & urutkan Hari 1, 2, dst.
  const groupedDays = groupMeasurementsByDay(records, pondInfo.name, userName);

  // Perhitungan Statistik Cepat Sesi
  const avgDO = records.length > 0 ? (records.reduce((acc, r) => acc + (parseFloat(r.do_val) || 0), 0) / records.length).toFixed(2) : "0.00";
  const avgPH = records.length > 0 ? (records.reduce((acc, r) => acc + (parseFloat(r.ph_val) || 0), 0) / records.length).toFixed(2) : "0.00";
  const avgTemp = records.length > 0 ? (records.reduce((acc, r) => acc + (parseFloat(r.temp_val) || 0), 0) / records.length).toFixed(1) : "0.0";
  const countAman = records.filter(r => r.status_category === "AMAN").length;
  const countWaspada = records.filter(r => r.status_category === "WASPADA").length;
  const countBahaya = records.filter(r => r.status_category === "BAHAYA").length;

  function getStatusStyle(st) {
    if (st === "BAHAYA") return "background-color: #fee2e2; color: #991b1b; font-weight: bold;";
    if (st === "WASPADA") return "background-color: #fef3c7; color: #92400e; font-weight: bold;";
    if (st === "AMAN") return "background-color: #d1fae5; color: #065f46; font-weight: bold;";
    return "color: #94a3b8;";
  }

  let tableRows = "";
  groupedDays.forEach((item, idx) => {
    const seasonText = (item.season && String(item.season).toUpperCase() === "KEMARAU") ? "Musim Kemarau" : "Musim Penghujan";

    // Data Pagi
    const pagiDO = item.pagi ? formatParamVal(item.pagi.do_val) : "-";
    const pagiPH = item.pagi ? formatParamVal(item.pagi.ph_val) : "-";
    const pagiTemp = item.pagi ? `${formatParamVal(item.pagi.temp_val)} °C` : "-";
    const pagiStatus = item.pagi ? item.pagi.status_category : "-";
    const pagiStyle = item.pagi ? getStatusStyle(item.pagi.status_category) : "color: #94a3b8;";

    // Data Sore
    const soreDO = item.sore ? formatParamVal(item.sore.do_val) : "-";
    const sorePH = item.sore ? formatParamVal(item.sore.ph_val) : "-";
    const soreTemp = item.sore ? `${formatParamVal(item.sore.temp_val)} °C` : "-";
    const soreStatus = item.sore ? item.sore.status_category : "-";
    const soreStyle = item.sore ? getStatusStyle(item.sore.status_category) : "color: #94a3b8;";

    // Status Harian Komprehensif
    let dayStatus = "-";
    if ((item.pagi && item.pagi.status_category === "BAHAYA") || (item.sore && item.sore.status_category === "BAHAYA")) {
      dayStatus = "BAHAYA";
    } else if ((item.pagi && item.pagi.status_category === "WASPADA") || (item.sore && item.sore.status_category === "WASPADA")) {
      dayStatus = "WASPADA";
    } else if (item.pagi || item.sore) {
      dayStatus = "AMAN";
    }
    const dayStyle = getStatusStyle(dayStatus);

    // Tindakan SOP
    let actionText = "Normal / Rutin";
    if (item.actionTaken === 1) {
      actionText = "Sudah Dilaksanakan";
    } else if (dayStatus === "BAHAYA" || dayStatus === "WASPADA") {
      actionText = "Belum Dilaksanakan";
    }

    const rowBg = idx % 2 === 0 ? "background-color: #ffffff;" : "background-color: #f8fafc;";

    tableRows += `
      <tr style="${rowBg}">
        <td style="border: 0.5pt solid #cbd5e1; text-align: center; font-weight: bold; mso-number-format:'\\@';">${idx + 1}</td>
        <td style="border: 0.5pt solid #cbd5e1; text-align: center; font-weight: bold; color: #0284c7; mso-number-format:'\\@';">Hari ke-${item.docDays}</td>
        <td style="border: 0.5pt solid #cbd5e1; text-align: center; mso-number-format:'\\@';">${formatDateOnly(item.dateStr)}</td>
        <td style="border: 0.5pt solid #cbd5e1; font-weight: bold; mso-number-format:'\\@';">${escapeHtml(item.pondName)}</td>
        <td style="border: 0.5pt solid #cbd5e1; text-align: center; mso-number-format:'\\@';">${seasonText}</td>
        
        <!-- SESI PAGI -->
        <td style="border: 0.5pt solid #cbd5e1; text-align: center; font-weight: bold; mso-number-format:'\\@';">${pagiDO}</td>
        <td style="border: 0.5pt solid #cbd5e1; text-align: center; font-weight: bold; mso-number-format:'\\@';">${pagiPH}</td>
        <td style="border: 0.5pt solid #cbd5e1; text-align: center; font-weight: bold; mso-number-format:'\\@';">${pagiTemp}</td>
        <td style="border: 0.5pt solid #cbd5e1; text-align: center; ${pagiStyle} mso-number-format:'\\@';">${pagiStatus}</td>
        
        <!-- SESI SORE -->
        <td style="border: 0.5pt solid #cbd5e1; text-align: center; font-weight: bold; mso-number-format:'\\@';">${soreDO}</td>
        <td style="border: 0.5pt solid #cbd5e1; text-align: center; font-weight: bold; mso-number-format:'\\@';">${sorePH}</td>
        <td style="border: 0.5pt solid #cbd5e1; text-align: center; font-weight: bold; mso-number-format:'\\@';">${soreTemp}</td>
        <td style="border: 0.5pt solid #cbd5e1; text-align: center; ${soreStyle} mso-number-format:'\\@';">${soreStatus}</td>
        
        <!-- STATUS & SOP -->
        <td style="border: 0.5pt solid #cbd5e1; text-align: center; ${dayStyle} mso-number-format:'\\@';">${dayStatus}</td>
        <td style="border: 0.5pt solid #cbd5e1; text-align: center; mso-number-format:'\\@';">${actionText}</td>
        <td style="border: 0.5pt solid #cbd5e1; mso-number-format:'\\@';">${escapeHtml(item.operator)}</td>
      </tr>
    `;
  });

  const excelHtml = `
    <html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
    <head>
      <meta http-equiv="Content-Type" content="text/html; charset=utf-8">
      <!--[if gte mso 9]>
      <xml>
        <x:ExcelWorkbook>
          <x:ExcelWorksheets>
            <x:ExcelWorksheet>
              <x:Name>Laporan Kualitas Air Harian</x:Name>
              <x:WorksheetOptions>
                <x:DisplayGridlines/>
              </x:WorksheetOptions>
            </x:ExcelWorksheet>
          </x:ExcelWorksheets>
        </x:ExcelWorkbook>
      </xml>
      <![endif]-->
      <style>
        body { font-family: 'Segoe UI', Arial, sans-serif; font-size: 10pt; }
        .title-main { background-color: #0c48a1; color: #ffffff; font-size: 14pt; font-weight: bold; text-align: center; height: 36px; vertical-align: middle; }
        .title-sub { background-color: #f1f5f9; color: #475569; font-size: 9.5pt; text-align: center; font-style: italic; vertical-align: middle; height: 22px; }
        .meta-lbl { font-weight: bold; background-color: #f8fafc; color: #334155; border: 0.5pt solid #cbd5e1; text-align: right; padding-right: 8px; }
        .meta-val { border: 0.5pt solid #cbd5e1; font-weight: bold; color: #0f172a; padding-left: 8px; }
        .th-col { background-color: #0c48a1; color: #ffffff; font-weight: bold; text-align: center; border: 0.5pt solid #0369a1; height: 28px; font-size: 9.5pt; vertical-align: middle; }
        .th-pagi { background-color: #0284c7; color: #ffffff; font-weight: bold; text-align: center; border: 0.5pt solid #0369a1; height: 26px; font-size: 9.5pt; vertical-align: middle; }
        .th-sore { background-color: #0369a1; color: #ffffff; font-weight: bold; text-align: center; border: 0.5pt solid #075985; height: 26px; font-size: 9.5pt; vertical-align: middle; }
        .th-sub { background-color: #f1f5f9; color: #1e293b; font-weight: bold; text-align: center; border: 0.5pt solid #cbd5e1; height: 24px; font-size: 9pt; vertical-align: middle; }
        .kpi-hdr { background-color: #e0f2fe; color: #0369a1; font-weight: bold; text-align: center; border: 0.5pt solid #bae6fd; height: 24px; vertical-align: middle; }
        .kpi-val { font-size: 11pt; font-weight: bold; text-align: center; border: 0.5pt solid #bae6fd; height: 26px; vertical-align: middle; }
      </style>
    </head>
    <body>
      <table>
        <!-- BANNER JUDUL -->
        <tr>
          <td colspan="16" class="title-main">TAMBAKGUARD - LAPORAN PEMANTAUAN KUALITAS AIR TAMBAK UDANG</td>
        </tr>
        <tr>
          <td colspan="16" class="title-sub">Sistem Monitoring Kualitas Lingkungan & Rekomendasi SOP Mitigasi Penyakit Udang (Format Harian: Sesi Pagi & Sore)</td>
        </tr>
        <tr><td colspan="16"></td></tr>

        <!-- METADATA PENCATATAN -->
        <tr>
          <td colspan="2" class="meta-lbl">Petak Kolam:</td>
          <td colspan="6" class="meta-val">${escapeHtml(pondInfo.name)}</td>
          <td colspan="2" class="meta-lbl">Rentang Waktu:</td>
          <td colspan="6" class="meta-val">${rangeLabel}</td>
        </tr>
        <tr>
          <td colspan="2" class="meta-lbl">Kode Petak:</td>
          <td colspan="6" class="meta-val">${escapeHtml(pondInfo.code || '-')}</td>
          <td colspan="2" class="meta-lbl">Tanggal Ekspor:</td>
          <td colspan="6" class="meta-val">${printDate}</td>
        </tr>
        <tr>
          <td colspan="2" class="meta-lbl">Luas Kolam / DOC:</td>
          <td colspan="6" class="meta-val">${pondInfo.area_m2} m² | Umur Udang Terkini: ${pondInfo.shrimp_age_days} hari</td>
          <td colspan="2" class="meta-lbl">Petugas Pencatat:</td>
          <td colspan="6" class="meta-val">${escapeHtml(userName)} (${userRole})</td>
        </tr>
        <tr><td colspan="16"></td></tr>

        <!-- RINGKASAN STATISTIK (KPI SUMMARY) -->
        <tr>
          <td colspan="3" class="kpi-hdr">Total Data Pengukuran</td>
          <td colspan="2" class="kpi-hdr">Rata-rata DO</td>
          <td colspan="2" class="kpi-hdr">Rata-rata pH</td>
          <td colspan="2" class="kpi-hdr">Rata-rata Suhu</td>
          <td colspan="7" class="kpi-hdr">Distribusi Status Kualitas Air</td>
        </tr>
        <tr>
          <td colspan="3" class="kpi-val">${groupedDays.length} Hari (${records.length} Sesi Ukur)</td>
          <td colspan="2" class="kpi-val">${avgDO} mg/L</td>
          <td colspan="2" class="kpi-val">${avgPH} pH</td>
          <td colspan="2" class="kpi-val">${avgTemp} °C</td>
          <td colspan="7" class="kpi-val" style="font-size: 9.5pt;">
            Aman: ${countAman} | Waspada: ${countWaspada} | Bahaya: ${countBahaya}
          </td>
        </tr>
        <tr><td colspan="16"></td></tr>

        <!-- TABEL DATA UTAMA -->
        <thead>
          <tr>
            <th rowspan="2" class="th-col" style="width: 40px;">No</th>
            <th rowspan="2" class="th-col" style="width: 110px;">Hari ke- (DOC)</th>
            <th rowspan="2" class="th-col" style="width: 100px;">Tanggal Ukur</th>
            <th rowspan="2" class="th-col" style="width: 130px;">Petak Kolam</th>
            <th rowspan="2" class="th-col" style="width: 110px;">Kondisi Musim</th>
            <th colspan="4" class="th-pagi">PENGUKURAN SESI PAGI (06.00)</th>
            <th colspan="4" class="th-sore">PENGUKURAN SESI SORE (16.00)</th>
            <th rowspan="2" class="th-col" style="width: 100px;">Status Harian</th>
            <th rowspan="2" class="th-col" style="width: 140px;">Tindakan SOP</th>
            <th rowspan="2" class="th-col" style="width: 120px;">Operator</th>
          </tr>
          <tr>
            <th class="th-sub" style="width: 75px;">DO (mg/L)</th>
            <th class="th-sub" style="width: 65px;">pH</th>
            <th class="th-sub" style="width: 80px;">Suhu (°C)</th>
            <th class="th-sub" style="width: 90px;">Status Pagi</th>
            <th class="th-sub" style="width: 75px;">DO (mg/L)</th>
            <th class="th-sub" style="width: 65px;">pH</th>
            <th class="th-sub" style="width: 80px;">Suhu (°C)</th>
            <th class="th-sub" style="width: 90px;">Status Sore</th>
          </tr>
        </thead>
        <tbody>
          ${tableRows}
        </tbody>
        <tr><td colspan="16"></td></tr>
        <tr>
          <td colspan="16" style="font-size: 8.5pt; color: #64748b; font-style: italic; border-top: 1pt solid #cbd5e1;">
            * Laporan ini diunduh secara resmi melalui Sistem TambakGuard pada ${printDate}. Format satu baris per hari dengan sesi Pagi & Sore berurutan (Hari ke-1, 2, dst).
          </td>
        </tr>
      </table>
    </body>
    </html>
  `;

  const blob = new Blob([excelHtml], { type: "application/vnd.ms-excel;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  const safeName = pondInfo.name.replace(/[^a-zA-Z0-9_-]/g, "_");
  const safeRange = rangeLabel.replace(/[^a-zA-Z0-9_-]/g, "_");
  a.href = url;
  a.download = `Laporan_TambakGuard_${safeName}_${safeRange}_${fileDate}.xls`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

// ------------------------------------------------------------
// GENERATOR PDF (.PDF - FORMAT DOKUMEN RESMI SIAP CETAK / SAVE)
// ------------------------------------------------------------
function generatePDFReport(records, pondId, rangeKey) {
  const pondInfo = getExportPondInfo(pondId);
  const rangeLabel = getRangeLabelText(rangeKey);
  const currentUser = getCurrentUser();
  const userName = currentUser ? currentUser.name : "Operator TambakGuard";
  const userRole = currentUser ? formatUserRole(currentUser.role) : "Teknisi Lapangan";
  const printDate = new Date().toLocaleString("id-ID", { dateStyle: "long", timeStyle: "short" });
  const docId = `TG-RPT-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${Math.floor(1000 + Math.random() * 9000)}`;

  // Kelompokkan sesi pagi dan sore per hari (DOC) & urutkan Hari 1, 2, dst.
  const groupedDays = groupMeasurementsByDay(records, pondInfo.name, userName);

  // Statistik KPI Sesi
  const avgDO = records.length > 0 ? (records.reduce((acc, r) => acc + (parseFloat(r.do_val) || 0), 0) / records.length).toFixed(2) : "0.00";
  const avgPH = records.length > 0 ? (records.reduce((acc, r) => acc + (parseFloat(r.ph_val) || 0), 0) / records.length).toFixed(2) : "0.00";
  const avgTemp = records.length > 0 ? (records.reduce((acc, r) => acc + (parseFloat(r.temp_val) || 0), 0) / records.length).toFixed(1) : "0.0";
  const countAman = records.filter(r => r.status_category === "AMAN").length;
  const countWaspada = records.filter(r => r.status_category === "WASPADA").length;
  const countBahaya = records.filter(r => r.status_category === "BAHAYA").length;
  const safePct = records.length > 0 ? Math.round((countAman / records.length) * 100) : 0;

  let tableRows = "";
  groupedDays.forEach((item, idx) => {
    const seasonText = (item.season && String(item.season).toUpperCase() === "KEMARAU") ? "Kemarau" : "Penghujan";

    // Pagi
    const pagiDO = item.pagi ? formatParamVal(item.pagi.do_val) : "-";
    const pagiPH = item.pagi ? formatParamVal(item.pagi.ph_val) : "-";
    const pagiTemp = item.pagi ? `${formatParamVal(item.pagi.temp_val)}°C` : "-";
    const pagiBadge = item.pagi ? `<span class="badge-status badge-${item.pagi.status_category}">${item.pagi.status_category}</span>` : "-";

    // Sore
    const soreDO = item.sore ? formatParamVal(item.sore.do_val) : "-";
    const sorePH = item.sore ? formatParamVal(item.sore.ph_val) : "-";
    const soreTemp = item.sore ? `${formatParamVal(item.sore.temp_val)}°C` : "-";
    const soreBadge = item.sore ? `<span class="badge-status badge-${item.sore.status_category}">${item.sore.status_category}</span>` : "-";

    // Status Harian
    let dayStatus = "-";
    if ((item.pagi && item.pagi.status_category === "BAHAYA") || (item.sore && item.sore.status_category === "BAHAYA")) {
      dayStatus = "BAHAYA";
    } else if ((item.pagi && item.pagi.status_category === "WASPADA") || (item.sore && item.sore.status_category === "WASPADA")) {
      dayStatus = "WASPADA";
    } else if (item.pagi || item.sore) {
      dayStatus = "AMAN";
    }
    const dayBadge = dayStatus !== "-" ? `<span class="badge-status badge-${dayStatus}">${dayStatus}</span>` : "-";

    let actionTag = "Rutin";
    if (item.actionTaken === 1) {
      actionTag = "Selesai";
    } else if (dayStatus === "BAHAYA" || dayStatus === "WASPADA") {
      actionTag = "Belum";
    }

    tableRows += `
      <tr>
        <td style="text-align: center; font-weight: 700;">${idx + 1}</td>
        <td style="text-align: center; font-weight: 800; color: #0284c7; white-space: nowrap;">Hari ke-${item.docDays}</td>
        <td style="text-align: center; white-space: nowrap;">${formatDateOnly(item.dateStr)}</td>
        <td><strong>${escapeHtml(item.pondName)}</strong></td>
        <td style="text-align: center; font-size: 7.8pt;">${seasonText}</td>
        
        <!-- PAGI -->
        <td style="text-align: center; font-weight: 700;">${pagiDO}</td>
        <td style="text-align: center;">${pagiPH}</td>
        <td style="text-align: center;">${pagiTemp}</td>
        <td style="text-align: center;">${pagiBadge}</td>

        <!-- SORE -->
        <td style="text-align: center; font-weight: 700;">${soreDO}</td>
        <td style="text-align: center;">${sorePH}</td>
        <td style="text-align: center;">${soreTemp}</td>
        <td style="text-align: center;">${soreBadge}</td>

        <!-- STATUS & SOP -->
        <td style="text-align: center;">${dayBadge}</td>
        <td style="text-align: center;">${actionTag}</td>
        <td style="text-align: center; font-size: 8pt;">${escapeHtml(item.operator)}</td>
      </tr>
    `;
  });

  const pdfHtml = `
    <!DOCTYPE html>
    <html lang="id">
    <head>
      <meta charset="UTF-8">
      <title>Laporan Kualitas Air Harian - TambakGuard</title>
      <style>
        @page {
          size: A4 landscape;
          margin: 8mm 10mm;
        }
        * { box-sizing: border-box; margin: 0; padding: 0; font-family: 'Segoe UI', -apple-system, BlinkMacSystemFont, Arial, sans-serif; }
        body { color: #0f172a; background: #ffffff; font-size: 9.5pt; line-height: 1.35; padding: 14px 18px; }

        .no-print-bar {
          position: sticky; top: 0; left: 0; right: 0;
          background: #0c48a1; color: white; padding: 10px 18px;
          display: flex; justify-content: space-between; align-items: center;
          border-radius: 8px; margin-bottom: 16px; box-shadow: 0 4px 14px rgba(12, 72, 161, 0.25);
          z-index: 9999;
        }
        .no-print-bar span { font-weight: 700; font-size: 0.95rem; }
        .no-print-bar button {
          border: none; padding: 8px 16px; border-radius: 6px; font-weight: 700; cursor: pointer; font-family: inherit; font-size: 0.88rem;
        }
        .btn-print { background: #0284c7; color: white; }
        .btn-print:hover { background: #0369a1; }
        .btn-close { background: rgba(255,255,255,0.2); color: white; margin-left: 8px; }
        .btn-close:hover { background: rgba(255,255,255,0.3); }

        /* KOP SURAT */
        .report-header {
          display: flex; align-items: center; justify-content: space-between;
          border-bottom: 2.5px solid #0c48a1; padding-bottom: 10px; margin-bottom: 12px;
        }
        .brand-title { font-size: 16pt; font-weight: 800; color: #0c48a1; letter-spacing: 0.5px; }
        .brand-subtitle { font-size: 8.5pt; color: #475569; margin-top: 2px; }
        .doc-meta { text-align: right; font-size: 8pt; color: #64748b; line-height: 1.4; }

        /* INFO GRID */
        .info-grid {
          display: grid; grid-template-columns: 1fr 1fr; gap: 8px;
          background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px;
          padding: 10px 14px; margin-bottom: 12px; font-size: 8.5pt;
        }
        .info-row { display: flex; margin-bottom: 3px; }
        .info-label { width: 140px; font-weight: 700; color: #475569; }
        .info-val { font-weight: 700; color: #0f172a; }

        /* KPI GRID */
        .kpi-grid {
          display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px;
          margin-bottom: 14px;
        }
        .kpi-card {
          background: #ffffff; border: 1.5px solid #e2e8f0; border-radius: 8px;
          padding: 8px 12px; text-align: center;
        }
        .kpi-title { font-size: 7.2pt; font-weight: 700; color: #64748b; text-transform: uppercase; }
        .kpi-val { font-size: 12pt; font-weight: 800; color: #0c48a1; margin: 2px 0; }
        .kpi-sub { font-size: 7.2pt; color: #059669; font-weight: 700; }

        /* TABEL DATA */
        table.data-table-print {
          width: 100%; border-collapse: collapse; margin-bottom: 14px; font-size: 8pt;
        }
        table.data-table-print th {
          background: #0c48a1; color: #ffffff; padding: 6px 4px; font-weight: 700;
          border: 1px solid #0369a1; text-align: center; white-space: nowrap;
        }
        table.data-table-print td {
          padding: 5px 4px; border: 1px solid #cbd5e1; vertical-align: middle;
        }
        table.data-table-print tr:nth-child(even) { background: #f8fafc; }
        .badge-status {
          display: inline-block; padding: 2px 5px; border-radius: 4px; font-weight: 800; font-size: 7pt; text-align: center;
        }
        .badge-AMAN { background: #d1fae5; color: #065f46; }
        .badge-WASPADA { background: #fef3c7; color: #92400e; }
        .badge-BAHAYA { background: #fee2e2; color: #991b1b; }

        /* PENGESAHAN */
        .signature-section {
          display: grid; grid-template-columns: 1fr 1fr; gap: 40px;
          margin-top: 18px; page-break-inside: avoid;
        }
        .sig-box { text-align: center; font-size: 8.5pt; }
        .sig-line { margin-top: 45px; border-bottom: 1.5px solid #334155; width: 60%; margin-left: auto; margin-right: auto; }
        .sig-title { font-weight: 700; margin-top: 4px; color: #0f172a; }

        /* FOOTER */
        .report-footer {
          margin-top: 14px; padding-top: 8px; border-top: 1px solid #e2e8f0;
          font-size: 7.2pt; color: #64748b; text-align: center;
        }

        @media print {
          .no-print-bar { display: none !important; }
          body { padding: 0 !important; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
          table.data-table-print th { background: #0c48a1 !important; color: #ffffff !important; }
          .badge-AMAN { background: #d1fae5 !important; color: #065f46 !important; }
          .badge-WASPADA { background: #fef3c7 !important; color: #92400e !important; }
          .badge-BAHAYA { background: #fee2e2 !important; color: #991b1b !important; }
        }
      </style>
    </head>
    <body>
      <div class="no-print-bar">
        <span>Pratinjau Dokumen PDF Laporan Kualitas Air Tambak (Format Harian Sesi Pagi & Sore)</span>
        <div>
          <button class="btn-print" onclick="window.print()">Simpan Sebagai PDF / Cetak</button>
          <button class="btn-close" onclick="window.close()">Tutup</button>
        </div>
      </div>

      <!-- KOP RESMI LAPORAN -->
      <div class="report-header">
        <div>
          <h1 class="brand-title">TAMBAKGUARD</h1>
          <p class="brand-subtitle">Laporan Hasil Monitoring Kualitas Air Tambak & Mitigasi Operasional SOP (Format Harian: Sesi Pagi & Sore)</p>
        </div>
        <div class="doc-meta">
          <div><strong>No. Dokumen:</strong> ${docId}</div>
          <div><strong>Tanggal Cetak:</strong> ${printDate}</div>
          <div><strong>Format:</strong> Terurut Hari Budidaya (DOC)</div>
        </div>
      </div>

      <!-- INFORMASI KOLAM & RENTANG -->
      <div class="info-grid">
        <div>
          <div class="info-row"><span class="info-label">Petak Kolam:</span><span class="info-val">${escapeHtml(pondInfo.name)}</span></div>
          <div class="info-row"><span class="info-label">Kode Petak:</span><span class="info-val">${escapeHtml(pondInfo.code || '-')}</span></div>
          <div class="info-row"><span class="info-label">Luas / DOC Terkini:</span><span class="info-val">${pondInfo.area_m2} m² • Hari ke-${pondInfo.shrimp_age_days}</span></div>
        </div>
        <div>
          <div class="info-row"><span class="info-label">Rentang Waktu:</span><span class="info-val">${rangeLabel}</span></div>
          <div class="info-row"><span class="info-label">Total Data:</span><span class="info-val">${groupedDays.length} Hari Budidaya (${records.length} Sesi Ukur)</span></div>
          <div class="info-row"><span class="info-label">Petugas Pencatat:</span><span class="info-val">${escapeHtml(userName)} (${userRole})</span></div>
        </div>
      </div>

      <!-- RINGKASAN METRIK KPI -->
      <div class="kpi-grid">
        <div class="kpi-card">
          <div class="kpi-title">Rata-rata Oksigen (DO)</div>
          <div class="kpi-val">${avgDO} <span style="font-size:8pt;">mg/L</span></div>
          <div class="kpi-sub">Batas Ideal: ≥ 5.0 mg/L</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-title">Rata-rata pH Air</div>
          <div class="kpi-val">${avgPH}</div>
          <div class="kpi-sub">Batas Ideal: 7.5 - 8.5</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-title">Rata-rata Suhu</div>
          <div class="kpi-val">${avgTemp} <span style="font-size:8pt;">°C</span></div>
          <div class="kpi-sub">Batas Ideal: 28 - 31.5°C</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-title">Tingkat Kepatuhan Aman</div>
          <div class="kpi-val" style="color: ${safePct >= 70 ? '#059669' : '#d97706'};">${safePct}%</div>
          <div class="kpi-sub">${countAman} Sesi Aman • ${countWaspada} Waspada • ${countBahaya} Bahaya</div>
        </div>
      </div>

      <!-- TABEL DATA LENGKAP -->
      <table class="data-table-print">
        <thead>
          <tr>
            <th rowspan="2" style="width: 28px;">No</th>
            <th rowspan="2" style="width: 75px;">DOC</th>
            <th rowspan="2" style="width: 75px;">Tanggal</th>
            <th rowspan="2" style="width: 95px;">Petak Kolam</th>
            <th rowspan="2" style="width: 85px;">Musim</th>
            <th colspan="4" style="background: #0284c7;">SESI PAGI (06:00)</th>
            <th colspan="4" style="background: #0369a1;">SESI SORE (16:00)</th>
            <th rowspan="2" style="width: 75px;">Status Hari</th>
            <th rowspan="2" style="width: 85px;">Tindakan SOP</th>
            <th rowspan="2" style="width: 95px;">Petugas</th>
          </tr>
          <tr>
            <th style="width: 50px;">DO</th>
            <th style="width: 45px;">pH</th>
            <th style="width: 55px;">Suhu</th>
            <th style="width: 65px;">Status</th>
            <th style="width: 50px;">DO</th>
            <th style="width: 45px;">pH</th>
            <th style="width: 55px;">Suhu</th>
            <th style="width: 65px;">Status</th>
          </tr>
        </thead>
        <tbody>
          ${tableRows}
        </tbody>
      </table>

      <!-- KOLOM PENGESAHAN DOKUMEN -->
      <div class="signature-section">
        <div class="sig-box">
          <p>Disiapkan Oleh:</p>
          <div class="sig-line"></div>
          <p class="sig-title">${escapeHtml(userName)}</p>
          <p style="font-size: 8pt; color: #64748b;">Teknisi Lapangan</p>
        </div>
        <div class="sig-box">
          <p>Mengetahui & Menyetujui:</p>
          <div class="sig-line"></div>
          <p class="sig-title">.....................................................</p>
          <p style="font-size: 8pt; color: #64748b;">Pemilik / Manajer Tambak</p>
        </div>
      </div>

      <!-- CATATAN KAKI -->
      <div class="report-footer">
        <p>Penegasan Batasan: Laporan ini berfokus pada peringatan dini kualitas air lingkungan tambak untuk pencegahan dini, bukan diagnosa klinis pada tubuh udang.</p>
        <p style="margin-top: 3px;">Dokumen ini dicetak otomatis secara elektronik melalui Sistem TambakGuard pada ${printDate}. Format harian: sesi Pagi & Sore disatukan per baris.</p>
      </div>

      <script>
        // Trigger dialog cetak / save PDF otomatis setelah halaman termuat
        window.addEventListener('load', () => {
          setTimeout(() => {
            window.print();
          }, 350);
        });
      </script>
    </body>
    </html>
  `;

  const printWin = window.open("", "_blank");
  if (!printWin) {
    alert("Pop-up diblokir oleh browser. Harap izinkan pop-up pada peramban Anda untuk mengunduh laporan PDF.");
    return;
  }
  printWin.document.open();
  printWin.document.write(pdfHtml);
  printWin.document.close();
}
