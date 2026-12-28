/*
 * Sea Trial Records — Uygulama Mantığı
 * - 10 form için ayrı taslak + çoklu kayıt yönetimi
 * - Çift katmanlı otomatik kayıt: localStorage + AndroidBridge (native dosya yedeği)
 * - Canlı formül hesaplamaları (Range Calculation, Top Speed, Z-Maneuver IMO L/V)
 * - Excel (.xlsx) ve PDF çıktı / paylaşım köprüsü
 */

const SCHEMA = window.SEA_TRIAL_SCHEMA;
const STORAGE_KEY = "seaTrialRecordsState_v2";
const LEGACY_KEY = "seaTrialRecords";

const defaultState = () => ({
  version: 2,
  lastVessel: { common: {}, conditions: {}, notes: "" },
  drafts: {},   // formId -> record object (unsaved/in-progress edits)
  records: []   // array of saved record objects { id, formId, title, createdAt, updatedAt, data }
});

let state = loadInitialState();
let activeFormId = null;
let editingRecordId = null; // null = editing draft for activeFormId; string = editing saved record
let activeData = null;      // currently loaded form data object
let activeSubTab = {};      // formId -> tab index
let recordFilter = "ALL";
let saveTimer = null;

const $ = (id) => document.getElementById(id);

function uid() {
  return "r_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 7);
}

function deepClone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

function esc(val) {
  return String(val ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function parseNum(v) {
  if (v === null || v === undefined) return NaN;
  const s = String(v).trim().replace(",", ".");
  if (!s) return NaN;
  const n = Number(s);
  return Number.isFinite(n) ? n : NaN;
}

function fmtNum(n, dec = 2) {
  if (!Number.isFinite(n)) return "";
  return n.toFixed(dec);
}

function getFormDef(formId) {
  return SCHEMA.forms.find((f) => f.id === formId);
}

function formatDateTime(iso) {
  if (!iso) return "";
  try {
    const d = new Date(iso);
    return d.toLocaleString("tr-TR", {
      day: "2-digit", month: "2-digit", year: "numeric",
      hour: "2-digit", minute: "2-digit"
    });
  } catch {
    return iso;
  }
}

/* ==================== PERSISTENCE ==================== */
function loadInitialState() {
  // 1) Try native Android backup first (survives cache clear)
  try {
    if (window.AndroidBridge && typeof AndroidBridge.loadState === "function") {
      const nativeRaw = AndroidBridge.loadState();
      if (nativeRaw && nativeRaw.length > 5) {
        const parsed = JSON.parse(nativeRaw);
        if (parsed && typeof parsed === "object" && Array.isArray(parsed.records)) {
          try { localStorage.setItem(STORAGE_KEY, nativeRaw); } catch {}
          return { ...defaultState(), ...parsed };
        }
      }
    }
  } catch (e) {
    console.warn("Native loadState error:", e);
  }

  // 2) Try v2 localStorage
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object" && Array.isArray(parsed.records)) {
        return { ...defaultState(), ...parsed };
      }
    }
  } catch {}

  // 3) Migrate legacy v1 records if present
  try {
    const legacyRaw = localStorage.getItem(LEGACY_KEY);
    if (legacyRaw) {
      const legacy = JSON.parse(legacyRaw);
      if (Array.isArray(legacy) && legacy.length) {
        const migrated = defaultState();
        legacy.forEach((lr) => {
          const def = getFormDef(lr.test);
          if (!def) return;
          const data = createBlankFormData(def.id);
          data.common = { ...data.common, ...(lr.common || {}) };
          data.conditions = { ...data.conditions, ...(lr.conditions || {}) };
          data.comments = lr.comments || "";
          migrated.records.push({
            id: uid(),
            formId: def.id,
            createdAt: lr.savedAt || new Date().toISOString(),
            updatedAt: lr.savedAt || new Date().toISOString(),
            data
          });
        });
        return migrated;
      }
    }
  } catch {}

  return defaultState();
}

function setSaveStatus(statusText, pending = false) {
  const dot = $("saveDot");
  const txt = $("saveText");
  if (dot) dot.classList.toggle("pending", pending);
  if (txt) txt.textContent = statusText;
}

function persistStateNow() {
  if (saveTimer) {
    clearTimeout(saveTimer);
    saveTimer = null;
  }
  const json = JSON.stringify(state);
  try {
    localStorage.setItem(STORAGE_KEY, json);
  } catch (e) {
    console.warn("localStorage save failed:", e);
  }
  try {
    if (window.AndroidBridge && typeof AndroidBridge.saveState === "function") {
      AndroidBridge.saveState(json);
    }
  } catch (e) {
    console.warn("Native saveState failed:", e);
  }
  setSaveStatus("Kaydedildi", false);
}

function schedulePersist() {
  setSaveStatus("Kaydediliyor...", true);
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(persistStateNow, 300);
}

function syncActiveToStorage() {
  if (!activeFormId || !activeData) return;
  activeData.updatedAt = new Date().toISOString();

  // Keep last vessel info updated whenever user fills common/conditions
  const hasAnyCommon = Object.values(activeData.common || {}).some((v) => String(v || "").trim() !== "");
  const hasAnyCond = Object.values(activeData.conditions || {}).some((v) => String(v || "").trim() !== "");
  if (hasAnyCommon) {
    state.lastVessel.common = { ...state.lastVessel.common, ...activeData.common };
  }
  if (hasAnyCond) {
    state.lastVessel.conditions = { ...state.lastVessel.conditions, ...activeData.conditions };
  }
  if (activeData.notes && String(activeData.notes).trim()) {
    state.lastVessel.notes = activeData.notes;
  }

  if (editingRecordId) {
    const rec = state.records.find((r) => r.id === editingRecordId);
    if (rec) {
      rec.data = activeData;
      rec.updatedAt = activeData.updatedAt;
    }
  } else {
    state.drafts[activeFormId] = activeData;
  }
  schedulePersist();
}

window.addEventListener("pagehide", persistStateNow);
document.addEventListener("visibilitychange", () => {
  if (document.hidden) persistStateNow();
});

/* ==================== BLANK DATA FACTORY ==================== */
function createBlankFormData(formId) {
  const def = getFormDef(formId);
  const common = {};
  SCHEMA.commonFields.forEach((f) => { common[f.key] = ""; });
  const conditions = {};
  SCHEMA.shipDataFields.forEach((f) => { conditions[f.key] = ""; });
  SCHEMA.envDataFields.forEach((f) => { conditions[f.key] = ""; });

  const base = {
    common,
    conditions,
    notes: "",
    comments: "",
    updatedAt: new Date().toISOString()
  };

  switch (formId) {
    case "PERFORMANCE TRIAL": {
      // Keep the original number of measurement rows, but leave reference labels
      // blank so each project's reference details can be entered by the user.
      const makeRows = () =>
        def.defaultRpms.map(() => ({
          ref: "", rpm1: "", rpm2: "", sog: "", fuel: "", load1: "", load2: "",
          interceptor: "", trim: "", heel: "", pitch: ""
        }));
      return { ...base, rows0: makeRows(), comments0: "", rows180: makeRows(), comments180: "" };
    }
    case "RANGE CALCULATION":
      return {
        ...base,
        rows: [
          { speed: "", time: "", rpm: "", load: "", fuelCons: "", fuelCap: def.defaultFuelCapacity, cog: "" },
          { speed: "", time: "", rpm: "", load: "", fuelCons: "", fuelCap: "", cog: "" }
        ]
      };
    case "ASTERN TRIAL":
      return {
        ...base,
        rows: def.defaultRpms.map((ref) => ({
          ref, portRpm: "", sog: "", fuel: "", load: "", cog: "", propRpm: "", extra: ""
        }))
      };
    case "TOP SPEED":
      return {
        ...base,
        runs: def.runLabels.map((label) => ({
          label, heading: "", distance: "1", time: "", maxSog: "", rpm: "", load: ""
        }))
      };
    case "STOPPING TRIAL":
      return {
        ...base,
        blocks: [
          { label: "0° Deneme (1. Koşu)", initCog: "", finalCog: "", rpm: "", initSog: "", stopTime: "", stopDist: "" },
          { label: "180° Deneme (2. Koşu)", initCog: "", finalCog: "", rpm: "", initSog: "", stopTime: "", stopDist: "" }
        ]
      };
    case "TURNING CIRCLE":
      return {
        ...base,
        port: { heading: "", rpm: "", initSog: "", finalSog: "", time180: "", time360: "", A: "", B: "", C: "", comments: "" },
        stb: { heading: "", rpm: "", initSog: "", finalSog: "", time180: "", time360: "", A: "", B: "", C: "", comments: "" }
      };
    case "ACCELERATION":
      return {
        ...base,
        headings: { h1: "", h2: "", h3: "", h4: "" },
        rows: def.defaultSpeeds.map((sog) => ({ sog, t1: "", t2: "", t3: "", t4: "" }))
      };
    case "Z-MANEUVER":
      return {
        ...base,
        calcL: "",
        calcVKn: "",
        portRows: def.portRows.map((r) => ({ cmd: r.cmd, cog: r.cog, sog: "", time: r.time, overshoot: "", rpm: "", load: "" })),
        portComments: "",
        stbRows: def.stbRows.map((r) => ({ cmd: r.cmd, cog: r.cog, sog: "", time: r.time, overshoot: "", rpm: "", load: "" })),
        stbComments: ""
      };
    case "SPIRAL MANEUVER":
      return {
        ...base,
        rows: def.defaultRows.map((r) => ({ cmd: r.cmd, time: r.time, sog: "", cog: "", yawRate: "", rpm: "", load: "" }))
      };
    case "USV STEERING LIMIT":
      return {
        ...base,
        matrix: deepClone(def.defaultMatrix)
      };
    default:
      return base;
  }
}

