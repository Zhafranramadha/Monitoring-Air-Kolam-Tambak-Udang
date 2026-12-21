

let activeValidationTooltip = null;
let activeValidationInput = null;
let isMeasurementSubmitting = false;
let isPondFormSubmitting = false;

function initInputPage() {
  const user = requireAuth();
  if (user && isAdminUser(user)) {
    window.location.href = "admin.html";
    return;
  }
  if (user && typeof isOwnerUser === "function" && isOwnerUser(user)) {
    alert("Mode Pengawasan Pemilik: Akun Pemilik Tambak hanya dapat memantau dan tidak dapat melakukan pencatatan.");
    window.location.href = "dashboard.html";
    return;
  }
  initNavbar("input");
  setupForm();

  window.addEventListener("tg:data-synced", () => {
    const pondInput = document.getElementById("input-pond");
    const currentPondId = pondInput ? pondInput.value : "";
    setupForm(currentPondId);
  });

  if (typeof syncAllWithSupabase === "function") {
    const localEmpty = getStorePonds().length === 0;
    syncAllWithSupabase(localEmpty).catch(() => {});
  }
}

function setupForm(autoSelectPondId) {
  const ponds = getStorePonds();
  const hiddenInput = document.getElementById("input-pond");
  const displayText = document.getElementById("locked-pond-text");
  const docInput = document.getElementById("input-shrimp-doc");
  const infoEl = document.getElementById("selected-pond-info");
  const metaEl = document.getElementById("selected-pond-meta");

  if (!hiddenInput) return;

  if (ponds.length === 0) {
    hiddenInput.value = "";
    if (displayText) displayText.textContent = "Belum ada kolam terdaftar di Dashboard";
    if (infoEl) infoEl.style.display = "none";
  } else {
    // Ambil parameter query di URL (misal: input.html?pond=2) atau autoSelect
    const urlParams = new URLSearchParams(window.location.search);
    let pondParam = autoSelectPondId || urlParams.get("pond");
    let selectedPond = ponds.find(p => String(p.id) === String(pondParam));
    if (!selectedPond) {
      selectedPond = ponds[0];
    }

    hiddenInput.value = String(selectedPond.id);
    if (displayText) {
      displayText.textContent = `${selectedPond.name} (${selectedPond.code || '-'}, DOC ${selectedPond.shrimp_age_days} hari)`;
    }
    if (docInput) {
      docInput.value = selectedPond.shrimp_age_days || 1;
    }
    if (infoEl && metaEl) {
      infoEl.style.display = "block";
      metaEl.innerHTML = `<strong>${escapeHtml(selectedPond.name)}</strong> • Kode: ${escapeHtml(selectedPond.code || '-')} • Luas: ${selectedPond.area_m2} m² • Umur Udang Kolam: <strong>${selectedPond.shrimp_age_days} hari</strong>`;
    }
  }

  // Set default sesi ukur (Pagi atau Sore) & inisialisasi jam manual
  const hour = new Date().getHours();
  let currentSession = (hour >= 12 && hour <= 23) ? "SORE" : "PAGI";

  const radio = document.querySelector(`input[name="session_period"][value="${currentSession}"]`);
  if (radio) radio.checked = true;

  const timeInput = document.getElementById("input-measurement-time");
  if (timeInput) {
    timeInput.value = currentSession === "SORE" ? "17:00" : "06:00";
  }

  // Set musim otomatis berdasarkan tanggal/bulan berjalan & sinkronkan ambang batas panduan
  const autoSeason = typeof getAutoSeason === "function" ? getAutoSeason() : ((new Date().getMonth() + 1 >= 4 && new Date().getMonth() + 1 <= 8) ? "KEMARAU" : "PENGHUJAN");
  const hiddenSeasonInput = document.getElementById("weather_season");
  if (hiddenSeasonInput) {
    hiddenSeasonInput.value = autoSeason;
  }
  handleSeasonChange(autoSeason);

  const form = document.getElementById("water-input-form");
  if (form && !form.dataset.initialized) {
    form.addEventListener("submit", handleSubmit);

    // Tangkap event invalid native di level form agar bubble browser bawaan tidak muncul
    form.addEventListener("invalid", function(e) {
      e.preventDefault();
      const target = e.target;
      if (target) {
        let msg = "Harap isi kolom ini.";
        if (target.validity.rangeUnderflow) msg = `Nilai minimal adalah ${target.min}.`;
        else if (target.validity.rangeOverflow) msg = `Nilai maksimal adalah ${target.max}.`;
        showCustomValidationTooltip(target, msg);
      }
    }, true);

    form.dataset.initialized = "true";
  }

  // Izinkan koma maupun titik, otomatis konversi koma ke titik
  ['input-do', 'input-ph', 'input-temp'].forEach(id => {
    const el = document.getElementById(id);
    if (el && !el.dataset.commaBound) {
      el.addEventListener('input', function() {
        if (this.value && this.value.includes(',')) {
          this.value = this.value.replace(',', '.');
        }
      });
      el.dataset.commaBound = "true";
    }
  });
}

