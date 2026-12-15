// ============================================================
// TAMBAKGUARD - RIWAYAT & GRAFIK TREN INTERAKTIF
// Menampilkan grafik garis tren naik-turun parameter air
// secara runtut, interaktif, dengan pilihan rentang waktu.
// ============================================================

// State Global Grafik & Riwayat
let currentParam = "do";       // "do" | "ph" | "temp"
let currentTimeRange = "all";  // "7" | "14" | "30" | "all"
let pointCoordinates = [];     // Menyimpan posisi piksel titik pada canvas untuk hit-testing hover
let hoveredPointIndex = null;  // Indeks titik yang sedang disorot kursor
let cachedChronological = [];  // Cache data berurutan untuk render ulang cepat
let isFilterInitialized = false;
let lastPondsSignature = "";
let activeTableRecords = [];
let tableDisplayLimit = 15;
let selectedExportTimeRange = "all";

// Konfigurasi Parameter Kualitas Air & Ambang Batas
const PARAM_CONFIG = {
  do: {
    key: "do_val",
    name: "Oksigen Terlarut (DO)",
    shortName: "DO",
    unit: "mg/L",
    icon: "",
    color: "#0284c7",
    accentBg: "#e0f2fe",
    gradientStart: "rgba(2, 132, 199, 0.32)",
    gradientEnd: "rgba(2, 132, 199, 0.02)",
    stepY: 1.0,
    minAbs: 0.0,
    thresholds: [
      { label: "Batas Aman (≥ 5.0)", value: 5.0, color: "#059669", type: "safe" },
      { label: "Batas Bahaya (< 3.5)", value: 3.5, color: "#dc2626", type: "danger" }
    ],
    statusFn: (val, season) => {
      const isKemarau = season === "KEMARAU";
      const dangerLow = isKemarau ? 3.8 : 3.5;
      const safeMin = isKemarau ? 5.0 : 4.8;
      if (val < dangerLow || val > (isKemarau ? 8.8 : 10.0)) return "BAHAYA";
      if (val < safeMin || val > 8.5) return "WASPADA";
      return "AMAN";
    }
  },
  ph: {
    key: "ph_val",
    name: "Derajat Keasaman (pH)",
    shortName: "pH",
    unit: "pH",
    icon: "",
    color: "#7c3aed",
    accentBg: "#f3e8ff",
    gradientStart: "rgba(124, 58, 237, 0.32)",
    gradientEnd: "rgba(124, 58, 237, 0.02)",
    stepY: 0.5,
    minAbs: 5.0,
    thresholds: [
      { label: "Batas Atas Aman (8.5)", value: 8.5, color: "#059669", type: "safe" },
      { label: "Batas Bawah Aman (7.5)", value: 7.5, color: "#059669", type: "safe" },
      { label: "Batas Kritis Asam (7.0)", value: 7.0, color: "#dc2626", type: "danger" }
    ],
    statusFn: (val, season) => {
      const isKemarau = season === "KEMARAU";
      const dangerLow = isKemarau ? 7.2 : 7.0;
      const dangerHigh = isKemarau ? 8.8 : 8.7;
      const safeMin = 7.5;
      const safeMax = isKemarau ? 8.5 : 8.4;
      if (val < dangerLow || val > dangerHigh) return "BAHAYA";
      if (val < safeMin || val > safeMax) return "WASPADA";
      return "AMAN";
    }
  },
  temp: {
    key: "temp_val",
    name: "Suhu Air Kolam",
    shortName: "Suhu",
    unit: "°C",
    icon: "",
    color: "#ea580c",
    accentBg: "#ffedd5",
    gradientStart: "rgba(234, 88, 12, 0.32)",
    gradientEnd: "rgba(234, 88, 12, 0.02)",
    stepY: 2.0,
    minAbs: 20.0,
    thresholds: [
      { label: "Batas Atas Aman (31.5°C)", value: 31.5, color: "#059669", type: "safe" },
      { label: "Batas Bawah Aman (27.5°C)", value: 27.5, color: "#059669", type: "safe" },
      { label: "Batas Dingin Kritis (26.0°C)", value: 26.0, color: "#dc2626", type: "danger" }
    ],
    statusFn: (val, season) => {
      if (val < 26.0 || val > 33.0) return "BAHAYA";
      if (val < 27.5 || val > 31.5) return "WASPADA";
      return "AMAN";
    }
  }
};

function initRiwayat() {
  const user = requireAuth();
  if (user && isAdminUser(user)) {
    window.location.href = "admin.html";
    return;
  }
  initNavbar("riwayat");
  updateViewerIdentity();
  setupFilterAndLoad();
  setupCanvasInteractivity();

  // Muat ulang grafik & tabel riwayat secara otomatis saat sinkronisasi cloud selesai
  window.addEventListener("tg:data-synced", () => {
    setupFilterAndLoad();
  });

  const triggerSync = () => {
    if (typeof syncAllWithSupabase === "function") {
      syncAllWithSupabase().catch(() => {});
    }
  };
  window.addEventListener("tg:sync-ready", triggerSync);
  if (typeof requestIdleCallback === "function") {
    requestIdleCallback(triggerSync, { timeout: 3000 });
  } else {
    setTimeout(triggerSync, 1000);
  }
}