/* ==================== NAVIGATION ==================== */
function goHome() {
  persistStateNow();
  activeFormId = null;
  editingRecordId = null;
  activeData = null;
  $("viewForm").classList.add("hidden");
  $("viewHome").classList.remove("hidden");
  $("headerSub").textContent = "10 Form · Otomatik Kayıt · Excel & PDF";
  renderHome();
  window.scrollTo(0, 0);
}

function openForm(formId, recordId = null) {
  const def = getFormDef(formId);
  if (!def) return;
  activeFormId = formId;
  editingRecordId = recordId;

  if (recordId) {
    const rec = state.records.find((r) => r.id === recordId);
    if (!rec) return;
    activeData = rec.data;
  } else {
    if (!state.drafts[formId]) {
      state.drafts[formId] = createBlankFormData(formId);
    }
    activeData = state.drafts[formId];
  }

  $("viewHome").classList.add("hidden");
  $("viewForm").classList.remove("hidden");
  $("formNoBadge").textContent = `Form ${def.no}/10`;
  $("formTitle").textContent = def.title;
  $("formTrSub").textContent = `${def.trTitle} — ${def.desc}`;
  $("headerSub").textContent = def.title;

  const editBadge = $("formEditBadge");
  editBadge.classList.remove("hidden");
  if (editingRecordId) {
    editBadge.textContent = "Kayıtlı form düzenleniyor";
    editBadge.className = "pill saved";
  } else {
    editBadge.textContent = "Otomatik taslak";
    editBadge.className = "pill draft";
  }

  $("copyVesselBtn").classList.toggle("hidden", !hasLastVesselData());

  renderActiveForm();
  window.scrollTo(0, 0);
}

function startNewBlankForm() {
  if (!activeFormId) return;
  if (!editingRecordId && !confirm("Bu formdaki taslak temizlenip boş yeni bir form açılsın mı?")) return;
  editingRecordId = null;
  state.drafts[activeFormId] = createBlankFormData(activeFormId);
  activeData = state.drafts[activeFormId];
  $("formEditBadge").textContent = "Otomatik taslak";
  $("formEditBadge").className = "pill draft";
  persistStateNow();
  renderActiveForm();
  toast("Yeni boş form hazır");
}

function clearCurrentDraft() {
  if (!activeFormId) return;
  if (!confirm("Bu formdaki tüm girilen değerler sıfırlansın mı?")) return;
  const fresh = createBlankFormData(activeFormId);
  if (editingRecordId) {
    const rec = state.records.find((r) => r.id === editingRecordId);
    if (rec) rec.data = fresh;
  } else {
    state.drafts[activeFormId] = fresh;
  }
  activeData = fresh;
  persistStateNow();
  renderActiveForm();
  toast("Form temizlendi");
}

function hasLastVesselData() {
  return (
    Object.values(state.lastVessel.common || {}).some((v) => String(v || "").trim()) ||
    Object.values(state.lastVessel.conditions || {}).some((v) => String(v || "").trim())
  );
}

function copyLastVesselInfo() {
  if (!activeData || !hasLastVesselData()) {
    toast("Henüz kopyalanacak gemi bilgisi yok");
    return;
  }
  SCHEMA.commonFields.forEach((f) => {
    if (state.lastVessel.common[f.key] !== undefined && state.lastVessel.common[f.key] !== "") {
      activeData.common[f.key] = state.lastVessel.common[f.key];
    }
  });
  SCHEMA.shipDataFields.forEach((f) => {
    if (state.lastVessel.conditions[f.key] !== undefined && state.lastVessel.conditions[f.key] !== "") {
      activeData.conditions[f.key] = state.lastVessel.conditions[f.key];
    }
  });
  SCHEMA.envDataFields.forEach((f) => {
    if (state.lastVessel.conditions[f.key] !== undefined && state.lastVessel.conditions[f.key] !== "") {
      activeData.conditions[f.key] = state.lastVessel.conditions[f.key];
    }
  });
  if (state.lastVessel.notes) activeData.notes = state.lastVessel.notes;
  syncActiveToStorage();
  renderActiveForm();
  toast("Son gemi ve ortam bilgileri kopyalandı");
}

function saveCurrentRecord(returnHome) {
  if (!activeFormId || !activeData) return;
  const now = new Date().toISOString();
  activeData.updatedAt = now;

  if (editingRecordId) {
    const rec = state.records.find((r) => r.id === editingRecordId);
    if (rec) {
      rec.data = deepClone(activeData);
      rec.updatedAt = now;
    }
    toast("Kayıt güncellendi");
  } else {
    const newRec = {
      id: uid(),
      formId: activeFormId,
      createdAt: now,
      updatedAt: now,
      data: deepClone(activeData)
    };
    state.records.unshift(newRec);
    // Clear draft for clean next entry? Keep draft as editingRecordId so user doesn't lose view or double-save!
    delete state.drafts[activeFormId];
    editingRecordId = newRec.id;
    $("formEditBadge").textContent = "Kayıtlı form düzenleniyor";
    $("formEditBadge").className = "pill saved";
    toast("Form kaydedildi");
  }

  persistStateNow();
  if (returnHome) goHome();
}

function deleteRecord(id) {
  if (!confirm("Bu kaydı silmek istediğinize emin misiniz?")) return;
  state.records = state.records.filter((r) => r.id !== id);
  persistStateNow();
  renderHome();
  toast("Kayıt silindi");
}

function duplicateRecord(id) {
  const rec = state.records.find((r) => r.id === id);
  if (!rec) return;
  const now = new Date().toISOString();
  state.records.unshift({
    id: uid(),
    formId: rec.formId,
    createdAt: now,
    updatedAt: now,
    data: deepClone(rec.data)
  });
  persistStateNow();
  renderHome();
  toast("Kayıt çoğaltıldı");
}

function handleAndroidBack() {
  if (!$("imgModal").classList.contains("hidden")) {
    closeImgModal();
    return true;
  }
  if (activeFormId) {
    goHome();
    return true;
  }
  return false;
}
window.handleAndroidBack = handleAndroidBack;

/* ==================== HOME RENDER ==================== */
function draftHasContent(formId) {
  const d = state.drafts[formId];
  if (!d) return false;
  if (Object.values(d.common || {}).some((v) => String(v || "").trim())) return true;
  if (Object.values(d.conditions || {}).some((v) => String(v || "").trim())) return true;
  if (String(d.comments || "").trim() || String(d.comments0 || "").trim() || String(d.comments180 || "").trim()) return true;
  if (Object.values(d.contract || {}).some((v) => String(v || "").trim())) return true;
  if (Array.isArray(d.rows)) {
    return d.rows.some((r) => Object.entries(r).some(([k, v]) => k !== "ref" && k !== "cmd" && k !== "time" && k !== "sog" && k !== "fuelCap" && String(v || "").trim()));
  }
  if (Array.isArray(d.rows0)) {
    return [...d.rows0, ...(d.rows180 || [])].some((r) => Object.values(r).some((v) => String(v || "").trim()));
  }
  if (Array.isArray(d.runs)) {
    return d.runs.some((r) => r.heading || r.time || r.maxSog || r.rpm || r.load);
  }
  if (Array.isArray(d.blocks)) {
    return d.blocks.some((b) => b.initCog || b.finalCog || b.rpm || b.initSog || b.stopTime || b.stopDist);
  }
  if (d.port && d.stb) {
    return [...Object.values(d.port), ...Object.values(d.stb)].some((v) => String(v || "").trim());
  }
  return false;
}