function handleSessionChange(session) {
  const timeInput = document.getElementById("input-measurement-time");
  if (timeInput) {
    if (session === "SORE") {
      timeInput.value = "17:00";
    } else {
      timeInput.value = "06:00";
    }
  }
}

function handleSeasonChange(season) {
  const rules = getSeasonRules(season);
  if (!rules) return;

  // 1. Update panduan DO
  const gSafeDo = document.getElementById("guide-safe-do");
  const gWarnDo = document.getElementById("guide-warn-do");
  const gDangerDo = document.getElementById("guide-danger-do");
  if (gSafeDo) gSafeDo.textContent = rules.do.guideSafe;
  if (gWarnDo) gWarnDo.textContent = rules.do.guideWarn;
  if (gDangerDo) gDangerDo.textContent = rules.do.guideDanger;

  // 2. Update panduan pH
  const gSafePh = document.getElementById("guide-safe-ph");
  const gWarnPh = document.getElementById("guide-warn-ph");
  const gDangerPh = document.getElementById("guide-danger-ph");
  if (gSafePh) gSafePh.textContent = rules.ph.guideSafe;
  if (gWarnPh) gWarnPh.textContent = rules.ph.guideWarn;
  if (gDangerPh) gDangerPh.textContent = rules.ph.guideDanger;

  // 3. Update panduan Suhu
  const gSafeTemp = document.getElementById("guide-safe-temp");
  const gWarnTemp = document.getElementById("guide-warn-temp");
  const gDangerTemp = document.getElementById("guide-danger-temp");
  if (gSafeTemp) gSafeTemp.textContent = rules.temp.guideSafe;
  if (gWarnTemp) gWarnTemp.textContent = rules.temp.guideWarn;
  if (gDangerTemp) gDangerTemp.textContent = rules.temp.guideDanger;

  // 4. Update placeholder input (1 desimal sesuai preferensi)
  const inputDo = document.getElementById("input-do");
  const inputPh = document.getElementById("input-ph");
  const inputTemp = document.getElementById("input-temp");
  if (inputDo) inputDo.placeholder = rules.do.placeholder;
  if (inputPh) inputPh.placeholder = rules.ph.placeholder;
  if (inputTemp) inputTemp.placeholder = rules.temp.placeholder;

  // 5. Update Banner Informasi Musim
  const infoBox = document.getElementById("season-info-box");
  const infoIcon = document.getElementById("season-info-icon");
  const infoText = document.getElementById("season-info-text");
  const hintEl = document.getElementById("season-status-hint");

  if (season === "KEMARAU") {
    if (infoBox) {
      infoBox.style.background = "#e0f2fe";
      infoBox.style.borderColor = "#bae6fd";
      infoBox.style.color = "#0369a1";
    }
    if (infoIcon) infoIcon.textContent = "";
    if (infoText) {
      infoText.innerHTML = `<strong>Musim Otomatis (Musim Kemarau):</strong> Nilai ambang batas dievaluasi otomatis berdasarkan data empiris siklus kemarau (April - Agustus). Suhu stabil hangat (28.0 - 31.5°C), pH cenderung lebih basa (7.5 - 8.5), dan DO terjaga (≥ 5.0 mg/L).`;
    }
    if (hintEl) {
      hintEl.textContent = "Data Siklus Apr - Agu";
      hintEl.style.color = "#0284c7";
    }
  } else {
    if (infoBox) {
      infoBox.style.background = "#e0f2fe";
      infoBox.style.borderColor = "#bae6fd";
      infoBox.style.color = "#0369a1";
    }
    if (infoIcon) infoIcon.textContent = "";
    if (infoText) {
      infoText.innerHTML = `<strong>Musim Otomatis (Musim Penghujan):</strong> Nilai ambang batas dievaluasi otomatis berdasarkan data empiris siklus penghujan (Oktober - Februari). Waspada pengasaman air hujan (pH &lt; 7.0), fluktuasi suhu ekstrem, dan DO kritis &lt; 3.5 mg/L.`;
    }
    if (hintEl) {
      hintEl.textContent = "Data Siklus Okt - Feb";
      hintEl.style.color = "#0284c7";
    }
  }
}

