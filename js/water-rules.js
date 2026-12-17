
var SEASON_RULES = {
  KEMARAU: {
    name: "Musim Kemarau",
    icon: "",
    description: "Ambang batas mengacu pada siklus kemarau (April - Agustus). Suhu stabil hangat, pH cenderung lebih basa, dan DO terjaga.",
    ph: {
      safeMin: 7.5,
      safeMax: 8.5,
      warnLowMin: 7.2,
      warnLowMax: 7.499,
      warnHighMin: 8.501,
      warnHighMax: 8.8,
      dangerLow: 7.2,
      dangerHigh: 8.8,
      placeholder: "8.0",
      guideSafe: "Aman: 7.5 - 8.5",
      guideWarn: "Waspada: 7.2 - 7.4 / 8.6 - 8.8",
      guideDanger: "Bahaya: < 7.2 / > 8.8"
    },
    temp: {
      safeMin: 28.0,
      safeMax: 31.5,
      warnLowMin: 26.0,
      warnLowMax: 27.999,
      warnHighMin: 31.501,
      warnHighMax: 33.0,
      dangerLow: 26.0,
      dangerHigh: 33.0,
      placeholder: "29.2",
      guideSafe: "Aman: 28.0 - 31.5°C",
      guideWarn: "Waspada: 26.0 - 27.9°C / 31.6 - 33.0°C",
      guideDanger: "Bahaya: < 26.0°C / > 33.0°C"
    },
    do: {
      safeMin: 5.0,
      safeMax: 8.5,
      warnLowMin: 3.8,
      warnLowMax: 4.999,
      warnHighMin: 8.501,
      warnHighMax: 8.8,
      dangerLow: 3.8,
      dangerHigh: 8.8,
      placeholder: "5.5",
      guideSafe: "Aman: 5.0 - 8.5",
      guideWarn: "Waspada: 3.8 - 4.9",
      guideDanger: "Bahaya: < 3.8 / > 8.8"
    }
  },
  PENGHUJAN: {
    name: "Musim Penghujan",
    icon: "",
    description: "Ambang batas mengacu pada siklus penghujan (Oktober - Februari). Waspada pengasaman air hujan (pH < 7.0), fluktuasi suhu ekstrem, dan DO kritis < 3.5 mg/L.",
    ph: {
      safeMin: 7.5,
      safeMax: 8.4,
      warnLowMin: 7.0,
      warnLowMax: 7.499,
      warnHighMin: 8.401,
      warnHighMax: 8.7,
      dangerLow: 7.0,
      dangerHigh: 8.7,
      placeholder: "7.6",
      guideSafe: "Aman: 7.5 - 8.4",
      guideWarn: "Waspada: 7.0 - 7.4 / 8.5 - 8.7",
      guideDanger: "Bahaya: < 7.0 / > 8.7"
    },
    temp: {
      safeMin: 27.5,
      safeMax: 31.5,
      warnLowMin: 26.0,
      warnLowMax: 27.499,
      warnHighMin: 31.501,
      warnHighMax: 33.0,
      dangerLow: 26.0,
      dangerHigh: 33.0,
      placeholder: "29.8",
      guideSafe: "Aman: 27.5 - 31.5°C",
      guideWarn: "Waspada: 26.0 - 27.4°C / 31.6 - 33.0°C",
      guideDanger: "Bahaya: < 26.0°C / > 33.0°C"
    },
    do: {
      safeMin: 4.8,
      safeMax: 8.5,
      warnLowMin: 3.5,
      warnLowMax: 4.799,
      warnHighMin: 8.501,
      warnHighMax: 10.0,
      dangerLow: 3.5,
      dangerHigh: 10.0,
      placeholder: "5.2",
      guideSafe: "Aman: 4.8 - 8.5",
      guideWarn: "Waspada: 3.5 - 4.7 / 8.6 - 10.0",
      guideDanger: "Bahaya: < 3.5 / > 10.0"
    }
  }
};