function renderHome() {
  const total = state.records.length;
  $("homeSummaryPill").textContent = `${total} kayıt`;
  $("recordsCountPill").textContent = `${total} kayıt`;

  $("menuList").innerHTML = SCHEMA.forms.map((f) => {
    const count = state.records.filter((r) => r.formId === f.id).length;
    const hasDraft = draftHasContent(f.id);
    return `
      <button class="menu-item" onclick="openForm('${f.id}')">
        <div class="menu-num">${f.no}</div>
        <div class="menu-body">
          <div class="menu-title">${esc(f.title)}</div>
          <div class="menu-desc">${esc(f.desc)}</div>
        </div>
        <div class="menu-meta">
          ${count > 0 ? `<span class="pill saved">${count} kayıt</span>` : ""}
          ${hasDraft ? `<span class="pill draft">Taslak</span>` : ""}
          <span class="menu-arrow">›</span>
        </div>
      </button>
    `;
  }).join("");

  // Filter chips
  const usedFormIds = ["ALL", ...SCHEMA.forms.filter((f) => state.records.some((r) => r.formId === f.id)).map((f) => f.id)];
  if (!usedFormIds.includes(recordFilter)) recordFilter = "ALL";
  $("recordFilterChips").innerHTML = usedFormIds.length > 1
    ? usedFormIds.map((fid) => `<button class="chip ${recordFilter === fid ? "active" : ""}" onclick="setRecordFilter('${fid}')">${fid === "ALL" ? "Tümü" : esc(fid)}</button>`).join("")
    : "";

  const filtered = recordFilter === "ALL"
    ? state.records
    : state.records.filter((r) => r.formId === recordFilter);

  if (!filtered.length) {
    $("recordsList").innerHTML = `<p class="muted">Henüz kaydedilmiş form yok. Yukarıdan bir test seçip doldurmaya başlayabilirsiniz.</p>`;
    return;
  }

  $("recordsList").innerHTML = filtered.map((r) => {
    const v = r.data?.common?.["Vessel Name"] || "Gemi belirtilmedi";
    const dt = r.data?.common?.Date || "";
    const proj = r.data?.common?.["Project ID"] || "";
    return `
      <div class="record-item">
        <div class="record-top">
          <div>
            <div class="record-title">${esc(r.formId)}</div>
            <div class="record-sub">${esc(v)}${proj ? " · " + esc(proj) : ""}${dt ? " · " + esc(dt) : ""}</div>
            <div class="record-sub">Güncelleme: ${esc(formatDateTime(r.updatedAt))}</div>
          </div>
          <span class="pill saved">Kayıtlı</span>
        </div>
        <div class="record-actions">
          <button class="btn secondary sm" onclick="openForm('${r.formId}','${r.id}')">Aç / Düzenle</button>
          <button class="btn green sm" onclick="exportSingleRecordXlsx('${r.id}',false)">Excel</button>
          <button class="btn navy sm" onclick="exportSingleRecordPdf('${r.id}',false)">PDF</button>
          <button class="btn outline sm" onclick="duplicateRecord('${r.id}')">Çoğalt</button>
          <button class="btn red-soft sm" onclick="deleteRecord('${r.id}')">Sil</button>
        </div>
      </div>
    `;
  }).join("");
}

function setRecordFilter(fid) {
  recordFilter = fid;
  renderHome();
}

/* ==================== FORM FIELD HELPERS ==================== */
function inputAttr(type) {
  if (type === "decimal") return `type="text" inputmode="decimal"`;
  if (type === "number") return `type="number" inputmode="numeric"`;
  if (type === "date") return `type="date"`;
  return `type="text"`;
}

function renderField(path, label, tr, value, type = "text", placeholder = "") {
  return `
    <div class="field">
      <label>${esc(label)}${tr ? `<span class="tr-sub">${esc(tr)}</span>` : ""}</label>
      <input ${inputAttr(type)} data-path="${esc(path)}" value="${esc(value)}" placeholder="${esc(placeholder)}">
    </div>
  `;
}

function renderCommonSection() {
  return `
    <details class="accordion" open>
      <summary>Gemi ve Deneme Bilgileri (Project / Vessel)</summary>
      <div class="accordion-body">
        <div class="grid wide-4">
          ${SCHEMA.commonFields.map((f) =>
            renderField(`common.${f.key}`, f.label, f.tr, activeData.common[f.key] || "", f.type)
          ).join("")}
        </div>
      </div>
    </details>
  `;
}

function renderConditionsSection() {
  return `
    <details class="accordion">
      <summary>Trial Conditions (Gemi ve Çevre Koşulları)</summary>
      <div class="accordion-body">
        <h3>SHIP DATA (Gemi Verileri)</h3>
        <div class="grid wide-4">
          ${SCHEMA.shipDataFields.map((f) =>
            renderField(`conditions.${f.key}`, f.label, f.tr, activeData.conditions[f.key] || "", f.type)
          ).join("")}
        </div>
        <h3>ENVIRONMENTAL DATA (Çevre Verileri)</h3>
        <div class="grid wide-3">
          ${SCHEMA.envDataFields.map((f) =>
            renderField(`conditions.${f.key}`, f.label, f.tr, activeData.conditions[f.key] || "", f.type)
          ).join("")}
        </div>
        <div class="note-box">${esc(SCHEMA.standardWeatherNote)}</div>
        <div class="field">
          <label>Notes <span class="tr-sub">Genel koşul notları</span></label>
          <textarea data-path="notes" placeholder="Koşullarla ilgili ek notlar...">${esc(activeData.notes || "")}</textarea>
        </div>
      </div>
    </details>
  `;
}

function renderDiagram(def) {
  if (!def.diagram) return "";
  return `
    <div class="diagram-box" onclick="openImgModal('${esc(def.diagram)}')">
      <img src="${esc(def.diagram)}" alt="${esc(def.title)} diyagram">
      <div class="diagram-caption">${esc(def.diagramCaption || "")} (büyütmek için dokunun)</div>
    </div>
  `;
}

function renderCommentsCard(path = "comments", label = "Comments") {
  return `
    <div class="card">
      <div class="field">
        <label>${esc(label)} <span class="tr-sub">Açıklama / Gözlemler</span></label>
        <textarea data-path="${esc(path)}" placeholder="Deneme gözlemleri veya notlar...">${esc(getByPath(activeData, path) || "")}</textarea>
      </div>
    </div>
  `;
}

/* ==================== PATH GET/SET ==================== */
function getByPath(obj, path) {
  const parts = path.split(".");
  let cur = obj;
  for (const p of parts) {
    if (cur == null) return undefined;
    cur = cur[p];
  }
  return cur;
}

function setByPath(obj, path, value) {
  const parts = path.split(".");
  let cur = obj;
  for (let i = 0; i < parts.length - 1; i++) {
    cur = cur[parts[i]];
    if (cur == null) return;
  }
  cur[parts[parts.length - 1]] = value;
}

/* ==================== SPECIFIC FORM RENDERERS ==================== */
function renderActiveForm() {
  const def = getFormDef(activeFormId);
  let html = "";
  if (def.hasCommon) html += renderCommonSection();
  if (def.hasConditions) html += renderConditionsSection();

  switch (activeFormId) {
    case "PERFORMANCE TRIAL": html += renderPerformanceTrial(def); break;
    case "RANGE CALCULATION": html += renderRangeCalculation(def); break;
    case "ASTERN TRIAL": html += renderAsternTrial(def); break;
    case "TOP SPEED": html += renderTopSpeed(def); break;
    case "STOPPING TRIAL": html += renderStoppingTrial(def); break;
    case "TURNING CIRCLE": html += renderTurningCircle(def); break;
    case "ACCELERATION": html += renderAcceleration(def); break;
    case "Z-MANEUVER": html += renderZManeuver(def); break;
    case "SPIRAL MANEUVER": html += renderSpiralManeuver(def); break;
    case "USV STEERING LIMIT": html += renderUsvMatrix(def); break;
  }

  $("formContainer").innerHTML = html;
  bindFormInputs();
  refreshCalculatedOutputs();
}

function renderPerformanceTrial() {
  const tab = activeSubTab["PERFORMANCE TRIAL"] ?? 0;
  const key = tab === 0 ? "rows0" : "rows180";
  const commKey = tab === 0 ? "comments0" : "comments180";
  const rows = activeData[key];
  const heading = tab === 0 ? "PERFORMANCE TRIAL RECORDS 0⁰" : "PERFORMANCE TRIAL RECORDS 180⁰";

  return `
    <div class="card">
      <div class="subtabs">
        <button class="subtab ${tab === 0 ? "active" : ""}" onclick="setSubTab('PERFORMANCE TRIAL',0)">0° Rota</button>
        <button class="subtab ${tab === 1 ? "active" : ""}" onclick="setSubTab('PERFORMANCE TRIAL',1)">180° Rota</button>
      </div>
      <div class="section-banner">${heading}</div>
      ${rows.map((r, i) => `
        <div class="row-card ${i % 2 ? "alt" : ""}">
          <div class="row-card-head">
            <span class="ref-tag pink">Reference ${i + 1}</span>
            ${i >= 13 ? `<button class="btn red-soft sm" onclick="removeArrayRow('${key}',${i})">Sil</button>` : `<span class="muted">Engine RPM</span>`}
          </div>
          <div class="grid-3">
            ${renderField(`${key}.${i}.ref`, "Reference Details", "Referans detayları", r.ref, "text")}
            ${renderField(`${key}.${i}.rpm1`, "Engine RPM (1st)", "1. Devir", r.rpm1, "decimal")}
            ${renderField(`${key}.${i}.rpm2`, "Engine RPM (2nd)", "2. Devir", r.rpm2, "decimal")}
            ${renderField(`${key}.${i}.sog`, "SOG (kn)", "Hız", r.sog, "decimal")}
            ${renderField(`${key}.${i}.fuel`, "Total Fuel Cons. (l/h)", "Main Engine", r.fuel, "decimal")}
            ${renderField(`${key}.${i}.load1`, "Engine Load (%) 1st", "1. Yük", r.load1, "decimal")}
            ${renderField(`${key}.${i}.load2`, "Engine Load (%) 2nd", "2. Yük", r.load2, "decimal")}
            ${renderField(`${key}.${i}.interceptor`, "Interceptor Position", "", r.interceptor, "text")}
            ${renderField(`${key}.${i}.trim`, "Trim", "", r.trim, "decimal")}
            ${renderField(`${key}.${i}.heel`, "Heel", "", r.heel, "decimal")}
            ${renderField(`${key}.${i}.pitch`, "Propeller Pitch", "", r.pitch, "decimal")}
          </div>
        </div>
      `).join("")}
      <button class="btn secondary full" onclick="addPerfRow('${key}')">+ Ref / Ölçüm satırı ekle</button>
    </div>
    ${renderCommentsCard(commKey, tab === 0 ? "Comments (0⁰)" : "Comments (180⁰)")}
  `;
}

