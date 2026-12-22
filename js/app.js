/* ==========================================================================
   MAIN SURVEY APPLICATION
   Reads QUESTION_ORDER and STEPS from config/survey.config.js, renders one
   screen at a time, validates answers, manages map drawers, and handles
   automatic Google Sheets submission + CSV backup downloads.
   ========================================================================== */

(function () {
  const cfg = window.SURVEY_CONFIG;
  const i18n = window.SurveyI18n;
  const root = document.getElementById("surveyRoot");
  const headerTitle = document.getElementById("headerTitle");
  const stepCounter = document.getElementById("stepCounter");
  const progressFill = document.getElementById("progressFill");
  const footerText = document.getElementById("footerText");
  const brandHomeBtn = document.getElementById("brandHomeBtn");
  const toastEl = document.getElementById("toast");

  let toastTimer = null;
  let arrMap = null;
  let primaryMap = null;
  let outsideMap = null;

  function createEmptyState() {
    return {
      screen: "intro", // "intro" | stepIndex (0..N-1) | "closing"
      overallDirtiness: null,
      arrondissements: {},
      iris: {},
      context: {
        postalCode: "",
        ageBracket: "",
        csp: "",
        gender: ""
      },
      interviewEmail: "",
      // UI-only transient state for map steps
      mapUi: {
        activeArrByStep: {},
        showMetro: cfg.MAP_SETTINGS.showMetroByDefault !== false,
        showLines: cfg.MAP_SETTINGS.showMetroLinesByDefault !== false,
        drawer: null, // { stepId, scope: "primary"|"outside", iris: {...}, reasons: [], note: "", isExisting: bool }
        isDemoMap: false,
        hasActiveIris: true
      },
      error: null,
      submission: {
        status: "idle", // "idle" | "saving" | "saved" | "not_configured" | "error"
        payload: null,
        responseId: null,
        error: null
      }
    };
  }

  let state = createEmptyState();

  function getOrder() {
    return (cfg.QUESTION_ORDER || []).filter((id) => Boolean(cfg.STEPS && cfg.STEPS[id]));
  }

  function ensureArrState(stepId) {
    if (!state.arrondissements[stepId]) {
      state.arrondissements[stepId] = { codes: [], reasons: [], note: "" };
    }
    return state.arrondissements[stepId];
  }

  function ensureIrisState(stepId) {
    if (!state.iris[stepId]) {
      state.iris[stepId] = { primary: [], outside: [], hasOutside: null };
    }
    return state.iris[stepId];
  }

  function showToast(message) {
    toastEl.textContent = message;
    toastEl.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.hidden = true;
    }, 2800);
  }

  function escapeHtml(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function getArrObj(code) {
    return cfg.ARRONDISSEMENTS.find((a) => String(a.code) === String(code));
  }

  function destroyMaps() {
    if (arrMap) {
      arrMap.destroy();
      arrMap = null;
    }
    if (primaryMap) {
      primaryMap.destroy();
      primaryMap = null;
    }
    if (outsideMap) {
      outsideMap.destroy();
      outsideMap = null;
    }
  }

  /* ------------------------------------------------------------------------
     Chrome / Header / Progress Sync
     ------------------------------------------------------------------------ */
  function syncChrome() {
    const lang = i18n.getLang();
    const order = getOrder();
    headerTitle.textContent = i18n.t(cfg.UI.siteTitle);
    footerText.textContent = i18n.t(cfg.UI.footer);
    document.title = i18n.t(cfg.UI.siteTitle);

    document.querySelectorAll(".lang-btn").forEach((btn) => {
      btn.setAttribute("aria-pressed", String(btn.dataset.lang === lang));
    });

    if (state.screen === "intro") {
      stepCounter.textContent = "";
      progressFill.style.width = "0%";
      root.classList.remove("is-wide");
    } else if (state.screen === "closing") {
      stepCounter.textContent = "";
      progressFill.style.width = "100%";
      root.classList.remove("is-wide");
    } else {
      const current = state.screen + 1;
      const total = order.length;
      stepCounter.textContent = i18n.t(cfg.UI.stepOf, { current, total });
      const pct = Math.round((current / total) * 100);
      progressFill.style.width = `${pct}%`;

      const stepCfg = cfg.STEPS[order[state.screen]];
      root.classList.toggle("is-wide", stepCfg && (stepCfg.type === "iris_map" || stepCfg.type === "arrondissement_select"));
    }
  }

  /* ------------------------------------------------------------------------
     Validation per step
     ------------------------------------------------------------------------ */
  function validateCurrentStep() {
    const order = getOrder();
    if (typeof state.screen !== "number") return null;
    const stepId = order[state.screen];
    const stepCfg = cfg.STEPS[stepId];
    const v = cfg.UI.validation;

    if (stepCfg.type === "scale") {
      if (state.overallDirtiness == null) return i18n.t(v.selectRating);
    }

    if (stepCfg.type === "arrondissement_select") {
      const data = ensureArrState(stepId);
      if (!data.codes.length) return i18n.t(v.selectArrondissement);
    }

    if (stepCfg.type === "iris_map") {
      const data = ensureIrisState(stepId);
      if (!data.primary.length && !data.outside.length) return i18n.t(v.selectIris);
      if (data.hasOutside === null) return i18n.t(v.answerOutside);
    }

    if (stepCfg.type === "context") {
      const c = state.context;
      const postal = (c.postalCode || "").trim();
      if (!/^\d{5}$/.test(postal)) return i18n.t(v.invalidPostal);
      if (!c.ageBracket || !c.csp || !c.gender) return i18n.t(v.completeContext);
    }

    if (stepCfg.type === "interview_optin") {
      const email = (state.interviewEmail || "").trim();
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return i18n.t(v.invalidEmail);
      }
    }

    return null;
  }

  /* ------------------------------------------------------------------------
     Navigation
     ------------------------------------------------------------------------ */
  function goNext() {
    const order = getOrder();
    if (state.screen === "intro") {
      state.error = null;
      state.screen = 0;
      render();
      window.scrollTo(0, 0);
      return;
    }

    if (typeof state.screen === "number") {
      const err = validateCurrentStep();
      if (err) {
        state.error = err;
        renderErrorBannerOnly();
        return;
      }
      state.error = null;
      state.mapUi.drawer = null;

      if (state.screen < order.length - 1) {
        state.screen += 1;
        render();
        window.scrollTo(0, 0);
      } else {
        submitSurvey();
      }
    }
  }

  function goBack() {
    state.error = null;
    state.mapUi.drawer = null;
    if (state.screen === 0) {
      state.screen = "intro";
    } else if (typeof state.screen === "number") {
      state.screen -= 1;
    }
    render();
    window.scrollTo(0, 0);
  }

  async function submitSurvey() {
    const responseId = state.submission.responseId || window.SurveyExport.generateResponseId();
    const payload = window.SurveyExport.buildPayload(state, responseId, i18n.getLang());

    state.submission = {
      status: "saving",
      payload,
      responseId,
      error: null
    };
    state.screen = "closing";
    render();
    window.scrollTo(0, 0);

    const result = await window.SurveyExport.postToGoogleSheets(payload);
    state.submission.status = result.status;
    state.submission.error = result.error || null;
    if (state.screen === "closing") renderClosingScreen();
  }

  async function retryUpload() {
    if (!state.submission.payload) return;
    state.submission.status = "saving";
    state.submission.error = null;
    renderClosingScreen();
    const result = await window.SurveyExport.postToGoogleSheets(state.submission.payload);
    state.submission.status = result.status;
    state.submission.error = result.error || null;
    if (state.screen === "closing") renderClosingScreen();
  }

  /* ------------------------------------------------------------------------
     Render Helpers
     ------------------------------------------------------------------------ */
  function renderErrorBannerOnly() {
    const existing = root.querySelector(".error-banner");
    if (!state.error) {
      if (existing) existing.remove();
      return;
    }
    if (existing) {
      existing.textContent = state.error;
      return;
    }
    const actions = root.querySelector(".step-actions");
    if (actions) {
      const div = document.createElement("div");
      div.className = "error-banner";
      div.setAttribute("role", "alert");
      div.textContent = state.error;
      actions.parentNode.insertBefore(div, actions);
    }
  }

  function renderNavFooter(isLastStep, showKeyboardHint) {
    const nextLabel = isLastStep ? i18n.t(cfg.UI.submit) : i18n.t(cfg.UI.continue);
    return `
      ${state.error ? `<div class="error-banner" role="alert">${escapeHtml(state.error)}</div>` : ""}
      <div class="step-actions">
        <button type="button" class="btn btn-ghost" data-action="back">&larr; ${escapeHtml(i18n.t(cfg.UI.back))}</button>
        <div class="step-actions-right">
          ${showKeyboardHint ? `<span class="keyboard-hint">${escapeHtml(i18n.t(cfg.UI.keyboardHint))}</span>` : ""}
          <button type="button" class="btn btn-primary" data-action="next">${escapeHtml(nextLabel)} &rarr;</button>
        </div>
      </div>
    `;
  }

  /* ------------------------------------------------------------------------
     Screen Renderers
     ------------------------------------------------------------------------ */
  function renderIntroScreen() {
    const intro = cfg.INTRO;
    const lang = i18n.getLang();
    const paragraphs = intro.paragraphs[lang] || intro.paragraphs.en;

    root.innerHTML = `
      <section class="step-shell card">
        <p class="eyebrow">${escapeHtml(i18n.t(intro.eyebrow))}</p>
        <h1 class="step-title">${escapeHtml(i18n.t(intro.title))}</h1>

        <div class="intro-meta">
          <span class="meta-pill">${escapeHtml(i18n.t(intro.duration))}</span>
          <span class="meta-pill is-shield">${escapeHtml(i18n.t(intro.anonymityBadge))}</span>
        </div>

        <div class="intro-body">
          ${paragraphs.map((p) => `<p>${escapeHtml(p)}</p>`).join("")}
        </div>

        <div class="intro-lang-bar">
          <span class="intro-lang-label">${escapeHtml(i18n.t(intro.chooseLanguage))}</span>
          <div class="intro-lang-buttons">
            <button type="button" class="lang-choice-btn ${lang === "en" ? "is-active" : ""}" data-set-lang="en">English</button>
            <button type="button" class="lang-choice-btn ${lang === "fr" ? "is-active" : ""}" data-set-lang="fr">Français</button>
          </div>
        </div>

        <div class="step-actions">
          <span></span>
          <div class="step-actions-right">
            <span class="keyboard-hint">${escapeHtml(i18n.t(cfg.UI.keyboardHint))}</span>
            <button type="button" class="btn btn-primary" data-action="next">${escapeHtml(i18n.t(cfg.UI.start))} &rarr;</button>
          </div>
        </div>
      </section>
    `;

    root.querySelectorAll("[data-set-lang]").forEach((btn) => {
      btn.addEventListener("click", () => i18n.setLang(btn.dataset.setLang));
    });
    root.querySelector("[data-action='next']").addEventListener("click", goNext);
  }

  function renderScaleStep(stepCfg, isLast) {
    const nums = [];
    for (let i = stepCfg.min; i <= stepCfg.max; i += 1) {
      const selected = state.overallDirtiness === i;
      const rangeClass = i <= 4 ? "is-clean-range" : (i >= 7 ? "is-dirty-range" : "");
      nums.push(
        `<button type="button" class="scale-btn ${selected ? "is-selected" : ""} ${rangeClass}" data-scale-val="${i}" aria-pressed="${selected}">${i}</button>`
      );
    }

    root.innerHTML = `
      <section class="step-shell card">
        <p class="eyebrow">${escapeHtml(i18n.t(stepCfg.eyebrow))}</p>
        <h2 class="step-title">${escapeHtml(i18n.t(stepCfg.title))}</h2>
        <p class="step-description">${escapeHtml(i18n.t(stepCfg.description))}</p>

        <div class="scale-wrap">
          <div class="scale-grid" role="radiogroup" aria-label="${escapeHtml(i18n.t(stepCfg.title))}">
            ${nums.join("")}
          </div>
          <div class="scale-labels">
            <span class="label-clean">${escapeHtml(i18n.t(stepCfg.minLabel))}</span>
            <span class="label-dirty">${escapeHtml(i18n.t(stepCfg.maxLabel))}</span>
          </div>
        </div>

        ${renderNavFooter(isLast, true)}
      </section>
    `;

    root.querySelectorAll("[data-scale-val]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.overallDirtiness = Number(btn.dataset.scaleVal);
        state.error = null;
        renderScaleStep(stepCfg, isLast);
      });
    });

    bindFooterButtons();
  }

  function renderArrondissementStep(stepId, stepCfg, isLast) {
    destroyMaps();
    const data = ensureArrState(stepId);
    const polarity = stepCfg.polarity === "dirty" ? "dirty" : "clean";
    const polarityClass = polarity === "dirty" ? "is-dirty" : "is-clean";
    const lang = i18n.getLang();
    const reasons = Array.isArray(stepCfg.reasons) ? stepCfg.reasons : [];
    const whyHintText = cfg.UI.whyHint ? i18n.t(cfg.UI.whyHint) : "";

    const pills = cfg.ARRONDISSEMENTS.map((a) => {
      const label = lang === "fr" ? a.fr : a.en;
      const parts = label.split(" — ");
      const selected = data.codes.includes(a.code);
      const isPrimary = data.codes[0] === a.code;
      return `
        <button type="button" class="arr-pill ${selected ? `is-selected ${polarityClass}` : ""} ${isPrimary ? "is-primary" : ""}" data-arr-code="${a.code}" aria-pressed="${selected}">
          <span class="arr-code">${escapeHtml(parts[0])}</span>
          ${parts[1] ? `<span class="arr-name">${escapeHtml(parts[1])}</span>` : ""}
        </button>
      `;
    }).join("");

    const reasonChips = reasons.map((r) => {
      const active = data.reasons.includes(r.id);
      return `<button type="button" class="chip ${active ? `is-selected ${polarityClass}` : ""}" data-reason-id="${r.id}" aria-pressed="${active}">${escapeHtml(i18n.t(r))}</button>`;
    }).join("");

    root.innerHTML = `
      <section class="step-shell card">
        <p class="eyebrow ${polarityClass}">${escapeHtml(i18n.t(stepCfg.eyebrow))}</p>
        <h2 class="step-title">${escapeHtml(i18n.t(stepCfg.title))}</h2>
        <p class="step-description">${escapeHtml(i18n.t(stepCfg.description))}</p>

        <div class="selection-summary">
          <span id="arrSelectedCount">${escapeHtml(i18n.t(cfg.UI.selectedCount, { count: data.codes.length }))}</span>
        </div>

        <div class="map-frame arr-map-frame">
          <div class="leaflet-map" id="arrSelectMap"></div>
          <div class="map-loading-overlay" id="arrMapLoader">${escapeHtml(i18n.t(cfg.UI.mapLoading))}</div>
        </div>

        <div class="arr-grid">${pills}</div>

        <div class="why-panel">
          <h3 class="why-title">${escapeHtml(i18n.t(stepCfg.whyTitle))}</h3>
          ${whyHintText ? `<p class="why-hint">${escapeHtml(whyHintText)}</p>` : ""}
          ${reasons.length ? `<div class="chips-wrap">${reasonChips}</div>` : ""}
          <textarea
            class="field-textarea"
            id="arrNoteInput"
            placeholder="${escapeHtml(i18n.t(cfg.UI.notePlaceholder))}"
          >${escapeHtml(data.note || "")}</textarea>
        </div>

        ${renderNavFooter(isLast, false)}
      </section>
    `;

    const syncArrSelectionUI = () => {
      const countEl = document.getElementById("arrSelectedCount");
      if (countEl) {
        countEl.textContent = i18n.t(cfg.UI.selectedCount, { count: data.codes.length });
      }
      root.querySelectorAll("[data-arr-code]").forEach((btn) => {
        const c = btn.dataset.arrCode;
        const selected = data.codes.includes(c);
        const isPrimary = data.codes[0] === c;
        btn.classList.toggle("is-selected", selected);
        btn.classList.toggle(polarityClass, selected);
        btn.classList.toggle("is-primary", isPrimary);
        btn.setAttribute("aria-pressed", String(selected));
      });
      if (arrMap) arrMap.refreshStyles(new Set(data.codes.map(String)));
    };

    const toggleArrCode = (code) => {
      const strCode = String(code);
      const idx = data.codes.indexOf(strCode);
      if (idx >= 0) {
        data.codes.splice(idx, 1);
      } else {
        data.codes.push(strCode);
      }
      state.error = null;
      renderErrorBannerOnly();
      syncArrSelectionUI();
    };

    // Initialize labeled interactive Paris arrondissements map
    const arrMapContainer = document.getElementById("arrSelectMap");
    if (arrMapContainer && window.SurveyMap && typeof window.SurveyMap.createArrondissementMap === "function") {
      arrMap = window.SurveyMap.createArrondissementMap(arrMapContainer, {
        polarity,
        selectedCodes: new Set(data.codes.map(String)),
        onArrClick: (info) => {
          if (info && info.code) toggleArrCode(info.code);
        },
        onLoaded: () => {
          const loader = document.getElementById("arrMapLoader");
          if (loader) loader.remove();
        }
      });
    }

    root.querySelectorAll("[data-arr-code]").forEach((btn) => {
      btn.addEventListener("click", () => toggleArrCode(btn.dataset.arrCode));
    });

    root.querySelectorAll("[data-reason-id]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.dataset.reasonId;
        const idx = data.reasons.indexOf(id);
        if (idx >= 0) data.reasons.splice(idx, 1);
        else data.reasons.push(id);
        btn.classList.toggle("is-selected");
        btn.classList.toggle(polarityClass);
        btn.setAttribute("aria-pressed", String(idx < 0));
      });
    });

    const noteEl = document.getElementById("arrNoteInput");
    noteEl.addEventListener("input", () => {
      data.note = noteEl.value;
    });

    bindFooterButtons();
  }

  /* ------------------------------------------------------------------------
     IRIS + Metro Interactive Map Step
     ------------------------------------------------------------------------ */
  function buildDrawerHtml(stepCfg, drawer) {
    if (!drawer) return "";
    const polarityClass = stepCfg.polarity === "dirty" ? "is-dirty" : "is-clean";
    const arrLabel = drawer.iris.arrondissement ? `${drawer.iris.arrondissement}e` : "";
    const reasons = Array.isArray(stepCfg.reasons) ? stepCfg.reasons : [];
    const whyHintText = cfg.UI.whyHint ? i18n.t(cfg.UI.whyHint) : "";
    const chips = reasons.map((r) => {
      const active = drawer.reasons.includes(r.id);
      return `<button type="button" class="chip ${active ? `is-selected ${polarityClass}` : ""}" data-drawer-reason="${r.id}" aria-pressed="${active}">${escapeHtml(i18n.t(r))}</button>`;
    }).join("");

    return `
      <div class="iris-drawer" role="dialog" aria-label="${escapeHtml(drawer.iris.nom_iris)}">
        <div class="drawer-head">
          <div>
            <h4 class="drawer-iris-name">${escapeHtml(drawer.iris.nom_iris)}</h4>
            <p class="drawer-iris-meta">${escapeHtml([arrLabel, drawer.iris.code_iris].filter(Boolean).join(" · "))}</p>
          </div>
          <button type="button" class="drawer-close" data-drawer-close aria-label="${escapeHtml(i18n.t(cfg.UI.close))}">&times;</button>
        </div>

        <p class="drawer-subtitle">${escapeHtml(i18n.t(stepCfg.drawerTitle))}</p>
        ${whyHintText ? `<p class="why-hint">${escapeHtml(whyHintText)}</p>` : ""}
        ${reasons.length ? `<div class="chips-wrap">${chips}</div>` : ""}

        <textarea
          class="field-textarea"
          id="drawerNoteInput"
          placeholder="${escapeHtml(i18n.t(cfg.UI.notePlaceholder))}"
        >${escapeHtml(drawer.note || "")}</textarea>

        <div class="drawer-actions">
          ${drawer.isExisting
            ? `<button type="button" class="btn btn-ghost btn-sm" data-drawer-remove>${escapeHtml(i18n.t(cfg.UI.removeSelection))}</button>`
            : `<span></span>`}
          <button type="button" class="btn ${polarityClass === "is-dirty" ? "btn-dirty" : "btn-clean"} btn-sm" data-drawer-save>
            ${escapeHtml(i18n.t(cfg.UI.saveSelection))}
          </button>
        </div>
      </div>
    `;
  }

  function renderSelectedIrisChips(items, scope, polarityClass, stepId, stepCfg) {
    if (!items.length) return "";
    return items.map((item) => `
      <span class="selected-iris-item ${polarityClass}">
        <button type="button" class="selected-iris-edit" data-edit-iris="${escapeHtml(item.code_iris)}" data-edit-scope="${scope}">
          ${escapeHtml(item.nom_iris)}${item.arrondissement ? ` (${escapeHtml(item.arrondissement)}e)` : ""}
        </button>
        <button type="button" class="selected-iris-remove" data-remove-iris="${escapeHtml(item.code_iris)}" data-remove-scope="${scope}" aria-label="${escapeHtml(i18n.t(cfg.UI.removeSelection))}">&times;</button>
      </span>
    `).join("");
  }

  function renderIrisMapStep(stepId, stepCfg, isLast) {
    destroyMaps();

    const data = ensureIrisState(stepId);
    const polarity = stepCfg.polarity === "dirty" ? "dirty" : "clean";
    const polarityClass = polarity === "dirty" ? "is-dirty" : "is-clean";
    const sourceArr = state.arrondissements[stepCfg.sourceArrondissementStep];
    const chosenArrCodes = sourceArr && sourceArr.codes.length ? sourceArr.codes : [];

    // Determine active arrondissement tab
    let activeArrCode = state.mapUi.activeArrByStep[stepId];
    if (chosenArrCodes.length && !chosenArrCodes.includes(activeArrCode)) {
      activeArrCode = chosenArrCodes[0];
      state.mapUi.activeArrByStep[stepId] = activeArrCode;
    }
    const activeArrObj = activeArrCode ? getArrObj(activeArrCode) : null;
    const focusInsee = activeArrObj ? activeArrObj.insee : null;
    const chosenInsees = chosenArrCodes.map((c) => (getArrObj(c) || {}).insee).filter(Boolean);

    const tabsHtml = chosenArrCodes.length > 1
      ? `<div class="arr-tabs" role="tablist">
          ${chosenArrCodes.map((code) => {
            const obj = getArrObj(code);
            const label = obj ? (i18n.getLang() === "fr" ? obj.fr : obj.en) : `${code}e`;
            const isActive = code === activeArrCode;
            return `<button type="button" role="tab" aria-selected="${isActive}" class="arr-tab ${isActive ? `is-active ${polarityClass}` : ""}" data-arr-tab="${code}">${escapeHtml(label)}</button>`;
          }).join("")}
        </div>`
      : "";

    const primaryDrawer = state.mapUi.drawer && state.mapUi.drawer.stepId === stepId && state.mapUi.drawer.scope === "primary"
      ? state.mapUi.drawer
      : null;
    const outsideDrawer = state.mapUi.drawer && state.mapUi.drawer.stepId === stepId && state.mapUi.drawer.scope === "outside"
      ? state.mapUi.drawer
      : null;

    root.innerHTML = `
      <section class="step-shell card">
        <p class="eyebrow ${polarityClass}">${escapeHtml(i18n.t(stepCfg.eyebrow))}</p>
        <h2 class="step-title">${escapeHtml(i18n.t(stepCfg.title))}</h2>
        <p class="step-description">${escapeHtml(i18n.t(stepCfg.description))}</p>

        ${tabsHtml}

        <div class="map-toolbar">
          <div class="layer-toggles">
            <button type="button" class="toggle-chip ${state.mapUi.showMetro ? "is-on" : ""}" data-toggle-layer="metro">
              <span class="toggle-dot"></span>
              ${escapeHtml(i18n.t(cfg.UI.layerMetro))}
            </button>
            <button type="button" class="toggle-chip ${state.mapUi.showLines ? "is-on" : ""}" data-toggle-layer="lines">
              <span class="toggle-dot"></span>
              ${escapeHtml(i18n.t(cfg.UI.layerLines))}
            </button>
          </div>
          <div class="map-legend">
            <span class="legend-item"><span class="legend-swatch ${polarityClass}"></span>${escapeHtml(i18n.t(cfg.UI.layerLegendPrimary))}</span>
            ${focusInsee ? `<span class="legend-item"><span class="legend-swatch is-focus"></span>${escapeHtml(i18n.t(cfg.UI.layerLegendFocus))}</span>` : ""}
          </div>
        </div>

        <div class="map-frame">
          <div class="leaflet-map" id="primaryIrisMap"></div>
          <div class="map-loading-overlay" id="primaryMapLoader">${escapeHtml(i18n.t(cfg.UI.mapLoading))}</div>
          <div id="primaryDrawerSlot">${buildDrawerHtml(stepCfg, primaryDrawer)}</div>
        </div>
        <div id="demoNoticeSlot"></div>

        <div class="selected-iris-block" id="primarySelectedBlock">
          ${data.primary.length ? `
            <p class="selected-iris-heading">${escapeHtml(i18n.t(stepCfg.selectedListLabel))} (${data.primary.length}/${cfg.MAP_SETTINGS.maxPrimaryIris})</p>
            <div class="selected-iris-list">${renderSelectedIrisChips(data.primary, "primary", polarityClass, stepId, stepCfg)}</div>
          ` : ""}
        </div>

        <div class="outside-section">
          <p class="outside-question">${escapeHtml(i18n.t(stepCfg.outsideQuestion))}</p>
          <div class="yn-group" role="group">
            <button type="button" class="yn-btn ${data.hasOutside === true ? "is-selected" : ""}" data-outside-yn="yes">${escapeHtml(i18n.t(cfg.UI.yes))}</button>
            <button type="button" class="yn-btn ${data.hasOutside === false ? "is-selected" : ""}" data-outside-yn="no">${escapeHtml(i18n.t(cfg.UI.no))}</button>
          </div>

          ${data.hasOutside === true ? `
            <div class="outside-map-panel">
              <p class="step-description" style="margin-top:0;">${escapeHtml(i18n.t(stepCfg.outsideMapHint, { max: cfg.MAP_SETTINGS.maxAdditionalIris }))}</p>
              <div class="map-frame">
                <div class="leaflet-map" id="outsideIrisMap"></div>
                <div class="map-loading-overlay" id="outsideMapLoader">${escapeHtml(i18n.t(cfg.UI.mapLoading))}</div>
                <div id="outsideDrawerSlot">${buildDrawerHtml(stepCfg, outsideDrawer)}</div>
              </div>
              <div class="selected-iris-block" id="outsideSelectedBlock">
                ${data.outside.length ? `
                  <p class="selected-iris-heading">${escapeHtml(i18n.t(stepCfg.outsideListLabel))} (${data.outside.length}/${cfg.MAP_SETTINGS.maxAdditionalIris})</p>
                  <div class="selected-iris-list">${renderSelectedIrisChips(data.outside, "outside", polarityClass, stepId, stepCfg)}</div>
                ` : ""}
              </div>
            </div>
          ` : ""}
        </div>

        ${renderNavFooter(isLast, false)}
      </section>
    `;

    const openDrawerForIris = (irisInfo, scope) => {
      const list = scope === "primary" ? data.primary : data.outside;
      const cap = scope === "primary" ? cfg.MAP_SETTINGS.maxPrimaryIris : cfg.MAP_SETTINGS.maxAdditionalIris;
      const existing = list.find((item) => item.code_iris === irisInfo.code_iris);

      if (!existing && list.length >= cap) {
        showToast(i18n.t(cfg.UI.capReached, { max: cap }));
        return;
      }

      state.mapUi.drawer = {
        stepId,
        scope,
        iris: irisInfo,
        reasons: existing ? [...existing.reasons] : [],
        note: existing ? existing.note : "",
        isExisting: Boolean(existing)
      };

      const slot = document.getElementById(scope === "primary" ? "primaryDrawerSlot" : "outsideDrawerSlot");
      if (slot) {
        slot.innerHTML = buildDrawerHtml(stepCfg, state.mapUi.drawer);
        bindDrawerEvents(stepId, stepCfg, polarityClass);
      }
    };

    const syncSelectedUIAndMaps = () => {
      const primaryCodes = new Set(data.primary.map((i) => i.code_iris));
      const outsideCodes = new Set(data.outside.map((i) => i.code_iris));
      if (primaryMap) primaryMap.refreshStyles(primaryCodes);
      if (outsideMap) outsideMap.refreshStyles(outsideCodes);

      const pBlock = document.getElementById("primarySelectedBlock");
      if (pBlock) {
        pBlock.innerHTML = data.primary.length
          ? `<p class="selected-iris-heading">${escapeHtml(i18n.t(stepCfg.selectedListLabel))} (${data.primary.length}/${cfg.MAP_SETTINGS.maxPrimaryIris})</p>
             <div class="selected-iris-list">${renderSelectedIrisChips(data.primary, "primary", polarityClass, stepId, stepCfg)}</div>`
          : "";
      }

      const oBlock = document.getElementById("outsideSelectedBlock");
      if (oBlock) {
        oBlock.innerHTML = data.outside.length
          ? `<p class="selected-iris-heading">${escapeHtml(i18n.t(stepCfg.outsideListLabel))} (${data.outside.length}/${cfg.MAP_SETTINGS.maxAdditionalIris})</p>
             <div class="selected-iris-list">${renderSelectedIrisChips(data.outside, "outside", polarityClass, stepId, stepCfg)}</div>`
          : "";
      }

      bindSelectedChipEvents(data, openDrawerForIris, syncSelectedUIAndMaps);
    };

    // Initialize Primary Map
    const primaryContainer = document.getElementById("primaryIrisMap");
    primaryMap = window.SurveyMap.createIrisMap(primaryContainer, {
      mode: focusInsee ? "arrondissement" : "paris",
      polarity,
      focusInsee,
      selectedCodes: new Set(data.primary.map((i) => i.code_iris)),
      showMetro: state.mapUi.showMetro,
      showLines: state.mapUi.showLines,
      onIrisClick: (irisInfo) => openDrawerForIris(irisInfo, "primary"),
      onLoaded: (meta) => {
        const loader = document.getElementById("primaryMapLoader");
        if (loader) loader.remove();
        const noticeSlot = document.getElementById("demoNoticeSlot");
        if (noticeSlot && meta.isDemo) {
          noticeSlot.innerHTML = `<div class="demo-notice">${escapeHtml(i18n.t(cfg.UI.demoMapNotice))}</div>`;
        } else if (noticeSlot && !meta.hasActiveIris) {
          noticeSlot.innerHTML = `<div class="demo-notice">${escapeHtml(i18n.t(cfg.UI.noIrisInArr))}</div>`;
        }
      }
    });

    // Initialize Optional General Paris Map
    if (data.hasOutside === true) {
      const outsideContainer = document.getElementById("outsideIrisMap");
      outsideMap = window.SurveyMap.createIrisMap(outsideContainer, {
        mode: "paris",
        polarity,
        excludeInsees: chosenInsees,
        selectedCodes: new Set(data.outside.map((i) => i.code_iris)),
        showMetro: state.mapUi.showMetro,
        showLines: state.mapUi.showLines,
        onIrisClick: (irisInfo) => openDrawerForIris(irisInfo, "outside"),
        onLoaded: () => {
          const loader = document.getElementById("outsideMapLoader");
          if (loader) loader.remove();
        }
      });
    }

    // Bind arrondissement tabs
    root.querySelectorAll("[data-arr-tab]").forEach((tab) => {
      tab.addEventListener("click", () => {
        const nextCode = tab.dataset.arrTab;
        state.mapUi.activeArrByStep[stepId] = nextCode;
        root.querySelectorAll("[data-arr-tab]").forEach((t) => {
          const active = t.dataset.arrTab === nextCode;
          t.classList.toggle("is-active", active);
          t.classList.toggle(polarityClass, active);
          t.setAttribute("aria-selected", String(active));
        });
        const obj = getArrObj(nextCode);
        if (primaryMap && obj) primaryMap.setFocus(obj.insee);
      });
    });

    // Bind layer toggles
    root.querySelectorAll("[data-toggle-layer]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const layer = btn.dataset.toggleLayer;
        if (layer === "metro") state.mapUi.showMetro = !state.mapUi.showMetro;
        if (layer === "lines") state.mapUi.showLines = !state.mapUi.showLines;
        btn.classList.toggle("is-on", layer === "metro" ? state.mapUi.showMetro : state.mapUi.showLines);
        const vis = { showMetro: state.mapUi.showMetro, showLines: state.mapUi.showLines };
        if (primaryMap) primaryMap.setLayerVisibility(vis);
        if (outsideMap) outsideMap.setLayerVisibility(vis);
      });
    });

    // Bind Yes/No outside toggle
    root.querySelectorAll("[data-outside-yn]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const nextVal = btn.dataset.outsideYn === "yes";
        data.hasOutside = nextVal;
        state.error = null;
        if (!nextVal && state.mapUi.drawer && state.mapUi.drawer.scope === "outside") {
          state.mapUi.drawer = null;
        }
        renderIrisMapStep(stepId, stepCfg, isLast);
      });
    });

    bindSelectedChipEvents(data, openDrawerForIris, syncSelectedUIAndMaps);
    if (primaryDrawer || outsideDrawer) bindDrawerEvents(stepId, stepCfg, polarityClass);
    bindFooterButtons();

    // Helper bound inside step closure for drawer buttons
    function bindDrawerEvents(sId, sCfg, pClass) {
      const slot = document.getElementById(
        state.mapUi.drawer && state.mapUi.drawer.scope === "outside" ? "outsideDrawerSlot" : "primaryDrawerSlot"
      );
      if (!slot || !state.mapUi.drawer) return;

      const closeBtn = slot.querySelector("[data-drawer-close]");
      if (closeBtn) {
        closeBtn.addEventListener("click", () => {
          state.mapUi.drawer = null;
          slot.innerHTML = "";
        });
      }

      slot.querySelectorAll("[data-drawer-reason]").forEach((chip) => {
        chip.addEventListener("click", () => {
          const id = chip.dataset.drawerReason;
          const idx = state.mapUi.drawer.reasons.indexOf(id);
          if (idx >= 0) state.mapUi.drawer.reasons.splice(idx, 1);
          else state.mapUi.drawer.reasons.push(id);
          chip.classList.toggle("is-selected", idx < 0);
          chip.classList.toggle(pClass, idx < 0);
          chip.setAttribute("aria-pressed", String(idx < 0));
        });
      });

      const noteEl = slot.querySelector("#drawerNoteInput");
      if (noteEl) {
        noteEl.addEventListener("input", () => {
          if (state.mapUi.drawer) state.mapUi.drawer.note = noteEl.value;
        });
      }

      const saveBtn = slot.querySelector("[data-drawer-save]");
      if (saveBtn) {
        saveBtn.addEventListener("click", () => {
          const d = state.mapUi.drawer;
          if (!d) return;
          const hasReasons = Array.isArray(sCfg.reasons) && sCfg.reasons.length > 0;
          if (hasReasons && !d.reasons.length && !(d.note || "").trim()) {
            showToast(i18n.t(cfg.UI.validation.selectReasonOrNote));
            return;
          }
          const list = d.scope === "primary" ? data.primary : data.outside;
          const existingIdx = list.findIndex((i) => i.code_iris === d.iris.code_iris);
          const record = {
            code_iris: d.iris.code_iris,
            nom_iris: d.iris.nom_iris,
            code_insee: d.iris.code_insee,
            arrondissement: d.iris.arrondissement,
            reasons: [...d.reasons],
            note: (d.note || "").trim()
          };
          if (existingIdx >= 0) list[existingIdx] = record;
          else list.push(record);

          state.error = null;
          state.mapUi.drawer = null;
          slot.innerHTML = "";
          renderErrorBannerOnly();
          syncSelectedUIAndMaps();
        });
      }

      const removeBtn = slot.querySelector("[data-drawer-remove]");
      if (removeBtn) {
        removeBtn.addEventListener("click", () => {
          const d = state.mapUi.drawer;
          if (!d) return;
          const list = d.scope === "primary" ? data.primary : data.outside;
          const existingIdx = list.findIndex((i) => i.code_iris === d.iris.code_iris);
          if (existingIdx >= 0) list.splice(existingIdx, 1);
          state.mapUi.drawer = null;
          slot.innerHTML = "";
          syncSelectedUIAndMaps();
        });
      }
    }
  }

  function bindSelectedChipEvents(data, openDrawerForIris, syncFn) {
    root.querySelectorAll("[data-edit-iris]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const code = btn.dataset.editIris;
        const scope = btn.dataset.editScope;
        const list = scope === "primary" ? data.primary : data.outside;
        const item = list.find((i) => i.code_iris === code);
        if (item) openDrawerForIris(item, scope);
      });
    });

    root.querySelectorAll("[data-remove-iris]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const code = btn.dataset.removeIris;
        const scope = btn.dataset.removeScope;
        const list = scope === "primary" ? data.primary : data.outside;
        const idx = list.findIndex((i) => i.code_iris === code);
        if (idx >= 0) list.splice(idx, 1);
        syncFn();
      });
    });
  }

  function renderContextStep(stepCfg, isLast) {
    const f = stepCfg.fields;
    const c = state.context;

    const optionsHtml = (opts, selectedVal, placeholder) => `
      <option value="">${escapeHtml(i18n.t(placeholder))}</option>
      ${opts.map((o) => `<option value="${escapeHtml(o.value)}" ${selectedVal === o.value ? "selected" : ""}>${escapeHtml(i18n.t(o))}</option>`).join("")}
    `;

    root.innerHTML = `
      <section class="step-shell card">
        <p class="eyebrow">${escapeHtml(i18n.t(stepCfg.eyebrow))}</p>
        <h2 class="step-title">${escapeHtml(i18n.t(stepCfg.title))}</h2>
        <p class="step-description">${escapeHtml(i18n.t(stepCfg.description))}</p>

        <div class="form-grid">
          <div class="form-field">
            <label class="field-label" for="ctxPostal">${escapeHtml(i18n.t(f.postalCode.label))}</label>
            <span class="field-hint">${escapeHtml(i18n.t(f.postalCode.hint))}</span>
            <input
              type="text"
              id="ctxPostal"
              class="field-input"
              inputmode="numeric"
              maxlength="5"
              autocomplete="postal-code"
              placeholder="${escapeHtml(i18n.t(f.postalCode.placeholder))}"
              value="${escapeHtml(c.postalCode || "")}"
            />
          </div>

          <div class="form-field">
            <label class="field-label" for="ctxAge">${escapeHtml(i18n.t(f.ageBracket.label))}</label>
            <span class="field-hint">&nbsp;</span>
            <select id="ctxAge" class="field-select">
              ${optionsHtml(f.ageBracket.options, c.ageBracket, f.ageBracket.placeholder)}
            </select>
          </div>

          <div class="form-field is-full">
            <label class="field-label" for="ctxCsp">${escapeHtml(i18n.t(f.csp.label))}</label>
            <select id="ctxCsp" class="field-select">
              ${optionsHtml(f.csp.options, c.csp, f.csp.placeholder)}
            </select>
          </div>

          <div class="form-field is-full">
            <label class="field-label" for="ctxGender">${escapeHtml(i18n.t(f.gender.label))}</label>
            <select id="ctxGender" class="field-select">
              ${optionsHtml(f.gender.options, c.gender, f.gender.placeholder)}
            </select>
          </div>
        </div>

        ${renderNavFooter(isLast, true)}
      </section>
    `;

    document.getElementById("ctxPostal").addEventListener("input", (e) => {
      state.context.postalCode = e.target.value.replace(/\D/g, "").slice(0, 5);
      e.target.value = state.context.postalCode;
    });
    document.getElementById("ctxAge").addEventListener("change", (e) => {
      state.context.ageBracket = e.target.value;
    });
    document.getElementById("ctxCsp").addEventListener("change", (e) => {
      state.context.csp = e.target.value;
    });
    document.getElementById("ctxGender").addEventListener("change", (e) => {
      state.context.gender = e.target.value;
    });

    bindFooterButtons();
  }

  function renderInterviewOptinStep(stepCfg, isLast) {
    root.innerHTML = `
      <section class="step-shell card">
        <p class="eyebrow">${escapeHtml(i18n.t(stepCfg.eyebrow))}</p>
        <h2 class="step-title">${escapeHtml(i18n.t(stepCfg.title))}</h2>
        <p class="step-description">${escapeHtml(i18n.t(stepCfg.description))}</p>

        <div class="form-field" style="margin-top: var(--space-6);">
          <label class="field-label" for="optinEmail">${escapeHtml(i18n.t(stepCfg.emailLabel))}</label>
          <input
            type="email"
            id="optinEmail"
            class="field-input"
            autocomplete="email"
            placeholder="${escapeHtml(i18n.t(stepCfg.emailPlaceholder))}"
            value="${escapeHtml(state.interviewEmail || "")}"
          />
        </div>

        ${stepCfg.privacyNote ? `<div class="privacy-box">${escapeHtml(i18n.t(stepCfg.privacyNote))}</div>` : ""}

        ${renderNavFooter(isLast, true)}
      </section>
    `;

    const emailEl = document.getElementById("optinEmail");
    emailEl.addEventListener("input", () => {
      state.interviewEmail = emailEl.value;
    });

    bindFooterButtons();
  }

  function renderClosingScreen() {
    destroyMaps();
    const sub = cfg.UI.submission;
    const status = state.submission.status;
    const payload = state.submission.payload;
    const hasEmail = Boolean(payload && payload.interview);

    let statusHtml = "";
    if (status === "saving") {
      statusHtml = `
        <div class="status-panel">
          <p class="status-title">${escapeHtml(i18n.t(sub.saving))}</p>
          <p class="status-id">${escapeHtml(i18n.t(sub.responseIdLabel))}: ${escapeHtml(state.submission.responseId)}</p>
        </div>
      `;
    } else if (status === "saved") {
      statusHtml = `
        <div class="status-panel is-success">
          <p class="status-title">${escapeHtml(i18n.t(sub.savedTitle))}</p>
          <p class="status-body">${escapeHtml(i18n.t(sub.savedBody))}${hasEmail ? ` ${escapeHtml(i18n.t(sub.savedWithEmailNote))}` : ""}</p>
          <p class="status-id">${escapeHtml(i18n.t(sub.responseIdLabel))}: ${escapeHtml(state.submission.responseId)}</p>
        </div>
      `;
    } else if (status === "not_configured") {
      statusHtml = `
        <div class="status-panel is-warning">
          <p class="status-title">${escapeHtml(i18n.t(sub.notConfiguredTitle))}</p>
          <p class="status-body">${escapeHtml(i18n.t(sub.notConfiguredBody))}</p>
          <p class="status-id">${escapeHtml(i18n.t(sub.responseIdLabel))}: ${escapeHtml(state.submission.responseId)}</p>
        </div>
      `;
    } else if (status === "error") {
      const errorDetail = state.submission.error
        ? `<p class="status-body" style="font-size:12px;margin-top:6px;opacity:0.85;word-break:break-word;">${escapeHtml(state.submission.error)}</p>`
        : "";
      statusHtml = `
        <div class="status-panel is-error">
          <p class="status-title">${escapeHtml(i18n.t(sub.errorTitle))}</p>
          <p class="status-body">${escapeHtml(i18n.t(sub.errorBody))}</p>
          ${errorDetail}
          <div style="margin-top:12px;">
            <button type="button" class="btn btn-secondary btn-sm" id="retryUploadBtn">${escapeHtml(i18n.t(sub.retry))}</button>
          </div>
          <p class="status-id">${escapeHtml(i18n.t(sub.responseIdLabel))}: ${escapeHtml(state.submission.responseId)}</p>
        </div>
      `;
    }

    const csvHtml = cfg.ENABLE_CSV_FALLBACK && payload ? `
      <div class="csv-box">
        <p class="csv-title">${escapeHtml(i18n.t(sub.csvTitle))}</p>
        <div class="csv-buttons">
          <button type="button" class="btn btn-secondary btn-sm" id="dlResponsesBtn">${escapeHtml(i18n.t(sub.csvResponses))}</button>
          <button type="button" class="btn btn-secondary btn-sm" id="dlIrisBtn">${escapeHtml(i18n.t(sub.csvIris))}</button>
          ${hasEmail ? `<button type="button" class="btn btn-secondary btn-sm" id="dlInterviewBtn">${escapeHtml(i18n.t(sub.csvInterview))}</button>` : ""}
        </div>
      </div>
    ` : "";

    root.innerHTML = `
      <section class="step-shell card closing-card">
        <div class="closing-badge" aria-hidden="true">&#10003;</div>
        <h1 class="closing-title">${escapeHtml(i18n.t(cfg.CLOSING.title))}</h1>
        <p class="closing-subtitle">${escapeHtml(i18n.t(cfg.CLOSING.subtitle))}</p>

        ${statusHtml}
        ${csvHtml}

        <div class="closing-actions">
          <button type="button" class="btn btn-ghost" id="restartSurveyBtn">${escapeHtml(i18n.t(cfg.CLOSING.restart))}</button>
        </div>
      </section>
    `;

    const retryBtn = document.getElementById("retryUploadBtn");
    if (retryBtn) retryBtn.addEventListener("click", retryUpload);

    const dlResp = document.getElementById("dlResponsesBtn");
    if (dlResp) dlResp.addEventListener("click", () => window.SurveyExport.downloadResponsesCsv(payload));
    const dlIris = document.getElementById("dlIrisBtn");
    if (dlIris) dlIris.addEventListener("click", () => window.SurveyExport.downloadIrisCsv(payload));
    const dlInt = document.getElementById("dlInterviewBtn");
    if (dlInt) dlInt.addEventListener("click", () => window.SurveyExport.downloadInterviewCsv(payload));

    document.getElementById("restartSurveyBtn").addEventListener("click", () => {
      state = createEmptyState();
      render();
      window.scrollTo(0, 0);
    });
  }

  function bindFooterButtons() {
    const backBtn = root.querySelector("[data-action='back']");
    const nextBtn = root.querySelector("[data-action='next']");
    if (backBtn) backBtn.addEventListener("click", goBack);
    if (nextBtn) nextBtn.addEventListener("click", goNext);
  }

  /* ------------------------------------------------------------------------
     Main Render Dispatcher
     ------------------------------------------------------------------------ */
  function render() {
    syncChrome();
    destroyMaps();

    if (state.screen === "intro") {
      renderIntroScreen();
      return;
    }

    if (state.screen === "closing") {
      renderClosingScreen();
      return;
    }

    const order = getOrder();
    const stepId = order[state.screen];
    const stepCfg = cfg.STEPS[stepId];
    const isLast = state.screen === order.length - 1;

    switch (stepCfg.type) {
      case "scale":
        renderScaleStep(stepCfg, isLast);
        break;
      case "arrondissement_select":
        renderArrondissementStep(stepId, stepCfg, isLast);
        break;
      case "iris_map":
        renderIrisMapStep(stepId, stepCfg, isLast);
        break;
      case "context":
        renderContextStep(stepCfg, isLast);
        break;
      case "interview_optin":
        renderInterviewOptinStep(stepCfg, isLast);
        break;
      default:
        root.innerHTML = `<div class="card">Unknown step type: ${escapeHtml(stepCfg.type)}</div>`;
    }
  }

  /* ------------------------------------------------------------------------
     Global Event Listeners
     ------------------------------------------------------------------------ */
  document.querySelectorAll(".lang-btn").forEach((btn) => {
    btn.addEventListener("click", () => i18n.setLang(btn.dataset.lang));
  });

  brandHomeBtn.addEventListener("click", () => {
    if (state.screen !== "intro") {
      state.screen = "intro";
      state.error = null;
      render();
      window.scrollTo(0, 0);
    }
  });

  i18n.onChange(() => render());

  // Sensible keyboard shortcuts
  document.addEventListener("keydown", (e) => {
    const tag = (e.target && e.target.tagName) || "";
    const inTextArea = tag === "TEXTAREA";
    const inButton = tag === "BUTTON";
    const inSelect = tag === "SELECT";

    if (e.key === "Escape" && state.mapUi.drawer) {
      state.mapUi.drawer = null;
      const pSlot = document.getElementById("primaryDrawerSlot");
      const oSlot = document.getElementById("outsideDrawerSlot");
      if (pSlot) pSlot.innerHTML = "";
      if (oSlot) oSlot.innerHTML = "";
      return;
    }

    if (typeof state.screen === "number") {
      const stepId = getOrder()[state.screen];
      const stepCfg = cfg.STEPS[stepId];
      if (stepCfg && stepCfg.type === "scale" && !inTextArea && !inSelect && /^[0-9]$/.test(e.key)) {
        const val = e.key === "0" ? 10 : Number(e.key);
        if (val >= stepCfg.min && val <= stepCfg.max) {
          state.overallDirtiness = val;
          state.error = null;
          renderScaleStep(stepCfg, state.screen === getOrder().length - 1);
          return;
        }
      }
    }

    if (e.key === "Enter" && !inTextArea && !inButton && !inSelect && state.screen !== "closing") {
      e.preventDefault();
      goNext();
    }
  });

  // Initial render
  render();
})();