function getAutoSeason(date = new Date()) {
  const d = (date instanceof Date && !isNaN(date)) ? date : new Date();
  const month = d.getMonth() + 1;
  // Siklus Kemarau: April (4) s/d Agustus (8)
  // Siklus Penghujan: September (9) s/d Maret (3)
  return (month >= 4 && month <= 8) ? "KEMARAU" : "PENGHUJAN";
}

function getSeasonRules(season) {
  const activeSeason = (season && String(season).toUpperCase() === "KEMARAU") ? "KEMARAU" : (season && String(season).toUpperCase() === "PENGHUJAN" ? "PENGHUJAN" : getAutoSeason());
  return SEASON_RULES[activeSeason];
}

// Mesin Evaluasi Kualitas Air Berbasis Musim Sesuai Data 1 Tahun
function evaluateWaterQuality(ph, temp, doVal, season = "PENGHUJAN") {
  const activeSeason = (season && String(season).toUpperCase() === "KEMARAU") ? "KEMARAU" : "PENGHUJAN";
  const rules = SEASON_RULES[activeSeason];

  // 1. Evaluasi pH
  let ph_status = "AMAN";
  if (ph < rules.ph.dangerLow || ph > rules.ph.dangerHigh) {
    ph_status = "BAHAYA";
  } else if ((ph >= rules.ph.warnLowMin && ph <= rules.ph.warnLowMax) || (ph >= rules.ph.warnHighMin && ph <= rules.ph.warnHighMax)) {
    ph_status = "WASPADA";
  }

  // 2. Evaluasi Suhu Air
  let temp_status = "AMAN";
  if (temp < rules.temp.dangerLow || temp > rules.temp.dangerHigh) {
    temp_status = "BAHAYA";
  } else if ((temp >= rules.temp.warnLowMin && temp <= rules.temp.warnLowMax) || (temp >= rules.temp.warnHighMin && temp <= rules.temp.warnHighMax)) {
    temp_status = "WASPADA";
  }

  // 3. Evaluasi Oksigen Terlarut (DO)
  let do_status = "AMAN";
  if (doVal < rules.do.dangerLow || doVal > rules.do.dangerHigh) {
    do_status = "BAHAYA";
  } else if ((doVal >= rules.do.warnLowMin && doVal <= rules.do.warnLowMax) || (doVal >= rules.do.warnHighMin && doVal <= rules.do.warnHighMax)) {
    do_status = "WASPADA";
  }

  // Status Kategori Keseluruhan (Worst-Case Evaluation)
  let status_category = "AMAN";
  if (ph_status === "BAHAYA" || temp_status === "BAHAYA" || do_status === "BAHAYA") {
    status_category = "BAHAYA";
  } else if (ph_status === "WASPADA" || temp_status === "WASPADA" || do_status === "WASPADA") {
    status_category = "WASPADA";
  }

  const warnings = [];
  if (activeSeason === "KEMARAU") {
    if (doVal < 3.8) {
      warnings.push("DARURAT HIPOKSIA MUSIM KEMARAU: Oksigen terlarut sangat kritis (< 3.8 mg/L). Udang kekurangan napas di dasar kolam, berisiko kematian massal mendadak.");
    } else if (doVal < 5.0) {
      warnings.push("PERINGATAN OKSIGEN: Oksigen terlarut menipis (3.8 - 4.9 mg/L). Segera tingkatkan aerasi sebelum suhu siang meningkat.");
    } else if (doVal > 8.8) {
      warnings.push("SUPERSATURASI OKSIGEN: Oksigen sangat tinggi (> 8.8 mg/L) akibat blooming alga pekat di bawah terik kemarau. Waspada penyakit gelembung gas.");
    } else if (doVal > 8.5) {
      warnings.push("WASPADA OKSIGEN TINGGI: Oksigen terlarut meningkat (8.6 - 8.8 mg/L) akibat fotosintesis alga intensif di siang hari.");
    }

    if (ph < 7.2) {
      warnings.push("PERINGATAN ASAM TIDAK NORMAL: pH air kolam < 7.2 tidak lazim di musim kemarau. Indikasi akumulasi asam dari pembusukan bahan organik dasar kolam.");
    } else if (ph < 7.5) {
      warnings.push("WASPADA PENURUNAN pH: pH air kolam mulai turun (7.2 - 7.4). Pantau alkalinitas dan kebersihan bahan organik dasar kolam.");
    } else if (ph > 8.8) {
      warnings.push("PERINGATAN BASA TINGGI: pH menembus > 8.8 akibat konsumsi CO2 fitoplankton intensif. Risiko racun amonia bebas (NH3) meningkat tajam.");
    } else if (ph > 8.5) {
      warnings.push("WASPADA BASA: pH meningkat (8.6 - 8.8) seiring blooming alga di siang terik.");
    }

    if (temp < 26.0) {
      warnings.push("PERINGATAN SUHU DINGIN: Suhu air kolam < 26°C. Metabolisme udang melambat dan pencernaan terhenti.");
    } else if (temp < 28.0) {
      warnings.push("WASPADA SUHU DINGIN: Suhu air kolam mulai turun (26.0 - 27.9°C). Nafsu makan udang berpotensi melambat.");
    } else if (temp > 33.0) {
      warnings.push("PERINGATAN PANAS EKSTREM: Suhu air kolam menembus > 33°C akibat cuaca terik kemarau. Udang rentan stres termal akut.");
    } else if (temp > 31.5) {
      warnings.push("WASPADA SUHU HANGAT: Suhu air meningkat (31.6 - 33.0°C). Konsumsi oksigen udang melonjak tajam.");
    }
  } else {
    // PENGHUJAN
    if (doVal < 3.5) {
      warnings.push("DARURAT HIPOKSIA MUSIM PENGHUJAN: Oksigen terlarut anjlok kritis (< 3.5 mg/L). Dipicu kematian alga mendadak (crash) atau pencampuran lumpur dasar akibat guyuran hujan lebat.");
    } else if (doVal < 4.8) {
      warnings.push("PERINGATAN OKSIGEN: Oksigen terlarut menipis (3.5 - 4.7 mg/L) karena tutupan awan mendung membatasi proses fotosintesis fitoplankton.");
    } else if (doVal > 10.0) {
      warnings.push("SUPERSATURASI EKSTREM: DO melompat sangat tinggi (> 10.0 mg/L) akibat lonjakan fitoplankton mendadak pasca hujan lebat.");
    } else if (doVal > 8.5) {
      warnings.push("WASPADA OKSIGEN TINGGI: Oksigen terlarut meningkat (8.6 - 10.0 mg/L) akibat lonjakan aktivitas fitoplankton.");
    }

    if (ph < 7.0) {
      warnings.push("PERINGATAN ASAM AKUT (AIR HUJAN): pH air drop drastis (< 7.0) akibat limpasan air hujan asam dan pengenceran air asin. Karapas udang berisiko lembek dan gagal molting!");
    } else if (ph < 7.5) {
      warnings.push("WASPADA PENURUNAN pH: pH air kolam turun (7.0 - 7.4) akibat curah hujan tinggi.");
    } else if (ph > 8.7) {
      warnings.push("PERINGATAN BASA TINGGI: pH air kolam > 8.7 akibat blooming alga lebat.");
    } else if (ph > 8.4) {
      warnings.push("WASPADA BASA: pH air kolam meningkat (8.5 - 8.7) akibat pertumbuhan fitoplankton. Pantau agar tidak menembus batas bahaya > 8.7.");
    }

    if (temp < 26.0) {
      warnings.push("PERINGATAN SUHU DINGIN AKUT: Guyuran hujan lebat menyebabkan suhu air kolam anjlok < 26°C. Gerakan udang pasif dan mogok makan.");
    } else if (temp < 27.5) {
      warnings.push("WASPADA SUHU DINGIN: Suhu air rendah (26.0 - 27.4°C) pasca hujan.");
    } else if (temp > 33.0) {
      warnings.push("PERINGATAN SUHU TINGGI: Suhu air mencapai > 33°C saat cuaca terik mendadak setelah hujan (efek rumah kaca tambak).");
    } else if (temp > 31.5) {
      warnings.push("WASPADA SUHU HANGAT: Suhu air meningkat (31.6 - 33.0°C) saat cuaca terik pasca hujan. Konsumsi oksigen udang meningkat.");
    }
  }

  const early_warning = warnings.length > 0
    ? warnings.join(" ")
    : `LINGKUNGAN STABIL & OPTIMAL (${rules.name.toUpperCase()}): Seluruh parameter pH, Suhu, dan Oksigen berada pada rentang ideal standar operasional ${rules.name}. Udang aktif dan nafsu makan terjaga.`;

  // Evaluasi Kondisi Parameter Berbasis Klasifikasi Musim Aktif (Prioritas: BAHAYA > WASPADA > AMAN)
  const isDoKritis = do_status === "BAHAYA" && doVal < rules.do.safeMin;
  const isDoTinggiBahaya = do_status === "BAHAYA" && doVal > rules.do.safeMax;
  const isPhAsamBahaya = ph_status === "BAHAYA" && ph < rules.ph.safeMin;
  const isPhBasaBahaya = ph_status === "BAHAYA" && ph > rules.ph.safeMax;
  const isTempDinginBahaya = temp_status === "BAHAYA" && temp < rules.temp.safeMin;
  const isTempPanasBahaya = temp_status === "BAHAYA" && temp > rules.temp.safeMax;

  const isDoMenipis = do_status === "WASPADA" && doVal < rules.do.safeMin;
  const isDoTinggiWaspada = do_status === "WASPADA" && doVal > rules.do.safeMax;
  const isPhAsamWaspada = ph_status === "WASPADA" && ph < rules.ph.safeMin;
  const isPhBasaWaspada = ph_status === "WASPADA" && ph > rules.ph.safeMax;
  const isTempDinginWaspada = temp_status === "WASPADA" && temp < rules.temp.safeMin;
  const isTempPanasWaspada = temp_status === "WASPADA" && temp > rules.temp.safeMax;

  // 1. Tindakan Aerasi & Kincir Air (Prioritas BAHAYA -> WASPADA -> AMAN)
  let action_aeration = "Jalankan jadwal operasional kincir reguler sesuai SOP standar.";
  if (isDoKritis) {
    action_aeration = "Nyalakan seluruh kincir air dan blower cadangan secara maksimal.";
  } else if (isPhAsamBahaya) {
    action_aeration = "Nyalakan kincir air untuk membantu homogenisasi air kolam.";
  } else if (isTempPanasBahaya) {
    action_aeration = "Maksimalkan kincir air untuk membantu pelepasan panas.";
  } else if (isTempDinginBahaya) {
    action_aeration = "Maksimalkan aerasi kincir air untuk membantu menjaga difusi oksigen";
  } else if (isPhBasaBahaya || isDoTinggiBahaya) {
    action_aeration = "Jalankan kincir reguler sesuai SOP standar kolam.";
  } else if (isDoMenipis) {
    action_aeration = "Tambah 1–2 kincir operasional dan perpanjang durasi aerasi.";
  } else if (isPhAsamWaspada) {
    action_aeration = "Nyalakan kincir air untuk membantu homogenisasi air kolam.";
  } else if (isTempPanasWaspada) {
    action_aeration = "Maksimalkan kincir air untuk membantu pelepasan panas.";
  } else if (isTempDinginWaspada) {
    action_aeration = "Maksimalkan aerasi kincir air untuk membantu menjaga difusi oksigen";
  } else if (isPhBasaWaspada || isDoTinggiWaspada) {
    action_aeration = "Jalankan kincir reguler sesuai SOP standar kolam.";
  }

  // 2. Tindakan Manajemen Pakan (Prioritas BAHAYA -> WASPADA -> AMAN)
  let action_feeding = "Berikan pakan 100% normal sesuai jadwal harian.";
  if (isDoKritis) {
    action_feeding = "Hentikan total (stop) pemberian pakan sesi ini.";
  } else if (isTempDinginBahaya) {
    action_feeding = "Pangkas pakan 20% – 30% karena pencernaan udang melambat.";
  } else if (isTempPanasBahaya) {
    action_feeding = "Pangkas pakan 15% pada siang terik (11.00–14.00): alihkan porsi ke jam sejuk.";
  } else if (isPhBasaBahaya || isDoTinggiBahaya) {
    action_feeding = "Pangkas pakan 15% pada siang hari terik.";
  } else if (isPhAsamBahaya) {
    action_feeding = "Kurangi porsi pakan jika nafsu makan udang menurun.";
  } else if (isDoMenipis) {
    action_feeding = "Kurangi porsi pakan 20% – 30%; cek anco pakan setelah 2 jam.";
  } else if (isTempDinginWaspada) {
    action_feeding = "Pangkas pakan 20% – 30% karena pencernaan udang melambat.";
  } else if (isTempPanasWaspada) {
    action_feeding = "Pangkas pakan 15% pada siang terik (11.00–14.00): alihkan porsi ke jam sejuk.";
  } else if (isPhBasaWaspada || isDoTinggiWaspada) {
    action_feeding = "Pangkas pakan 15% pada siang hari terik.";
  } else if (isPhAsamWaspada) {
    action_feeding = "Kurangi porsi pakan jika nafsu makan udang menurun.";
  }

  // 3. Tindakan Perlakuan Air & Pengapuran (Prioritas BAHAYA -> WASPADA -> AMAN)
  let action_treatment = "Sifon dasar kolam rutin dan aplikasi probiotik berkala.";
  if (isDoKritis) {
    action_treatment = "Hindari pergantian air drastis; siapkan probiotik setelah DO stabil ≥ 5,0mg/L.";
  } else if (isPhAsamBahaya) {
    action_treatment = "Tebarkan kapur Dolomit/Kaptan 15–25 ppm merata; cek ulang pH setelah 2 jam.";
  } else if (isPhBasaBahaya || isDoTinggiBahaya) {
    action_treatment = "Buang air permukaan (skimming) tipis-tipis; beri molase 3–5 ppm.";
  } else if (isTempDinginBahaya || isTempPanasBahaya) {
    action_treatment = "Sifon dasar kolam rutin dan pertahankan pemberian probiotik mingguan.";
  } else if (isDoMenipis) {
    action_treatment = "Pertahankan level air kolam dan periksa putaran dinamo kincir.";
  } else if (isPhAsamWaspada) {
    action_treatment = "Tebarkan kapur Dolomit/Kaptan 15–25 ppm merata; cek ulang pH setelah 2 jam.";
  } else if (isPhBasaWaspada || isDoTinggiWaspada) {
    action_treatment = "Buang air permukaan (skimming) tipis-tipis; beri molase 3–5 ppm.";
  } else if (isTempDinginWaspada || isTempPanasWaspada) {
    action_treatment = "Sifon dasar kolam rutin dan pertahankan pemberian probiotik mingguan.";
  }

  return {
    season: activeSeason,
    season_name: rules.name,
    status_category,
    ph_status,
    temp_status,
    do_status,
    early_warning,
    action_aeration,
    action_feeding,
    action_treatment,
    rules: {
      ph: rules.ph,
      temp: rules.temp,
      do: rules.do
    }
  };
}