function addPerfRow(key) {
  activeData[key].push({
    ref: "", rpm1: "", rpm2: "", sog: "", fuel: "", load1: "", load2: "",
    interceptor: "", trim: "", heel: "", pitch: ""
  });
  syncActiveToStorage();
  renderActiveForm();
}

function renderRangeCalculation(def) {
  if (!activeData.contract) activeData.contract = { nm: "", kn: "", note: "" };
  return `
    <div class="card">
      <div class="section-banner">RANGE CALCULATION</div>
      <div class="ref-banner">
        <div style="margin-bottom:8px">Sözleşme Menzili</div>
        <div class="grid">
          ${renderField("contract.nm", "Menzil (Nm)", "", activeData.contract.nm, "decimal")}
          ${renderField("contract.kn", "Sürat (kn)", "", activeData.contract.kn, "decimal")}
          ${renderField("contract.note", "Açıklama", "", activeData.contract.note, "text")}
        </div>
        <div id="contractMsg"></div>
      </div>
      ${activeData.rows.map((r, i) => `
        <div class="row-card ${i % 2 ? "alt" : ""}">
          <div class="row-card-head">
            <span class="ref-tag blue">Satır ${i + 1}</span>
            ${activeData.rows.length > 1 ? `<button class="btn red-soft sm" onclick="removeArrayRow('rows',${i})">Sil</button>` : ""}
          </div>
          <div class="grid">
            ${renderField(`rows.${i}.speed`, "Service Speed (kn)", "Servis Sürati", r.speed, "decimal")}
            ${renderField(`rows.${i}.time`, "Time (min)", "Süre (dk)", r.time, "decimal")}
            ${renderField(`rows.${i}.rpm`, "Engine RPM", "Motor Devri", r.rpm, "decimal")}
            ${renderField(`rows.${i}.load`, "Engine Load (%)", "Motor Yükü", r.load, "decimal")}
            ${renderField(`rows.${i}.fuelCons`, "Total Fuel Consumption (l/h)", "Main engine display unit", r.fuelCons, "decimal")}
            ${renderField(`rows.${i}.fuelCap`, "Total Fuel Capacity (l)", "Toplam Yakıt Kapasitesi", r.fuelCap, "decimal")}
            ${renderField(`rows.${i}.cog`, "COG⁰", "Rota (°)", r.cog, "decimal")}
          </div>
          <div class="kpi-grid">
            <div class="kpi-card">
              <div class="kpi-label">Fuel Cap. / Fuel Cons. (saat)</div>
              <div class="kpi-value" id="rangeHours_${i}">-</div>
            </div>
            <div class="kpi-card" style="background:var(--accent)">
              <div class="kpi-label">Ship Range at Service Speed (Nm)</div>
              <div class="kpi-value" id="rangeNm_${i}">-</div>
            </div>
          </div>
          <div id="rangeMsg_${i}" aria-live="polite"></div>
        </div>
      `).join("")}
      <button class="btn secondary full" onclick="addRangeRow()">+ Satır ekle</button>
    </div>
    ${renderCommentsCard("comments", "Comments")}
  `;
}

function addRangeRow() {
  activeData.rows.push({ speed: "", time: "", rpm: "", load: "", fuelCons: "", fuelCap: "", cog: "" });
  syncActiveToStorage();
  renderActiveForm();
}

function renderAsternTrial() {
  return `
    <div class="card">
      <div class="section-banner">ASTERN TRIAL RECORDS</div>
      ${activeData.rows.map((r, i) => `
        <div class="row-card ${i % 2 ? "alt" : ""}">
          <div class="row-card-head">
            <span class="ref-tag pink">Ref: ${esc(r.ref || "Ek Satır " + (i + 1))}</span>
            ${i >= 4 ? `<button class="btn red-soft sm" onclick="removeArrayRow('rows',${i})">Sil</button>` : `<span class="muted">Engine RPM</span>`}
          </div>
          <div class="grid">
            ${i >= 4 ? renderField(`rows.${i}.ref`, "Reference Value", "Referans", r.ref, "text") : ""}
            ${renderField(`rows.${i}.portRpm`, "PORT (Engine RPM)", "İskele devir", r.portRpm, "decimal")}
            ${renderField(`rows.${i}.sog`, "SOG (kn)", "Hız", r.sog, "decimal")}
            ${renderField(`rows.${i}.fuel`, "Total Fuel Consumption (l/h)", "Yakıt tüketimi", r.fuel, "decimal")}
            ${renderField(`rows.${i}.load`, "Engine Load (%)", "Motor yükü", r.load, "decimal")}
            ${renderField(`rows.${i}.cog`, "COG⁰", "Rota (°)", r.cog, "decimal")}
            ${renderField(`rows.${i}.propRpm`, "Propeller RPM", "Pervane devri", r.propRpm, "decimal")}
            ${renderField(`rows.${i}.extra`, "STB / Ek Not", "Excel ek sütun", r.extra, "text")}
          </div>
        </div>
      `).join("")}
      <button class="btn secondary full" onclick="addAsternRow()">+ Satır ekle</button>
    </div>
    ${renderCommentsCard("comments", "Comments")}
  `;
}

function addAsternRow() {
  activeData.rows.push({ ref: "", portRpm: "", sog: "", fuel: "", load: "", cog: "", propRpm: "", extra: "" });
  syncActiveToStorage();
  renderActiveForm();
}

function renderTopSpeed() {
  return `
    <div class="card">
      <div class="section-banner">TOP SPEED TRIAL RECORDS</div>
      <div class="kpi-grid">
        <div class="kpi-card">
          <div class="kpi-label">Average Top Speed (kn)</div>
          <div class="kpi-value" id="tsAvgSpeed">-</div>
        </div>
        <div class="kpi-card" style="background:var(--accent)">
          <div class="kpi-label">Average Time (sec)</div>
          <div class="kpi-value" id="tsAvgTime">-</div>
        </div>
      </div>
      ${activeData.runs.map((r, i) => `
        <div class="row-card ${i % 2 ? "alt" : ""}">
          <div class="row-card-head">
            <span class="ref-tag blue">${esc(r.label)}</span>
            <span class="muted">Avg SOG: <strong id="tsRunAvg_${i}">-</strong> kn</span>
          </div>
          <div class="grid">
            ${renderField(`runs.${i}.heading`, "Heading / COG (⁰)", "Baş / Rota", r.heading, "decimal")}
            ${renderField(`runs.${i}.distance`, "Test Distance (Nm)", "Varsayılan: 1 Nm", r.distance, "decimal")}
            ${renderField(`runs.${i}.time`, "Time (sec)", "Süre (sn)", r.time, "decimal")}
            ${renderField(`runs.${i}.maxSog`, "Maximum SOG (kn)", "Maks. sürat", r.maxSog, "decimal")}
            ${renderField(`runs.${i}.rpm`, "Engine RPM", "Motor devri", r.rpm, "decimal")}
            ${renderField(`runs.${i}.load`, "Engine Load (%)", "Motor yükü", r.load, "decimal")}
          </div>
        </div>
      `).join("")}
    </div>
    ${renderCommentsCard("comments", "Comments")}
  `;
}

function renderStoppingTrial(def) {
  return `
    <div class="card">
      <div class="section-banner">STOPPING TRIAL RECORDS 0⁰ - 180⁰</div>
      <div class="ref-banner">${esc(def.manoeuvreNote)}</div>
      ${renderDiagram(def)}
      ${activeData.blocks.map((b, i) => `
        <div class="row-card ${i % 2 ? "alt" : ""}">
          <div class="row-card-head">
            <span class="ref-tag blue">${esc(b.label)}</span>
          </div>
          <div class="grid">
            ${renderField(`blocks.${i}.initCog`, "Initial Heading COG (⁰)", "Başlangıç rotası", b.initCog, "decimal")}
            ${renderField(`blocks.${i}.finalCog`, "Final Heading COG (⁰)", "Bitiş rotası", b.finalCog, "decimal")}
            ${renderField(`blocks.${i}.rpm`, "Engine RPM", "Motor devri", b.rpm, "decimal")}
            ${renderField(`blocks.${i}.initSog`, "Initial SOG (kn)", "Başlangıç sürati", b.initSog, "decimal")}
            ${renderField(`blocks.${i}.stopTime`, "Stopping Time (sec)", "Durma süresi (sn)", b.stopTime, "decimal")}
            ${renderField(`blocks.${i}.stopDist`, "Stopping Distance (m)", "Durma mesafesi (m)", b.stopDist, "decimal")}
          </div>
        </div>
      `).join("")}
    </div>
    ${renderCommentsCard("comments", "Comments")}
  `;
}

