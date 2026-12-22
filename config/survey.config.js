/* ==========================================================================
   SURVEY CONFIGURATION — SINGLE SOURCE OF TRUTH (NON-CODER FRIENDLY)
   Edit wording (EN/FR), question order, options, map limits, or the Google
   Sheets endpoint right here without touching any rendering or map code.
   ========================================================================== */

window.SURVEY_CONFIG = {
  /* ------------------------------------------------------------------------
     1. GOOGLE SHEETS CONNECTION
     Paste your deployed Google Apps Script Web App URL (ending in /exec).
     Example: "https://script.google.com/macros/s/AKfycb.../exec"
     Leave empty or keep the placeholder until you deploy apps-script/Code.gs.
     ------------------------------------------------------------------------ */
  GOOGLE_SHEETS_WEB_APP_URL: "https://script.google.com/macros/s/AKfycbzqEPbrI-D-lGWWnS1gwIYQ4hQYCNRsEZWryhnuDIuqkxAqPIN0LxIntAa8xrxFzCHH/exec",

  /* Show local CSV download buttons on the closing screen as a backup */
  ENABLE_CSV_FALLBACK: true,

  /* Allow respondents to opt out of saving partial progress locally in browser */
  LOCAL_STORAGE_LANG_KEY: "paris_cleanliness_lang",

  /* ------------------------------------------------------------------------
     2. QUESTION ORDER
     To reorder steps, simply move the IDs below up or down.
     The "intro" screen always appears first and the "closing" screen appears
     after submission.
     ------------------------------------------------------------------------ */
  QUESTION_ORDER: [
    "overall_dirtiness",
    "cleanest_arrondissement",
    "dirtiest_arrondissement",
    "cleanest_iris",
    "dirtiest_iris",
    "context",
    "interview_optin"
  ],

  /* ------------------------------------------------------------------------
     3. MAP SETTINGS
     Default Paris center, zoom levels, selection caps, and GeoJSON file paths.
     If a GeoJSON file cannot be loaded, js/map.js falls back cleanly to built-in
     demo data (or data/local-bundle.js when opened directly via file://).
     ------------------------------------------------------------------------ */
  MAP_SETTINGS: {
    OSM_API_KEY: "cb1_4oym_1_29f59de38149f619786beaf8",
    center: [48.8566, 2.3522],
    parisZoom: 12,
    arrondissementZoom: 14,
    minZoom: 11,
    maxZoom: 18,
    maxPrimaryIris: 3,       // Max IRIS neighbourhoods selectable in chosen arrondissement(s)
    maxAdditionalIris: 5,    // Max extra IRIS neighbourhoods selectable across all of Paris
    showMetroByDefault: true,
    showMetroLinesByDefault: true,
    tileUrl: "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
    tileAttribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    geojsonPaths: {
      arrondissements: "data/arrondissements.geojson",
      iris: "data/iris_paris.geojson",
      metroStations: "data/metro_stations.geojson",
      metroLines: "data/metro_lines.geojson"
    }
  },

  /* ------------------------------------------------------------------------
     4. PARIS ARRONDISSEMENTS (reference list used by multi-select steps)
     ------------------------------------------------------------------------ */
  ARRONDISSEMENTS: [
    { code: "1",  insee: "75101", en: "1st — Louvre",             fr: "1er — Louvre" },
    { code: "2",  insee: "75102", en: "2nd — Bourse",             fr: "2e — Bourse" },
    { code: "3",  insee: "75103", en: "3rd — Temple",             fr: "3e — Temple" },
    { code: "4",  insee: "75104", en: "4th — Hôtel-de-Ville",     fr: "4e — Hôtel-de-Ville" },
    { code: "5",  insee: "75105", en: "5th — Panthéon",           fr: "5e — Panthéon" },
    { code: "6",  insee: "75106", en: "6th — Luxembourg",         fr: "6e — Luxembourg" },
    { code: "7",  insee: "75107", en: "7th — Palais-Bourbon",     fr: "7e — Palais-Bourbon" },
    { code: "8",  insee: "75108", en: "8th — Élysée",             fr: "8e — Élysée" },
    { code: "9",  insee: "75109", en: "9th — Opéra",              fr: "9e — Opéra" },
    { code: "10", insee: "75110", en: "10th — Entrepôt",          fr: "10e — Entrepôt" },
    { code: "11", insee: "75111", en: "11th — Popincourt",        fr: "11e — Popincourt" },
    { code: "12", insee: "75112", en: "12th — Reuilly",           fr: "12e — Reuilly" },
    { code: "13", insee: "75113", en: "13th — Gobelins",          fr: "13e — Gobelins" },
    { code: "14", insee: "75114", en: "14th — Observatoire",      fr: "14e — Observatoire" },
    { code: "15", insee: "75115", en: "15th — Vaugirard",         fr: "15e — Vaugirard" },
    { code: "16", insee: "75116", en: "16th — Passy",             fr: "16e — Passy" },
    { code: "17", insee: "75117", en: "17th — Batignolles-Monceau", fr: "17e — Batignolles-Monceau" },
    { code: "18", insee: "75118", en: "18th — Buttes-Montmartre", fr: "18e — Buttes-Montmartre" },
    { code: "19", insee: "75119", en: "19th — Buttes-Chaumont",   fr: "19e — Buttes-Chaumont" },
    { code: "20", insee: "75120", en: "20th — Ménilmontant",      fr: "20e — Ménilmontant" }
  ],

  /* ------------------------------------------------------------------------
     5. UI CHROME & SHARED LABELS (EN / FR)
     ------------------------------------------------------------------------ */
  UI: {
    siteTitle: {
      en: "Urban Cleanliness Perception — Paris",
      fr: "Perception de la propreté urbaine — Paris"
    },
    footer: {
      en: "Strictly anonymous academic research · PhD thesis on Paris, Amsterdam & Manila",
      fr: "Recherche académique strictement anonyme · Thèse sur Paris, Amsterdam et Manille"
    },
    stepOf: {
      en: "Step {current} of {total}",
      fr: "Étape {current} sur {total}"
    },
    back: { en: "Back", fr: "Retour" },
    continue: { en: "Continue", fr: "Continuer" },
    submit: { en: "Submit survey", fr: "Envoyer le questionnaire" },
    start: { en: "Start survey", fr: "Commencer le questionnaire" },
    optional: { en: "Optional", fr: "Facultatif" },
    requiredHint: { en: "Required to continue", fr: "Requis pour continuer" },
    keyboardHint: { en: "Press Enter to continue", fr: "Appuyez sur Entrée pour continuer" },
    yes: { en: "Yes", fr: "Oui" },
    no: { en: "No", fr: "Non" },
    saveSelection: { en: "Save neighbourhood", fr: "Enregistrer ce quartier" },
    removeSelection: { en: "Remove", fr: "Retirer" },
    close: { en: "Close", fr: "Fermer" },
    whyLabel: { en: "Why?", fr: "Pourquoi ?" },
    whyHint: { en: "Select all that apply, or add a short note.", fr: "Sélectionnez toutes les raisons pertinentes ou ajoutez une note." },
    notePlaceholder: { en: "Add a short note (optional)…", fr: "Ajouter une courte note (facultatif)…" },
    selectedCount: { en: "{count} selected", fr: "{count} sélectionné(s)" },
    capReached: { en: "Limit reached ({max} max). Remove one to select another.", fr: "Limite atteinte ({max} max). Retirez-en un pour en choisir un autre." },
    noIrisInArr: {
      en: "No IRIS polygons loaded for this arrondissement yet. You can still zoom out or click another area.",
      fr: "Aucun polygone IRIS chargé pour cet arrondissement. Vous pouvez dézoomer ou cliquer sur une autre zone."
    },
    layerMetro: { en: "Metro stations", fr: "Stations de métro" },
    layerLines: { en: "Transit lines", fr: "Lignes de transport" },
    layerLegendPrimary: { en: "Selected", fr: "Sélectionné" },
    layerLegendFocus: { en: "Active area", fr: "Zone active" },
    demoMapNotice: {
      en: "Showing simplified demo map geometry. Serve this site over HTTP (e.g. GitHub Pages or Netlify) to load full GeoJSON files.",
      fr: "Affichage d'une carte de démonstration simplifiée. Hébergez ce site en HTTP (ex. GitHub Pages ou Netlify) pour charger les GeoJSON complets."
    },
    mapLoading: { en: "Loading Paris map…", fr: "Chargement de la carte de Paris…" },
    mapSearchPlaceholder: {
      en: "Search a Paris street, address, or metro…",
      fr: "Rechercher une rue, adresse ou station de métro…"
    },
    mapSearchNoResults: {
      en: "No matching place found in Paris.",
      fr: "Aucun lieu correspondant trouvé à Paris."
    },
    mapSearchError: {
      en: "Search unavailable right now.",
      fr: "Recherche indisponible pour le moment."
    },
    mapSearchClear: {
      en: "Clear search",
      fr: "Effacer la recherche"
    },
    mapSearchAria: {
      en: "Search map location",
      fr: "Rechercher un lieu sur la carte"
    },
    validation: {
      selectRating: { en: "Please choose a score from 1 to 10.", fr: "Veuillez choisir une note de 1 à 10." },
      selectArrondissement: { en: "Please select at least one arrondissement.", fr: "Veuillez sélectionner au moins un arrondissement." },
      selectIris: { en: "Please select at least one neighbourhood on the map.", fr: "Veuillez sélectionner au moins un quartier sur la carte." },
      answerOutside: { en: "Please answer Yes or No to continue.", fr: "Veuillez répondre Oui ou Non pour continuer." },
      invalidPostal: { en: "Please enter a valid 5-digit postal code (e.g. 75011).", fr: "Veuillez saisir un code postal valide à 5 chiffres (ex. 75011)." },
      completeContext: { en: "Please complete all fields in this section.", fr: "Veuillez renseigner tous les champs de cette section." },
      invalidEmail: { en: "Please enter a valid email address, or leave it blank.", fr: "Veuillez saisir une adresse e-mail valide, ou laisser le champ vide." },
      selectReasonOrNote: { en: "Please pick at least one reason or write a brief note.", fr: "Veuillez sélectionner au moins une raison ou écrire une brève note." }
    },
    submission: {
      saving: { en: "Saving your response to Google Sheets…", fr: "Enregistrement de votre réponse dans Google Sheets…" },
      savedTitle: { en: "Response recorded", fr: "Réponse enregistrée" },
      savedBody: {
        en: "Your anonymous survey answers have been sent to the researcher's Google Sheet.",
        fr: "Vos réponses anonymes ont bien été transmises à la feuille Google Sheets de la chercheuse."
      },
      savedWithEmailNote: {
        en: "Your optional interview email was sent separately to the interview_optin tab, linked only by your anonymous response ID.",
        fr: "Votre e-mail d'entretien facultatif a été envoyé séparément dans l'onglet interview_optin, relié uniquement par votre identifiant anonyme."
      },
      notConfiguredTitle: { en: "Google Sheet not connected yet", fr: "Google Sheets pas encore connecté" },
      notConfiguredBody: {
        en: "Your answers are ready below. To enable automatic saving, paste your deployed Apps Script /exec URL into config/survey.config.js.",
        fr: "Vos réponses sont prêtes ci-dessous. Pour activer l'enregistrement automatique, collez l'URL /exec de votre Apps Script dans config/survey.config.js."
      },
      errorTitle: { en: "Could not reach Google Sheets", fr: "Impossible de joindre Google Sheets" },
      errorBody: {
        en: "Please check your connection and try again, or download the backup CSV files below.",
        fr: "Veuillez vérifier votre connexion et réessayer, ou télécharger les fichiers CSV de sauvegarde ci-dessous."
      },
      retry: { en: "Retry upload", fr: "Réessayer l'envoi" },
      csvTitle: { en: "Backup CSV downloads", fr: "Téléchargements CSV de sauvegarde" },
      csvResponses: { en: "Download responses.csv", fr: "Télécharger responses.csv" },
      csvIris: { en: "Download perception_iris.csv", fr: "Télécharger perception_iris.csv" },
      csvInterview: { en: "Download interview_optin.csv", fr: "Télécharger interview_optin.csv" },
      responseIdLabel: { en: "Reference ID", fr: "Identifiant de réponse" }
    }
  },

  /* ------------------------------------------------------------------------
     6. INTRO SCREEN (FULL ORIGINAL TEXT — VERBATIM EN & FR)
     ------------------------------------------------------------------------ */
  INTRO: {
    eyebrow: {
      en: "PhD Research Survey · Paris",
      fr: "Questionnaire de recherche doctorale · Paris"
    },
    title: {
      en: "Urban Cleanliness Perception — Paris",
      fr: "Perception de la propreté urbaine — Paris"
    },
    duration: {
      en: "Approx. 10 minutes",
      fr: "Env. 10 minutes"
    },
    anonymityBadge: {
      en: "Strictly anonymous",
      fr: "Strictement anonyme"
    },
    chooseLanguage: {
      en: "Choose your language / Choisissez votre langue",
      fr: "Choisissez votre langue / Choose your language"
    },
    paragraphs: {
      en: [
        "My name is Kalma Hazara, a PhD student writing a thesis on urban cleanliness contrasts in Paris, Amsterdam and Manila. My goal is to understand why certain areas in the same city are cleaner or dirtier than others, by using GIS, statistical, and agent-based methods.",
        "Before I do that, I would love 10 minutes of your time to answer this questionnaire, so I can choose the most appropriate field tailored to your response and perception.",
        "Reminder that this questionnaire is strictly anonymous."
      ],
      fr: [
        "Je m'appelle Kalma Hazara, doctorante et rédactrice d'une thèse sur les contrastes de propreté urbaine à Paris, à Amsterdam et à Manille. Mon objectif est de comprendre pourquoi certains quartiers d'une même ville sont plus propres ou plus sales que d'autres, en mobilisant des méthodes SIG, statistiques et à base d'agents.",
        "Avant cela, j'aimerais beaucoup que vous m'accordiez 10 minutes pour répondre à ce questionnaire, afin que je puisse choisir le terrain le plus pertinent, adapté à vos réponses et à votre perception.",
        "Rappel : ce questionnaire est strictement anonyme."
      ]
    }
  },

  /* ------------------------------------------------------------------------
     7. CLOSING SCREEN
     ------------------------------------------------------------------------ */
  CLOSING: {
    title: {
      en: "Merci!",
      fr: "Merci !"
    },
    subtitle: {
      en: "Thank you for taking the time to share your perception of cleanliness in Paris. Your input directly helps select the fieldwork areas for this PhD thesis.",
      fr: "Merci d'avoir pris le temps de partager votre perception de la propreté à Paris. Votre contribution aide directement à choisir les terrains d'étude de cette thèse."
    },
    restart: {
      en: "Start a new response",
      fr: "Commencer une nouvelle réponse"
    }
  },

  /* ------------------------------------------------------------------------
     8. SURVEY STEPS (ALL QUESTIONS, OPTIONS & REASON CHIPS IN EN & FR)
     ------------------------------------------------------------------------ */
  STEPS: {
    /* --- Step 1: Overall dirtiness rating (1–10) --- */
    overall_dirtiness: {
      type: "scale",
      min: 1,
      max: 10,
      eyebrow: { en: "Overall impression", fr: "Impression générale" },
      title: {
        en: "Overall, how clean or dirty do you perceive Paris to be?",
        fr: "Globalement, comment percevez-vous la propreté de Paris ?"
      },
      description: {
        en: "Choose a number from 1 (very clean) to 10 (very dirty).",
        fr: "Choisissez une note de 1 (très propre) à 10 (très sale)."
      },
      minLabel: { en: "1 — Very Clean", fr: "1 — Très propre" },
      maxLabel: { en: "10 — Very Dirty", fr: "10 — Très sale" }
    },

    /* --- Step 2: Cleanest arrondissement(s) + Why? --- */
    cleanest_arrondissement: {
      type: "arrondissement_select",
      polarity: "clean",
      eyebrow: { en: "Cleanest area", fr: "Zone la plus propre" },
      title: {
        en: "Which arrondissement(s) do you consider the cleanest in Paris?",
        fr: "Quel(s) arrondissement(s) considérez-vous comme le(s) plus propre(s) à Paris ?"
      },
      description: {
        en: "Select one or more. The first arrondissement you pick will be focused on the next map step.",
        fr: "Sélectionnez un ou plusieurs arrondissements. Le premier sélectionné sera affiché sur la carte suivante."
      },
      whyTitle: {
        en: "Why do you consider it clean?",
        fr: "Pourquoi le considérez-vous comme propre ?"
      },
      reasons: [
        { id: "street_cleaning", en: "Frequent street cleaning", fr: "Nettoyage fréquent des rues" },
        { id: "few_litter", en: "Little litter / trash", fr: "Peu de déchets au sol" },
        { id: "bins_available", en: "Plenty of trash bins", fr: "Poubelles nombreuses" },
        { id: "well_maintained", en: "Well-maintained facades & parks", fr: "Façades et parcs entretenus" },
        { id: "low_foot_traffic", en: "Less crowded / calmer streets", fr: "Rues plus calmes / moins fréquentées" },
        { id: "civic_behavior", en: "Civic behaviour of residents", fr: "Comportement civique des usagers" },
        { id: "no_odors", en: "Few bad odours or spills", fr: "Peu de mauvaises odeurs" },
        { id: "other", en: "Other", fr: "Autre" }
      ]
    },

    /* --- Step 3: Dirtiest arrondissement(s) + Why? --- */
    dirtiest_arrondissement: {
      type: "arrondissement_select",
      polarity: "dirty",
      eyebrow: { en: "Dirtiest area", fr: "Zone la plus sale" },
      title: {
        en: "Which arrondissement(s) do you consider the dirtiest in Paris?",
        fr: "Quel(s) arrondissement(s) considérez-vous comme le(s) plus sale(s) à Paris ?"
      },
      description: {
        en: "Select one or more. You will be able to pinpoint specific neighbourhoods on the map next.",
        fr: "Sélectionnez un ou plusieurs arrondissements. Vous pourrez ensuite désigner des quartiers précis sur la carte."
      },
      whyTitle: {
        en: "Why do you consider it dirty?",
        fr: "Pourquoi le considérez-vous comme sale ?"
      },
      reasons: [
        { id: "overflowing_bins", en: "Overflowing trash bins", fr: "Poubelles qui débordent" },
        { id: "litter_cigarettes", en: "Litter & cigarette butts", fr: "Déchets et mégots au sol" },
        { id: "dog_waste", en: "Dog waste / animal fouling", fr: "Déjections canines" },
        { id: "urine_odors", en: "Urine / strong odours", fr: "Urine / fortes odeurs" },
        { id: "illegal_dumping", en: "Bulky waste / illegal dumping", fr: "Encombrants / dépôts sauvages" },
        { id: "high_foot_traffic", en: "Heavy crowds / nightlife", fr: "Forte affluence / vie nocturne" },
        { id: "infrequent_cleaning", en: "Infrequent cleaning", fr: "Nettoyage insuffisant" },
        { id: "rodents_pests", en: "Rats / pigeons / pests", fr: "Rats / pigeons / nuisibles" },
        { id: "graffiti_tags", en: "Graffiti / tags", fr: "Graffitis / tags" },
        { id: "other", en: "Other", fr: "Autre" }
      ]
    },

    /* --- Step 4: Cleanest IRIS + Metro Map --- */
    cleanest_iris: {
      type: "iris_map",
      polarity: "clean",
      sourceArrondissementStep: "cleanest_arrondissement",
      eyebrow: { en: "Neighbourhood map · Cleanest", fr: "Carte des quartiers · Les plus propres" },
      title: {
        en: "Choose a neighbourhood that you think is the cleanest",
        fr: "Choisissez un quartier que vous jugez le plus propre"
      },
      description: {
        en: "Metro stations and lines are shown for orientation. Click an IRIS neighbourhood to explain why you chose it.",
        fr: "Les stations et lignes de métro servent de repères. Cliquez sur un quartier IRIS pour expliquer votre choix."
      },
      drawerTitle: {
        en: "Why is this neighbourhood clean?",
        fr: "Pourquoi ce quartier est-il propre ?"
      },
      outsideQuestion: {
        en: "Are there other places you consider clean outside of the arrondissement?",
        fr: "Y a-t-il d'autres endroits que vous considérez comme propres en dehors de cet arrondissement ?"
      },
      outsideMapHint: {
        en: "Click anywhere across Paris to add up to {max} additional clean neighbourhoods (IRIS).",
        fr: "Cliquez partout dans Paris pour ajouter jusqu'à {max} quartiers propres supplémentaires (IRIS)."
      },
      selectedListLabel: {
        en: "Selected clean neighbourhoods",
        fr: "Quartiers propres sélectionnés"
      },
      outsideListLabel: {
        en: "Additional clean neighbourhoods (rest of Paris)",
        fr: "Autres quartiers propres (reste de Paris)"
      },
      reasons: [
        { id: "street_cleaning", en: "Frequent cleaning", fr: "Nettoyage fréquent" },
        { id: "few_litter", en: "Little litter", fr: "Peu de déchets" },
        { id: "bins_available", en: "Good bin coverage", fr: "Poubelles bien réparties" },
        { id: "well_maintained", en: "Well-maintained streets/parks", fr: "Rues / parcs entretenus" },
        { id: "calm_area", en: "Calm / residential feel", fr: "Quartier calme / résidentiel" },
        { id: "civic_behavior", en: "Respectful users", fr: "Usagers respectueux" },
        { id: "pleasant_smell", en: "No bad odours", fr: "Pas de mauvaises odeurs" },
        { id: "other", en: "Other", fr: "Autre" }
      ]
    },

    /* --- Step 5: Dirtiest IRIS + Metro Map --- */
    dirtiest_iris: {
      type: "iris_map",
      polarity: "dirty",
      sourceArrondissementStep: "dirtiest_arrondissement",
      eyebrow: { en: "Neighbourhood map · Dirtiest", fr: "Carte des quartiers · Les plus sales" },
      title: {
        en: "Choose a neighbourhood that you think is the dirtiest",
        fr: "Choisissez un quartier que vous jugez le plus sale"
      },
      description: {
        en: "Metro stations and lines are shown for orientation. Click an IRIS neighbourhood to explain why you chose it.",
        fr: "Les stations et lignes de métro servent de repères. Cliquez sur un quartier IRIS pour expliquer votre choix."
      },
      drawerTitle: {
        en: "Why is this neighbourhood dirty?",
        fr: "Pourquoi ce quartier est-il sale ?"
      },
      outsideQuestion: {
        en: "Are there other places you consider dirty outside of the arrondissement?",
        fr: "Y a-t-il d'autres endroits que vous considérez comme sales en dehors de cet arrondissement ?"
      },
      outsideMapHint: {
        en: "Click anywhere across Paris to add up to {max} additional dirty neighbourhoods (IRIS).",
        fr: "Cliquez partout dans Paris pour ajouter jusqu'à {max} quartiers sales supplémentaires (IRIS)."
      },
      selectedListLabel: {
        en: "Selected dirty neighbourhoods",
        fr: "Quartiers sales sélectionnés"
      },
      outsideListLabel: {
        en: "Additional dirty neighbourhoods (rest of Paris)",
        fr: "Autres quartiers sales (reste de Paris)"
      },
      reasons: [
        { id: "overflowing_bins", en: "Overflowing bins", fr: "Poubelles qui débordent" },
        { id: "litter_cigarettes", en: "Litter & cigarette butts", fr: "Déchets et mégots" },
        { id: "dog_waste", en: "Dog waste", fr: "Déjections canines" },
        { id: "urine_odors", en: "Urine / bad odours", fr: "Urine / mauvaises odeurs" },
        { id: "illegal_dumping", en: "Bulky waste / dumping", fr: "Encombrants / dépôts sauvages" },
        { id: "high_foot_traffic", en: "Crowds / nightlife / markets", fr: "Affluence / vie nocturne / marchés" },
        { id: "infrequent_cleaning", en: "Infrequent cleaning", fr: "Nettoyage rare" },
        { id: "rodents_pests", en: "Rats / pigeons", fr: "Rats / pigeons" },
        { id: "graffiti_tags", en: "Graffiti / tags", fr: "Graffitis / tags" },
        { id: "other", en: "Other", fr: "Autre" }
      ]
    },

    /* --- Step 6: Context block (single card) --- */
    context: {
      type: "context",
      eyebrow: { en: "About you", fr: "À propos de vous" },
      title: {
        en: "A few quick background questions",
        fr: "Quelques informations générales"
      },
      description: {
        en: "Used only for anonymous statistical comparisons across neighbourhoods.",
        fr: "Utilisées uniquement pour des analyses statistiques strictement anonymes."
      },
      fields: {
        postalCode: {
          label: { en: "Postal code of where you live", fr: "Code postal de votre lieu de résidence" },
          placeholder: { en: "e.g. 75011 or 92100", fr: "ex. 75011 ou 92100" },
          hint: { en: "5-digit French postal code", fr: "Code postal français à 5 chiffres" }
        },
        ageBracket: {
          label: { en: "Age bracket", fr: "Tranche d'âge" },
          placeholder: { en: "Select your age bracket", fr: "Sélectionnez votre tranche d'âge" },
          options: [
            { value: "18-24", en: "18–24", fr: "18–24 ans" },
            { value: "25-34", en: "25–34", fr: "25–34 ans" },
            { value: "35-44", en: "35–44", fr: "35–44 ans" },
            { value: "45-54", en: "45–54", fr: "45–54 ans" },
            { value: "55-64", en: "55–64", fr: "55–64 ans" },
            { value: "65+",   en: "65 or older", fr: "65 ans et plus" },
            { value: "prefer_not", en: "Prefer not to say", fr: "Je préfère ne pas répondre" }
          ]
        },
        csp: {
          label: { en: "Socio-professional category (CSP / INSEE)", fr: "Catégorie socio-professionnelle (CSP — INSEE)" },
          placeholder: { en: "Select a category", fr: "Sélectionnez une catégorie" },
          options: [
            { value: "1", en: "Farmers & agricultural operators", fr: "Agriculteurs exploitants" },
            { value: "2", en: "Artisans, shopkeepers & business owners", fr: "Artisans, commerçants et chefs d'entreprise" },
            { value: "3", en: "Executives & higher intellectual professions", fr: "Cadres et professions intellectuelles supérieures" },
            { value: "4", en: "Intermediate professions", fr: "Professions intermédiaires" },
            { value: "5", en: "Employees / clerical & service workers", fr: "Employés" },
            { value: "6", en: "Manual / blue-collar workers", fr: "Ouvriers" },
            { value: "7", en: "Retirees", fr: "Retraités" },
            { value: "8a", en: "Students", fr: "Étudiants" },
            { value: "8b", en: "Other without professional activity", fr: "Autres personnes sans activité professionnelle" },
            { value: "prefer_not", en: "Prefer not to say", fr: "Je préfère ne pas répondre" }
          ]
        },
        gender: {
          label: { en: "Gender", fr: "Genre" },
          placeholder: { en: "Select an option", fr: "Sélectionnez une option" },
          options: [
            { value: "female", en: "Woman", fr: "Femme" },
            { value: "male", en: "Man", fr: "Homme" },
            { value: "non_binary", en: "Non-binary / other", fr: "Non-binaire / autre" },
            { value: "prefer_not", en: "Prefer not to say", fr: "Je préfère ne pas répondre" }
          ]
        }
      }
    },

    /* --- Step 7: Optional interview email opt-in --- */
    interview_optin: {
      type: "interview_optin",
      eyebrow: { en: "Optional follow-up", fr: "Entretien facultatif" },
      title: {
        en: "Would you be open to a short one-on-one interview?",
        fr: "Accepteriez-vous un court entretien individuel ?"
      },
      description: {
        en: "Leave your email only if you would like Kalma to contact you for a brief follow-up conversation. It is stored separately from your anonymous survey answers.",
        fr: "Laissez votre adresse e-mail uniquement si vous souhaitez que Kalma vous contacte pour un bref entretien. Elle est enregistrée séparément de vos réponses anonymes."
      },
      emailLabel: {
        en: "Email address (optional)",
        fr: "Adresse e-mail (facultatif)"
      },
      emailPlaceholder: {
        en: "you@example.com",
        fr: "vous@exemple.fr"
      },
      privacyNote: {
        en: "Your email is written only to the separate interview_optin sheet tab, linked solely by an anonymous response ID.",
        fr: "Votre e-mail est enregistré uniquement dans l'onglet séparé interview_optin, relié par un identifiant anonyme."
      }
    }
  }
};