function updateViewerIdentity() {
  const user = getCurrentUser();
  if (!user) return;

  const roleText = formatUserRole(user.role);
  const isOwner = roleText === "Pemilik Tambak";

  const nameEl = document.getElementById("riwayat-user-name");
  const roleEl = document.getElementById("riwayat-user-role");
  const captionEl = document.getElementById("riwayat-role-caption");

  if (nameEl) nameEl.textContent = user.name;
  if (roleEl) {
    roleEl.textContent = roleText;
    roleEl.className = `operator-role-tag ${isOwner ? 'tag-pemilik' : 'tag-teknisi'}`;
  }
  if (captionEl) {
    captionEl.textContent = isOwner
      ? "Mode Pengawasan Pemilik: Memantau riwayat kualitas air seluruh petak tambak"
      : "Mode Teknisi: Log riwayat hasil pengukuran lapangan dan status tindakan SOP";
  }
}

function setupFilterAndLoad(preserveSelection = true) {
  const ponds = getStorePonds();
  const filterSelect = document.getElementById("filter-pond-select");
  if (!filterSelect) return;

  const currentSignature = ponds.map(p => `${p.id}:${p.name}`).join("|");

  // Hanya susun ulang opsi jika belum diinisialisasi atau daftar kolam benar-benar berubah
  if (!isFilterInitialized || currentSignature !== lastPondsSignature) {
    const prevValue = preserveSelection
      ? (isFilterInitialized
          ? filterSelect.value
          : (new URLSearchParams(window.location.search).get("pond") || filterSelect.value || ""))
      : "";

    let optionsHtml = `<option value="">Semua Petak Kolam</option>`;
    ponds.forEach(p => {
      if (p && p.name) {
        optionsHtml += `<option value="${p.id}">${escapeHtml(p.name)}</option>`;
      }
    });

    filterSelect.innerHTML = optionsHtml;
    lastPondsSignature = currentSignature;

    // Pulihkan nilai pilihan sebelumnya agar filter tidak ter-reset secara tiba-tiba
    if (prevValue) {
      const hasOption = Array.from(filterSelect.options).some(opt => opt.value === String(prevValue));
      if (hasOption) {
        filterSelect.value = String(prevValue);
      } else {
        const matchedPond = ponds.find(p => String(p.name).trim().toLowerCase() === String(prevValue).trim().toLowerCase());
        if (matchedPond) {
          filterSelect.value = String(matchedPond.id);
        }
      }
    }
  }

  // Pasang event listener hanya sekali agar tidak terjadi duplikasi pemanggilan saat sinkronisasi
  if (!isFilterInitialized) {
    filterSelect.addEventListener("change", () => {
      hoveredPointIndex = null;
      hideTooltip();
      renderData();
    });

    // Resize canvas responsif saat ukuran jendela berubah
    window.addEventListener("resize", debounce(() => {
      if (cachedChronological) {
        renderTrendCanvas(cachedChronological);
      }
    }, 120));

    isFilterInitialized = true;
  }

  renderData();
}

// Beralih Tab Parameter (DO, pH, Suhu)
function switchChartParam(paramKey) {
  if (!PARAM_CONFIG[paramKey]) return;
  currentParam = paramKey;

  document.querySelectorAll(".param-btn").forEach(btn => {
    if (btn.getAttribute("data-param") === paramKey) {
      btn.classList.add("active");
    } else {
      btn.classList.remove("active");
    }
  });

  hoveredPointIndex = null;
  hideTooltip();
  renderData();
}

// Beralih Pilihan Rentang Waktu (7 Hari, 14 Hari, 30 Hari, Semua)
function switchTimeRange(rangeKey) {
  currentTimeRange = rangeKey;

  document.querySelectorAll(".time-pill-btn").forEach(btn => {
    if (btn.getAttribute("data-range") === rangeKey) {
      btn.classList.add("active");
    } else {
      btn.classList.remove("active");
    }
  });

  hoveredPointIndex = null;
  hideTooltip();
  renderData();
}

// Filter Catatan Berdasarkan Rentang Waktu
function filterRecordsByTimeRange(records, range) {
  if (range === "all" || !range || records.length === 0) return records;
  const days = parseInt(range, 10);
  if (isNaN(days)) return records;

  // Tentukan waktu acuan (waktu data terbaru atau waktu saat ini)
  let maxTimestamp = Date.now();
  records.forEach(r => {
    const t = new Date(r.measured_at).getTime();
    if (!isNaN(t) && t > maxTimestamp) {
      maxTimestamp = t;
    }
  });

  const cutoff = maxTimestamp - (days * 24 * 60 * 60 * 1000);
  return records.filter(r => {
    const t = new Date(r.measured_at).getTime();
    return isNaN(t) || t >= cutoff;
  });
}