function renderTurningCircle(def) {
  const tab = activeSubTab["TURNING CIRCLE"] ?? 0;
  const sideKey = tab === 0 ? "port" : "stb";
  const sideTitle = tab === 0 ? "HARD TO PORT (İskele Alabanda)" : "HARD TO STARBOARD (Sancak Alabanda)";
  const d = activeData[sideKey];
  return `
    <div class="card">
      <div class="section-banner">TURNING CIRCLE TRIAL RECORDS</div>
      <div class="note-box">${esc(def.note)}</div>
      ${renderDiagram(def)}
      <div class="subtabs">
        <button class="subtab ${tab === 0 ? "active" : ""}" onclick="setSubTab('TURNING CIRCLE',0)">HARD TO PORT</button>
        <button class="subtab ${tab === 1 ? "active" : ""}" onclick="setSubTab('TURNING CIRCLE',1)">HARD TO STARBOARD</button>
      </div>
      <div class="section-banner subtle">${sideTitle}</div>
      <div class="grid">
        ${renderField(`${sideKey}.heading`, "Heading COG (⁰)", "Baş / Rota", d.heading, "decimal")}
        ${renderField(`${sideKey}.rpm`, "Engine RPM", "Motor devri", d.rpm, "decimal")}
        ${renderField(`${sideKey}.initSog`, "Initial SOG (kn)", "Başlangıç sürati", d.initSog, "decimal")}
        ${renderField(`${sideKey}.finalSog`, "Final SOG (kn)", "Son sürat", d.finalSog, "decimal")}
        ${renderField(`${sideKey}.time180`, "Turning Time to 180⁰ (sec)", "180° dönüş süresi", d.time180, "decimal")}
        ${renderField(`${sideKey}.time360`, "Turning Time to 360⁰ (sec)", "360° dönüş süresi", d.time360, "decimal")}
        ${renderField(`${sideKey}.A`, "A: Way ahead included stern/bow track (m)", "İleri yol (Advance)", d.A, "decimal")}
        ${renderField(`${sideKey}.B`, "B: Tactical diameter (m)", "Taktik çap", d.B, "decimal")}
        ${renderField(`${sideKey}.C`, "C: Turning circle diameter (m)", "Dönüş dairesi çapı", d.C, "decimal")}
      </div>
    </div>
    ${renderCommentsCard(`${sideKey}.comments`, tab === 0 ? "Comments (HARD TO PORT)" : "Comments (HARD TO STARBOARD)")}
  `;
}

function renderAcceleration(def) {
  return `
    <div class="card">
      <div class="section-banner">ACCELERATION TRIAL RECORDS 0⁰ - 180⁰</div>
      <div class="grid">
        ${renderField("headings.h1", "1st Run Heading COG (⁰)", "1. Koşu rotası", activeData.headings.h1, "decimal")}
        ${renderField("headings.h2", "2nd Run Heading COG (⁰)", "2. Koşu rotası", activeData.headings.h2, "decimal")}
        ${renderField("headings.h3", "3rd Run Heading COG (⁰)", "3. Koşu rotası", activeData.headings.h3, "decimal")}
        ${renderField("headings.h4", "4th Run Heading COG (⁰)", "4. Koşu rotası", activeData.headings.h4, "decimal")}
      </div>
      <p class="muted" style="margin:10px 0 6px">SOG (kn) değerlerini geminin hız aralığına göre düzenleyebilirsiniz. Süreler saniye (sec) cinsindendir.</p>
      <div class="table-scroll">
        <table class="compact">
          <thead>
            <tr>
              <th>SOG (kn)</th>
              <th>1st Run<br>Time (sec)</th>
              <th>2nd Run<br>Time (sec)</th>
              <th>3rd Run<br>Time (sec)</th>
              <th>4th Run<br>Time (sec)</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            ${activeData.rows.map((r, i) => `
              <tr>
                <td><input type="text" inputmode="decimal" data-path="rows.${i}.sog" value="${esc(r.sog)}" style="background:var(--pink-bg);font-weight:700;text-align:center"></td>
                <td><input type="text" inputmode="decimal" data-path="rows.${i}.t1" value="${esc(r.t1)}"></td>
                <td><input type="text" inputmode="decimal" data-path="rows.${i}.t2" value="${esc(r.t2)}"></td>
                <td><input type="text" inputmode="decimal" data-path="rows.${i}.t3" value="${esc(r.t3)}"></td>
                <td><input type="text" inputmode="decimal" data-path="rows.${i}.t4" value="${esc(r.t4)}"></td>
                <td style="text-align:center">${i >= 14 ? `<button class="btn red-soft sm" style="padding:5px 7px" onclick="removeArrayRow('rows',${i})">×</button>` : ""}</td>
              </tr>
            `).join("")}
          </tbody>
        </table>
      </div>
      <button class="btn secondary full" style="margin-top:8px" onclick="addAccelRow()">+ Sürat satırı ekle</button>
      <div class="note-box">${esc(def.footerNote)}</div>
    </div>
    ${renderCommentsCard("comments", "Comments")}
  `;
}

function addAccelRow() {
  activeData.rows.push({ sog: "", t1: "", t2: "", t3: "", t4: "" });
  syncActiveToStorage();
  renderActiveForm();
}

function renderZManeuver(def) {
  const tab = activeSubTab["Z-MANEUVER"] ?? 0;
  const key = tab === 0 ? "portRows" : "stbRows";
  const commKey = tab === 0 ? "portComments" : "stbComments";
  const banner = tab === 0 ? "To PORT START (İskeleye Başlangıç)" : "To STB START (Sancağa Başlangıç)";
  const rows = activeData[key];
  return `
    <div class="card">
      <div class="section-banner">Z- MANEUVER</div>
      ${renderDiagram(def)}
      <details class="accordion">
        <summary>Açıklama ve IMO Kabul Kriteri (L/V Hesaplayıcı)</summary>
        <div class="accordion-body">
          <div class="note-box" style="margin-top:0">${esc(def.note)}</div>
          <div class="grid">
            ${renderField("calcL", "L — Ship Length (m)", "Gemi boyu (m)", activeData.calcL || "", "decimal")}
            ${renderField("calcVKn", "V — Test Speed (kn)", "Test sürati (knot)", activeData.calcVKn || "", "decimal")}
          </div>
          <div class="kpi-grid" id="zCriteriaBox">
            <div class="kpi-card">
              <div class="kpi-label">1st Overshoot Limiti</div>
              <div class="kpi-value" id="zCrit1">-</div>
            </div>
            <div class="kpi-card" style="background:var(--accent)">
              <div class="kpi-label">2nd Overshoot Limiti</div>
              <div class="kpi-value" id="zCrit2">-</div>
            </div>
          </div>
          <p class="muted" id="zCritLv">L ve V değerlerini girerek IMO L/V kabul limitini hesaplayabilirsiniz.</p>
        </div>
      </details>

      <div class="subtabs">
        <button class="subtab ${tab === 0 ? "active" : ""}" onclick="setSubTab('Z-MANEUVER',0)">To PORT START</button>
        <button class="subtab ${tab === 1 ? "active" : ""}" onclick="setSubTab('Z-MANEUVER',1)">To STB START</button>
      </div>
      <div class="section-banner subtle">${banner}</div>
      ${rows.map((r, i) => `
        <div class="row-card ${i % 2 ? "alt" : ""}">
          <div class="row-card-head">
            <span class="ref-tag pink">Rudder: ${esc(r.cmd)}</span>
            <span class="muted">Adım ${i + 1}</span>
          </div>
          <div class="grid-3">
            ${renderField(`${key}.${i}.cog`, "COG (⁰)", "Rota", r.cog, "decimal")}
            ${renderField(`${key}.${i}.sog`, "SOG (kn)", "Hız", r.sog, "decimal")}
            ${renderField(`${key}.${i}.time`, "Time (sec)", "Süre", r.time, "decimal")}
            ${renderField(`${key}.${i}.overshoot`, "Overshoot Angle", "Sapma (°)", r.overshoot, "decimal")}
            ${renderField(`${key}.${i}.rpm`, "Engine RPM", "Devir", r.rpm, "decimal")}
            ${renderField(`${key}.${i}.load`, "Engine Load (%)", "Yük", r.load, "decimal")}
          </div>
        </div>
      `).join("")}
    </div>
    ${renderCommentsCard(commKey, tab === 0 ? "Comments (To PORT START)" : "Comments (To STB START)")}
  `;
}

function renderSpiralManeuver(def) {
  return `
    <div class="card">
      <div class="section-banner">SPIRAL MANEUVER</div>
      ${renderDiagram(def)}
      <details class="accordion">
        <summary>Spiral Manevra Açıklaması</summary>
        <div class="accordion-body">
          <div class="note-box" style="margin:0">${esc(def.note)}</div>
        </div>
      </details>
      <p class="muted" style="margin:8px 0">Sancak Yaw Rate değeri "+", iskele değeri "-" olarak girilir.</p>
      ${activeData.rows.map((r, i) => `
        <div class="row-card ${i % 2 ? "alt" : ""}">
          <div class="row-card-head">
            <span class="ref-tag pink">Rudder: ${esc(r.cmd)}</span>
            <span class="muted">Adım ${i + 1}/16</span>
          </div>
          <div class="grid-3">
            ${renderField(`rows.${i}.time`, "Time (Sec)", "Süre", r.time, "decimal")}
            ${renderField(`rows.${i}.sog`, "SOG (kn)", "Hız", r.sog, "decimal")}
            ${renderField(`rows.${i}.cog`, "COG (⁰)", "Rota", r.cog, "decimal")}
            ${renderField(`rows.${i}.yawRate`, "Yaw Rate (⁰/sec)", "+ STB / - Port", r.yawRate, "decimal")}
            ${renderField(`rows.${i}.rpm`, "Engine RPM", "Devir", r.rpm, "decimal")}
            ${renderField(`rows.${i}.load`, "Engine Load (%)", "Yük", r.load, "decimal")}
          </div>
        </div>
      `).join("")}
    </div>
    ${renderCommentsCard("comments", "Comments")}
  `;
}