// ============================================================
// CUSTOM VALIDATION TOOLTIP (1 TEMA DENGAN WEBSITE)
// ============================================================

function hideCustomValidationTooltip() {
  if (activeValidationTooltip && activeValidationTooltip.parentNode) {
    activeValidationTooltip.parentNode.removeChild(activeValidationTooltip);
  }
  if (activeValidationInput) {
    activeValidationInput.classList.remove("input-invalid-theme");
  }
  activeValidationTooltip = null;
  activeValidationInput = null;
}

function showCustomValidationTooltip(inputEl, message) {
  hideCustomValidationTooltip();
  if (!inputEl) return;

  const msgText = message || "Harap isi kolom ini.";
  const tooltip = document.createElement("div");
  tooltip.id = "custom-validation-bubble";
  tooltip.className = "custom-validation-tooltip";
  tooltip.innerHTML = `
    <span class="custom-validation-icon" aria-hidden="true">
      <svg width="12" height="12" fill="none" stroke="currentColor" stroke-width="3" viewBox="0 0 24 24">
        <line x1="12" y1="5" x2="12" y2="14"></line>
        <line x1="12" y1="18" x2="12.01" y2="18"></line>
      </svg>
    </span>
    <span class="custom-validation-text">${msgText}</span>
  `;

  document.body.appendChild(tooltip);
  activeValidationTooltip = tooltip;
  activeValidationInput = inputEl;
  inputEl.classList.add("input-invalid-theme");

  function positionTooltip() {
    if (!activeValidationTooltip || !inputEl) return;
    const rect = inputEl.getBoundingClientRect();
    const scrollY = window.pageYOffset || document.documentElement.scrollTop;
    const scrollX = window.pageXOffset || document.documentElement.scrollLeft;

    const top = rect.bottom + scrollY + 8;
    let left = rect.left + scrollX;

    const tooltipWidth = tooltip.offsetWidth || 210;
    if (left + tooltipWidth > window.innerWidth - 16) {
      left = Math.max(16, window.innerWidth - tooltipWidth - 16);
    }
    tooltip.style.top = `${top}px`;
    tooltip.style.left = `${left}px`;

    const arrowX = Math.max(14, Math.min(tooltipWidth - 20, (rect.left + scrollX + 22) - left));
    tooltip.style.setProperty("--tooltip-arrow-left", `${arrowX}px`);
  }

  positionTooltip();

  inputEl.scrollIntoView({ behavior: "smooth", block: "nearest" });
  inputEl.focus({ preventScroll: true });

  const onInputHandler = () => {
    hideCustomValidationTooltip();
    inputEl.removeEventListener("input", onInputHandler);
    inputEl.removeEventListener("change", onInputHandler);
  };
  inputEl.addEventListener("input", onInputHandler);
  inputEl.addEventListener("change", onInputHandler);

  const onDocClickHandler = (e) => {
    if (!tooltip.contains(e.target) && e.target !== inputEl) {
      hideCustomValidationTooltip();
      document.removeEventListener("click", onDocClickHandler);
    }
  };
  setTimeout(() => document.addEventListener("click", onDocClickHandler), 60);

  const onScrollOrResize = () => {
    positionTooltip();
  };
  window.addEventListener("scroll", onScrollOrResize, { passive: true });
  window.addEventListener("resize", onScrollOrResize, { passive: true });
}

