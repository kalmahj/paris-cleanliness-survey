# Map Data Folder (`data/`)

This folder holds the WGS84 (`EPSG:4326` / `CRS84`) GeoJSON files displayed by `js/map.js`.

## Included Files (Pre-populated from Your Workspace)

- `arrondissements.geojson` — 20 Paris arrondissement boundaries (`c_ar`, `c_arinsee`, `l_ar`, `l_aroff`).
- `iris_paris.geojson` — 992 Paris IRIS découpage polygons (`code_iris`, `nom_iris`, `code_insee`, `nom_commune`).
- `metro_stations.geojson` — 295 Paris metro/RER/tram station points (`nom_long`, `res_com`, `mode`, `rer`).
- `metro_lines.geojson` — 32 transit line geometries with official RATP/IDFM colors (`route_short_name`, `route_color`).
- `local-bundle.js` — Automatically used **only** when opening `index.html` directly from your computer (`file://`), so browsers do not block map layers with CORS errors.

## How to Replace or Update the GeoJSON Files

1. Export your updated layer in **WGS84 (`EPSG:4326`)** GeoJSON format.
2. Save it in `data/` using one of the filenames above (or update `MAP_SETTINGS.geojsonPaths` in `config/survey.config.js`).
3. Keep at least these property names so the map labels work automatically:
   - **Arrondissements:** `c_arinsee` (e.g. `75111`) or `c_ar` (e.g. `11`), and `l_aroff` (name).
   - **IRIS:** `code_iris`, `nom_iris`, and `code_insee` (e.g. `75111`).
   - **Metro stations:** `nom_long` (or `name`) and optionally `res_com` (line names).
   - **Metro lines (optional):** `route_color` (6-digit hex without `#`, e.g. `FFBE00`).

> **Tip:** If you replace `.geojson` files and want double-clicking `index.html` offline (`file://`) to reflect the updated files too, either delete `data/local-bundle.js` or test through a free local server / GitHub Pages / Netlify Drop. On HTTP/HTTPS hosting, the live `.geojson` files in `data/` always take priority.