function renderUsvMatrix(def) {
  return `
    <div class="card">
      <div class="section-banner">USV STEERING LIMIT — SoG(KN) vs Steering (Deg)</div>
      <p class="muted" style="margin-bottom:8px">Hücrelere dokunarak <strong>1</strong> (İzinli / Yeşil) ve <strong>0</strong> (Limit / Kırmızı) arasında geçiş yapın. Tablo yatay kaydırılabilir.</p>
      <div class="matrix-wrap">
        <table class="matrix">
          <thead>
            <tr>
              <th class="corner">SoG (KN)<br>↓ / Deg →</th>
              ${def.angles.map((a) => `<th>${a}°</th>`).join("")}
            </tr>
          </thead>
          <tbody>
            ${def.speeds.map((spd) => `
              <tr>
                <td class="speed-cell">${spd} kn</td>
                ${def.angles.map((_, idx) => {
                  const val = activeData.matrix[String(spd)]?.[idx] ?? 0;
                  return `<td><button type="button" class="mcell-btn val-${val}" onclick="toggleMatrixCell('${spd}',${idx})">${val}</button></td>`;
                }).join("")}
              </tr>
            `).join("")}
          </tbody>
        </table>
      </div>
      <button class="btn secondary full" style="margin-top:10px" onclick="resetUsvMatrix()">Varsayılan Excel matrisini geri yükle</button>
    </div>
    ${renderCommentsCard("comments", "Comments")}
  `;
}

function toggleMatrixCell(spd, idx) {
  const row = activeData.matrix[String(spd)];
  if (!row) return;
  row[idx] = row[idx] === 1 ? 0 : 1;
  syncActiveToStorage();
  renderActiveForm();
}

function resetUsvMatrix() {
  if (!confirm("Matris Excel'deki varsayılan 0/1 değerlerine döndürülsün mü?")) return;
  activeData.matrix = deepClone(getFormDef("USV STEERING LIMIT").defaultMatrix);
  syncActiveToStorage();
  renderActiveForm();
  toast("Varsayılan matris yüklendi");
}

function setSubTab(formId, idx) {
  activeSubTab[formId] = idx;
  renderActiveForm();
}

function removeArrayRow(key, idx) {
  if (!confirm("Bu satır silinsin mi?")) return;
  activeData[key].splice(idx, 1);
  syncActiveToStorage();
  renderActiveForm();
}

/* ==================== BINDINGS & LIVE FORMULAS ==================== */
function bindFormInputs() {
  $("formContainer").querySelectorAll("[data-path]").forEach((el) => {
    const handler = () => {
      setByPath(activeData, el.dataset.path, el.value);
      syncActiveToStorage();
      refreshCalculatedOutputs();
    };
    el.addEventListener("input", handler);
    el.addEventListener("change", handler);
  });
}

/* ==================== RANGE CALCULATION ==================== */
// Sözleşme değerleri kullanıcı tarafından girilir
function readContract(data) {
  const c = data?.contract || {};
  return { nm: readRangeNumber(c.nm, true), kn: readRangeNumber(c.kn, false), note: String(c.note ?? "").trim() };
}

function contractLine(data) {
  const c = data?.contract || {};
  const nm = String(c.nm ?? "").trim(), kn = String(c.kn ?? "").trim(), note = String(c.note ?? "").trim();
  return ["Sözleşme Menzili:", nm && `${nm} Nm`, kn && `@ ${kn} kn`, note && `— ${note}`].filter(Boolean).join(" ");
}

// Boş -> {empty}; geçersiz/belirsiz -> {error}; geçerli -> {value}
function readRangeNumber(raw, checkThousands) {
  const s = String(raw ?? "").trim();
  if (!s) return { empty: true, value: NaN };
  if (checkThousands && /^[1-9]\d{0,2}([.,]\d{3})+$/.test(s)) {
    return { error: `"${s}" belirsiz: binlik ayırıcı kullanmayın (ör. 3000)`, value: NaN };
  }
  const n = /^\d+([.,]\d*)?$|^[.,]\d+$/.test(s) ? parseNum(s) : NaN;
  if (!(n > 0)) return { error: `"${s}" geçersiz: sıfırdan büyük bir sayı girin`, value: NaN };
  return { value: n };
}

// 2. ve sonraki satırlarda kapasite boşsa 1. satırdaki kullanılır
function rangeCapacityRaw(rows, i) {
  const own = String(rows[i].fuelCap ?? "").trim();
  return own || (i > 0 ? String(rows[0].fuelCap ?? "").trim() : "");
}

function calcRangeRow(rows, i) {
  const spd = readRangeNumber(rows[i].speed, false);
  const fc = readRangeNumber(rows[i].fuelCons, true);
  const cap = readRangeNumber(rangeCapacityRaw(rows, i), true);
  const hours = cap.value / fc.value;
  const range = spd.value * hours;
  const errors = [["Sürat", spd], ["Tüketim", fc], ["Kapasite", cap]]
    .filter(([, x]) => x.error).map(([k, x]) => `${k}: ${x.error}`);
  const inherited = i > 0 && !String(rows[i].fuelCap ?? "").trim() && !cap.empty;

  return { hours, range, errors, inherited };
}

// Excel/PDF için kopya: kayıtlı veri değiştirilmez
function prepareRecordForExport(rec) {
  if (rec.formId !== "RANGE CALCULATION" || !Array.isArray(rec.data?.rows)) return rec;
  const rows = rec.data.rows.map((r, i, all) => {
    const clean = (raw, checkThousands) => {
      const x = readRangeNumber(raw, checkThousands);
      if (x.empty) return "";
      return x.error ? `${String(raw).trim()} (?)` : String(x.value);
    };
    const used = String(r.speed ?? "").trim() || String(r.fuelCons ?? "").trim();
    return {
      ...r,
      speed: clean(r.speed, false),
      fuelCons: clean(r.fuelCons, true),
      fuelCap: clean(used ? rangeCapacityRaw(all, i) : r.fuelCap, true)
    };
  });
  return { ...rec, data: { ...rec.data, rows, contractNote: contractLine(rec.data) } };
}

function refreshCalculatedOutputs() {
  if (!activeFormId || !activeData) return;

  if (activeFormId === "RANGE CALCULATION") {
    activeData.rows.forEach((r, i) => {
      const res = calcRangeRow(activeData.rows, i);
      const hEl = $(`rangeHours_${i}`);
      const nEl = $(`rangeNm_${i}`);
      const mEl = $(`rangeMsg_${i}`);
      if (hEl) hEl.textContent = Number.isFinite(res.hours) ? fmtNum(res.hours, 2) + " h" : "-";
      if (nEl) {
        nEl.textContent = Number.isFinite(res.range) ? fmtNum(res.range, 1) + " Nm" : "-";
      }
      if (mEl) {
        const lines = res.errors.map((t) => ["bad", t]);
        if (res.inherited) lines.push(["info", `Kapasite 1. satırdan alındı: ${rangeCapacityRaw(activeData.rows, i)} l`]);
        mEl.innerHTML = lines.map(([k, t]) => `<div class="range-msg ${k}">${esc(t)}</div>`).join("");
      }
    });
  }

  if (activeFormId === "RANGE CALCULATION" && $("contractMsg")) {
    const c = readContract(activeData);
    $("contractMsg").innerHTML = [["Menzil", c.nm], ["Sürat", c.kn]].filter(([, x]) => x.error)
      .map(([k, x]) => `<div class="range-msg bad">${esc(`${k}: ${x.error}`)}</div>`).join("");
  }

  if (activeFormId === "TOP SPEED") {
    const validTimes = [];
    const validSpeeds = [];
    activeData.runs.forEach((r, i) => {
      const dist = parseNum(r.distance);
      const d = dist > 0 ? dist : 1;
      const t = parseNum(r.time);
      const s = parseNum(r.maxSog);
      const el = $(`tsRunAvg_${i}`);
      if (t > 0) {
        if (el) el.textContent = fmtNum((3600 * d) / t, 2);
        validTimes.push(t);
      } else if (el) {
        el.textContent = "-";
      }
      if (s > 0) validSpeeds.push(s);
    });
    const avgSpdEl = $("tsAvgSpeed");
    const avgTimeEl = $("tsAvgTime");
    if (avgSpdEl) {
      avgSpdEl.textContent = validSpeeds.length
        ? fmtNum(validSpeeds.reduce((a, b) => a + b, 0) / validSpeeds.length, 2)
        : "-";
    }
    if (avgTimeEl) {
      avgTimeEl.textContent = validTimes.length
        ? fmtNum(validTimes.reduce((a, b) => a + b, 0) / validTimes.length, 2)
        : "-";
    }
  }

  if (activeFormId === "Z-MANEUVER") {
    const L = parseNum(activeData.calcL);
    const vKn = parseNum(activeData.calcVKn);
    const c1 = $("zCrit1");
    const c2 = $("zCrit2");
    const info = $("zCritLv");
    if (L > 0 && vKn > 0) {
      const V = vKn * 0.514444;
      const lv = L / V;
      const o1 = lv < 10 ? 10 : lv < 30 ? 5 + 0.5 * lv : 20;
      const o2 = lv < 10 ? 25 : lv < 30 ? 17.5 + 0.75 * lv : 40;
      if (c1) c1.textContent = fmtNum(o1, 2) + "°";
      if (c2) c2.textContent = fmtNum(o2, 2) + "°";
      if (info) info.textContent = `V = ${fmtNum(V, 2)} m/s · L/V = ${fmtNum(lv, 2)} s`;
    } else {
      if (c1) c1.textContent = "-";
      if (c2) c2.textContent = "-";
      if (info) info.textContent = "L ve V değerlerini girerek IMO L/V kabul limitini hesaplayabilirsiniz.";
    }
  }
}