function renderData() {
  const filterSelect = document.getElementById("filter-pond-select");
  const selectedPondId = filterSelect ? filterSelect.value : "";

  hoveredPointIndex = null;
  hideTooltip();

  // Pengukuran sudah terdeduplikasi dari modul store
  let records = getStoreMeasurements();

  // Filter 1: Berdasarkan Petak Kolam (pencocokan berdasarkan ID kolam, kode kolam, atau nama kolam)
  if (selectedPondId) {
    const allPonds = getStorePonds();
    const activePond = allPonds.find(p => String(p.id) === String(selectedPondId) || (p.code && String(p.code).trim().toUpperCase() === String(selectedPondId).trim().toUpperCase()));
    records = records.filter(m => {
      if (typeof matchMeasurementToPond === "function" && activePond) {
        return matchMeasurementToPond(m, activePond, allPonds);
      }
      const mPondId = String(m.pond_id !== undefined && m.pond_id !== null ? m.pond_id : "");
      if (mPondId === String(selectedPondId)) return true;
      if (activePond && m.pond_name && String(m.pond_name).trim().toLowerCase() === String(activePond.name).trim().toLowerCase()) return true;
      return false;
    });
  }

  // Filter 2: Berdasarkan Rentang Waktu
  records = filterRecordsByTimeRange(records, currentTimeRange);

  // Label Rentang Waktu untuk Counter
  let rangeLabel = "Semua Waktu";
  if (currentTimeRange === "7") rangeLabel = "7 Hari Terakhir";
  else if (currentTimeRange === "14") rangeLabel = "14 Hari Terakhir";
  else if (currentTimeRange === "30") rangeLabel = "30 Hari Terakhir";

  const countEl = document.getElementById("log-count-text");
  if (countEl) {
    countEl.textContent = `Menampilkan ${records.length} catatan pengukuran (${rangeLabel})`;
  }

  // Urutkan data secara kronologis (terlama ke terbaru) satu kali
  const chronological = [...records].sort((a, b) => {
    return typeof compareMeasurementsByDay === "function"
      ? compareMeasurementsByDay(a, b, true)
      : new Date(a.measured_at).getTime() - new Date(b.measured_at).getTime();
  });
  cachedChronological = chronological;

  // Tabel: Urutan terbaru di atas secara instan (kebalikan urutan kronologis)
  const sortedTableRecords = [...chronological].reverse();
  renderTable(sortedTableRecords);

  renderChartSection(chronological);
}

// Render Bagian Grafik, Header, Quick Stats, & Legenda
function renderChartSection(chronologicalRecords) {
  const cfg = PARAM_CONFIG[currentParam];
  if (!cfg) return;

  // 1. Perbarui Judul & Subtitle Grafik
  const titleEl = document.getElementById("chart-main-title");
  const subEl = document.getElementById("chart-sub-title");
  if (titleEl) {
    titleEl.textContent = `Grafik Tren Fluktuasi ${cfg.name}`;
  }

  const filterSelect = document.getElementById("filter-pond-select");
  let selectedPondName = "Semua Petak Kolam";
  if (filterSelect && filterSelect.value && filterSelect.selectedIndex >= 0 && filterSelect.options[filterSelect.selectedIndex]) {
    selectedPondName = filterSelect.options[filterSelect.selectedIndex].text;
  }

  if (subEl) {
    subEl.textContent = `${selectedPondName} • ${chronologicalRecords.length} titik pengukuran terdata`;
  }

  // 2. Perbarui Quick Metric Stats Card (Nilai Terkini, Rata-Rata, Max, Min)
  updateQuickStats(chronologicalRecords, cfg);

  // 3. Perbarui Legenda Dinamis
  updateDynamicLegend(cfg);

  // 4. Gambar Grafik Garis pada Canvas menggunakan requestAnimationFrame agar rendering awal halaman tidak terblokir
  requestAnimationFrame(() => {
    renderTrendCanvas(chronologicalRecords);
  });
}

// Perbarui Nilai Kartu Statistik Cepat
function updateQuickStats(records, cfg) {
  const currentValEl = document.getElementById("stat-current-val");
  const trendIndEl = document.getElementById("stat-trend-indicator");
  const avgValEl = document.getElementById("stat-avg-val");
  const maxValEl = document.getElementById("stat-max-val");
  const minValEl = document.getElementById("stat-min-val");

  const values = records && records.length > 0
    ? records.map(r => Number(r[cfg.key])).filter(v => !isNaN(v) && v !== null && isFinite(v))
    : [];

  if (!records || records.length === 0 || values.length === 0) {
    if (currentValEl) currentValEl.textContent = "--";
    if (trendIndEl) {
      trendIndEl.textContent = "--";
      trendIndEl.className = "trend-badge trend-neutral";
    }
    if (avgValEl) avgValEl.textContent = "--";
    if (maxValEl) maxValEl.textContent = "--";
    if (minValEl) minValEl.textContent = "--";
    return;
  }

  const latestRec = records[records.length - 1];
  const rawLatest = Number(latestRec[cfg.key]);
  const latestVal = (!isNaN(rawLatest) && isFinite(rawLatest)) ? rawLatest : values[values.length - 1];

  // Hitung Arah Tren dibanding catatan sebelumnya
  let trendText = "Perdana";
  let trendClass = "trend-neutral";

  if (records.length >= 2) {
    const prevVal = Number(records[records.length - 2][cfg.key]);
    if (!isNaN(latestVal) && !isNaN(prevVal) && isFinite(prevVal)) {
      const diff = latestVal - prevVal;
      const diffFormatted = formatParamVal(Math.abs(diff));

      if (diff > 0.005) {
        trendText = `+${diffFormatted} ${cfg.unit} (Naik)`;
        trendClass = "trend-up";
      } else if (diff < -0.005) {
        trendText = `-${diffFormatted} ${cfg.unit} (Turun)`;
        trendClass = "trend-down";
      } else {
        trendText = `Stabil`;
        trendClass = "trend-neutral";
      }
    }
  }

  const sum = values.reduce((a, b) => a + b, 0);
  const avg = sum / values.length;
  const max = Math.max(...values);
  const min = Math.min(...values);

  if (currentValEl) currentValEl.textContent = `${formatParamVal(latestVal)} ${cfg.unit}`;
  if (trendIndEl) {
    trendIndEl.textContent = trendText;
    trendIndEl.className = `trend-badge ${trendClass}`;
  }
  if (avgValEl) avgValEl.textContent = `${formatParamVal(avg)} ${cfg.unit}`;
  if (maxValEl) maxValEl.textContent = `${formatParamVal(max)} ${cfg.unit}`;
  if (minValEl) minValEl.textContent = `${formatParamVal(min)} ${cfg.unit}`;
}