async function handleSubmit(e) {
  if (e) {
    e.preventDefault();
    e.stopPropagation();
  }
  if (typeof isOwnerUser === "function" && isOwnerUser()) {
    window.location.href = "dashboard.html";
    return;
  }

  if (isMeasurementSubmitting) return;

  // Validasi kolom wajib dengan custom validation tooltip bertema biru
  const requiredFields = [
    { el: document.getElementById("input-measurement-time"), name: "jam pengukuran" },
    { el: document.getElementById("input-shrimp-doc"), name: "umur udang (DOC)" },
    { el: document.getElementById("input-do"), name: "kadar DO" },
    { el: document.getElementById("input-ph"), name: "pH air" },
    { el: document.getElementById("input-temp"), name: "suhu air" }
  ];

  for (const field of requiredFields) {
    if (field.el) {
      const val = String(field.el.value).trim();
      if (!val) {
        showCustomValidationTooltip(field.el, "Harap isi kolom ini.");
        return;
      }
      if (!field.el.checkValidity()) {
        let msg = "Harap isi kolom ini dengan angka yang valid.";
        if (field.el.validity.rangeUnderflow) msg = `Nilai minimal adalah ${field.el.min}.`;
        else if (field.el.validity.rangeOverflow) msg = `Nilai maksimal adalah ${field.el.max}.`;
        showCustomValidationTooltip(field.el, msg);
        return;
      }
    }
  }

  const submitBtn = document.querySelector('#water-input-form button[type="submit"]') || (e && e.target ? e.target.querySelector('button[type="submit"]') : null);
  if (submitBtn) {
    submitBtn.disabled = true;
    submitBtn.style.pointerEvents = "none";
    submitBtn.dataset.originalText = submitBtn.textContent;
    submitBtn.textContent = "Menganalisis & Menyimpan Data...";
  }
  isMeasurementSubmitting = true;

  const restoreBtn = () => {
    isMeasurementSubmitting = false;
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.style.pointerEvents = "auto";
      submitBtn.textContent = submitBtn.dataset.originalText || "ANALISIS KONDISI TAMBAK";
    }
  };

  const pondSelectEl = document.getElementById("input-pond");
  const pondIdVal = pondSelectEl ? pondSelectEl.value : "";
  if (!pondIdVal) {
    alert("Silakan pilih petak tambak terlebih dahulu! Jika belum ada, klik '+ Tambah Kolam Baru'.");
    restoreBtn();
    return;
  }
  const pondId = parseInt(pondIdVal, 10) || pondIdVal;
  const sessionRadio = document.querySelector('input[name="session_period"]:checked');
  const sessionPeriod = sessionRadio ? sessionRadio.value : ((new Date().getHours() >= 12 && new Date().getHours() <= 23) ? "SORE" : "PAGI");
  const weatherSeasonEl = document.getElementById("weather_season");
  const weatherSeason = weatherSeasonEl ? weatherSeasonEl.value : ((document.querySelector('input[name="weather_season"]:checked') || {}).value || (typeof getAutoSeason === "function" ? getAutoSeason() : "PENGHUJAN"));

  const doRaw = String(document.getElementById("input-do").value).trim().replace(',', '.');
  const phRaw = String(document.getElementById("input-ph").value).trim().replace(',', '.');
  const tempRaw = String(document.getElementById("input-temp").value).trim().replace(',', '.');

  const doParsed = parseFloat(doRaw);
  const phParsed = parseFloat(phRaw);
  const tempParsed = parseFloat(tempRaw);
  const notesEl = document.getElementById("input-notes");
  const notes = notesEl ? notesEl.value.trim() : "";

  if (isNaN(doParsed) || isNaN(phParsed) || isNaN(tempParsed)) {
    alert("Mohon masukkan angka valid untuk DO, pH, dan Suhu air!");
    restoreBtn();
    return;
  }

  const round3 = n => Math.round(n * 1000) / 1000;
  const doVal = round3(doParsed);
  const phVal = round3(phParsed);
  const tempVal = round3(tempParsed);

  // 1. Jalankan Mesin Evaluasi Kualitas Air Sesuai Musim Pilihan User
  const evalResult = evaluateWaterQuality(phVal, tempVal, doVal, weatherSeason);

  const ponds = getStorePonds();
  const pondObj = ponds.find(p => p.id === pondId || String(p.id) === String(pondId));
  const pondName = pondObj ? pondObj.name : `Kolam ${pondId}`;
  const pondCode = (pondObj && pondObj.code) ? pondObj.code.trim().toUpperCase() : "";

  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  const dateStr = `${year}-${month}-${day}`;

  const timeInputEl = document.getElementById("input-measurement-time");
  let manualTime = timeInputEl ? timeInputEl.value : "";
  if (!manualTime) {
    manualTime = sessionPeriod === "SORE" ? "17:00" : "06:00";
  }
  const timeStr = manualTime.slice(0, 5);
  if (manualTime.length === 5) {
    manualTime += ":00";
  }
  const formattedDate = `${dateStr} ${manualTime}`;

  const user = getCurrentUser();

  const docInput = document.getElementById("input-shrimp-doc");
  const docVal = docInput ? (parseInt(docInput.value, 10) || 1) : 1;

  const newMeasurement = {
    id: Date.now(),
    username: user ? user.username.trim().toLowerCase() : "",
    pond_id: pondId,
    pond_name: pondName,
    pond_code: pondCode,
    measured_at: formattedDate,
    date: dateStr,
    time: timeStr,
    season: weatherSeason,
    session_period: sessionPeriod,
    doc_days: docVal,
    shrimp_age_days: docVal,
    ph_val: phVal,
    temp_val: tempVal,
    do_val: doVal,
    status_category: evalResult.status_category,
    ph_status: evalResult.ph_status,
    temp_status: evalResult.temp_status,
    do_status: evalResult.do_status,
    early_warning: evalResult.early_warning,
    action_aeration: evalResult.action_aeration,
    action_feeding: evalResult.action_feeding,
    action_treatment: evalResult.action_treatment,
    notes: notes,
    action_taken: 0,
    created_at: now.toISOString(),
    operator_name: user ? `${user.name} (${typeof formatUserRole === "function" ? formatUserRole(user.role) : (user.role || "Teknisi Lapangan")})` : "Teknisi Lapangan"
  };

  // 2. Simpan ke LocalStorage & Perbarui Umur Udang (DOC) Kolam
  const currentCleanUser = user ? user.username.trim().toLowerCase() : null;
  if (typeof updateStorePondDoc === "function") {
    try {
      updateStorePondDoc(pondId, docVal, currentCleanUser);
    } catch (eDoc) {
      console.warn("Pembaruan DOC kolam lokal dilewati:", eDoc);
    }
  }
  let saveRes = null;
  try {
    saveRes = await saveStoreMeasurement(newMeasurement, currentCleanUser);
  } catch (errSave) {
    console.error("Gagal simpan pengukuran:", errSave);
  }
  const targetId = (saveRes && saveRes.id) ? saveRes.id : newMeasurement.id;

  // 3. Alihkan langsung ke halaman hasil evaluasi membawa ID resmi
  window.location.href = `hasil.html?id=${encodeURIComponent(targetId)}`;
}

