/* ==========================================================================
   MAP CONTROLLER (LEAFLET)
   Loads Paris GeoJSON layers from data/ (with automatic local-bundle.js
   fallback for file:// viewing and minimal built-in demo geometry fallback).
   ========================================================================== */

(function () {
  const cachedData = {
    loaded: false,
    isDemo: false,
    arrondissements: null,
    iris: null,
    metroStations: null,
    metroLines: null
  };
  let loadPromise = null;

  /* ------------------------------------------------------------------------
     Theme variable helpers (keeps map colors & opacities synced with theme.css)
     ------------------------------------------------------------------------ */
  function cssVar(name, fallback) {
    const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    return value || fallback;
  }

  function cssVarNum(name, fallback) {
    const raw = cssVar(name, "");
    const n = parseFloat(raw);
    return Number.isFinite(n) ? n : fallback;
  }

  /* ------------------------------------------------------------------------
     Basemap helper: OpenStreetMap tiles (optional OSM_API_KEY query param)
     ------------------------------------------------------------------------ */
  function attachBasemap(map, settings, isDestroyedFn) {
    if (isDestroyedFn()) return;
    const baseUrl = "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png";
    const apiKey = String(settings.OSM_API_KEY || "").trim();
    const tileUrl = apiKey && apiKey !== "YOUR_API_KEY_HERE"
      ? `${baseUrl}?apikey=${encodeURIComponent(apiKey)}`
      : baseUrl;
    const osmAttr = settings.tileAttribution || '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

    L.tileLayer(tileUrl, {
      attribution: osmAttr,
      maxZoom: 19
    }).addTo(map);
  }

  /* ------------------------------------------------------------------------
     Nominatim / OpenStreetMap Search Bar Overlay
     ------------------------------------------------------------------------ */
  function createSearchControl(map, container, onDestroyRegister) {
    const ui = (window.SURVEY_CONFIG && window.SURVEY_CONFIG.UI) || {};
    const t = (entry, fallback) => {
      if (window.SurveyI18n && entry) return window.SurveyI18n.t(entry);
      if (entry && typeof entry === "object") return entry.en || fallback;
      return fallback;
    };

    const wrap = document.createElement("div");
    wrap.className = "map-search";
    wrap.innerHTML = `
      <div class="map-search-box">
        <span class="map-search-icon" aria-hidden="true">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
            <circle cx="11" cy="11" r="7"></circle>
            <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
          </svg>
        </span>
        <input
          type="text"
          class="map-search-input"
          autocomplete="off"
          spellcheck="false"
          aria-label="${t(ui.mapSearchAria, "Search map location").replace(/"/g, "&quot;")}"
          placeholder="${t(ui.mapSearchPlaceholder, "Search a Paris street, address, or metro…").replace(/"/g, "&quot;")}"
        />
        <button
          type="button"
          class="map-search-clear"
          aria-label="${t(ui.mapSearchClear, "Clear search").replace(/"/g, "&quot;")}"
          hidden
        >&times;</button>
      </div>
      <ul class="map-search-results" role="listbox" hidden></ul>
    `;

    L.DomEvent.disableClickPropagation(wrap);
    L.DomEvent.disableScrollPropagation(wrap);
    container.appendChild(wrap);

    const input = wrap.querySelector(".map-search-input");
    const clearBtn = wrap.querySelector(".map-search-clear");
    const resultsList = wrap.querySelector(".map-search-results");

    let debounceTimer = null;
    let activeController = null;
    let pinLayer = null;
    let destroyed = false;

    function clearPin() {
      if (pinLayer) {
        map.removeLayer(pinLayer);
        pinLayer = null;
      }
    }

    function hideResults() {
      resultsList.hidden = true;
      resultsList.innerHTML = "";
    }

    function showStatus(msg) {
      resultsList.innerHTML = "";
      const li = document.createElement("li");
      li.className = "map-search-status";
      li.textContent = msg;
      resultsList.appendChild(li);
      resultsList.hidden = false;
    }

    function selectPlace(item) {
      const lat = parseFloat(item.lat);
      const lon = parseFloat(item.lon);
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) return;

      const label = item.name || (item.display_name || "").split(",")[0].trim() || input.value.trim();
      input.value = label;
      clearBtn.hidden = false;
      hideResults();

      const zoom = item.type === "suburb" || item.type === "city_district" ? 14 : 16;
      map.flyTo([lat, lon], Math.max(map.getZoom(), zoom), { duration: 0.7 });

      clearPin();
      pinLayer = L.circleMarker([lat, lon], {
        pane: "searchPinPane",
        radius: 7,
        fillColor: cssVar("--color-accent", "#1d4ed8"),
        color: "#ffffff",
        weight: 2.5,
        fillOpacity: 0.95,
        interactive: false
      })
        .bindTooltip(label, {
          permanent: false,
          direction: "top",
          offset: [0, -8],
          className: "search-pin-tooltip"
        })
        .addTo(map);
      pinLayer.openTooltip();
    }

    function renderResults(items) {
      resultsList.innerHTML = "";
      if (!items.length) {
        showStatus(t(ui.mapSearchNoResults, "No matching place found in Paris."));
        return;
      }
      items.forEach((item) => {
        const parts = String(item.display_name || "").split(",").map((s) => s.trim()).filter(Boolean);
        const primary = item.name || parts[0] || "Paris";
        const secondary = parts.slice(1, 4).join(", ");

        const li = document.createElement("li");
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "map-search-item";

        const titleEl = document.createElement("span");
        titleEl.className = "map-search-item-title";
        titleEl.textContent = primary;
        btn.appendChild(titleEl);

        if (secondary) {
          const subEl = document.createElement("span");
          subEl.className = "map-search-item-sub";
          subEl.textContent = secondary;
          btn.appendChild(subEl);
        }

        btn.addEventListener("click", () => selectPlace(item));
        li.appendChild(btn);
        resultsList.appendChild(li);
      });
      resultsList.hidden = false;
    }

    function runSearch(query, autoSelectFirst) {
      const q = query.trim();
      if (activeController) {
        activeController.abort();
        activeController = null;
      }
      if (q.length < 2) {
        hideResults();
        return;
      }

      const lang = (window.SurveyI18n && window.SurveyI18n.getLang()) || "en";
      const controller = new AbortController();
      activeController = controller;

      const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&countrycodes=fr&viewbox=2.20,48.92,2.49,48.80&bounded=1&accept-language=${encodeURIComponent(lang)}&q=${encodeURIComponent(q)}`;

      fetch(url, {
        signal: controller.signal,
        headers: { Accept: "application/json" }
      })
        .then((res) => {
          if (!res.ok) throw new Error(`Nominatim HTTP ${res.status}`);
          return res.json();
        })
        .then((items) => {
          if (destroyed || controller.signal.aborted) return;
          const list = Array.isArray(items) ? items : [];
          if (autoSelectFirst && list.length) {
            selectPlace(list[0]);
            return;
          }
          renderResults(list);
        })
        .catch((err) => {
          if (destroyed || (err && err.name === "AbortError")) return;
          showStatus(t(ui.mapSearchError, "Search unavailable right now."));
        });
    }

    input.addEventListener("input", () => {
      const hasVal = input.value.trim().length > 0;
      clearBtn.hidden = !hasVal;
      if (!hasVal) {
        clearPin();
        hideResults();
        return;
      }
      clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => runSearch(input.value, false), 320);
    });

    input.addEventListener("keydown", (e) => {
      // Prevent Enter from bubbling to app.js's global "goNext()" shortcut
      if (e.key === "Enter") {
        e.preventDefault();
        e.stopPropagation();
        clearTimeout(debounceTimer);
        runSearch(input.value, true);
      } else if (e.key === "Escape") {
        e.stopPropagation();
        hideResults();
      }
    });

    clearBtn.addEventListener("click", () => {
      input.value = "";
      clearBtn.hidden = true;
      clearPin();
      hideResults();
      input.focus();
    });

    const onDocClick = (e) => {
      if (!wrap.contains(e.target)) hideResults();
    };
    document.addEventListener("click", onDocClick);

    onDestroyRegister(() => {
      destroyed = true;
      clearTimeout(debounceTimer);
      if (activeController) activeController.abort();
      document.removeEventListener("click", onDocClick);
      clearPin();
    });
  }

  /* ------------------------------------------------------------------------
     Built-in minimal fallback demo GeoJSON (used only if data/ is missing)
     ------------------------------------------------------------------------ */
  function buildDemoData() {
    const arrBoxes = [
      { code: "1", insee: "75101", name: "Louvre", lat: 48.8625, lon: 2.3364 },
      { code: "4", insee: "75104", name: "Hôtel-de-Ville", lat: 48.8543, lon: 2.3576 },
      { code: "5", insee: "75105", name: "Panthéon", lat: 48.8448, lon: 2.3507 },
      { code: "6", insee: "75106", name: "Luxembourg", lat: 48.8491, lon: 2.3324 },
      { code: "10", insee: "75110", name: "Entrepôt", lat: 48.8761, lon: 2.3607 },
      { code: "11", insee: "75111", name: "Popincourt", lat: 48.8592, lon: 2.3788 },
      { code: "15", insee: "75115", name: "Vaugirard", lat: 48.8412, lon: 2.2994 },
      { code: "16", insee: "75116", name: "Passy", lat: 48.8602, lon: 2.2693 },
      { code: "18", insee: "75118", name: "Buttes-Montmartre", lat: 48.8925, lon: 2.3481 },
      { code: "19", insee: "75119", name: "Buttes-Chaumont", lat: 48.8867, lon: 2.3827 }
    ];

    const arrFeatures = [];
    const irisFeatures = [];

    arrBoxes.forEach((b) => {
      const dx = 0.013;
      const dy = 0.0085;
      arrFeatures.push({
        type: "Feature",
        properties: { c_ar: Number(b.code), c_arinsee: Number(b.insee), l_ar: b.code, l_aroff: b.name },
        geometry: {
          type: "Polygon",
          coordinates: [[
            [b.lon - dx, b.lat - dy],
            [b.lon + dx, b.lat - dy],
            [b.lon + dx, b.lat + dy],
            [b.lon - dx, b.lat + dy],
            [b.lon - dx, b.lat - dy]
          ]]
        }
      });

      const subNames = ["Nord-Ouest", "Nord-Est", "Sud-Ouest", "Sud-Est"];
      subNames.forEach((sn, idx) => {
        const sx = idx % 2 === 0 ? -dx : 0;
        const sy = idx < 2 ? 0 : -dy;
        const codeIris = `${b.insee}0${idx + 1}01`;
        irisFeatures.push({
          type: "Feature",
          properties: {
            code_iris: codeIris,
            nom_iris: `${b.name} — ${sn} (demo)`,
            code_insee: b.insee,
            nom_commune: `Paris ${b.code}e Arrondissement`
          },
          geometry: {
            type: "Polygon",
            coordinates: [[
              [b.lon + sx, b.lat + sy],
              [b.lon + sx + dx, b.lat + sy],
              [b.lon + sx + dx, b.lat + sy + dy],
              [b.lon + sx, b.lat + sy + dy],
              [b.lon + sx, b.lat + sy]
            ]]
          }
        });
      });
    });

    const metroStations = [
      { nom_long: "Châtelet", res_com: "METRO 1 / 4 / 7 / 11 / 14", lat: 48.8586, lon: 2.3474 },
      { nom_long: "Gare du Nord", res_com: "METRO 4 / 5 / RER B / D", lat: 48.8809, lon: 2.3553 },
      { nom_long: "République", res_com: "METRO 3 / 5 / 8 / 9 / 11", lat: 48.8675, lon: 2.3638 },
      { nom_long: "Bastille", res_com: "METRO 1 / 5 / 8", lat: 48.8531, lon: 2.3692 },
      { nom_long: "Saint-Michel", res_com: "METRO 4 / RER B / C", lat: 48.8532, lon: 2.3440 },
      { nom_long: "Montparnasse-Bienvenüe", res_com: "METRO 4 / 6 / 12 / 13", lat: 48.8432, lon: 2.3230 },
      { nom_long: "Trocadéro", res_com: "METRO 6 / 9", lat: 48.8628, lon: 2.2873 },
      { nom_long: "Barbès-Rochechouart", res_com: "METRO 2 / 4", lat: 48.8837, lon: 2.3496 },
      { nom_long: "Belleville", res_com: "METRO 2 / 11", lat: 48.8720, lon: 2.3769 }
    ].map((s) => ({
      type: "Feature",
      properties: { nom_long: s.nom_long, res_com: s.res_com, mode: "METRO" },
      geometry: { type: "Point", coordinates: [s.lon, s.lat] }
    }));

    return {
      arrondissements: { type: "FeatureCollection", features: arrFeatures },
      iris: { type: "FeatureCollection", features: irisFeatures },
      metroStations: { type: "FeatureCollection", features: metroStations },
      metroLines: { type: "FeatureCollection", features: [] }
    };
  }

  /* ------------------------------------------------------------------------
     Load local-bundle.js dynamically if fetch() fails (e.g. file:// CORS)
     ------------------------------------------------------------------------ */
  function loadLocalBundleScript() {
    return new Promise((resolve) => {
      if (window.PARIS_GEOJSON_BUNDLE) {
        resolve(window.PARIS_GEOJSON_BUNDLE);
        return;
      }
      const script = document.createElement("script");
      script.src = "data/local-bundle.js";
      script.async = true;
      script.onload = () => resolve(window.PARIS_GEOJSON_BUNDLE || null);
      script.onerror = () => resolve(null);
      document.head.appendChild(script);
    });
  }

  async function safeFetchJson(url) {
    if (!url) return null;
    try {
      const res = await fetch(url);
      if (!res.ok) return null;
      return await res.json();
    } catch (_) {
      return null;
    }
  }

  function ensureDataLoaded() {
    if (cachedData.loaded) return Promise.resolve(cachedData);
    if (loadPromise) return loadPromise;

    const paths = (window.SURVEY_CONFIG && window.SURVEY_CONFIG.MAP_SETTINGS && window.SURVEY_CONFIG.MAP_SETTINGS.geojsonPaths) || {};

    loadPromise = (async () => {
      const [arr, iris, stations, lines] = await Promise.all([
        safeFetchJson(paths.arrondissements),
        safeFetchJson(paths.iris),
        safeFetchJson(paths.metroStations),
        safeFetchJson(paths.metroLines)
      ]);

      if (arr && iris) {
        cachedData.arrondissements = arr;
        cachedData.iris = iris;
        cachedData.metroStations = stations || { type: "FeatureCollection", features: [] };
        cachedData.metroLines = lines || { type: "FeatureCollection", features: [] };
        cachedData.isDemo = false;
        cachedData.loaded = true;
        return cachedData;
      }

      // Fallback 1: dynamically load data/local-bundle.js (works on file://)
      const bundle = await loadLocalBundleScript();
      if (bundle && bundle.arrondissements && bundle.iris) {
        cachedData.arrondissements = bundle.arrondissements;
        cachedData.iris = bundle.iris;
        cachedData.metroStations = bundle.metroStations || { type: "FeatureCollection", features: [] };
        cachedData.metroLines = bundle.metroLines || { type: "FeatureCollection", features: [] };
        cachedData.isDemo = false;
        cachedData.loaded = true;
        return cachedData;
      }

      // Fallback 2: minimal built-in demo geometry
      const demo = buildDemoData();
      cachedData.arrondissements = demo.arrondissements;
      cachedData.iris = demo.iris;
      cachedData.metroStations = demo.metroStations;
      cachedData.metroLines = demo.metroLines;
      cachedData.isDemo = true;
      cachedData.loaded = true;
      return cachedData;
    })();

    return loadPromise;
  }

  /* ------------------------------------------------------------------------
     Feature property normalizers (supports IGN/INSEE & OpenData Paris schemas)
     ------------------------------------------------------------------------ */
  function getArrInsee(feature) {
    const p = (feature && feature.properties) || {};
    const val = p.c_arinsee || p.code_insee || p.insee;
    if (val != null) return String(val);
    if (p.c_ar != null) return String(75100 + Number(p.c_ar));
    return "";
  }

  function getIrisCode(feature) {
    const p = (feature && feature.properties) || {};
    return String(p.code_iris || p.CODE_IRIS || p.iris || p.id || "");
  }

  function getIrisName(feature) {
    const p = (feature && feature.properties) || {};
    return String(p.nom_iris || p.NOM_IRIS || p.name || getIrisCode(feature) || "IRIS");
  }

  function getIrisInsee(feature) {
    const p = (feature && feature.properties) || {};
    if (p.code_insee || p.INSEE_COM) return String(p.code_insee || p.INSEE_COM);
    const code = getIrisCode(feature);
    return code.length >= 5 ? code.slice(0, 5) : "";
  }

  function getArrCodeFromInsee(insee) {
    const n = Number(String(insee).slice(-2));
    return Number.isFinite(n) && n > 0 ? String(n) : "";
  }

  function getStationName(feature) {
    const p = (feature && feature.properties) || {};
    return String(p.nom_long || p.nom_zdc || p.name || p.STATION || "Metro");
  }

  function getStationLines(feature) {
    const p = (feature && feature.properties) || {};
    return String(p.res_com || p.lines || p.ligne || "").trim();
  }

  /* ------------------------------------------------------------------------
     Interactive Map Instance Factory
     ------------------------------------------------------------------------ */
  function createIrisMap(container, options) {
    const settings = window.SURVEY_CONFIG.MAP_SETTINGS;
    const opts = Object.assign({
      mode: "arrondissement", // "arrondissement" | "paris"
      polarity: "clean",      // "clean" | "dirty"
      focusInsee: null,
      excludeInsees: [],
      selectedCodes: new Set(),
      showMetro: settings.showMetroByDefault !== false,
      showLines: settings.showMetroLinesByDefault !== false,
      onIrisClick: () => {},
      onLoaded: () => {}
    }, options);

    if (typeof window.L === "undefined") {
      container.innerHTML = '<div style="padding:24px;color:#52525b;font-size:14px;">Leaflet map library could not be loaded (check your internet connection).</div>';
      return { destroy() {}, refreshStyles() {}, setFocus() {}, setLayerVisibility() {}, invalidateSize() {} };
    }

    const map = L.map(container, {
      center: settings.center,
      zoom: settings.parisZoom,
      minZoom: settings.minZoom,
      maxZoom: settings.maxZoom,
      zoomControl: true,
      preferCanvas: true
    });

    let isDestroyed = false;
    const cleanupCallbacks = [];

    attachBasemap(map, settings, () => isDestroyed);

    // Layer stacking panes so metro stations always sit cleanly on top of IRIS polygons
    // without blocking clicks on the polygons underneath.
    map.createPane("arrOutlinePane");
    map.getPane("arrOutlinePane").style.zIndex = 405;
    map.getPane("arrOutlinePane").style.pointerEvents = "none";

    map.createPane("linesPane");
    map.getPane("linesPane").style.zIndex = 410;
    map.getPane("linesPane").style.pointerEvents = "none";

    const stationsPane = map.createPane("stationsPane");
    stationsPane.style.zIndex = 420;
    stationsPane.style.pointerEvents = "none";
    stationsPane.classList.add("leaflet-stations-pane");
    const stationsSvgRenderer = L.svg({ pane: "stationsPane" });

    const searchPinPane = map.createPane("searchPinPane");
    searchPinPane.style.zIndex = 430;
    searchPinPane.style.pointerEvents = "none";

    createSearchControl(map, container, (fn) => cleanupCallbacks.push(fn));

    let irisLayer = null;
    let arrOutlineLayer = null;
    let linesLayer = null;
    let stationsLayer = null;

    function getPolarityColors() {
      if (opts.polarity === "dirty") {
        return {
          stroke: cssVar("--color-dirty", "#b45309"),
          fillSolid: cssVar("--map-iris-dirty-fill", "#b45309")
        };
      }
      return {
        stroke: cssVar("--color-clean", "#0f766e"),
        fillSolid: cssVar("--map-iris-clean-fill", "#0f766e")
      };
    }

    function getIrisOpacities() {
      return {
        base: cssVarNum("--iris-fill-opacity", cssVarNum("--map-iris-fill-opacity", 0.18)),
        hover: cssVarNum("--iris-hover-opacity", cssVarNum("--map-iris-hover-opacity", 0.32)),
        selected: cssVarNum("--map-iris-selected-opacity", 0.42),
        excluded: cssVarNum("--map-iris-excluded-opacity", 0.08),
        strokeWeight: cssVarNum("--map-iris-stroke-weight", 1),
        hoverWeight: cssVarNum("--map-iris-hover-weight", 1.5),
        selectedWeight: cssVarNum("--map-iris-selected-weight", 2)
      };
    }

    function isExcludedInsee(insee) {
      return opts.mode === "paris" && Array.isArray(opts.excludeInsees) && opts.excludeInsees.includes(insee);
    }

    function styleForIris(feature) {
      const code = getIrisCode(feature);
      const insee = getIrisInsee(feature);
      const isSelected = opts.selectedCodes.has(code);
      const colors = getPolarityColors();
      const op = getIrisOpacities();

      if (isSelected) {
        return {
          color: colors.stroke,
          weight: op.selectedWeight,
          opacity: 0.95,
          fillColor: colors.fillSolid,
          fillOpacity: op.selected
        };
      }

      // General Paris mode ("outside of the arrondissement"): dim already-chosen arrondissements
      if (isExcludedInsee(insee)) {
        return {
          color: cssVar("--map-iris-excluded-stroke", "rgba(24,24,27,0.18)"),
          weight: 0.6,
          opacity: 0.6,
          fillColor: cssVar("--map-iris-excluded-fill", "#71717a"),
          fillOpacity: op.excluded
        };
      }

      return {
        color: cssVar("--map-iris-stroke", "rgba(24,24,27,0.45)"),
        weight: op.strokeWeight,
        opacity: 0.85,
        fillColor: colors.fillSolid,
        fillOpacity: op.base
      };
    }

    function getFocusArrBounds() {
      if (!opts.focusInsee || !cachedData.arrondissements) return null;
      const match = cachedData.arrondissements.features.find(
        (f) => getArrInsee(f) === String(opts.focusInsee)
      );
      if (!match) return null;
      const b = L.geoJSON(match).getBounds();
      return b.isValid() ? b : null;
    }

    function fitToCurrentView(animate) {
      if (isDestroyed || !cachedData.loaded) return;
      const shouldAnimate = animate === true;

      if (opts.mode === "arrondissement" && opts.focusInsee) {
        const arrBounds = getFocusArrBounds();
        if (arrBounds) {
          map.fitBounds(arrBounds, { padding: [18, 18], maxZoom: 16, animate: shouldAnimate });
          return;
        }
        if (irisLayer && irisLayer.getBounds().isValid()) {
          map.fitBounds(irisLayer.getBounds(), { padding: [18, 18], maxZoom: 16, animate: shouldAnimate });
          return;
        }
      }

      if (cachedData.arrondissements && cachedData.arrondissements.features.length) {
        const bounds = L.geoJSON(cachedData.arrondissements).getBounds();
        map.fitBounds(bounds, { padding: [16, 16], maxZoom: 13, animate: shouldAnimate });
      } else {
        map.setView(settings.center, settings.parisZoom, { animate: shouldAnimate });
      }
    }

    function drawIrisLayer() {
      if (irisLayer) {
        map.removeLayer(irisLayer);
        irisLayer = null;
      }
      if (!cachedData.iris) return;

      const isArrMode = opts.mode === "arrondissement" && Boolean(opts.focusInsee);
      const features = isArrMode
        ? cachedData.iris.features.filter((f) => getIrisInsee(f) === String(opts.focusInsee))
        : cachedData.iris.features;

      const filteredCollection = {
        type: "FeatureCollection",
        features
      };

      irisLayer = L.geoJSON(filteredCollection, {
        style: styleForIris,
        onEachFeature: (feature, layer) => {
          const insee = getIrisInsee(feature);
          if (isExcludedInsee(insee)) {
            layer.options.interactive = false;
            return;
          }

          const name = getIrisName(feature);
          const arrNum = getArrCodeFromInsee(insee);
          const tip = arrNum ? `${name} · ${arrNum}e` : name;

          layer.bindTooltip(tip, {
            className: "iris-tooltip",
            sticky: true,
            direction: "top"
          });

          layer.on("mouseover", () => {
            const code = getIrisCode(feature);
            if (!opts.selectedCodes.has(code)) {
              const colors = getPolarityColors();
              const op = getIrisOpacities();
              layer.setStyle({
                color: colors.stroke,
                fillColor: colors.fillSolid,
                fillOpacity: op.hover,
                weight: op.hoverWeight,
                opacity: 0.95
              });
            }
          });

          layer.on("mouseout", () => {
            layer.setStyle(styleForIris(feature));
          });

          layer.on("click", () => {
            opts.onIrisClick({
              code_iris: getIrisCode(feature),
              nom_iris: getIrisName(feature),
              code_insee: insee,
              arrondissement: arrNum
            });
          });
        }
      }).addTo(map);
    }

    function drawArrOutline() {
      if (arrOutlineLayer) {
        map.removeLayer(arrOutlineLayer);
        arrOutlineLayer = null;
      }
      if (!cachedData.arrondissements) return;

      const isArrMode = opts.mode === "arrondissement" && Boolean(opts.focusInsee);
      const features = isArrMode
        ? cachedData.arrondissements.features.filter((f) => getArrInsee(f) === String(opts.focusInsee))
        : cachedData.arrondissements.features;

      arrOutlineLayer = L.geoJSON({ type: "FeatureCollection", features }, {
        pane: "arrOutlinePane",
        interactive: false,
        style: (feature) => {
          const insee = getArrInsee(feature);
          if (isArrMode) {
            return {
              color: getPolarityColors().stroke,
              weight: 2.2,
              opacity: 0.9,
              fill: false,
              dashArray: null
            };
          }
          if (isExcludedInsee(insee)) {
            return {
              color: "rgba(24,24,27,0.36)",
              weight: 1.25,
              opacity: 0.7,
              fill: false,
              dashArray: "4 4"
            };
          }
          return {
            color: "rgba(24,24,27,0.22)",
            weight: 0.9,
            fill: false,
            dashArray: "3 4"
          };
        }
      }).addTo(map);
    }

    function drawTransitLayers() {
      if (linesLayer) {
        map.removeLayer(linesLayer);
        linesLayer = null;
      }
      if (stationsLayer) {
        map.removeLayer(stationsLayer);
        stationsLayer = null;
      }

      if (cachedData.metroLines && cachedData.metroLines.features.length) {
        linesLayer = L.geoJSON(cachedData.metroLines, {
          pane: "linesPane",
          interactive: false,
          style: (feature) => {
            const p = (feature && feature.properties) || {};
            const hex = p.route_color ? `#${String(p.route_color).replace("#", "")}` : "#52525b";
            return {
              color: hex,
              weight: opts.mode === "arrondissement" ? 2.6 : 1.5,
              opacity: opts.mode === "arrondissement" ? 0.72 : 0.48
            };
          }
        });
        if (opts.showLines) linesLayer.addTo(map);
      }

      if (cachedData.metroStations && cachedData.metroStations.features.length) {
        const isWideParis = opts.mode === "paris";
        let stationFeatures = cachedData.metroStations.features;

        // In arrondissement view, keep stations inside and just around the chosen arrondissement
        if (!isWideParis && opts.focusInsee) {
          const arrBounds = getFocusArrBounds();
          if (arrBounds) {
            const padded = arrBounds.pad(0.35);
            stationFeatures = stationFeatures.filter((f) => {
              const coords = f && f.geometry && f.geometry.coordinates;
              if (!coords || coords.length < 2) return false;
              return padded.contains([coords[1], coords[0]]);
            });
          }
        }

        stationsLayer = L.geoJSON({ type: "FeatureCollection", features: stationFeatures }, {
          pane: "stationsPane",
          pointToLayer: (feature, latlng) => {
            const p = (feature && feature.properties) || {};
            const isMajor = Number(p.rer) === 1 || String(p.mode || "").includes("/");
            return L.circleMarker(latlng, {
              renderer: stationsSvgRenderer,
              pane: "stationsPane",
              radius: isWideParis ? (isMajor ? 3 : 2.1) : (isMajor ? 5.2 : 4.0),
              fillColor: cssVar("--map-station-fill", "#ffffff"),
              color: cssVar("--map-station-stroke", "#18181b"),
              weight: isWideParis ? (isMajor ? 1.4 : 1.0) : (isMajor ? 2.0 : 1.6),
              fillOpacity: 1
            });
          },
          onEachFeature: (feature, layer) => {
            const name = getStationName(feature);
            const lines = getStationLines(feature);
            const label = lines ? `M · ${name} (${lines})` : `M · ${name}`;
            layer.bindTooltip(label, {
              className: "station-tooltip",
              direction: "top",
              offset: [0, -6]
            });
          }
        });
        if (opts.showMetro) stationsLayer.addTo(map);
      }
    }

    ensureDataLoaded().then((data) => {
      if (isDestroyed) return;

      drawIrisLayer();
      drawArrOutline();
      drawTransitLayers();
      map.invalidateSize();
      fitToCurrentView(false);

      setTimeout(() => {
        if (!isDestroyed) {
          map.invalidateSize();
          fitToCurrentView(false);
        }
      }, 120);

      opts.onLoaded({
        isDemo: data.isDemo,
        irisCount: data.iris.features.length,
        hasActiveIris: opts.focusInsee
          ? data.iris.features.some((f) => getIrisInsee(f) === String(opts.focusInsee))
          : true
      });
    });

    return {
      refreshStyles(nextSelectedCodes) {
        if (nextSelectedCodes) opts.selectedCodes = nextSelectedCodes;
        if (irisLayer) irisLayer.setStyle(styleForIris);
      },
      setFocus(insee) {
        opts.focusInsee = insee;
        drawIrisLayer();
        drawArrOutline();
        drawTransitLayers();
        fitToCurrentView(true);
      },
      setLayerVisibility({ showMetro, showLines }) {
        if (typeof showMetro === "boolean") {
          opts.showMetro = showMetro;
          if (stationsLayer) {
            if (showMetro && !map.hasLayer(stationsLayer)) stationsLayer.addTo(map);
            if (!showMetro && map.hasLayer(stationsLayer)) map.removeLayer(stationsLayer);
          }
        }
        if (typeof showLines === "boolean") {
          opts.showLines = showLines;
          if (linesLayer) {
            if (showLines && !map.hasLayer(linesLayer)) linesLayer.addTo(map);
            if (!showLines && map.hasLayer(linesLayer)) map.removeLayer(linesLayer);
          }
        }
      },
      invalidateSize() {
        if (!isDestroyed) map.invalidateSize();
      },
      destroy() {
        isDestroyed = true;
        cleanupCallbacks.forEach((fn) => fn());
        map.remove();
      }
    };
  }

  /* ------------------------------------------------------------------------
     Interactive Arrondissement Selector Map (labeled arrondissements.geojson)
     ------------------------------------------------------------------------ */
  function formatArrShortLabel(code) {
    const n = Number(code);
    if (!Number.isFinite(n) || n <= 0) return String(code || "");
    const lang = (window.SurveyI18n && window.SurveyI18n.getLang()) || "fr";
    if (lang === "en") {
      if (n === 1) return "1st";
      if (n === 2) return "2nd";
      if (n === 3) return "3rd";
      return `${n}th`;
    }
    return n === 1 ? "1er" : `${n}e`;
  }

  function getArrCode(feature) {
    const p = (feature && feature.properties) || {};
    if (p.c_ar != null) return String(Number(p.c_ar));
    const insee = getArrInsee(feature);
    return getArrCodeFromInsee(insee);
  }

  function getArrLabelCenter(feature, layer) {
    const p = (feature && feature.properties) || {};
    if (p.geom_x_y && Number.isFinite(Number(p.geom_x_y.lat)) && Number.isFinite(Number(p.geom_x_y.lon))) {
      return [Number(p.geom_x_y.lat), Number(p.geom_x_y.lon)];
    }
    const b = layer.getBounds();
    return b && b.isValid() ? b.getCenter() : null;
  }

  function createArrondissementMap(container, options) {
    const settings = window.SURVEY_CONFIG.MAP_SETTINGS;
    const opts = Object.assign({
      polarity: "clean",      // "clean" | "dirty"
      selectedCodes: new Set(),
      onArrClick: () => {},
      onLoaded: () => {}
    }, options);

    if (typeof window.L === "undefined") {
      container.innerHTML = '<div style="padding:24px;color:#52525b;font-size:14px;">Leaflet map library could not be loaded (check your internet connection).</div>';
      return { destroy() {}, refreshStyles() {}, invalidateSize() {} };
    }

    const map = L.map(container, {
      center: settings.center,
      zoom: settings.parisZoom,
      minZoom: settings.minZoom,
      maxZoom: 16,
      zoomControl: true,
      preferCanvas: false
    });

    let isDestroyed = false;
    const cleanupCallbacks = [];

    attachBasemap(map, settings, () => isDestroyed);

    // Explicit panes above the OSM tile layer (zIndex 200)
    const polyPane = map.createPane("arrSelectPane");
    polyPane.style.zIndex = 400;

    const labelPane = map.createPane("arrLabelPane");
    labelPane.style.zIndex = 440;
    labelPane.style.pointerEvents = "none";

    const searchPinPane = map.createPane("searchPinPane");
    searchPinPane.style.zIndex = 450;
    searchPinPane.style.pointerEvents = "none";

    createSearchControl(map, container, (fn) => cleanupCallbacks.push(fn));

    let arrLayer = null;
    const labelMarkers = new Map();

    function getPolarityColors() {
      if (opts.polarity === "dirty") {
        return {
          stroke: cssVar("--color-dirty", "#b45309"),
          fillSolid: cssVar("--map-iris-dirty-fill", "#b45309")
        };
      }
      return {
        stroke: cssVar("--color-clean", "#0f766e"),
        fillSolid: cssVar("--map-iris-clean-fill", "#0f766e")
      };
    }

    function getSelectedSet() {
      if (opts.selectedCodes instanceof Set) return opts.selectedCodes;
      if (Array.isArray(opts.selectedCodes)) return new Set(opts.selectedCodes.map(String));
      return new Set();
    }

    function styleForArr(feature) {
      const code = getArrCode(feature);
      const selected = getSelectedSet();
      const isSelected = selected.has(code);
      const colors = getPolarityColors();
      const baseOpacity = cssVarNum("--iris-fill-opacity", 0.18);
      const selectedOpacity = cssVarNum("--map-iris-selected-opacity", 0.40);

      if (isSelected) {
        return {
          color: colors.stroke,
          weight: 2.6,
          opacity: 0.98,
          fillColor: colors.fillSolid,
          fillOpacity: selectedOpacity
        };
      }

      return {
        color: cssVar("--map-arr-stroke", "rgba(24,24,27,0.72)"),
        weight: 1.5,
        opacity: 0.9,
        fillColor: colors.fillSolid,
        fillOpacity: Math.min(baseOpacity, 0.12)
      };
    }

    function syncLabelClasses() {
      const selected = getSelectedSet();
      const polarityClass = opts.polarity === "dirty" ? "is-dirty" : "is-clean";
      labelMarkers.forEach((marker, code) => {
        const el = marker.getElement();
        if (!el) return;
        const badge = el.querySelector(".arr-map-label");
        if (!badge) return;
        const isSelected = selected.has(code);
        badge.classList.toggle("is-selected", isSelected);
        badge.classList.toggle("is-clean", isSelected && polarityClass === "is-clean");
        badge.classList.toggle("is-dirty", isSelected && polarityClass === "is-dirty");
      });
    }

    function fitToParis(animate) {
      if (isDestroyed || !arrLayer || !arrLayer.getBounds().isValid()) return;
      map.fitBounds(arrLayer.getBounds(), { padding: [14, 14], maxZoom: 13, animate: animate === true });
    }

    ensureDataLoaded().then((data) => {
      if (isDestroyed || !data.arrondissements) return;

      arrLayer = L.geoJSON(data.arrondissements, {
        pane: "arrSelectPane",
        style: styleForArr,
        onEachFeature: (feature, layer) => {
          const code = getArrCode(feature);
          const insee = getArrInsee(feature);
          const p = (feature && feature.properties) || {};
          const name = String(p.l_aroff || p.l_ar || code);
          const shortLabel = formatArrShortLabel(code);

          // Centered permanent label above polygon fills & OSM basemap
          const center = getArrLabelCenter(feature, layer);
          if (center && code) {
            const icon = L.divIcon({
              className: "arr-map-label-wrap",
              html: `<span class="arr-map-label">${shortLabel}</span>`,
              iconSize: null
            });
            const marker = L.marker(center, {
              pane: "arrLabelPane",
              icon,
              interactive: false,
              keyboard: false
            }).addTo(map);
            labelMarkers.set(code, marker);
          }

          layer.bindTooltip(`${shortLabel} — ${name}`, {
            className: "iris-tooltip",
            sticky: true,
            direction: "top"
          });

          layer.on("mouseover", () => {
            if (!getSelectedSet().has(code)) {
              const colors = getPolarityColors();
              layer.setStyle({
                color: colors.stroke,
                weight: 2.2,
                opacity: 1,
                fillColor: colors.fillSolid,
                fillOpacity: cssVarNum("--iris-hover-opacity", 0.32)
              });
            }
          });

          layer.on("mouseout", () => {
            layer.setStyle(styleForArr(feature));
          });

          layer.on("click", () => {
            opts.onArrClick({ code, insee, name });
          });
        }
      }).addTo(map);

      syncLabelClasses();
      map.invalidateSize();
      fitToParis(false);

      setTimeout(() => {
        if (!isDestroyed) {
          map.invalidateSize();
          fitToParis(false);
        }
      }, 120);

      opts.onLoaded({
        isDemo: data.isDemo,
        count: data.arrondissements.features.length
      });
    });

    return {
      refreshStyles(nextSelectedCodes) {
        if (nextSelectedCodes) opts.selectedCodes = nextSelectedCodes;
        if (arrLayer) arrLayer.setStyle(styleForArr);
        syncLabelClasses();
      },
      invalidateSize() {
        if (!isDestroyed) map.invalidateSize();
      },
      destroy() {
        isDestroyed = true;
        cleanupCallbacks.forEach((fn) => fn());
        labelMarkers.clear();
        map.remove();
      }
    };
  }

  window.SurveyMap = {
    createIrisMap,
    createArrondissementMap,
    ensureDataLoaded
  };
})();