// Perbarui Legenda Ambang Batas
function updateDynamicLegend(cfg) {
  const legendWrap = document.getElementById("chart-dynamic-legend");
  if (!legendWrap) return;

  let html = `
    <span class="legend-chip">
      <span class="legend-dot-circle" style="background:${cfg.color};"></span>
      Nilai ${cfg.shortName} (${cfg.unit})
    </span>
  `;

  cfg.thresholds.forEach(t => {
    html += `
      <span class="legend-chip">
        <span class="legend-line-dashed" style="border-color:${t.color};"></span>
        ${t.label}
      </span>
    `;
  });

  legendWrap.innerHTML = html;
}

// Render Grafik Tren Menggunakan HTML5 Canvas dengan HiDPI
function renderTrendCanvas(records) {
  const canvas = document.getElementById("trend-canvas");
  const emptyStateEl = document.getElementById("chart-empty-state");
  if (!canvas) return;

  // Jika tidak ada data sama sekali dalam rentang ini
  if (!records || records.length === 0) {
    canvas.style.display = "none";
    if (emptyStateEl) {
      emptyStateEl.style.display = "flex";
      const filterSelect = document.getElementById("filter-pond-select");
      let pondLabel = "kolam ini";
      if (filterSelect && filterSelect.value && filterSelect.selectedIndex >= 0 && filterSelect.options[filterSelect.selectedIndex]) {
        pondLabel = filterSelect.options[filterSelect.selectedIndex].text;
      }
      const descEl = document.getElementById("chart-empty-desc");
      if (descEl) {
        descEl.textContent = (pondLabel && pondLabel !== "Semua Petak Kolam")
          ? `Belum ada catatan pengukuran untuk ${pondLabel} pada rentang waktu ini.`
          : "Tidak ditemukan catatan pengukuran pada rentang waktu atau kolam ini.";
      }
    }
    pointCoordinates = [];
    return;
  }

  canvas.style.display = "block";
  if (emptyStateEl) emptyStateEl.style.display = "none";

  const wrapper = document.getElementById("chart-canvas-wrapper");
  const displayWidth = Math.max(320, wrapper ? wrapper.clientWidth : 800);
  const displayHeight = window.innerWidth <= 768 ? 220 : 280;

  // HiDPI Scaling (Retina Display Crispiness) - hanya ubah jika ukuran berubah agar tidak memicu layout invalidation
  const dpr = window.devicePixelRatio || 1;
  const targetWidth = Math.round(displayWidth * dpr);
  const targetHeight = Math.round(displayHeight * dpr);

  if (canvas.width !== targetWidth || canvas.height !== targetHeight) {
    canvas.width = targetWidth;
    canvas.height = targetHeight;
    canvas.style.width = displayWidth + "px";
    canvas.style.height = displayHeight + "px";
  }

  const ctx = canvas.getContext("2d");
  ctx.resetTransform();
  ctx.scale(dpr, dpr);

  ctx.clearRect(0, 0, displayWidth, displayHeight);

  // Background bersih
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, displayWidth, displayHeight);

  const cfg = PARAM_CONFIG[currentParam];
  const values = records.map(r => Number(r[cfg.key]));
  const validValues = values.filter(v => !isNaN(v) && v !== null && isFinite(v));

  const padding = {
    top: 36,
    right: window.innerWidth <= 768 ? 20 : 36,
    bottom: 46,
    left: window.innerWidth <= 768 ? 44 : 56
  };
  const plotWidth = Math.max(10, displayWidth - padding.left - padding.right);
  const plotHeight = Math.max(10, displayHeight - padding.top - padding.bottom);

  // Hitung Skala Sumbu Y secara Dinamis
  let dataMin = validValues.length > 0 ? Math.min(...validValues) : 0;
  let dataMax = validValues.length > 0 ? Math.max(...validValues) : 10;

  cfg.thresholds.forEach(t => {
    dataMin = Math.min(dataMin, t.value);
    dataMax = Math.max(dataMax, t.value);
  });

  // Tambahkan margin 15% atas & bawah
  const span = Math.max(dataMax - dataMin, cfg.stepY * 2);
  let minY = Math.floor((dataMin - span * 0.15) / cfg.stepY) * cfg.stepY;
  let maxY = Math.ceil((dataMax + span * 0.15) / cfg.stepY) * cfg.stepY;
  if (cfg.minAbs !== undefined) minY = Math.max(cfg.minAbs, minY);
  if (minY >= maxY) maxY = minY + cfg.stepY * 2;

  const getY = (val) => {
    const num = Number(val);
    if (isNaN(num) || !isFinite(num)) return padding.top + plotHeight;
    const clamped = Math.max(minY, Math.min(maxY, num));
    return padding.top + plotHeight - ((clamped - minY) / (maxY - minY)) * plotHeight;
  };

  const getX = (idx, total) => {
    if (total <= 1) return padding.left + plotWidth / 2;
    return padding.left + (idx / (total - 1)) * plotWidth;
  };

  // 1. Grid Horisontal & Label Sumbu Y
  ctx.lineWidth = 1;
  const numSteps = Math.min(6, Math.max(3, Math.round((maxY - minY) / cfg.stepY)));
  const yIncrement = (maxY - minY) / numSteps;

  for (let step = 0; step <= numSteps; step++) {
    const val = minY + step * yIncrement;
    const yPos = getY(val);

    ctx.beginPath();
    ctx.strokeStyle = "#f1f5f9";
    ctx.moveTo(padding.left, yPos);
    ctx.lineTo(displayWidth - padding.right, yPos);
    ctx.stroke();

    ctx.fillStyle = "#94a3b8";
    ctx.font = "600 10px 'Plus Jakarta Sans', sans-serif";
    ctx.textAlign = "right";
    const labelText = Number(val).toFixed(cfg.key === "ph" ? 1 : 1);
    ctx.fillText(`${labelText}`, padding.left - 8, yPos + 3.5);
  }

  // 2. Garis Ambang Batas (Thresholds)
  cfg.thresholds.forEach(t => {
    const yThresh = getY(t.value);
    if (yThresh >= padding.top && yThresh <= padding.top + plotHeight) {
      ctx.beginPath();
      ctx.setLineDash([5, 4]);
      ctx.strokeStyle = t.color;
      ctx.lineWidth = 1.4;
      ctx.moveTo(padding.left, yThresh);
      ctx.lineTo(displayWidth - padding.right, yThresh);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = t.color;
      ctx.font = "bold 9.5px 'Plus Jakarta Sans', sans-serif";
      ctx.textAlign = "right";
      ctx.fillText(t.label, displayWidth - padding.right, yThresh - 4);
    }
  });

  // 3. Simpan Koordinat Titik untuk Interaksi & Hover
  pointCoordinates = [];
  records.forEach((rec, idx) => {
    const rawVal = Number(rec[cfg.key]);
    const val = (!isNaN(rawVal) && isFinite(rawVal)) ? rawVal : 0;
    const x = getX(idx, records.length);
    const y = getY(val);
    const status = cfg.statusFn(val, rec.season);

    let statusColor = "#059669"; // AMAN
    if (status === "WASPADA") statusColor = "#d97706";
    else if (status === "BAHAYA") statusColor = "#dc2626";

    pointCoordinates.push({
      index: idx,
      record: rec,
      val: val,
      status: status,
      statusColor: statusColor,
      x: x,
      y: y
    });
  });

  // 4. Area Gradient & Garis Tren (Jika >= 2 data)
  if (records.length >= 2) {
    // Gradient Fill di bawah kurva
    ctx.beginPath();
    pointCoordinates.forEach((pt, idx) => {
      if (idx === 0) ctx.moveTo(pt.x, pt.y);
      else ctx.lineTo(pt.x, pt.y);
    });
    ctx.lineTo(pointCoordinates[pointCoordinates.length - 1].x, padding.top + plotHeight);
    ctx.lineTo(pointCoordinates[0].x, padding.top + plotHeight);
    ctx.closePath();

    const grad = ctx.createLinearGradient(0, padding.top, 0, padding.top + plotHeight);
    grad.addColorStop(0, cfg.gradientStart);
    grad.addColorStop(1, cfg.gradientEnd);
    ctx.fillStyle = grad;
    ctx.fill();

    // Garis Utama Tren Naik-Turun
    ctx.beginPath();
    pointCoordinates.forEach((pt, idx) => {
      if (idx === 0) ctx.moveTo(pt.x, pt.y);
      else ctx.lineTo(pt.x, pt.y);
    });
    ctx.strokeStyle = cfg.color;
    ctx.lineWidth = 3;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.stroke();
  } else if (records.length === 1) {
    // Garis bantu horizontal untuk 1 data
    const single = pointCoordinates[0];
    ctx.beginPath();
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = "#cbd5e1";
    ctx.moveTo(padding.left, single.y);
    ctx.lineTo(displayWidth - padding.right, single.y);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // 5. Gambar Titik-Titik Data (Dots) & Label Sumbu X
  const totalPoints = pointCoordinates.length;
  // Hitung interval label waktu agar tidak bertumpuk
  let labelStep = 1;
  if (totalPoints > 14) labelStep = Math.ceil(totalPoints / 7);
  else if (totalPoints > 8) labelStep = 2;

  pointCoordinates.forEach((pt, idx) => {
    // Titik lingkaran luar & isi warna status
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, 5.5, 0, Math.PI * 2);
    ctx.fillStyle = pt.statusColor;
    ctx.fill();
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // Tampilkan nilai langsung di atas titik jika jumlah titik tidak terlalu padat (<= 12 titik)
    if (totalPoints <= 12) {
      ctx.font = "bold 10px 'Plus Jakarta Sans', sans-serif";
      ctx.fillStyle = "#0f172a";
      ctx.textAlign = "center";
      ctx.fillText(`${formatParamVal(pt.val)}`, pt.x, pt.y - 9);
    }

    // Label Waktu / Sesi pada Sumbu X
    const isStep = (idx % labelStep === 0);
    const isLast = (idx === totalPoints - 1);
    const isTooClose = isLast && (idx % labelStep !== 0) && ((idx % labelStep) < Math.max(1, Math.floor(labelStep * 0.6)));

    if ((isStep || isLast) && !isTooClose) {
      let timeLabel = pt.record.session_period === "SORE" ? "Sore" : "Pagi";
      const doc = pt.record.doc_days || pt.record.shrimp_age_days;
      try {
        const d = new Date(pt.record.measured_at);
        if (!isNaN(d.getTime())) {
          const dd = String(d.getDate()).padStart(2, '0');
          const mm = String(d.getMonth() + 1).padStart(2, '0');
          timeLabel = doc ? `H${doc} ${timeLabel}` : `${dd}/${mm} ${timeLabel}`;
        }
      } catch (e) {}

      ctx.font = "600 10px 'Plus Jakarta Sans', sans-serif";
      ctx.fillStyle = "#64748b";
      ctx.textAlign = "center";
      ctx.fillText(timeLabel, pt.x, displayHeight - padding.bottom + 18);
    }
  });

  // 6. Highlight Titik Saat Disorot (Hover State)
  if (hoveredPointIndex !== null && pointCoordinates[hoveredPointIndex]) {
    const activePt = pointCoordinates[hoveredPointIndex];

    // Garis Pandu Vertikal (Crosshair line)
    ctx.beginPath();
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = "#64748b";
    ctx.lineWidth = 1.2;
    ctx.moveTo(activePt.x, padding.top);
    ctx.lineTo(activePt.x, padding.top + plotHeight);
    ctx.stroke();
    ctx.setLineDash([]);

    // Lingkaran Halo Luar Berdenyut
    ctx.beginPath();
    ctx.arc(activePt.x, activePt.y, 11, 0, Math.PI * 2);
    ctx.fillStyle = activePt.statusColor + "33"; // transparansi 20%
    ctx.fill();

    // Lingkaran Inti Sorot
    ctx.beginPath();
    ctx.arc(activePt.x, activePt.y, 7, 0, Math.PI * 2);
    ctx.fillStyle = activePt.statusColor;
    ctx.fill();
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 2.5;
    ctx.stroke();
  }
}