function handlePondSelectChange() {
  const hiddenInput = document.getElementById("input-pond");
  const displayText = document.getElementById("locked-pond-text");
  const infoEl = document.getElementById("selected-pond-info");
  const metaEl = document.getElementById("selected-pond-meta");
  const docInput = document.getElementById("input-shrimp-doc");
  if (!hiddenInput || !hiddenInput.value) return;

  const pond = getStorePondById(hiddenInput.value);
  if (pond) {
    if (displayText) {
      displayText.textContent = `${pond.name} (${pond.code || '-'}, DOC ${pond.shrimp_age_days} hari)`;
    }
    if (docInput) {
      docInput.value = pond.shrimp_age_days || 1;
    }
    if (infoEl && metaEl) {
      infoEl.style.display = "block";
      metaEl.innerHTML = `<strong>${escapeHtml(pond.name)}</strong> • Kode: ${escapeHtml(pond.code || '-')} • Luas: ${pond.area_m2} m² • Umur Udang Kolam: <strong>${pond.shrimp_age_days} hari</strong>`;
    }
  } else {
    if (infoEl) infoEl.style.display = "none";
  }
}

// Modal Handlers (Tambah & Edit)
function openAddPondModal() {
  const modal = document.getElementById("modal-add-pond");
  if (!modal) return;
  document.getElementById("modal-pond-title").textContent = "+ Tambah Petak Kolam Baru";
  document.getElementById("btn-save-pond").textContent = "Simpan & Pilih Kolam Ini";
  document.getElementById("pond-id-input").value = "";
  document.getElementById("pond-name-input").value = "";
  document.getElementById("pond-code-input").value = "";
  document.getElementById("pond-area-input").value = "";
  document.getElementById("pond-age-input").value = "30";
  modal.classList.remove("hidden");
  document.getElementById("pond-name-input").focus();
}

function openEditPondModal(pondId) {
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
      saveBtn.textContent = saveBtn.dataset.originalText || "Simpan & Pilih Kolam Ini";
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
    // Mode Edit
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
    // Refresh pilihan dropdown dan otomatis pilih kolam baru/yang diedit
    setupForm(res.pond.id);
    handlePondSelectChange();
  } else {
    alert(res.error || "Gagal menyimpan data petak kolam.");
  }
  restorePondBtn();
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initInputPage);
} else {
  initInputPage();
}

