/* ==========================================================================
   i18n MODULE (ENGLISH / FRANÇAIS)
   Persists the selected language in localStorage and resolves localized
   strings from config/survey.config.js.
   ========================================================================== */

(function () {
  const DEFAULT_LANG = "en";
  const SUPPORTED = ["en", "fr"];
  const listeners = new Set();

  function getStorageKey() {
    return (window.SURVEY_CONFIG && window.SURVEY_CONFIG.LOCAL_STORAGE_LANG_KEY) || "paris_cleanliness_lang";
  }

  function detectInitialLang() {
    try {
      const saved = localStorage.getItem(getStorageKey());
      if (SUPPORTED.includes(saved)) return saved;
    } catch (_) {
      // Ignore storage access errors in restricted browsers
    }
    const nav = (navigator.language || "").toLowerCase();
    return nav.startsWith("fr") ? "fr" : DEFAULT_LANG;
  }

  let currentLang = detectInitialLang();
  document.documentElement.lang = currentLang;

  function getLang() {
    return currentLang;
  }

  function setLang(lang) {
    if (!SUPPORTED.includes(lang) || lang === currentLang) return;
    currentLang = lang;
    document.documentElement.lang = lang;
    try {
      localStorage.setItem(getStorageKey(), lang);
    } catch (_) {
      // Ignore storage errors
    }
    listeners.forEach((fn) => fn(currentLang));
  }

  function t(obj, vars) {
    if (obj == null) return "";
    let text = typeof obj === "string"
      ? obj
      : (obj[currentLang] != null ? obj[currentLang] : (obj.en != null ? obj.en : ""));
    if (vars && typeof text === "string") {
      Object.keys(vars).forEach((key) => {
        text = text.replace(new RegExp(`\\{${key}\\}`, "g"), String(vars[key]));
      });
    }
    return text;
  }

  function onChange(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  }

  window.SurveyI18n = {
    getLang,
    setLang,
    t,
    onChange
  };
})();