// SETUP INTERAKTIVITAS: POINTER, TOUCH, & TOOLTIP DETAIL
function setupCanvasInteractivity() {
  const wrapper = document.getElementById("chart-canvas-wrapper");
  const canvas = document.getElementById("trend-canvas");
  if (!canvas || !wrapper) return;

  function handlePointer(clientX, clientY) {
    if (!pointCoordinates || pointCoordinates.length === 0) return;

    const rect = canvas.getBoundingClientRect();
    const mouseX = clientX - rect.left;
    const mouseY = clientY - rect.top;

    // Pastikan kursor berada di dalam batas area canvas
    if (mouseX < 0 || mouseX > rect.width || mouseY < 0 || mouseY > rect.height) {
      if (hoveredPointIndex !== null) {
        hoveredPointIndex = null;
        hideTooltip();
        renderTrendCanvas(cachedChronological);
      }
      return;
    }

    // Cari titik data terdekat secara horizontal
    let closestIdx = 0;
    let minDist = Infinity;

    pointCoordinates.forEach((pt, idx) => {
      const dist = Math.abs(pt.x - mouseX);
      if (dist < minDist) {
        minDist = dist;
        closestIdx = idx;
      }
    });

    // Perbarui hanya jika titik yang disorot berubah agar card tidak berkedip atau hilang tiba-tiba
    if (hoveredPointIndex !== closestIdx) {
      hoveredPointIndex = closestIdx;
      renderTrendCanvas(cachedChronological);
      showTooltip(pointCoordinates[closestIdx], rect);
    }
  }

  // Gunakan wrapper untuk mendeteksi kursor secara stabil
  wrapper.addEventListener("mousemove", (e) => {
    handlePointer(e.clientX, e.clientY);
  });

  wrapper.addEventListener("mouseleave", () => {
    if (hoveredPointIndex !== null) {
      hoveredPointIndex = null;
      hideTooltip();
      renderTrendCanvas(cachedChronological);
    }
  });

  // Dukungan Layar Sentuh Smartphone / Tablet
  wrapper.addEventListener("touchstart", (e) => {
    if (e.touches && e.touches.length > 0) {
      handlePointer(e.touches[0].clientX, e.touches[0].clientY);
    }
  }, { passive: true });

  wrapper.addEventListener("touchmove", (e) => {
    if (e.touches && e.touches.length > 0) {
      handlePointer(e.touches[0].clientX, e.touches[0].clientY);
    }
  }, { passive: true });

  document.addEventListener("touchstart", (e) => {
    if (!wrapper.contains(e.target)) {
      if (hoveredPointIndex !== null) {
        hoveredPointIndex = null;
        hideTooltip();
        renderTrendCanvas(cachedChronological);
      }
    }
  }, { passive: true });
}