/* ==================== EXPORT HELPERS ==================== */
function buildExportRecordsForCurrent() {
  if (!activeFormId || !activeData) return [];
  const now = new Date().toISOString();
  return [{
    id: editingRecordId || "draft",
    formId: activeFormId,
    createdAt: now,
    updatedAt: activeData.updatedAt || now,
    data: activeData
  }];
}

function buildAllExportRecords() {
  // Include all saved records, plus any non-empty drafts not yet saved
  const list = [...state.records];
  SCHEMA.forms.forEach((f) => {
    if (draftHasContent(f.id)) {
      list.push({
        id: "draft_" + f.id,
        formId: f.id,
        createdAt: state.drafts[f.id].updatedAt || new Date().toISOString(),
        updatedAt: state.drafts[f.id].updatedAt || new Date().toISOString(),
        data: state.drafts[f.id]
      });
    }
  });
  return list;
}

function slug(s) {
  return String(s || "SeaTrial")
    .replace(/[^a-zA-Z0-9_-]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 40) || "SeaTrial";
}

function timestampName() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}`;
}

function exportPayload(records, fileBase, format, shareAfter) {
  if (!records.length) {
    toast("Dışa aktarılacak kayıt yok");
    return;
  }
  const payload = JSON.stringify({
    exportedAt: new Date().toISOString(),
    records: records.map(prepareRecordForExport)
  });
  const fileName = `${fileBase}_${timestampName()}.${format}`;
  if (window.AndroidBridge) {
    if (format === "xlsx" && typeof AndroidBridge.exportXlsx === "function") {
      AndroidBridge.exportXlsx(payload, fileName, !!shareAfter);
      return;
    }
    if (format === "pdf" && typeof AndroidBridge.exportPdf === "function") {
      AndroidBridge.exportPdf(payload, fileName, !!shareAfter);
      return;
    }
  }
  // Browser preview fallback
  toast("Excel/PDF dışa aktarma Android APK içinde çalışır. JSON indiriliyor...");
  exportJsonBackup();
}

function exportAllXlsx(shareAfter = false) {
  exportPayload(buildAllExportRecords(), "SeaTrial_Records_Tumu", "xlsx", shareAfter);
}

function exportAllPdf(shareAfter = false) {
  exportPayload(buildAllExportRecords(), "SeaTrial_Records_Tumu", "pdf", shareAfter);
}

function exportActiveXlsx(shareAfter = false) {
  syncActiveToStorage();
  persistStateNow();
  exportPayload(buildExportRecordsForCurrent(), slug(activeFormId), "xlsx", shareAfter);
}

function exportActivePdf(shareAfter = false) {
  syncActiveToStorage();
  persistStateNow();
  exportPayload(buildExportRecordsForCurrent(), slug(activeFormId), "pdf", shareAfter);
}

function exportSingleRecordXlsx(id, shareAfter = false) {
  const rec = state.records.find((r) => r.id === id);
  if (!rec) return;
  exportPayload([rec], slug(rec.formId), "xlsx", shareAfter);
}

function exportSingleRecordPdf(id, shareAfter = false) {
  const rec = state.records.find((r) => r.id === id);
  if (!rec) return;
  exportPayload([rec], slug(rec.formId), "pdf", shareAfter);
}

function handleNavXlsx() {
  if (activeFormId) exportActiveXlsx(false);
  else exportAllXlsx(false);
}

function handleNavPdf() {
  if (activeFormId) exportActivePdf(false);
  else exportAllPdf(false);
}

function printActiveForm() {
  if (!activeFormId || !activeData) return;
  syncActiveToStorage();
  const def = getFormDef(activeFormId);
  const html = buildPrintHtml(def, activeData);
  if (window.AndroidBridge && typeof AndroidBridge.printHtml === "function") {
    AndroidBridge.printHtml(html, `${def.title}`);
  } else {
    window.print();
  }
}

function buildPrintHtml(def, data) {
  const kvRows = (fields, obj) =>
    fields.map((f) => `<tr><th>${esc(f.label)}</th><td>${esc(obj?.[f.key] || "")}</td></tr>`).join("");
  return `<!doctype html><html lang="tr"><head><meta charset="utf-8"><style>
    body{font:11px Arial,sans-serif;color:#111;margin:12px}
    h1{background:#003D4C;color:#fff;padding:8px 10px;font-size:15px;margin:0 0 8px}
    h2{background:#00859B;color:#fff;padding:5px 8px;font-size:12px;margin:10px 0 4px}
    table{border-collapse:collapse;width:100%;margin-bottom:6px}
    th,td{border:1px solid #888;padding:4px 6px;text-align:left}
    th{background:#DCEBEE}
    td{background:#fff}
  </style></head><body>
    <h1>SEA TRIAL RECORDS — ${esc(def.title)}</h1>
    <table>${kvRows(SCHEMA.commonFields, data.common)}</table>
    ${def.hasConditions ? `<h2>TRIAL CONDITIONS</h2><table>${kvRows([...SCHEMA.shipDataFields, ...SCHEMA.envDataFields], data.conditions)}</table>` : ""}
    <p><strong>Notlar:</strong> ${esc(data.notes || data.comments || "")}</p>
    <p style="font-size:10px;color:#555">Tam tablo ve diyagramlar için PDF Rapor İndir seçeneğini kullanın.</p>
  </body></html>`;
}

function exportJsonBackup() {
  persistStateNow();
  const data = JSON.stringify(state, null, 2);
  const name = `SeaTrial_Yedek_${timestampName()}.json`;
  if (window.AndroidBridge && typeof AndroidBridge.saveFile === "function") {
    const b64 = btoa(unescape(encodeURIComponent(data)));
    AndroidBridge.saveFile(name, b64, "application/json", false);
    return;
  }
  const a = document.createElement("a");
  const url = URL.createObjectURL(new Blob([data], { type: "application/json" }));
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

function importJsonBackup() {
  if (window.AndroidBridge && typeof AndroidBridge.pickJsonFile === "function") {
    AndroidBridge.pickJsonFile();
    return;
  }
  $("jsonFileInput").click();
}

$("jsonFileInput").addEventListener("change", (ev) => {
  const file = ev.target.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => window.onJsonPicked(String(reader.result || ""));
  reader.readAsText(file, "utf-8");
  ev.target.value = "";
});

window.onJsonPicked = function (raw) {
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.records)) {
      toast("Geçersiz yedek dosyası");
      return;
    }
    if (!confirm(`Yedekte ${parsed.records.length} kayıt bulundu. Mevcut verilerin üzerine yazılsın mı?`)) return;
    state = { ...defaultState(), ...parsed };
    persistStateNow();
    goHome();
    toast("Yedek geri yüklendi");
  } catch {
    toast("JSON dosyası okunamadı");
  }
};

/* ==================== UI HELPERS ==================== */
function toast(msg) {
  const el = $("toast");
  el.textContent = msg;
  el.style.display = "block";
  clearTimeout(toast._t);
  toast._t = setTimeout(() => { el.style.display = "none"; }, 2600);
}
window.showNativeToast = toast;

function openImgModal(src) {
  $("imgModalEl").src = src;
  $("imgModal").classList.remove("hidden");
}

function closeImgModal() {
  $("imgModal").classList.add("hidden");
}

/* ==================== INIT ==================== */
renderHome();
setSaveStatus("Otomatik kayıt aktif", false);

/* ARES QC/QA multi-project FAT/HAT/SAT portal */
const ARES_PROJECT_KEY='aresQcQaProjects_v1';
const ARES_FAT_FORMS=[
 {id:'loa-beam',title:'01. Tekne Boy ve Genişlik Ölçümü',fields:[['loaDesign','Tekne Tam Boy – Dizayn (m)'],['loaMeasured','Tekne Tam Boy – Ölçülen (m)'],['beamDesign','Tekne Tam Genişlik – Dizayn (m)'],['beamMeasured','Tekne Tam Genişlik – Ölçülen (m)']],note:'Baş/kıç ve iskele/sancak noktaları şakul ile zemine markalanır; markalar arası şerit metre ile ölçülür.'},
 {id:'epocast',title:'02. Epocast Uygulama Formu',fields:[['job','İş Tanımı'],['expiry','Epocast 36 sertifika son kullanma tarihi'],['foundationTemp','Uygulama sırasında foundation sıcaklığı (°C)'],['epocastTemp','Uygulama sırasında Epocast sıcaklığı (°C)'],['airTemp','Hava sıcaklığı (°C)'],['humidity','Bağıl nem (%)'],['mixTime','Karıştırma süresi'],['mixerRpm','Mixer devri'],['hardness','Barcoll hardness (48 saat sonra)'],['heightDesign','Yükseklik – Design'],['heightMeasured','Yükseklik – Measured'],['widthDesign','Genişlik – Design'],['widthMeasured','Genişlik – Measured'],['lengthDesign','Uzunluk – Design'],['lengthMeasured','Uzunluk – Measured']],note:'Kontrol adımları: Layn kontrolü; ürün sertifikası; uygulayıcı sertifikası; ekipman kalibrasyonu; mukavemet hesapları ve uygulama; foundation, Epocast ve hava koşulları; karıştırma; hardness.'},
 {id:'weight',title:'03. Tekne Ağırlık Ölçümü',fields:[['weightFinal','Tekne ağırlığı (kg)']],note:'Üç ölçüm yapılır. Her ölçümde üç loadcell satırı bulunur. 2. ölçümde tekne loadcell üzerinden kaldırılıp sıfırlanır. 3. ölçümde loadceller çapraz yer değiştirilir.'},
 {id:'waterjet',title:'04. Su Jeti Alarm Listesi',fields:[['steeringPort','Dümen kaybı sinyali – İskele (PASS/FAIL)'],['steeringStbd','Dümen kaybı sinyali – Sancak (PASS/FAIL)'],['pressurePort','Hidrolik yağ basıncı – İskele (PASS/FAIL)'],['pressureStbd','Hidrolik yağ basıncı – Sancak (PASS/FAIL)'],['levelPort','Hidrolik yağ tankı seviyesi – İskele (PASS/FAIL)'],['levelStbd','Hidrolik yağ tankı seviyesi – Sancak (PASS/FAIL)'],['tempPort','Hidrolik yağ sıcaklığı – İskele (PASS/FAIL)'],['tempStbd','Hidrolik yağ sıcaklığı – Sancak (PASS/FAIL)'],['comments','Yorumlar']],note:'Dümen kaybı: sesli veya görsel alarm. Hidrolik basınç: düşük basınç alarmı. Tank seviyesi: düşük seviye alarmı. Yağ sıcaklığı: yüksek sıcaklık alarmı.'},
 {id:'flushing',title:'05. Hidrolik Sistem Flushing Kontrol Formu',fields:[['line','Hat'],['workingPressure','Çalışma basıncı (bar)'],['pressureDate','Basınç test tarihi'],['appliedPressure','Uygulanan basınç (bar)'],['flushStart','Flushing başlangıç tarihi'],['flushEnd','Flushing bitiş tarihi'],['flushDate','Flushing kontrol tarihi'],['oilTemp','Yağ sıcaklığı (°C)'],['contamination','Yağ kirlilik seviyesi / ISO 4406'],['flushDuration','Flushing süresi'],['filterCheck','Filtre kontrolü'],['comments','Görüşler']]},
 {id:'tank',title:'06. Tank Test Procedure',fields:[['tankPosition','Tank konum kontrolü (Accept/Reject)'],['dimensions','Tank ana boyutları kontrolü (Accept/Reject)'],['fittings','Tank fittingleri kontrolü (Accept/Reject)'],['supports','Bağlantı ve destek elemanları kontrolü (Accept/Reject)'],['filled','Test planındaki seviyeye kadar su ile dolum ve hava kontrolü (Accept/Reject)'],['leak','Test sonrası deformasyon/kaçak kontrolü (Accept/Reject)'],['comments','Görüşler']]},
 {id:'hull',title:'07. Karina Ekipmanları Sızdırmazlık Kontrolü',fields:[['equipmentRows','Test ekipmanı satırları (Numara, ekipman adı, adet, sonuç, tarih)'],['procedure','Sızdırmazlık prosedürü notları'],['comments','Görüşler']],note:'Prosedür: sızdırmazlık malzemesinin kurulması; bölgenin vakum naylonu ile kapatılması; -0,3 / -0,5 bar vakum; içeriden sesli kaçak kontrolü. Ekipman satırları proje bazında düzenlenebilir.'}
];
let aresProjects=(()=>{try{return JSON.parse(localStorage.getItem(ARES_PROJECT_KEY)||'[]')}catch(e){return []}})();
let aresStage='FAT',aresProjectId=null,aresFatId=null;
function aresSaveProjects(){localStorage.setItem(ARES_PROJECT_KEY,JSON.stringify(aresProjects))}
function showStages(){['projectStage'].forEach(id=>$(id).classList.remove('hidden'));['projectList','stageMenu','fatFormView'].forEach(id=>$(id).classList.add('hidden'));$('viewHome').classList.add('hidden');$('viewForm').classList.add('hidden')}
function showProjects(){ $('projectStage').classList.add('hidden');$('projectList').classList.remove('hidden');$('stageMenu').classList.add('hidden');$('fatFormView').classList.add('hidden');renderAresProjects() }
function chooseStage(stage){aresStage=stage;showProjects()}
function addProject(){let name=prompt('Proje adı / tekne adı:');if(!name||!name.trim())return;let no=prompt('Proje numarası:')||'';let p={id:'p_'+Date.now(),name:name.trim(),no,createdAt:new Date().toISOString(),fat:{},hat:{},sat:{}};aresProjects.push(p);aresProjectId=p.id;aresSaveProjects();showStageMenu()}
function renderAresProjects(){let el=$('projects');el.innerHTML=aresProjects.length?aresProjects.map(p=>`<div class="project-card"><b>${esc(p.no||'')}</b> ${esc(p.name)}<div class="muted">FAT · HAT · SAT test aşamaları</div><button class="btn teal sm" onclick="selectAresProject('${p.id}')">Projeyi Aç</button></div>`).join(''):'<p class="muted">Henüz proje yok. Yeni proje ekleyin.</p>'}
function selectAresProject(id){aresProjectId=id;showStageMenu()}
function currentAresProject(){return aresProjects.find(p=>p.id===aresProjectId)}
function showStageMenu(){let p=currentAresProject();if(!p){showProjects();return}$('projectStage').classList.add('hidden');$('projectList').classList.add('hidden');$('fatFormView').classList.add('hidden');$('stageMenu').classList.remove('hidden');$('stageHeading').textContent=aresStage==='FAT'?'FACTORY TEST':aresStage==='HAT'?'HARBOUR TEST':'SEA TRIAL TEST';let el=$('stageForms');if(aresStage==='SAT'){ $('projectPortal').classList.add('hidden');$('viewHome').classList.remove('hidden');$('viewForm').classList.add('hidden');renderHome();return }if(aresStage==='HAT'){el.innerHTML='<p class="muted">HARBOUR TEST formları bu aşamada eklenmeye hazır.</p>';return}el.innerHTML=ARES_FAT_FORMS.map(f=>`<div class="fat-item"><b>${esc(f.title)}</b><button class="btn teal sm" onclick="openFatForm('${f.id}')">Formu Aç</button></div>`).join('')}
function openFatForm(id){let f=ARES_FAT_FORMS.find(x=>x.id===id),p=currentAresProject();if(!f||!p)return;aresFatId=id;$('stageMenu').classList.add('hidden');$('fatFormView').classList.remove('hidden');$('fatTitle').textContent=f.title;let d=p.fat[id]||{};let html=`<div class="fat-field"><label>Proje Nu. / İş Emri</label><input data-fat="projectNo" value="${esc(d.projectNo||p.no||'')}"></div>`;if(f.note)html+=`<p class="muted">${esc(f.note)}</p>`;html+=f.fields.map(([key,label])=>`<div class="fat-field"><label>${esc(label)}</label>${key==='comments'||key==='equipmentRows'||key==='procedure'?`<textarea rows="3" data-fat="${key}">${esc(d[key]||'')}</textarea>`:`<input data-fat="${key}" value="${esc(d[key]||'')}" ${key.toLowerCase().includes('date')||key.toLowerCase().includes('start')||key.toLowerCase().includes('end')?'type="date"':''}>`}</div>`).join('');if(id==='weight'){for(let n=1;n<=3;n++){html+=`<h3>${n}. Ölçüm</h3><table class="fat-table"><tr><th>Loadcellerin kıçtan mesafesi</th><th>Sancak</th><th>İskele</th><th>Toplam</th></tr>`;for(let r=0;r<3;r++)html+=`<tr>${Array.from({length:4},(_,c)=>`<td><input data-fat="m${n}_${r}_${c}" value="${esc(d[`m${n}_${r}_${c}`]||'')}"></td>`).join('')}</tr>`;html+=`<tr><th>Toplam</th>${[1,2,3].map(c=>`<td><input data-fat="m${n}_total_${c}" value="${esc(d[`m${n}_total_${c}`]||'')}"></td>`).join('')}</tr></table>`}}$('fatFields').innerHTML=html}
function saveFatForm(){let p=currentAresProject();if(!p||!aresFatId)return;let d={};document.querySelectorAll('#fatFields [data-fat]').forEach(el=>d[el.dataset.fat]=el.value);p.fat[aresFatId]=d;aresSaveProjects();toast('FAT formu proje içine kaydedildi');showStageMenu()}
// Start at project selection; existing SAT forms remain available under SAT.
window.addEventListener('load',()=>{ $('viewHome').classList.add('hidden');$('viewForm').classList.add('hidden');showStages(); });
