/* ==========================================================================
   EXPORT & GOOGLE SHEETS SUBMISSION MODULE
   Builds the anonymous payload, posts it to Google Apps Script (/exec),
   and provides local CSV fallback downloads.
   ========================================================================== */

(function () {
  function generateResponseId() {
    if (window.crypto && typeof window.crypto.randomUUID === "function") {
      return `resp_${window.crypto.randomUUID().slice(0, 12)}`;
    }
    const rand = Math.random().toString(36).slice(2, 10);
    return `resp_${Date.now().toString(36)}_${rand}`;
  }

  function isConfiguredEndpoint(url) {
    if (!url || typeof url !== "string") return false;
    const trimmed = url.trim();
    if (!trimmed) return false;
    if (trimmed.includes("PASTE_YOUR_GOOGLE_APPS_SCRIPT")) return false;
    return trimmed.startsWith("https://script.google.com/");
  }

  function buildPayload(state, responseId, language) {
    const submittedAt = new Date().toISOString();
    const cleanArr = state.arrondissements.cleanest_arrondissement || { codes: [], reasons: [], note: "" };
    const dirtyArr = state.arrondissements.dirtiest_arrondissement || { codes: [], reasons: [], note: "" };
    const cleanIris = state.iris.cleanest_iris || { primary: [], outside: [], hasOutside: null };
    const dirtyIris = state.iris.dirtiest_iris || { primary: [], outside: [], hasOutside: null };
    const ctx = state.context || {};
    const email = (state.interviewEmail || "").trim();

    const response = {
      response_id: responseId,
      submitted_at: submittedAt,
      language: language || "en",
      overall_dirtiness: state.overallDirtiness,
      cleanest_arrondissements: cleanArr.codes.join("|"),
      cleanest_arr_reasons: cleanArr.reasons.join("|"),
      cleanest_arr_note: (cleanArr.note || "").trim(),
      dirtiest_arrondissements: dirtyArr.codes.join("|"),
      dirtiest_arr_reasons: dirtyArr.reasons.join("|"),
      dirtiest_arr_note: (dirtyArr.note || "").trim(),
      has_other_clean_iris: cleanIris.hasOutside === true ? "yes" : (cleanIris.hasOutside === false ? "no" : ""),
      has_other_dirty_iris: dirtyIris.hasOutside === true ? "yes" : (dirtyIris.hasOutside === false ? "no" : ""),
      postal_code: (ctx.postalCode || "").trim(),
      age_bracket: ctx.ageBracket || "",
      csp: ctx.csp || "",
      gender: ctx.gender || "",
      interview_optin: email ? "yes" : "no"
    };

    const iris = [];
    const pushIrisRows = (items, polarity, scope) => {
      items.forEach((item) => {
        iris.push({
          response_id: responseId,
          submitted_at: submittedAt,
          polarity,
          scope,
          arrondissement: item.arrondissement || "",
          code_insee: item.code_insee || "",
          code_iris: item.code_iris || "",
          nom_iris: item.nom_iris || "",
          reasons: (item.reasons || []).join("|"),
          note: (item.note || "").trim()
        });
      });
    };

    pushIrisRows(cleanIris.primary || [], "clean", "primary_arrondissement");
    pushIrisRows(cleanIris.outside || [], "clean", "outside_paris");
    pushIrisRows(dirtyIris.primary || [], "dirty", "primary_arrondissement");
    pushIrisRows(dirtyIris.outside || [], "dirty", "outside_paris");

    const interview = email
      ? {
          response_id: responseId,
          submitted_at: submittedAt,
          email,
          language: language || "en"
        }
      : null;

    return {
      response_id: responseId,
      response,
      iris,
      interview
    };
  }

  async function postToGoogleSheets(payload) {
    const url = (window.SURVEY_CONFIG && window.SURVEY_CONFIG.GOOGLE_SHEETS_WEB_APP_URL) || "";
    if (!isConfiguredEndpoint(url)) {
      return { status: "not_configured" };
    }

    try {
      const res = await fetch(url.trim(), {
        method: "POST",
        mode: "cors",
        redirect: "follow",
        headers: {
          // text/plain keeps this a CORS simple request (no OPTIONS preflight),
          // while allowing us to read the JSON response returned by Apps Script.
          "Content-Type": "text/plain;charset=utf-8"
        },
        body: JSON.stringify(payload)
      });

      const rawText = await res.text();
      if (!res.ok) {
        const msg = `Apps Script HTTP ${res.status}: ${rawText.slice(0, 200)}`;
        console.error("[SurveyExport]", msg);
        return { status: "error", error: msg };
      }

      let data = null;
      try {
        data = JSON.parse(rawText);
      } catch (_) {
        const msg = "Apps Script returned a non-JSON response (check deployment access is set to 'Anyone' and URL ends in /exec).";
        console.error("[SurveyExport]", msg, rawText.slice(0, 300));
        return { status: "error", error: msg };
      }

      if (!data || data.ok !== true) {
        const msg = (data && data.error) ? String(data.error) : "Apps Script did not confirm ok: true.";
        console.error("[SurveyExport] Submission rejected:", msg, data);
        return { status: "error", error: msg };
      }

      return { status: "saved", response: data };
    } catch (err) {
      const msg = err && err.message ? err.message : String(err);
      console.error("[SurveyExport] Network/CORS error submitting to Google Sheets:", err);
      return { status: "error", error: msg };
    }
  }

  /* ------------------------------------------------------------------------
     CSV helpers for optional local backup downloads
     ------------------------------------------------------------------------ */
  function escapeCsvCell(value) {
    const str = value == null ? "" : String(value);
    if (/[",\n\r]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  }

  function objectsToCsv(headers, rows) {
    const lines = [headers.map(escapeCsvCell).join(",")];
    rows.forEach((row) => {
      lines.push(headers.map((h) => escapeCsvCell(row[h])).join(","));
    });
    // Include UTF-8 BOM so Excel opens French accents properly
    return "\uFEFF" + lines.join("\r\n");
  }

  function triggerDownload(filename, content) {
    const blob = new Blob([content], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 500);
  }

  function downloadResponsesCsv(payload) {
    const headers = [
      "response_id",
      "submitted_at",
      "language",
      "overall_dirtiness",
      "cleanest_arrondissements",
      "cleanest_arr_reasons",
      "cleanest_arr_note",
      "dirtiest_arrondissements",
      "dirtiest_arr_reasons",
      "dirtiest_arr_note",
      "has_other_clean_iris",
      "has_other_dirty_iris",
      "postal_code",
      "age_bracket",
      "csp",
      "gender",
      "interview_optin"
    ];
    triggerDownload("responses.csv", objectsToCsv(headers, [payload.response]));
  }

  function downloadIrisCsv(payload) {
    const headers = [
      "response_id",
      "submitted_at",
      "polarity",
      "scope",
      "arrondissement",
      "code_insee",
      "code_iris",
      "nom_iris",
      "reasons",
      "note"
    ];
    triggerDownload("perception_iris.csv", objectsToCsv(headers, payload.iris));
  }

  function downloadInterviewCsv(payload) {
    const headers = ["response_id", "submitted_at", "email", "language"];
    const rows = payload.interview ? [payload.interview] : [];
    triggerDownload("interview_optin.csv", objectsToCsv(headers, rows));
  }

  window.SurveyExport = {
    generateResponseId,
    isConfiguredEndpoint,
    buildPayload,
    postToGoogleSheets,
    downloadResponsesCsv,
    downloadIrisCsv,
    downloadInterviewCsv
  };
})();