// Tampilkan Tooltip Detail Nilai saat Disorot
function showTooltip(pt, canvasRect) {
  const tooltip = document.getElementById("chart-tooltip");
  if (!tooltip || !pt) return;

  const cfg = PARAM_CONFIG[currentParam];
  const rec = pt.record;

  // Format Tanggal & Jam Lengkap
  let dateFormatted = rec.measured_at;
  let timeStr = "";
  try {
    const d = new Date(rec.measured_at);
    if (!isNaN(d.getTime())) {
      const days = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
      const months = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agt", "Sep", "Okt", "Nov", "Des"];
      const dayName = days[d.getDay()];
      const dd = String(d.getDate()).padStart(2, '0');
      const mmName = months[d.getMonth()];
      const yyyy = d.getFullYear();
      const hh = String(d.getHours()).padStart(2, '0');
      const min = String(d.getMinutes()).padStart(2, '0');
      dateFormatted = `${dayName}, ${dd} ${mmName} ${yyyy}`;
      timeStr = `${hh}:${min} WIB`;
    }
  } catch (e) {}

  const sessionLabel = rec.session_period === "SORE" ? "Sore" : "Pagi";
  const seasonBadge = (rec.season && String(rec.season).toUpperCase() === "KEMARAU")
    ? `Musim Kemarau`
    : `Musim Penghujan`;

  // Status Badge
  let statusBadge = `<span class="status-badge status-AMAN">AMAN</span>`;
  if (pt.status === "WASPADA") {
    statusBadge = `<span class="status-badge status-WASPADA">WASPADA</span>`;
  } else if (pt.status === "BAHAYA") {
    statusBadge = `<span class="status-badge status-BAHAYA">BAHAYA</span>`;
  }

  // Hitung perbedaan tren dibanding catatan sebelum titik ini
  let diffNote = "";
  if (pt.index > 0 && pointCoordinates[pt.index - 1]) {
    const prevPt = pointCoordinates[pt.index - 1];
    const diff = pt.val - prevPt.val;
    const diffValStr = formatParamVal(Math.abs(diff));
    if (diff > 0.005) {
      diffNote = `<div class="tt-diff-note tt-diff-up">+${diffValStr} ${cfg.unit} (Naik dibanding sesi sebelumnya)</div>`;
    } else if (diff < -0.005) {
      diffNote = `<div class="tt-diff-note tt-diff-down">-${diffValStr} ${cfg.unit} (Turun dibanding sesi sebelumnya)</div>`;
    } else {
      diffNote = `<div class="tt-diff-note tt-diff-flat">Stabil dibanding sesi sebelumnya</div>`;
    }
  }

  // Parameter Sekunder
  let otherParam1 = { label: "pH Air", val: `${formatParamVal(rec.ph_val)}` };
  let otherParam2 = { label: "Suhu Air", val: `${formatParamVal(rec.temp_val)} °C` };

  if (currentParam === "ph") {
    otherParam1 = { label: "DO (Oksigen)", val: `${formatParamVal(rec.do_val)} mg/L` };
    otherParam2 = { label: "Suhu Air", val: `${formatParamVal(rec.temp_val)} °C` };
  } else if (currentParam === "temp") {
    otherParam1 = { label: "DO (Oksigen)", val: `${formatParamVal(rec.do_val)} mg/L` };
    otherParam2 = { label: "pH Air", val: `${formatParamVal(rec.ph_val)}` };
  }

  tooltip.innerHTML = `
    <div class="tt-header">
      <span class="tt-date">${dateFormatted}</span>
      <span class="tt-session">${sessionLabel} ${timeStr}</span>
    </div>
    <div class="tt-sub-info">
      <strong>${escapeHtml(rec.pond_name)} • Hari ke-${rec.doc_days || rec.shrimp_age_days || 1}</strong>
      <span>${seasonBadge}</span>
    </div>
    <div class="tt-main-stat">
      <span class="tt-main-label">${cfg.name}:</span>
      <div class="tt-val-row">
        <span class="tt-val-big" style="color: ${cfg.color};">${formatParamVal(pt.val)} <small style="font-size:0.75rem;">${cfg.unit}</small></span>
        ${statusBadge}
      </div>
      ${diffNote}
    </div>
    <div class="tt-other-grid">
      <div class="tt-mini-box">
        <span class="tt-mini-label">${otherParam1.label}:</span>
        <span class="tt-mini-val">${otherParam1.val}</span>
      </div>
      <div class="tt-mini-box">
        <span class="tt-mini-label">${otherParam2.label}:</span>
        <span class="tt-mini-val">${otherParam2.val}</span>
      </div>
    </div>
    <div class="tt-footer">
      Operator: ${escapeHtml(cleanUserName(rec.operator_name || "-"))}
    </div>
  `;

  tooltip.style.display = "block";

  // Posisi Tooltip Dinamis (agar tidak terpotong di tepi canvas)
  const ttWidth = tooltip.offsetWidth || 250;
  const ttHeight = tooltip.offsetHeight || 180;

  let leftPos = pt.x + 14;
  if (leftPos + ttWidth > canvasRect.width - 12) {
    leftPos = pt.x - ttWidth - 14;
  }
  leftPos = Math.max(8, Math.min(leftPos, canvasRect.width - ttWidth - 8));

  let topPos = pt.y - (ttHeight / 2);
  topPos = Math.max(8, Math.min(topPos, canvasRect.height - ttHeight - 8));

  tooltip.style.left = `${leftPos}px`;
  tooltip.style.top = `${topPos}px`;
}

