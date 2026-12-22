# Urban Cleanliness Perception — Paris

A clean, minimal, bilingual (**English / Français**) static web survey built with plain HTML, CSS, JavaScript, and Leaflet. It runs locally, on GitHub Pages, or on Netlify Drop — and automatically sends every completed response to a **Google Sheet** via a **Google Apps Script Web App**.

Anonymous survey responses are strictly separated from optional interview emails (`interview_optin` tab, linked only by `response_id`).

---

## Project Structure

| File | What it controls |
| --- | --- |
| `index.html` | Minimal page shell, sticky top progress bar, EN/FR switcher, and survey mount container. |
| `config/theme.css` | **All colors, fonts, borders, spacing, radii, and map colors** in one editable file. |
| `css/base.css` | Responsive layout, typography, cards, buttons, chips, drawers, and map framing. |
| `config/survey.config.js` | **Single source of truth for non-coders:** Google Sheets `/exec` URL, `QUESTION_ORDER`, all EN/FR wording, option lists, reason chips, and `MAP_SETTINGS`. |
| `js/i18n.js` | Language switcher (`en` / `fr`) persisted in `localStorage`. |
| `js/map.js` | Leaflet map controller with Paris arrondissements, IRIS polygons, metro lines/stations, and automatic fallbacks. |
| `js/export.js` | Builds the payload (`response_id`, `response`, `iris[]`, optional `interview`), POSTs to Google Sheets, and offers CSV backups. |
| `js/app.js` | Renders one step per screen, validates answers, manages map drawers, and handles navigation & keyboard shortcuts. |
| `apps-script/Code.gs` | Ready-to-paste Google Apps Script (`doPost(e)` with `LockService`) writing to `responses`, `perception_iris`, and `interview_optin`. |
| `data/` | Pre-loaded Paris GeoJSON layers + `data/README.md`. |

---

## 1. Open the Survey Locally

- **Quickest preview:** Double-click `index.html` in File Explorer. The survey opens in your browser and automatically uses `data/local-bundle.js` so all 20 Paris arrondissements, 992 IRIS polygons, and metro layers still appear!
- **For free public hosting:**
  - **Netlify Drop:** Drag the whole project folder onto https://app.netlify.com/drop.
  - **GitHub Pages:** Push this folder to a GitHub repository, open **Settings → Pages**, pick your branch (`main`, `/root`), and click **Save**.

---

## 2. Deploy `apps-script/Code.gs` as a Google Sheets Web App

1. Open [Google Sheets](https://sheets.new) and create a new blank spreadsheet (name it e.g. `Paris Cleanliness Survey Responses`).
2. In the top menu, click **Extensions → Apps Script**.
3. Delete any default code (`function myFunction() {}`), copy everything from `apps-script/Code.gs`, and paste it in.
4. Click the **Save** icon (floppy disk).
5. Click **Deploy → New deployment** (top right).
6. Next to *Select type*, click the gear icon and choose **Web app**.
7. Fill in the deployment settings:
   - **Description:** `Survey v1`
   - **Execute as:** `Me`
   - **Who has access:** `Anyone`
8. Click **Deploy**.
9. Click **Authorize access**, choose your Google account, click **Advanced → Go to [project name] (unsafe)** (standard Google prompt for your own script), and click **Allow**.
10. Copy the **Web app URL** — it must end in `/exec`.

> The three tabs (`responses`, `perception_iris`, and `interview_optin`) plus their bold headers are created automatically on the first submitted response. `interview_optin` receives a row **only** when a respondent enters an email address.

---

## 3. Connect the Web App URL

1. Open `config/survey.config.js` in any text editor (Notepad, VS Code, TextEdit).
2. Find `GOOGLE_SHEETS_WEB_APP_URL` near the top:
   ```js
   GOOGLE_SHEETS_WEB_APP_URL: "https://script.google.com/macros/s/YOUR_DEPLOY_ID/exec",
   ```
3. Save the file and refresh `index.html`.
4. Submit one test response to verify rows appear in `responses` and `perception_iris`.

*(If you want to hide the local CSV backup buttons on the closing screen, change `ENABLE_CSV_FALLBACK: true` to `false` in the same file.)*

---

## 4. Reorder Questions

Open `config/survey.config.js` and rearrange the IDs inside `QUESTION_ORDER`. For example, to move the background questions before the interview opt-in or swap dirtiest before cleanest:

```js
QUESTION_ORDER: [
  "overall_dirtiness",
  "dirtiest_arrondissement", // moved up
  "cleanest_arrondissement", // moved down
  ...
]
```

Save and refresh — the progress bar, step counter, and navigation update automatically.

---

## 5. Edit English or French Text

Inside `config/survey.config.js`, every question, button, placeholder, option, and reason chip lives under `UI`, `INTRO`, `CLOSING`, or `STEPS` with matching `en:` and `fr:` keys. Edit the text inside the quotes and save.

---

## 6. Change Colors & Visual Theme

Open `config/theme.css` and adjust the CSS variables inside `:root`:

- `--color-bg` — Page background
- `--color-surface` — Card & drawer background
- `--color-text` — Primary text color
- `--color-clean` / `--color-clean-fill` — Clean perception highlights (buttons, chips, map polygons)
- `--color-dirty` / `--color-dirty-fill` — Dirty perception highlights (buttons, chips, map polygons)
- `--radius-lg` / `--radius-md` — Corner roundness
- `--map-height` — Interactive map height

Every UI component and Leaflet map polygon updates automatically from these tokens.