function formatDateTime(dateStr) {
  if (!dateStr) return "-";
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return dateStr;
    const hours = String(d.getHours()).padStart(2, '0');
    const mins = String(d.getMinutes()).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    const month = String(d.getMonth() + 1).padStart(2, '0');
    return `${day}/${month} jam ${hours}.${mins}`;
  } catch {
    return dateStr;
  }
}

function formatDateOnly(dateStr) {
  if (!dateStr) return "-";
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return dateStr;
    const day = String(d.getDate()).padStart(2, '0');
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const year = d.getFullYear();
    return `${day}/${month}/${year}`;
  } catch {
    return dateStr;
  }
}

// ============================================================
// PENGURUTAN PENGUKURAN BERDASARKAN HARI (DOC) & SESI KRONOLOGIS
// ============================================================
function compareMeasurementsByDay(a, b, ascending = true) {
  if (!a && !b) return 0;
  if (!a) return ascending ? -1 : 1;
  if (!b) return ascending ? 1 : -1;

  // 1. Bandingkan Umur Udang (Hari ke- / DOC)
  const docA = parseInt(a.doc_days !== undefined && a.doc_days !== null ? a.doc_days : (a.shrimp_age_days || 1)) || 1;
  const docB = parseInt(b.doc_days !== undefined && b.doc_days !== null ? b.doc_days : (b.shrimp_age_days || 1)) || 1;

  if (docA !== docB) {
    return ascending ? docA - docB : docB - docA;
  }

  // 2. Jika Hari ke- (DOC) sama, urutkan berdasarkan sesi: PAGI (1) -> SORE (2)
  let timeStrA = a.time || "";
  let timeStrB = b.time || "";
  if (!timeStrA && a.measured_at) {
    const pA = String(a.measured_at).replace("T", " ").trim().split(" ");
    if (pA[1]) timeStrA = pA[1].slice(0, 5);
  }
  if (!timeStrB && b.measured_at) {
    const pB = String(b.measured_at).replace("T", " ").trim().split(" ");
    if (pB[1]) timeStrB = pB[1].slice(0, 5);
  }

  const isSoreA = String(a.session_period || (timeStrA.startsWith("17") ? "SORE" : "PAGI")).toUpperCase() === "SORE";
  const isSoreB = String(b.session_period || (timeStrB.startsWith("17") ? "SORE" : "PAGI")).toUpperCase() === "SORE";
  const sessionValA = isSoreA ? 2 : 1;
  const sessionValB = isSoreB ? 2 : 1;

  if (sessionValA !== sessionValB) {
    return ascending ? sessionValA - sessionValB : sessionValB - sessionValA;
  }

  // 3. Jika sesi sama, bandingkan waktu tepat atau timestamp
  let tA = 0;
  let tB = 0;
  if (a.measured_at) {
    const dA = new Date(a.measured_at).getTime();
    if (!isNaN(dA)) tA = dA;
  }
  if (b.measured_at) {
    const dB = new Date(b.measured_at).getTime();
    if (!isNaN(dB)) tB = dB;
  }

  if (tA !== tB && tA > 0 && tB > 0) {
    return ascending ? tA - tB : tB - tA;
  }

  // 4. Fallback ID
  const idA = Number(a.id) || 0;
  const idB = Number(b.id) || 0;
  return ascending ? idA - idB : idB - idA;
}

function escapeHtml(str) {
  if (!str) return "";
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function formatParamVal(val) {
  if (val === undefined || val === null || isNaN(val)) return "--";
  const num = Number(val);
  const rounded = Math.round(num * 1000) / 1000;
  const str = rounded.toString();
  if (str.includes('.')) {
    return str;
  }
  return rounded.toFixed(1);
}


if (typeof window !== "undefined") {
  window.SEASON_RULES = SEASON_RULES;
  window.getAutoSeason = getAutoSeason;
  window.getSeasonRules = getSeasonRules;
  window.evaluateWaterQuality = evaluateWaterQuality;
  window.formatDateTime = formatDateTime;
  window.formatDateOnly = formatDateOnly;
  window.compareMeasurementsByDay = compareMeasurementsByDay;
  window.escapeHtml = escapeHtml;
  window.formatParamVal = formatParamVal;
}