function hideTooltip() {
  const tooltip = document.getElementById("chart-tooltip");
  if (tooltip) {
    tooltip.style.display = "none";
  }
}

// Render Baris Riwayat Individual
function renderSingleTableRow(r) {
  let statusBadge = `<span class="status-badge status-AMAN">AMAN</span>`;
  if (r.status_category === "WASPADA") {
    statusBadge = `<span class="status-badge status-WASPADA">WASPADA</span>`;
  } else if (r.status_category === "BAHAYA") {
    statusBadge = `<span class="status-badge status-BAHAYA">BAHAYA</span>`;
  }

  const sessionLabel = r.session_period === "SORE" ? "Sore" : "Pagi";
  const isKemarau = (r.season && String(r.season).toUpperCase() === "KEMARAU");
  const seasonTag = isKemarau
    ? `<span class="badge-season season-kemarau" style="font-size:0.7rem; padding: 2px 6px;">Kemarau</span>`
    : `<span class="badge-season season-penghujan" style="font-size:0.7rem; padding: 2px 6px;">Penghujan</span>`;

  return `
    <tr>
      <td><strong>${formatDateTime(r.measured_at)}</strong></td>
      <td>
        <a href="hasil.html?id=${r.id}" style="color:#0284c7; font-weight:700;">${escapeHtml(r.pond_name)}</a>
        <br>
        <span class="badge-doc" style="font-size:0.68rem; padding:1px 5px; margin-top:3px;">Hari ke-${r.doc_days || r.shrimp_age_days || 1}</span>
      </td>
      <td>
        <div style="display: flex; flex-direction: column; gap: 4px; align-items: flex-start;">
          <span class="badge-role" style="font-size: 0.72rem;">${sessionLabel}</span>
          ${seasonTag}
        </div>
      </td>
      <td><strong>${formatParamVal(r.do_val)}</strong></td>
      <td>${formatParamVal(r.ph_val)}</td>
      <td>${formatParamVal(r.temp_val)}°C</td>
      <td>${statusBadge}</td>
      <td class="text-muted">${escapeHtml(cleanUserName(r.operator_name || "-"))}</td>
      <td>
        <div style="display: flex; align-items: center; gap: 4px; white-space: nowrap;">
          <button type="button" class="btn-table-edit" title="Edit Data Pengukuran" onclick="openEditMeasurementModal('${r.id}')">Edit</button>
          <button type="button" class="btn-table-delete" title="Hapus Data Pengukuran" onclick="handleDeleteMeasurement('${r.id}')">Hapus</button>
        </div>
      </td>
    </tr>
  `;
}

function updateTableLoadMoreControl(visibleCount, totalCount) {
  let btnContainer = document.getElementById("table-load-more-wrap");
  if (!btnContainer) {
    const tableResp = document.querySelector(".table-responsive");
    if (tableResp && tableResp.parentNode) {
      btnContainer = document.createElement("div");
      btnContainer.id = "table-load-more-wrap";
      btnContainer.style.cssText = "display: flex; justify-content: center; align-items: center; padding: 14px 0 6px;";
      tableResp.parentNode.appendChild(btnContainer);
    }
  }
  if (!btnContainer) return;

  if (totalCount <= visibleCount) {
    btnContainer.innerHTML = "";
    btnContainer.style.display = "none";
    return;
  }

  btnContainer.style.display = "flex";
  const remaining = totalCount - visibleCount;
  btnContainer.innerHTML = `
    <button type="button" class="btn-action-outline-blue" onclick="expandAllTableRecords()" style="display: inline-flex; align-items: center; gap: 8px; font-weight: 700; padding: 9px 20px; font-size: 0.86rem; border-radius: 8px; cursor: pointer;">
      <svg width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24"><polyline points="6 9 12 15 18 9"></polyline></svg>
      Tampilkan Seluruh ${totalCount} Catatan Riwayat (+${remaining} Lainnya)
    </button>
  `;
}

function expandAllTableRecords() {
  tableDisplayLimit = activeTableRecords.length;
  renderTable(activeTableRecords, false);
}

// Render Tabel Riwayat secara Bertahap (Progressive Rendering)
function renderTable(records, resetLimit = true) {
  const tbody = document.getElementById("history-table-body");
  if (!tbody) return;

  activeTableRecords = records || [];
  if (resetLimit) {
    tableDisplayLimit = 15;
  }

  if (activeTableRecords.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="9" style="text-align: center; padding: 36px 16px; color: var(--text-muted);">
          <strong>Belum ada catatan pengukuran parameter air</strong>
          <p style="margin: 6px 0 14px; font-size: 0.85rem;">Tidak ada data pengukuran yang cocok dengan filter petak kolam atau rentang waktu yang dipilih.</p>
          <a href="dashboard.html" class="btn-action-primary btn-action-green" style="display: inline-flex; align-items: center; gap: 6px; padding: 8px 16px; font-size: 0.84rem; text-decoration: none;">
            Pilih Kolam di Dashboard
          </a>
        </td>
      </tr>
    `;
    updateTableLoadMoreControl(0, 0);
    return;
  }

  const visible = activeTableRecords.slice(0, tableDisplayLimit);
  tbody.innerHTML = visible.map(renderSingleTableRow).join("");
  updateTableLoadMoreControl(visible.length, activeTableRecords.length);
}

// ============================================================
// LOGIKA EDIT & HAPUS PENGUKURAN PADA HALAMAN RIWAYAT
// ============================================================
async function handleDeleteMeasurement(measId) {
  const m = getStoreMeasurementById(measId);
  const docText = m ? `Hari ke-${m.doc_days || m.shrimp_age_days || 1}` : "";
  const timeText = m ? formatDateTime(m.measured_at) : "";

  if (confirm(`Apakah Anda yakin ingin menghapus data pengukuran ${docText} (${timeText})?\n\nData ini akan otomatis terhapus dari log riwayat, grafik tren, serta dashboard.`)) {
    const res = await deleteStoreMeasurement(measId);
    if (res.success) {
      // Refresh seketika tabel dan grafik
      renderData();
    } else {
      alert(res.error || "Gagal menghapus data pengukuran.");
    }
  }
}

function openEditMeasurementModal(measId) {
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

  const id = document.getElementById("edit-meas-id").value;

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
    // Refresh seketika tabel dan grafik
    renderData();
  } else {
    alert(res.error || "Gagal memperbarui data pengukuran.");
  }
}

// Utilitas Debounce
function debounce(func, wait) {
  let timeout;
  return function executedFunction(...args) {
    const later = () => {
      clearTimeout(timeout);
      func(...args);
    };
    clearTimeout(timeout);
    timeout = setTimeout(later, wait);
  };
}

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

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initRiwayat);
} else {
  initRiwayat();
}


