const CARDS_URL = './data/cards.json?v=0.1.0';
const STORAGE_KEY = 'stcg_ragnarok_decks_v4';
const LANG_KEY = 'stcg_ragnarok_lang';
const DECK_COLLAPSED_KEY = 'stcg_ragnarok_deck_collapsed';
const COMPACT_CARDS_KEY = 'stcg_ragnarok_compact_cards';
const MOBILE_SNAP_KEY = 'stcg_ragnarok_mobile_snap';

const TYPE_ORDER = {
  '1': 1,
  '2': 2,
  '3': 3,
  'replace': 4,
  '1 summon': 5,
  '2 summon': 6,
  'replace summon': 7,
};

const KEYWORD_MATCHERS = {
  buff: (s) => /buff:\s*[+]?\d|\bbuff this card\b|\bboost\b/i.test(s),
  debuff: (s) => /\bdebuff\b|buff:\s*-|\bdeal \d+ damage\b/i.test(s),
  shield: (s) => /\bshield\b/i.test(s),
  eliminate: (s) => /\beliminate\b/i.test(s),
  destroy: (s) => /\bdestroy(ed)?\b/i.test(s),
  bless: (s) => /\bbless the affected\b/i.test(s),
  dragonform: (s) => /\bdragonform\b/i.test(s),
  replace: (s) => /\breplace\b/i.test(s),
  ranks: (s) => /position ranks/i.test(s),
  lifesteal: (s) => /\bsiphons\b|\bdrain\b|add the damage.*life/i.test(s),
  return: (s) => /return damage/i.test(s),
  scaling: (s) => /enhanced|weakened|reaches 7|opponent plays a card/i.test(s),
  'summon-add': (s) => /add .* to your hand|\bspawn\b|\bsummon rings\b|\bdraw two cards\b/i.test(s),
  while: (s) => /while in play/i.test(s),
  'no-ability': (s) => /no abilities/i.test(s),
};

const I18N = {
  en: {
    pageTitle: 'STCG: Ragnarok — Card Browser & Deck Builder',
    subtitle: 'Complete Catalog (120 cards) • Standard & BO3 Competition',
    fmtStandard: 'Standard (1 Deck)',
    fmtBo3: 'BO3 Competition (3 Decks)',
    fmtCollection: 'Collection',
    btnFilters: 'Filters & Sort',
    lblCollectionFilter: 'Collection',
    colAll: 'All',
    colOwned: 'Owned (≥ 1)',
    colMissing: 'Missing (0)',
    colStdReady: 'Standard Ready (≥2 C / ≥1 L)',
    colBo3Ready: 'BO3 Ready (≥4 C / ≥2 L)',
    colSurplusBo3: 'Surplus (> BO3: >4 C / >2 L)',
    colSurplus6: 'Surplus (> BO3+Std: >6 C / >3 L)',
    btnDeckView: 'Deck View',
    btnCatalogView: 'Catalog',
    deckViewEmpty: 'Your active deck is empty. Switch back to Catalog to add cards.',
    descCollection: 'Unlimited physical inventory • Track copies & surplus',
    lblUnique: 'Unique',
    lblTotalCards: 'Total',
    lblSurplus: 'Surplus',
    colStatusOk: 'Tracked',
    surplusTag: (n) => `Surplus +${n}`,
    confirmClearTitle: 'Clear this deck?',
    confirmClearTitleCol: 'Clear your entire collection?',
    confirmClearDesc: 'This action will remove all cards from the active deck. Unsaved changes cannot be recovered.',
    confirmClearDescCol: 'This action will reset all owned card quantities in your collection to 0.',
    btnCancel: 'Cancel',
    btnConfirmClear: 'Yes, clear all',
    btnRules: 'Rules & Keywords',
    btnShare: 'Share Link',
    linkCopied: 'Link copied!',
    btnIo: 'Import / Export',
    searchLabel: 'Search a card or skill',
    searchPlaceholder: 'Search by name, RD code (e.g. 067, 036.1) or skill...',
    lblType: 'Rank / Type',
    optAll: 'All',
    optAllFem: 'All',
    optR1: 'Rank 1 (1 sphere)',
    optR2: 'Rank 2 (2 spheres)',
    optR3: 'Rank 3 (3 spheres)',
    optRep: 'Replace',
    optSum: 'Summon (all)',
    lblRarity: 'Rarity',
    optCommon: 'Common (max 2)',
    optLegend: 'Legend (max 1)',
    lblPower: 'Power',
    opt5plus: '5+',
    lblKeyword: 'Keyword',
    optScaling: 'Scaling (Enhanced / Weakened)',
    optSummonAdd: 'Add to Hand / Spawn / Draw',
    optWhile: 'While in play (Continuous)',
    optNoAbility: 'No Abilities',
    lblSort: 'Sort by',
    sortRd: 'RD (asc)',
    sortNameAsc: 'Name (A → Z)',
    sortNameDesc: 'Name (Z → A)',
    sortPowDesc: 'Power (high → low)',
    sortPowAsc: 'Power (low → high)',
    sortRarDesc: 'Rarity (Legend → Common)',
    sortType: 'Rank / Type',
    btnReset: 'Reset',
    toggleHideSummon: 'Hide Summon cards (auto-add)',
    toggleCompactCards: 'Compact cards',
    toggleMobileSnap: 'Fullscreen swipe mode',
    btnApplyClose: 'Apply & View Cards',
    btnCloseDeck: 'Close',
    collapseDeckBtn: '▴ Collapse',
    expandDeckBtn: '▾ Expand',
    collapseDeckAria: 'Collapse deck panel',
    expandDeckAria: 'Expand deck panel',
    rulesHint: 'Common: max 2/deck (4 in BO3) • Legend: max 1/deck (2 in BO3)',
    resultsCount: (shown, total) => `${shown} / ${total} cards shown`,
    deckNameLabel: 'Deck name',
    deckNamePlaceholder: 'Deck name...',
    defaultDeckName: 'My Ragnarok Deck',
    btnClear: 'Clear',
    lblTotalPower: 'Total Power',
    statusValid: 'Valid',
    statusInvalid: 'Incomplete',
    descStandard: 'Main Deck: 16 cards exact + unlimited Summon Deck',
    descBo3: '3 distinct decks (16 cards each) • Max 4 Common / 2 Legend total',
    valMissing: (n) => `${n} card(s) missing in this Main Deck.`,
    valOver: (n) => `Main Deck too large (${n}/16).`,
    valComplete: 'Main Deck complete (16/16).',
    valNoR1: 'No Rank 1 cards: unable to play on Turn 1.',
    valBo3Dup: 'BO3: Duplicate decks are not allowed.',
    valBo3Inc: (n) => `BO3: ${n} of 3 decks are not at 16/16.`,
    valBo3Ok: 'BO3 valid: 3 distinct 16/16 decks.',
    limitDeck: (max, rar) => `Per-deck limit reached (${max} max for ${rar})`,
    limitMain16: 'Main Deck full (16/16)',
    limitBo3: (max) => `BO3 global limit reached (${max} max across 3 decks)`,
    rankLabel: (n) => `Rank ${n}`,
    legendLabel: 'Legend',
    commonLabel: 'Common',
    initPowerTip: (p) => `Initial power: ${p}`,
    inspectAria: (name) => `Inspect ${name}`,
    addAria: (name) => `Add ${name}`,
    remAria: (name) => `Remove ${name}`,
    noZone: 'No target slots (card without relative zone).',
    modalSkillTitle: 'Skill',
    modalZoneTitle: 'Effect Zone (relative coords -2..+2)',
    modalBtnRemove: '− Remove',
    modalBtnAdd: '+ Add to deck',
    prevAria: 'Previous card',
    nextAria: 'Next card',
    modalRuleNote: (inDeck, max, linked, bo3Total, bo3Max) =>
      `In active deck: ${inDeck} / ${max} copy(ies).` +
      (linked ? ` Linked Summon (auto-add): ${linked}.` : '') +
      (bo3Total != null ? ` BO3 total: ${bo3Total} / ${bo3Max}.` : ''),
    ioTitle: 'Share / Import / Export',
    ioNote: 'Export as Discord text, share via URL link, or back up raw JSON.',
    btnCopyDiscord: 'Copy for Discord',
    btnCopyJson: 'Copy JSON',
    btnImportJson: 'Import JSON',
    fbDiscord: 'Discord summary copied to clipboard.',
    fbJson: 'JSON copied to clipboard.',
    fbImportOk: 'Decks imported successfully.',
    fbImportBadSchema: 'Invalid JSON format (standard & bo3[3] keys required).',
    fbImportSyntax: 'Invalid JSON: syntax error.',
    footerCredit: 'STCG: Ragnarok Community Tool (Unofficial) &bull; Data from <a href="https://s-tcg.com/" target="_blank" rel="noopener noreferrer">s-tcg.com</a>',
    footerDiscord: 'Official STCG Discord',
    rulesModalHtml: `
      <div class="io-header">
        <h1 id="rules-dialog-title">Deckbuilding Rules &amp; Keywords</h1>
        <button type="button" class="dialog-close" command="close" commandfor="rules-dialog" aria-label="Close">&times;</button>
      </div>
      <h2 class="rules-subhead">Deck Construction</h2>
      <ul class="rules-bullets">
        <li><strong>Main Deck (16 cards)</strong>: exactly 16 cards (excluding <em>Summon</em> cards).</li>
        <li><strong>Summon Deck</strong>: all <em>Summon</em> cards (gold pentagram) go to a separate deck (no hand limit).</li>
        <li><strong>Common</strong>: max <strong>2 copies</strong> per deck (<strong>4</strong> total in BO3).</li>
        <li><strong>Legend</strong>: max <strong>1 copy</strong> per deck (<strong>2</strong> total in BO3).</li>
        <li><strong>BO3 Competition</strong>: 3 <strong>distinct</strong> pre-constructed decks (no duplicates allowed).</li>
        <li><strong>Turn 1</strong>: only <strong>Rank 1</strong> cards (1 green sphere) can be played on the first turn.</li>
      </ul>
      <h2 class="rules-subhead">Skill Keywords Glossary</h2>
      <ul class="rules-bullets">
        <li><strong>When played / While in play / When destroyed</strong>: triggers immediately on play, continuously while on board, or upon destruction.</li>
        <li><strong>Buff (+X) / Debuff (-X)</strong>: increases or decreases target cards' power (destroyed if power &le; 0).</li>
        <li><strong>Shield (X)</strong>: absorbs up to <em>X</em> points of damage or debuff.</li>
        <li><strong>Eliminate / Destroy</strong>: immediately destroys target units.</li>
        <li><strong>Replace</strong>: plays over an existing allied card regardless of slot rank, triggering destruction effects and/or transferring its score.</li>
        <li><strong>Increase position ranks (+X)</strong>: raises target slot ranks (up to Rank 3).</li>
        <li><strong>Bless / Dragonform</strong>: blesses target units; allows Awakened humans to summon their Dragonform from the <em>Summon Deck</em>.</li>
        <li><strong>Siphon / Drain</strong>: steals life from targets and adds it to this card's power.</li>
        <li><strong>Return damage</strong>: deals back damage equal to the incoming attack value.</li>
        <li><strong>Graveyard / Spawn / Score bonus</strong>: revives from graveyard, spawns tokens on empty slots, or grants a lane victory score bonus.</li>
      </ul>
    `,
  },
  fr: {
    pageTitle: 'STCG: Ragnarok — Card Browser & Deck Builder',
    subtitle: 'Catalogue complet (120 cartes) • Standard & Compétition BO3',
    fmtStandard: 'Standard (1 Deck)',
    fmtBo3: 'Compétition BO3 (3 Decks)',
    fmtCollection: 'Collection',
    btnFilters: 'Filtres & Tri',
    lblCollectionFilter: 'Collection',
    colAll: 'Toutes',
    colOwned: 'Possédées (≥ 1)',
    colMissing: 'Manquantes (0)',
    colStdReady: 'Prêt Standard (≥2 C / ≥1 L)',
    colBo3Ready: 'Prêt BO3 (≥4 C / ≥2 L)',
    colSurplusBo3: 'Surplus (> BO3 : >4 C / >2 L)',
    colSurplus6: 'Surplus (> BO3+Std : >6 C / >3 L)',
    btnDeckView: 'Vue Deck',
    btnCatalogView: 'Catalogue',
    deckViewEmpty: 'Votre deck actif est vide. Revenez au Catalogue pour ajouter des cartes.',
    descCollection: 'Inventaire physique illimité • Suivi des exemplaires & surplus',
    lblUnique: 'Uniques',
    lblTotalCards: 'Total',
    lblSurplus: 'Surplus',
    colStatusOk: 'Suivi actif',
    surplusTag: (n) => `Surplus +${n}`,
    confirmClearTitle: 'Vider ce deck ?',
    confirmClearTitleCol: 'Vider toute votre collection ?',
    confirmClearDesc: 'Cette action va retirer toutes les cartes du deck actif. Sans export, elles seront perdues.',
    confirmClearDescCol: 'Cette action va remettre à 0 toutes les quantités de votre collection.',
    btnCancel: 'Annuler',
    btnConfirmClear: 'Oui, tout vider',
    btnRules: 'Règles & Mots-clés',
    btnShare: 'Partager le lien',
    linkCopied: 'Lien copié !',
    btnIo: 'Import / Export',
    searchLabel: 'Rechercher une carte ou une compétence',
    searchPlaceholder: 'Rechercher par nom, code RD (ex: 067, 036.1) ou compétence...',
    lblType: 'Rang / Type',
    optAll: 'Tous',
    optAllFem: 'Toutes',
    optR1: 'Rang 1 (1 sphère)',
    optR2: 'Rang 2 (2 sphères)',
    optR3: 'Rang 3 (3 sphères)',
    optRep: 'Replace',
    optSum: 'Summon (tous)',
    lblRarity: 'Rareté',
    optCommon: 'Commune (max 2)',
    optLegend: 'Légendaire (max 1)',
    lblPower: 'Puissance',
    opt5plus: '5 et +',
    lblKeyword: 'Mot-clé',
    optScaling: 'Scaling (Amélioré / Affaibli)',
    optSummonAdd: 'Ajout en main / Spawn / Pioche',
    optWhile: 'While in play (Continu)',
    optNoAbility: 'Sans capacité',
    lblSort: 'Trier par',
    sortRd: 'RD (croissant)',
    sortNameAsc: 'Nom (A → Z)',
    sortNameDesc: 'Nom (Z → A)',
    sortPowDesc: 'Puissance (décroissante)',
    sortPowAsc: 'Puissance (croissante)',
    sortRarDesc: 'Rareté (Légendaire → Commune)',
    sortType: 'Rang / Type',
    btnReset: 'Réinitialiser',
    toggleHideSummon: 'Masquer les cartes Summon (ajout auto)',
    toggleCompactCards: 'Cartes réduites',
    toggleMobileSnap: 'Défilement plein écran',
    btnApplyClose: 'Appliquer & Voir les cartes',
    btnCloseDeck: 'Fermer',
    collapseDeckBtn: '▴ Réduire',
    expandDeckBtn: '▾ Déplier',
    collapseDeckAria: 'Réduire le panneau deck',
    expandDeckAria: 'Déplier le panneau deck',
    rulesHint: 'Commune : max 2/deck (4 en BO3) • Légendaire : max 1/deck (2 en BO3)',
    resultsCount: (shown, total) => `${shown} / ${total} cartes affichées`,
    deckNameLabel: 'Nom du deck',
    deckNamePlaceholder: 'Nom du deck...',
    defaultDeckName: 'Mon Deck Ragnarok',
    btnClear: 'Vider',
    lblTotalPower: 'Puissance tot.',
    statusValid: 'Valide',
    statusInvalid: 'Incomplet',
    descStandard: 'Main Deck : 16 cartes exactes + Summon Deck illimité',
    descBo3: '3 decks distincts (16 cartes chacun) • Max 4 Communes / 2 Légendaires au total',
    valMissing: (n) => `Il manque ${n} carte(s) dans ce Main Deck.`,
    valOver: (n) => `Main Deck trop grand (${n}/16).`,
    valComplete: 'Main Deck complet (16/16).',
    valNoR1: 'Aucune carte Rang 1 : impossible de jouer au Tour 1.',
    valBo3Dup: 'BO3 : Les decks en double sont interdits.',
    valBo3Inc: (n) => `BO3 : ${n} deck(s) sur 3 ne sont pas à 16/16.`,
    valBo3Ok: 'BO3 valide : 3 decks distincts à 16/16.',
    limitDeck: (max, rar) => `Limite par deck atteinte (${max} max pour ${rar})`,
    limitMain16: 'Main Deck complet (16/16)',
    limitBo3: (max) => `Limite BO3 globale atteinte (${max} max sur les 3 decks)`,
    rankLabel: (n) => `Rang ${n}`,
    legendLabel: 'Légendaire',
    commonLabel: 'Commune',
    initPowerTip: (p) => `Puissance initiale : ${p}`,
    inspectAria: (name) => `Inspecter ${name}`,
    addAria: (name) => `Ajouter ${name}`,
    remAria: (name) => `Retirer ${name}`,
    noZone: 'Aucune case ciblée (carte sans zone relative).',
    modalSkillTitle: 'Compétence',
    modalZoneTitle: "Zone d'effet (coordonnées relatives -2..+2)",
    modalBtnRemove: '− Retirer',
    modalBtnAdd: '+ Ajouter au deck',
    prevAria: 'Carte précédente',
    nextAria: 'Carte suivante',
    modalRuleNote: (inDeck, max, linked, bo3Total, bo3Max) =>
      `Dans le deck actif : ${inDeck} / ${max} exemplaire(s).` +
      (linked ? ` Summon lié (ajout auto) : ${linked}.` : '') +
      (bo3Total != null ? ` Total BO3 : ${bo3Total} / ${bo3Max}.` : ''),
    ioTitle: 'Partager / Importer / Exporter',
    ioNote: 'Exportez au format texte pour Discord, partagez via lien URL ou sauvegardez le JSON brut.',
    btnCopyDiscord: 'Copier pour Discord',
    btnCopyJson: 'Copier le JSON',
    btnImportJson: 'Importer JSON',
    fbDiscord: 'Résumé Discord copié dans le presse-papiers.',
    fbJson: 'JSON copié dans le presse-papiers.',
    fbImportOk: 'Decks importés avec succès.',
    fbImportBadSchema: 'Format JSON invalide (clés standard & bo3[3] requises).',
    fbImportSyntax: 'JSON invalide : erreur de syntaxe.',
    footerCredit: 'STCG: Ragnarok Community Tool (Non-officiel) &bull; Données issues de <a href="https://s-tcg.com/" target="_blank" rel="noopener noreferrer">s-tcg.com</a>',
    footerDiscord: 'Discord officiel STCG',
    rulesModalHtml: `
      <div class="io-header">
        <h1 id="rules-dialog-title">Règles de construction &amp; Mots-clés</h1>
        <button type="button" class="dialog-close" command="close" commandfor="rules-dialog" aria-label="Fermer">&times;</button>
      </div>
      <h2 class="rules-subhead">Construction de deck</h2>
      <ul class="rules-bullets">
        <li><strong>Main Deck (16 cartes)</strong> : exactement 16 cartes (hors <em>Summon</em>).</li>
        <li><strong>Summon Deck</strong> : toutes les cartes <em>Summon</em> (pentagramme doré) vont dans un deck séparé (sans limite de main).</li>
        <li><strong>Commune</strong> : max <strong>2 exemplaires</strong> par deck (<strong>4</strong> au total en BO3).</li>
        <li><strong>Légendaire</strong> : max <strong>1 exemplaire</strong> par deck (<strong>2</strong> au total en BO3).</li>
        <li><strong>Compétition BO3</strong> : 3 decks pré-construits <strong>distincts</strong> (aucun doublon autorisé).</li>
        <li><strong>Tour 1</strong> : seules les cartes de <strong>Rang 1</strong> (1 sphère verte) peuvent être jouées au premier tour.</li>
      </ul>
      <h2 class="rules-subhead">Glossaire des mots-clés</h2>
      <ul class="rules-bullets">
        <li><strong>When played / While in play / When destroyed</strong> : déclencheur immédiat à la pose, continu tant que la carte est en jeu, ou à la destruction.</li>
        <li><strong>Buff (+X) / Debuff (-X)</strong> : augmente ou réduit la puissance des cartes ciblées (détruite si puissance &le; 0).</li>
        <li><strong>Shield (X)</strong> : absorbe jusqu'à <em>X</em> points de dégâts ou d'affaiblissement.</li>
        <li><strong>Eliminate / Destroy</strong> : détruit immédiatement les unités ciblées.</li>
        <li><strong>Replace</strong> : remplace une carte alliée existante quel que soit le rang du slot, déclenchant ses effets de destruction et/ou transférant son score.</li>
        <li><strong>Increase position ranks (+X)</strong> : augmente le rang des emplacements ciblés (jusqu'au Rang 3).</li>
        <li><strong>Bless / Dragonform</strong> : bénit les unités ciblées ; permet aux humains éveillés d'invoquer leur forme Dragon depuis le <em>Summon Deck</em>.</li>
        <li><strong>Siphon / Drain</strong> : vole des points de vie aux cibles et les ajoute à sa propre puissance.</li>
        <li><strong>Return damage</strong> : renvoie à l'attaquant des dégâts égaux à l'attaque subie.</li>
        <li><strong>Graveyard / Spawn / Score bonus</strong> : réanime depuis le cimetière, invoque sur des slots vides, ou accorde un bonus de score en fin de front.</li>
      </ul>
    `,
  },
};

const isSummon = (card) => card.type.includes('summon');
const isLegend = (card) => card.rarity === 'legend';
const deckCopyLimit = (card) => (isLegend(card) ? 1 : 2);
const bo3GlobalLimit = (card) => (isLegend(card) ? 2 : 4);
const rdNum = (id) => parseFloat(String(id)) || 0;

const state = {
  lang: 'en',
  cards: [],
  cardsById: new Map(),
  format: 'standard',
  deckView: false,
  deckCollapsed: false,
  compactCards: true,
  mobileSnap: true,
  activeBo3Index: 0,
  deckNames: {
    standard: 'My Ragnarok Deck',
    bo3: ['Deck 1 — Aggro', 'Deck 2 — Control', 'Deck 3 — Combo'],
    collection: 'My Collection',
  },
  decks: {
    standard: {},
    bo3: [{}, {}, {}],
    collection: {},
  },
  filters: {
    search: '',
    type: 'all',
    rarity: 'all',
    power: 'all',
    keyword: 'all',
    collection: 'all',
    hideSummon: true,
    sort: 'id-asc',
  },
  modalCardId: null,
};

const t = (key, ...args) => {
  const val = I18N[state.lang][key];
  return typeof val === 'function' ? val(...args) : val;
};

const dom = {
  grid: document.getElementById('cards-grid'),
  resultsCount: document.getElementById('results-count'),
  searchInput: document.getElementById('search-input'),
  filterType: document.getElementById('filter-type'),
  filterRarity: document.getElementById('filter-rarity'),
  filterPower: document.getElementById('filter-power'),
  filterKeyword: document.getElementById('filter-keyword'),
  collectionFilterField: document.getElementById('collection-filter-field'),
  filterCollection: document.getElementById('filter-collection'),
  wrapHideSummon: document.getElementById('wrap-hide-summon'),
  toggleHideSummon: document.getElementById('toggle-hide-summon'),
  toggleCompactCards: document.getElementById('toggle-compact-cards'),
  toggleMobileSnap: document.getElementById('toggle-mobile-snap'),
  btnMobileMenu: document.getElementById('btn-mobile-menu'),
  btnMobileDeck: document.getElementById('btn-mobile-deck'),
  btnMobileGrid: document.getElementById('btn-mobile-grid'),
  mobileDeckLabel: document.getElementById('mobile-deck-label'),
  btnMobileCloseMenu: document.getElementById('btn-mobile-close-menu'),
  btnMobileCloseDeck: document.getElementById('btn-mobile-close-deck'),
  sortBy: document.getElementById('sort-by'),
  btnResetFilters: document.getElementById('btn-reset-filters'),
  fmtButtons: document.querySelectorAll('.fmt-btn'),
  langButtons: document.querySelectorAll('.lang-btn'),
  bo3Tabs: document.getElementById('bo3-tabs'),
  bo3TabButtons: document.querySelectorAll('.bo3-tab'),
  deckNameInput: document.getElementById('deck-name-input'),
  deckFormatDesc: document.getElementById('deck-format-desc'),
  mainCount: document.getElementById('main-count'),
  summonCount: document.getElementById('summon-count'),
  totalPower: document.getElementById('total-power'),
  deckStatusBadge: document.getElementById('deck-status-badge'),
  mainProgressBar: document.getElementById('main-progress-bar'),
  validationList: document.getElementById('validation-messages'),
  mainSectionCount: document.getElementById('main-section-count'),
  summonSectionCount: document.getElementById('summon-section-count'),
  mainDeckList: document.getElementById('main-deck-list'),
  summonDeckList: document.getElementById('summon-deck-list'),
  workspace: document.querySelector('.workspace'),
  deckPanel: document.querySelector('.deck-panel'),
  btnDeckView: document.getElementById('btn-deck-view'),
  btnToggleDeck: document.getElementById('btn-toggle-deck'),
  btnClearDeck: document.getElementById('btn-clear-deck'),
  confirmClearDialog: document.getElementById('confirm-clear-dialog'),
  confirmClearTitle: document.getElementById('confirm-clear-title'),
  confirmClearDesc: document.getElementById('confirm-clear-desc'),
  btnShare: document.getElementById('btn-share'),
  btnToggleFilters: document.getElementById('btn-toggle-filters'),
  filtersDrawer: document.getElementById('filters-drawer'),
  cardDialog: document.getElementById('card-dialog'),
  modalImg: document.getElementById('modal-card-img'),
  modalTitle: document.getElementById('modal-card-title'),
  modalBadges: document.getElementById('modal-card-badges'),
  modalSkill: document.getElementById('modal-card-skill'),
  modalZone: document.getElementById('modal-card-zone'),
  modalRuleNote: document.getElementById('modal-card-rule-note'),
  modalBtnAdd: document.getElementById('modal-btn-add'),
  modalBtnRemove: document.getElementById('modal-btn-remove'),
  modalBtnPrev: document.getElementById('modal-btn-prev'),
  modalBtnNext: document.getElementById('modal-btn-next'),
  modalNavPos: document.getElementById('modal-nav-pos'),
  ioDialog: document.getElementById('io-dialog'),
  btnIo: document.getElementById('btn-io'),
  ioTextarea: document.getElementById('io-textarea'),
  ioFeedback: document.getElementById('io-feedback'),
  btnCopyDiscord: document.getElementById('btn-copy-discord'),
  btnCopyJson: document.getElementById('btn-copy-json'),
  btnImportJson: document.getElementById('btn-import-json'),
  rulesDialogBody: document.getElementById('rules-dialog-body'),
};

function applyLanguage() {
  document.documentElement.lang = state.lang;
  document.title = t('pageTitle');

  dom.langButtons.forEach((b) => b.classList.toggle('is-active', b.dataset.lang === state.lang));

  document.querySelectorAll('[data-i18n]').forEach((el) => {
    const key = el.dataset.i18n;
    const val = t(key);
    if (typeof val === 'string') {
      if (key === 'footerCredit') el.innerHTML = val;
      else el.textContent = val;
    }
  });

  dom.searchInput.placeholder = t('searchPlaceholder');
  dom.deckNameInput.placeholder = t('deckNamePlaceholder');
  dom.rulesDialogBody.innerHTML = t('rulesModalHtml');
}

function loadState() {
  const savedLang = localStorage.getItem(LANG_KEY);
  if (savedLang === 'en' || savedLang === 'fr') {
    state.lang = savedLang;
  }
  state.deckCollapsed = localStorage.getItem(DECK_COLLAPSED_KEY) === 'true';
  const savedCompact = localStorage.getItem(COMPACT_CARDS_KEY);
  if (savedCompact !== null) state.compactCards = savedCompact === 'true';
  const savedSnap = localStorage.getItem(MOBILE_SNAP_KEY);
  if (savedSnap !== null) state.mobileSnap = savedSnap === 'true';

  if (location.hash.startsWith('#deck=')) {
    try {
      const encoded = location.hash.slice(6);
      const decoded = JSON.parse(decodeURIComponent(escape(atob(encoded))));
      if (decoded.decks) {
        if (decoded.format === 'bo3' || decoded.format === 'standard') state.format = decoded.format;
        if (decoded.decks.standard) state.decks.standard = decoded.decks.standard;
        if (Array.isArray(decoded.decks.bo3) && decoded.decks.bo3.length === 3) state.decks.bo3 = decoded.decks.bo3;
        if (decoded.deckNames) state.deckNames = { ...state.deckNames, ...decoded.deckNames };
        return;
      }
    } catch {
      // Fall back to localStorage
    }
  }

  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    const decksObj = parsed.decks || parsed;
    if (decksObj.standard && typeof decksObj.standard === 'object') {
      state.decks.standard = decksObj.standard;
    }
    if (Array.isArray(decksObj.bo3) && decksObj.bo3.length === 3) {
      state.decks.bo3 = decksObj.bo3;
    }
    if (decksObj.collection && typeof decksObj.collection === 'object') {
      state.decks.collection = decksObj.collection;
    }
    if (parsed.deckNames) {
      state.deckNames = { ...state.deckNames, ...parsed.deckNames };
    }
  } catch {
    // Ignore corrupted storage
  }
}

function saveState() {
  localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify({ decks: state.decks, deckNames: state.deckNames })
  );
}

function getActiveDeckMap() {
  if (state.format === 'collection') return state.decks.collection;
  return state.format === 'standard'
    ? state.decks.standard
    : state.decks.bo3[state.activeBo3Index];
}

function getBo3TotalCount(cardId) {
  return state.decks.bo3.reduce((sum, d) => sum + (d[cardId] || 0), 0);
}

function canAddCard(card) {
  if (state.format === 'collection') {
    return { ok: true, reason: '' };
  }
  const deck = getActiveDeckMap();
  const currentInDeck = deck[card.id] || 0;
  const perDeckMax = deckCopyLimit(card);

  if (currentInDeck >= perDeckMax) {
    return {
      ok: false,
      reason: t('limitDeck', perDeckMax, isLegend(card) ? t('legendLabel') : t('commonLabel')),
    };
  }

  if (!isSummon(card)) {
    const mainTotal = getDeckCounts(deck).mainCount;
    if (mainTotal >= 16) {
      return { ok: false, reason: t('limitMain16') };
    }
  }

  if (state.format === 'bo3') {
    const globalCount = getBo3TotalCount(card.id);
    const globalMax = bo3GlobalLimit(card);
    if (globalCount >= globalMax) {
      return { ok: false, reason: t('limitBo3', globalMax) };
    }
  }

  return { ok: true, reason: '' };
}

function getDeckCounts(deckMap) {
  let mainCount = 0;
  let summonCount = 0;
  let totalPower = 0;
  const curve = { r1: 0, r2: 0, r3: 0, rep: 0, sum: 0 };

  for (const [idStr, qty] of Object.entries(deckMap)) {
    const card = state.cardsById.get(String(idStr));
    if (!card || qty <= 0) continue;
    totalPower += (card.power || 0) * qty;
    if (isSummon(card)) {
      summonCount += qty;
      curve.sum += qty;
    } else {
      mainCount += qty;
      if (card.type === '1') curve.r1 += qty;
      else if (card.type === '2') curve.r2 += qty;
      else if (card.type === '3') curve.r3 += qty;
      else curve.rep += qty;
    }
  }
  return { mainCount, summonCount, totalPower, curve };
}

function mainDeckFingerprint(deckMap) {
  return Object.entries(deckMap)
    .filter(([idStr, qty]) => {
      const c = state.cardsById.get(String(idStr));
      return c && !isSummon(c) && qty > 0;
    })
    .sort(([a], [b]) => rdNum(a) - rdNum(b))
    .map(([id, qty]) => `${id}:${qty}`)
    .join('|');
}

function addCard(cardId) {
  const card = state.cardsById.get(String(cardId));
  if (!card) return;
  if (!canAddCard(card).ok) return;

  const deck = getActiveDeckMap();
  deck[card.id] = (deck[card.id] || 0) + 1;

  if (state.format !== 'collection' && Array.isArray(card.linked_summons)) {
    for (const sumId of card.linked_summons) {
      const sumCard = state.cardsById.get(String(sumId));
      if (sumCard && !deck[sumCard.id] && canAddCard(sumCard).ok) {
        deck[sumCard.id] = 1;
      }
    }
  }

  saveState();
  renderAll();
}

function removeCard(cardId) {
  const deck = getActiveDeckMap();
  const key = String(cardId);
  if (!deck[key]) return;
  deck[key] -= 1;
  if (deck[key] <= 0) {
    delete deck[key];
    const card = state.cardsById.get(key);
    if (state.format !== 'collection' && card && Array.isArray(card.linked_summons)) {
      for (const sumId of card.linked_summons) {
        const stillLinked = Object.keys(deck).some((otherId) => {
          const other = state.cardsById.get(String(otherId));
          return other && Array.isArray(other.linked_summons) && other.linked_summons.includes(sumId);
        });
        if (!stillLinked) delete deck[sumId];
      }
    }
  }
  saveState();
  renderAll();
}

function getFilteredSortedCards() {
  const q = state.filters.search.trim().toLowerCase();
  const activeDeck = getActiveDeckMap();
  const filtered = state.cards.filter((c) => {
    if (state.deckView) {
      return (activeDeck[c.id] || 0) > 0;
    }
    if (state.format !== 'collection' && state.filters.hideSummon && isSummon(c)) return false;
    if (q) {
      const inName = c.name.toLowerCase().includes(q);
      const inSkill = (c.skill || '').toLowerCase().includes(q);
      const inRd = String(c.id).toLowerCase().includes(q) || (c.rd_code || '').toLowerCase().includes(q);
      if (!inName && !inSkill && !inRd) return false;
    }
    if (state.filters.type !== 'all') {
      if (state.filters.type === 'summon') {
        if (!isSummon(c)) return false;
      } else if (c.type !== state.filters.type) {
        return false;
      }
    }
    if (state.filters.rarity !== 'all' && c.rarity !== state.filters.rarity) {
      return false;
    }
    if (state.filters.power !== 'all') {
      if (state.filters.power === '5+') {
        if ((c.power || 0) < 5) return false;
      } else if (c.power !== Number(state.filters.power)) {
        return false;
      }
    }
    if (state.filters.keyword !== 'all') {
      const fn = KEYWORD_MATCHERS[state.filters.keyword];
      if (fn && !fn(c.skill || '')) return false;
    }
    if (state.format === 'collection' && state.filters.collection !== 'all') {
      const qty = activeDeck[c.id] || 0;
      const leg = isLegend(c);
      switch (state.filters.collection) {
        case 'owned': if (qty < 1) return false; break;
        case 'missing': if (qty !== 0) return false; break;
        case 'std-ready': if (qty < (leg ? 1 : 2)) return false; break;
        case 'bo3-ready': if (qty < (leg ? 2 : 4)) return false; break;
        case 'surplus-bo3': if (qty <= (leg ? 2 : 4)) return false; break;
        case 'surplus-6': if (qty <= (leg ? 3 : 6)) return false; break;
      }
    }
    return true;
  });

  filtered.sort((a, b) => {
    if (state.deckView) {
      const sa = isSummon(a) ? 1 : 0;
      const sb = isSummon(b) ? 1 : 0;
      if (sa !== sb) return sa - sb;
    }
    switch (state.filters.sort) {
      case 'name-asc':
        return a.name.localeCompare(b.name);
      case 'name-desc':
        return b.name.localeCompare(a.name);
      case 'power-desc':
        return (b.power - a.power) || (rdNum(a.id) - rdNum(b.id));
      case 'power-asc':
        return (a.power - b.power) || (rdNum(a.id) - rdNum(b.id));
      case 'rarity-desc':
        return ((isLegend(b) ? 1 : 0) - (isLegend(a) ? 1 : 0)) || (rdNum(a.id) - rdNum(b.id));
      case 'type-asc':
        return ((TYPE_ORDER[a.type] || 99) - (TYPE_ORDER[b.type] || 99)) || (rdNum(a.id) - rdNum(b.id));
      case 'id-asc':
      default:
        return rdNum(a.id) - rdNum(b.id);
    }
  });

  return filtered;
}

function formatTypeLabel(type) {
  if (type === '1') return `● ${t('rankLabel', 1)}`;
  if (type === '2') return `●● ${t('rankLabel', 2)}`;
  if (type === '3') return `●●● ${t('rankLabel', 3)}`;
  if (type === 'replace') return '↻ Replace';
  return type.replace('replace', '↻ Replace').replace('summon', '★ Summon');
}

function formatZoneCoords(zone) {
  if (!zone || !zone.length) return t('noZone');
  return zone
    .map((cell) => {
      const dx = cell.dx > 0 ? `+${cell.dx}` : `${cell.dx}`;
      const dy = cell.dy > 0 ? `+${cell.dy}` : `${cell.dy}`;
      const tags = [];
      if (cell.capture) tags.push('Capture');
      if (cell.effect === 'buff') tags.push('Buff');
      if (cell.effect === 'debuff') tags.push('Debuff');
      if (cell.crystal) tags.push('Crystal');
      return `(${dx}, ${dy}) : ${tags.join(' + ')}`;
    })
    .join('  |  ');
}

function renderCatalog() {
  const list = getFilteredSortedCards();
  const activeDeck = getActiveDeckMap();
  dom.resultsCount.textContent = t('resultsCount', list.length, state.cards.length);
  dom.grid.classList.toggle('is-compact', state.compactCards);
  dom.toggleCompactCards.checked = state.compactCards;

  if (state.deckView && list.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'deck-view-empty';
    empty.textContent = t('deckViewEmpty');
    dom.grid.replaceChildren(empty);
    return;
  }

  const fragment = document.createDocumentFragment();
  for (const card of list) {
    const inDeck = activeDeck[card.id] || 0;
    const perDeckMax = deckCopyLimit(card);
    const check = canAddCard(card);
    const legend = isLegend(card);

    const tile = document.createElement('article');
    tile.className = `card-tile${legend ? ' is-legend-tile' : ''}${inDeck > 0 ? ' is-in-deck' : ''}`;

    const thumbBtn = document.createElement('button');
    thumbBtn.type = 'button';
    thumbBtn.className = 'card-thumb-btn';
    thumbBtn.setAttribute('aria-label', t('inspectAria', card.name));
    thumbBtn.addEventListener('click', () => openCardModal(card.id));

    const img = document.createElement('img');
    img.src = card.img;
    img.alt = card.name;
    img.loading = 'lazy';
    img.decoding = 'async';

    const idPill = document.createElement('span');
    idPill.className = 'card-id-pill';
    idPill.textContent = card.rd_code || `RD: ${card.id}`;

    thumbBtn.append(img, idPill);

    if (state.deckView && inDeck > 0) {
      const qtyPill = document.createElement('span');
      qtyPill.className = 'deck-qty-pill';
      qtyPill.textContent = `${inDeck}×`;
      thumbBtn.append(qtyPill);
    }

    if (state.format === 'collection') {
      const bo3Max = bo3GlobalLimit(card);
      if (inDeck > bo3Max) {
        const surPill = document.createElement('span');
        surPill.className = 'surplus-pill';
        surPill.textContent = t('surplusTag', inDeck - bo3Max);
        thumbBtn.append(surPill);
      }
    }

    const body = document.createElement('div');
    body.className = 'card-body';

    const summaryLine = document.createElement('div');
    summaryLine.className = 'card-summary-line';

    const title = document.createElement('h3');
    title.className = 'card-title';
    title.textContent = card.name;
    title.title = card.name;

    const pills = document.createElement('div');
    pills.className = 'card-summary-pills';

    const rankPill = document.createElement('span');
    rankPill.className = `rank-pill${legend ? ' is-legend' : ''}`;
    rankPill.title = `${formatTypeLabel(card.type)} · ${legend ? t('legendLabel') : t('commonLabel')}`;
    if (card.type === '1' || card.type === '2' || card.type === '3') {
      const count = Number(card.type);
      for (let i = 0; i < count; i += 1) {
        const dot = document.createElement('span');
        dot.className = 'rank-dot';
        rankPill.appendChild(dot);
      }
    } else if (card.type === 'replace') {
      rankPill.textContent = '↻';
    } else if (card.type.includes('replace')) {
      rankPill.textContent = '↻★';
    } else {
      const count = parseInt(card.type, 10) || 0;
      for (let i = 0; i < count; i += 1) {
        const dot = document.createElement('span');
        dot.className = 'rank-dot';
        rankPill.appendChild(dot);
      }
      rankPill.append('★');
    }

    const powerPill = document.createElement('span');
    powerPill.className = 'power-pill-sm';
    powerPill.textContent = `⚡${card.power}`;
    powerPill.title = t('initPowerTip', card.power);

    pills.append(rankPill, powerPill);
    summaryLine.append(title, pills);

    const skillP = document.createElement('p');
    skillP.className = 'card-skill-preview';
    skillP.textContent = card.skill;
    skillP.title = card.skill;

    const actions = document.createElement('div');
    actions.className = 'card-actions';

    const btnRem = document.createElement('button');
    btnRem.type = 'button';
    btnRem.className = 'qty-btn';
    btnRem.textContent = '−';
    btnRem.disabled = inDeck === 0;
    btnRem.setAttribute('aria-label', t('remAria', card.name));
    btnRem.addEventListener('click', () => removeCard(card.id));

    const readout = document.createElement('span');
    readout.className = 'qty-readout';
    if (state.format === 'collection') {
      readout.textContent = `${inDeck}×`;
    } else {
      readout.textContent = state.format === 'bo3'
        ? `${inDeck}/${perDeckMax} (BO3: ${getBo3TotalCount(card.id)}/${bo3GlobalLimit(card)})`
        : `${inDeck} / ${perDeckMax}`;
    }

    const btnAdd = document.createElement('button');
    btnAdd.type = 'button';
    btnAdd.className = 'qty-btn add';
    btnAdd.textContent = '+';
    btnAdd.disabled = !check.ok;
    if (!check.ok) btnAdd.title = check.reason;
    btnAdd.setAttribute('aria-label', t('addAria', card.name));
    btnAdd.addEventListener('click', () => addCard(card.id));

    actions.append(btnRem, readout, btnAdd);
    body.append(summaryLine, skillP, actions);
    tile.append(thumbBtn, body);
    fragment.appendChild(tile);
  }

  dom.grid.replaceChildren(fragment);
}

function renderDeckPanel() {
  const isBo3 = state.format === 'bo3';
  const isCol = state.format === 'collection';
  dom.bo3Tabs.hidden = !isBo3;
  dom.collectionFilterField.hidden = !isCol;
  dom.wrapHideSummon.hidden = isCol;

  document.body.classList.toggle('is-mobile-snap', state.mobileSnap);
  dom.toggleMobileSnap.checked = state.mobileSnap;
  dom.btnMobileGrid.classList.toggle('is-active-view', !state.mobileSnap);
  dom.btnMobileGrid.setAttribute('aria-pressed', String(!state.mobileSnap));

  dom.workspace.classList.toggle('is-deck-collapsed', state.deckCollapsed);
  dom.deckPanel.classList.toggle('is-collapsed', state.deckCollapsed);
  dom.btnToggleDeck.textContent = state.deckCollapsed ? t('expandDeckBtn') : t('collapseDeckBtn');
  dom.btnToggleDeck.setAttribute('aria-expanded', String(!state.deckCollapsed));
  dom.btnToggleDeck.setAttribute('aria-label', state.deckCollapsed ? t('expandDeckAria') : t('collapseDeckAria'));

  dom.btnDeckView.textContent = state.deckView ? t('btnCatalogView') : t('btnDeckView');
  dom.btnDeckView.classList.toggle('is-active-view', state.deckView);
  dom.btnDeckView.setAttribute('aria-pressed', String(state.deckView));

  dom.fmtButtons.forEach((b) => b.classList.toggle('is-active', b.dataset.format === state.format));

  if (isCol) {
    dom.deckNameInput.value = state.deckNames.collection || 'My Collection';
    dom.deckFormatDesc.textContent = t('descCollection');
  } else if (isBo3) {
    dom.deckNameInput.value = state.deckNames.bo3[state.activeBo3Index] || `Deck ${state.activeBo3Index + 1}`;
    dom.deckFormatDesc.textContent = t('descBo3');
    dom.bo3TabButtons.forEach((btn, idx) => {
      btn.classList.toggle('is-active', idx === state.activeBo3Index);
      const { mainCount } = getDeckCounts(state.decks.bo3[idx]);
      const span = btn.querySelector('.tab-count');
      span.textContent = `${mainCount}/16`;
      span.classList.toggle('is-valid', mainCount === 16);
    });
  } else {
    dom.deckNameInput.value = state.deckNames.standard || t('defaultDeckName');
    dom.deckFormatDesc.textContent = t('descStandard');
  }

  const activeDeck = getActiveDeckMap();
  const { mainCount, summonCount, totalPower, curve } = getDeckCounts(activeDeck);
  const uniqueOwned = Object.values(activeDeck).filter((q) => q > 0).length;
  const totalCopies = mainCount + summonCount;

  const statLabels = document.querySelectorAll('.deck-stats .stat-label');
  if (isCol) {
    statLabels[0].textContent = t('lblUnique');
    statLabels[1].textContent = t('lblTotalCards');
    statLabels[2].textContent = t('lblSurplus');
    const surplusCount = Object.entries(activeDeck).reduce((acc, [id, q]) => {
      const c = state.cardsById.get(String(id));
      if (!c) return acc;
      return acc + Math.max(0, q - bo3GlobalLimit(c));
    }, 0);
    dom.mainCount.textContent = `${uniqueOwned} / ${state.cards.length}`;
    dom.summonCount.textContent = `${totalCopies}`;
    dom.totalPower.textContent = `${surplusCount}`;
    dom.mobileDeckLabel.textContent = `Col. ${totalCopies}`;
  } else {
    statLabels[0].textContent = 'Main Deck';
    statLabels[1].textContent = 'Summon';
    statLabels[2].textContent = t('lblTotalPower');
    dom.mainCount.textContent = `${mainCount} / 16`;
    dom.summonCount.textContent = `${summonCount}`;
    dom.totalPower.textContent = `${totalPower}`;
    dom.mobileDeckLabel.textContent = `Deck ${mainCount}/16`;
  }

  dom.mainSectionCount.textContent = `(${mainCount})`;
  dom.summonSectionCount.textContent = `(${summonCount})`;

  const pct = isCol
    ? Math.min(100, Math.round((uniqueOwned / Math.max(1, state.cards.length)) * 100))
    : Math.min(100, Math.round((mainCount / 16) * 100));
  dom.mainProgressBar.style.width = `${pct}%`;
  dom.mainProgressBar.classList.toggle('is-complete', isCol ? uniqueOwned === state.cards.length : mainCount === 16);
  dom.mainProgressBar.classList.toggle('is-over', !isCol && mainCount > 16);

  const maxCurve = Math.max(4, curve.r1, curve.r2, curve.r3, curve.rep, curve.sum);
  const setBar = (barId, valId, val) => {
    document.getElementById(barId).style.height = `${Math.round((val / maxCurve) * 100)}%`;
    document.getElementById(valId).textContent = String(val);
  };
  setBar('curve-r1', 'curve-v-r1', curve.r1);
  setBar('curve-r2', 'curve-v-r2', curve.r2);
  setBar('curve-r3', 'curve-v-r3', curve.r3);
  setBar('curve-rep', 'curve-v-rep', curve.rep);
  setBar('curve-sum', 'curve-v-sum', curve.sum);

  const messages = [];
  let allValid = true;

  if (isCol) {
    messages.push({ type: 'ok', text: `${uniqueOwned} / ${state.cards.length} (${totalCopies})` });
    dom.deckStatusBadge.textContent = t('colStatusOk');
    dom.deckStatusBadge.className = 'status-badge is-valid';
  } else {
    if (mainCount < 16) {
      allValid = false;
      messages.push({ type: 'warn', text: t('valMissing', 16 - mainCount) });
    } else if (mainCount > 16) {
      allValid = false;
      messages.push({ type: 'error', text: t('valOver', mainCount) });
    } else {
      messages.push({ type: 'ok', text: t('valComplete') });
    }

    if (mainCount > 0 && curve.r1 === 0) {
      messages.push({ type: 'warn', text: t('valNoR1') });
    }

    if (isBo3) {
      const fps = state.decks.bo3.map((d) => mainDeckFingerprint(d));
      const nonEmptyFps = fps.filter((fp) => fp.length > 0);
      const hasDuplicates = new Set(nonEmptyFps).size !== nonEmptyFps.length;
      if (hasDuplicates) {
        allValid = false;
        messages.push({ type: 'error', text: t('valBo3Dup') });
      }
      const incompleteCount = state.decks.bo3.filter((d) => getDeckCounts(d).mainCount !== 16).length;
      if (incompleteCount > 0) {
        allValid = false;
        messages.push({ type: 'warn', text: t('valBo3Inc', incompleteCount) });
      } else if (!hasDuplicates) {
        messages.push({ type: 'ok', text: t('valBo3Ok') });
      }
    }

    dom.deckStatusBadge.textContent = allValid ? t('statusValid') : t('statusInvalid');
    dom.deckStatusBadge.className = `status-badge ${allValid ? 'is-valid' : 'is-invalid'}`;
  }

  dom.validationList.replaceChildren(
    ...messages.map((m) => {
      const li = document.createElement('li');
      li.className = m.type === 'ok' ? 'is-ok' : m.type === 'error' ? 'is-error' : '';
      li.textContent = m.text;
      return li;
    })
  );

  const mainItems = [];
  const summonItems = [];
  const entries = Object.entries(activeDeck)
    .map(([id, qty]) => ({ card: state.cardsById.get(String(id)), qty }))
    .filter((e) => e.card && e.qty > 0)
    .sort((a, b) => rdNum(a.card.id) - rdNum(b.card.id));

  for (const { card, qty } of entries) {
    const li = document.createElement('li');
    li.className = 'deck-row';

    const nameSpan = document.createElement('span');
    nameSpan.className = 'deck-row-name';
    nameSpan.textContent = `${card.name} (⚡${card.power})`;
    nameSpan.title = `${card.rd_code} — ${card.name} — ${card.skill}`;

    const controls = document.createElement('div');
    controls.className = 'deck-row-controls';

    const btnMinus = document.createElement('button');
    btnMinus.type = 'button';
    btnMinus.className = 'mini-btn';
    btnMinus.textContent = '−';
    btnMinus.addEventListener('click', () => removeCard(card.id));

    const qtySpan = document.createElement('span');
    qtySpan.textContent = `${qty}×`;

    const btnPlus = document.createElement('button');
    btnPlus.type = 'button';
    btnPlus.className = 'mini-btn';
    btnPlus.textContent = '+';
    btnPlus.disabled = !canAddCard(card).ok;
    btnPlus.addEventListener('click', () => addCard(card.id));

    controls.append(btnMinus, qtySpan, btnPlus);
    li.append(nameSpan, controls);

    if (isSummon(card)) summonItems.push(li);
    else mainItems.push(li);
  }

  dom.mainDeckList.replaceChildren(...mainItems);
  dom.summonDeckList.replaceChildren(...summonItems);
}

function formatDiscordText() {
  const formatDeckBlock = (title, deckMap) => {
    const { mainCount, summonCount, totalPower } = getDeckCounts(deckMap);
    const entries = Object.entries(deckMap)
      .map(([id, qty]) => ({ card: state.cardsById.get(String(id)), qty }))
      .filter((e) => e.card && e.qty > 0)
      .sort((a, b) => rdNum(a.card.id) - rdNum(b.card.id));
    const mains = entries.filter((e) => !isSummon(e.card)).map((e) => `- ${e.qty}× [${e.card.rd_code}] ${e.card.name} (⚡${e.card.power}, ${isLegend(e.card) ? t('legendLabel') : t('commonLabel')})`);
    const summons = entries.filter((e) => isSummon(e.card)).map((e) => `- ${e.qty}× [${e.card.rd_code}] ${e.card.name} (⚡${e.card.power})`);
    return `**${title}** (Main ${mainCount}/16 | Summon ${summonCount} | Power ${totalPower})\n${mains.join('\n') || '_Empty_'}${summons.length ? `\n*Summon:*\n${summons.join('\n')}` : ''}`;
  };

  if (state.format === 'standard') {
    return `**STCG: Ragnarok — Standard**\n${formatDeckBlock(state.deckNames.standard, state.decks.standard)}`;
  }
  return `**STCG: Ragnarok — BO3 Competition**\n\n` + state.decks.bo3
    .map((d, i) => formatDeckBlock(state.deckNames.bo3[i] || `Deck ${i + 1}`, d))
    .join('\n\n');
}

function openCardModal(cardId) {
  const card = state.cardsById.get(String(cardId));
  if (!card) return;
  state.modalCardId = card.id;
  syncCardModal();
  dom.cardDialog.showModal();
}

function syncCardModal() {
  if (state.modalCardId == null) return;
  const card = state.cardsById.get(String(state.modalCardId));
  if (!card) return;

  const legend = isLegend(card);
  const deck = getActiveDeckMap();
  const inDeck = deck[card.id] || 0;
  const check = canAddCard(card);

  dom.modalImg.src = card.img;
  dom.modalImg.alt = card.name;
  dom.modalTitle.textContent = `${card.rd_code || card.id} — ${card.name}`;
  dom.modalBadges.innerHTML = `
    <span class="badge">${formatTypeLabel(card.type)}</span>
    <span class="badge">⚡${card.power}</span>
    <span class="badge ${legend ? 'badge-legend' : 'badge-common'}">${legend ? t('legendLabel') : t('commonLabel')}</span>
    <span class="badge">${isSummon(card) ? 'Summon Deck' : 'Main Deck'}</span>
  `;
  dom.modalSkill.textContent = card.skill;
  dom.modalZone.textContent = formatZoneCoords(card.zone);
  const linkedNames = (card.linked_summons || [])
    .map((id) => state.cardsById.get(String(id))?.name)
    .filter(Boolean)
    .join(', ');
  dom.modalRuleNote.textContent = t(
    'modalRuleNote',
    inDeck,
    deckCopyLimit(card),
    linkedNames,
    state.format === 'bo3' ? getBo3TotalCount(card.id) : null,
    bo3GlobalLimit(card)
  );

  dom.modalBtnRemove.disabled = inDeck === 0;
  dom.modalBtnAdd.disabled = !check.ok;

  dom.modalBtnPrev.setAttribute('aria-label', t('prevAria'));
  dom.modalBtnNext.setAttribute('aria-label', t('nextAria'));
  const visible = getFilteredSortedCards();
  const idx = visible.findIndex((c) => c.id === card.id);
  dom.modalNavPos.textContent = idx >= 0 ? `${idx + 1} / ${visible.length}` : '—';
  const canNav = visible.length > 1;
  dom.modalBtnPrev.disabled = !canNav;
  dom.modalBtnNext.disabled = !canNav;
}

function navigateModal(delta) {
  const visible = getFilteredSortedCards();
  if (!visible.length) return;
  const curIdx = visible.findIndex((c) => c.id === state.modalCardId);
  const nextIdx = curIdx < 0 ? 0 : (curIdx + delta + visible.length) % visible.length;
  state.modalCardId = visible[nextIdx].id;
  syncCardModal();
}

function renderAll() {
  applyLanguage();
  renderCatalog();
  renderDeckPanel();
  if (dom.cardDialog.open) syncCardModal();
}

function bindEvents() {
  dom.langButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      state.lang = btn.dataset.lang;
      localStorage.setItem(LANG_KEY, state.lang);
      renderAll();
    });
  });

  dom.searchInput.addEventListener('input', (e) => {
    state.filters.search = e.target.value;
    renderCatalog();
  });
  dom.filterType.addEventListener('change', (e) => {
    state.filters.type = e.target.value;
    if (e.target.value === 'summon' && state.filters.hideSummon) {
      state.filters.hideSummon = false;
      dom.toggleHideSummon.checked = false;
    }
    renderCatalog();
  });
  dom.toggleHideSummon.addEventListener('change', (e) => {
    state.filters.hideSummon = e.target.checked;
    if (e.target.checked && state.filters.type === 'summon') {
      state.filters.type = 'all';
      dom.filterType.value = 'all';
    }
    renderCatalog();
  });
  dom.filterRarity.addEventListener('change', (e) => {
    state.filters.rarity = e.target.value;
    renderCatalog();
  });
  dom.filterPower.addEventListener('change', (e) => {
    state.filters.power = e.target.value;
    renderCatalog();
  });
  dom.filterKeyword.addEventListener('change', (e) => {
    state.filters.keyword = e.target.value;
    renderCatalog();
  });
  dom.filterCollection.addEventListener('change', (e) => {
    state.filters.collection = e.target.value;
    renderCatalog();
  });
  dom.sortBy.addEventListener('change', (e) => {
    state.filters.sort = e.target.value;
    renderCatalog();
  });
  dom.btnResetFilters.addEventListener('click', () => {
    state.filters = { search: '', type: 'all', rarity: 'all', power: 'all', keyword: 'all', collection: 'all', hideSummon: true, sort: 'id-asc' };
    dom.searchInput.value = '';
    dom.filterType.value = 'all';
    dom.filterRarity.value = 'all';
    dom.filterPower.value = 'all';
    dom.filterKeyword.value = 'all';
    dom.filterCollection.value = 'all';
    dom.toggleHideSummon.checked = true;
    dom.sortBy.value = 'id-asc';
    renderCatalog();
  });

  dom.fmtButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      state.format = btn.dataset.format;
      if (state.format === 'collection') state.deckView = false;
      renderAll();
    });
  });

  dom.btnDeckView.addEventListener('click', () => {
    state.deckView = !state.deckView;
    document.body.classList.remove('is-mobile-deck-open');
    dom.btnMobileDeck.setAttribute('aria-expanded', 'false');
    renderAll();
  });

  dom.bo3TabButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      state.activeBo3Index = Number(btn.dataset.deckIdx);
      renderAll();
    });
  });

  dom.deckNameInput.addEventListener('input', (e) => {
    const val = e.target.value;
    if (state.format === 'collection') state.deckNames.collection = val;
    else if (state.format === 'standard') state.deckNames.standard = val;
    else state.deckNames.bo3[state.activeBo3Index] = val;
    saveState();
  });

  dom.btnClearDeck.addEventListener('click', () => {
    const active = getActiveDeckMap();
    if (Object.keys(active).length === 0) return;
    const isCol = state.format === 'collection';
    dom.confirmClearTitle.textContent = isCol ? t('confirmClearTitleCol') : t('confirmClearTitle');
    dom.confirmClearDesc.textContent = isCol ? t('confirmClearDescCol') : t('confirmClearDesc');
    dom.confirmClearDialog.returnValue = '';
    dom.confirmClearDialog.showModal();
  });

  dom.confirmClearDialog.addEventListener('close', () => {
    const choice = dom.confirmClearDialog.returnValue;
    dom.confirmClearDialog.returnValue = '';
    if (choice !== 'confirm') return;
    if (state.format === 'collection') state.decks.collection = {};
    else if (state.format === 'standard') state.decks.standard = {};
    else state.decks.bo3[state.activeBo3Index] = {};
    saveState();
    renderAll();
  });

  dom.btnShare.addEventListener('click', async () => {
    const payload = {
      format: state.format,
      decks: state.decks,
      deckNames: state.deckNames,
    };
    const encoded = btoa(unescape(encodeURIComponent(JSON.stringify(payload))));
    const url = `${location.origin}${location.pathname}#deck=${encoded}`;
    history.replaceState(null, '', `#deck=${encoded}`);
    await navigator.clipboard.writeText(url);
    dom.btnShare.textContent = t('linkCopied');
    setTimeout(() => { dom.btnShare.textContent = t('btnShare'); }, 1800);
  });

  dom.modalBtnAdd.addEventListener('click', () => {
    if (state.modalCardId != null) addCard(state.modalCardId);
  });
  dom.modalBtnRemove.addEventListener('click', () => {
    if (state.modalCardId != null) removeCard(state.modalCardId);
  });
  dom.modalBtnPrev.addEventListener('click', () => navigateModal(-1));
  dom.modalBtnNext.addEventListener('click', () => navigateModal(1));

  document.addEventListener('keydown', (e) => {
    if (!dom.cardDialog.open) return;
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      navigateModal(-1);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      navigateModal(1);
    }
  });

  let touchStartX = null;
  dom.cardDialog.addEventListener('touchstart', (e) => {
    touchStartX = e.changedTouches[0]?.clientX ?? null;
  }, { passive: true });
  dom.cardDialog.addEventListener('touchend', (e) => {
    if (touchStartX == null) return;
    const dx = (e.changedTouches[0]?.clientX ?? touchStartX) - touchStartX;
    touchStartX = null;
    if (Math.abs(dx) > 45) {
      navigateModal(dx > 0 ? -1 : 1);
    }
  }, { passive: true });

  dom.toggleCompactCards.addEventListener('change', (e) => {
    state.compactCards = e.target.checked;
    localStorage.setItem(COMPACT_CARDS_KEY, String(state.compactCards));
    renderCatalog();
  });
  dom.btnToggleDeck.addEventListener('click', () => {
    state.deckCollapsed = !state.deckCollapsed;
    localStorage.setItem(DECK_COLLAPSED_KEY, String(state.deckCollapsed));
    renderDeckPanel();
  });

  // Scroll compression for controls (header is always 1 fixed line)
  let scrollTicking = false;
  window.addEventListener('scroll', () => {
    if (scrollTicking) return;
    scrollTicking = true;
    requestAnimationFrame(() => {
      const y = window.scrollY;
      const body = document.body;
      if (y > 260) body.classList.add('is-controls-compact');
      else if (y < 40) {
        body.classList.remove('is-controls-compact');
        dom.filtersDrawer.classList.remove('is-open');
        dom.btnToggleFilters.setAttribute('aria-expanded', 'false');
      }

      scrollTicking = false;
    });
  }, { passive: true });

  dom.btnToggleFilters.addEventListener('click', () => {
    const open = dom.filtersDrawer.classList.toggle('is-open');
    dom.btnToggleFilters.setAttribute('aria-expanded', String(open));
  });

  const setMobileOverlay = (which) => {
    const menuOpen = which === 'menu' && !document.body.classList.contains('is-mobile-menu-open');
    const deckOpen = which === 'deck' && !document.body.classList.contains('is-mobile-deck-open');
    document.body.classList.toggle('is-mobile-menu-open', menuOpen);
    document.body.classList.toggle('is-mobile-deck-open', deckOpen);
    dom.btnMobileMenu.setAttribute('aria-expanded', String(menuOpen));
    dom.btnMobileDeck.setAttribute('aria-expanded', String(deckOpen));
  };

  dom.btnMobileMenu.addEventListener('click', () => setMobileOverlay('menu'));
  dom.btnMobileDeck.addEventListener('click', () => setMobileOverlay('deck'));
  dom.btnMobileCloseMenu.addEventListener('click', () => setMobileOverlay(null));
  dom.btnMobileCloseDeck.addEventListener('click', () => setMobileOverlay(null));

  const setMobileSnap = (snap) => {
    state.mobileSnap = snap;
    localStorage.setItem(MOBILE_SNAP_KEY, String(state.mobileSnap));
    document.body.classList.toggle('is-mobile-snap', state.mobileSnap);
    dom.toggleMobileSnap.checked = state.mobileSnap;
    dom.btnMobileGrid.classList.toggle('is-active-view', !state.mobileSnap);
    dom.btnMobileGrid.setAttribute('aria-pressed', String(!state.mobileSnap));
  };

  dom.toggleMobileSnap.addEventListener('change', (e) => setMobileSnap(e.target.checked));
  dom.btnMobileGrid.addEventListener('click', () => setMobileSnap(!state.mobileSnap));

  dom.btnIo.addEventListener('click', () => {
    dom.ioTextarea.value = JSON.stringify({ decks: state.decks, deckNames: state.deckNames }, null, 2);
    dom.ioFeedback.textContent = '';
    if (!('commandForElement' in HTMLButtonElement.prototype)) {
      dom.ioDialog.showModal();
    }
  });

  dom.btnCopyDiscord.addEventListener('click', async () => {
    await navigator.clipboard.writeText(formatDiscordText());
    dom.ioFeedback.textContent = t('fbDiscord');
  });

  dom.btnCopyJson.addEventListener('click', async () => {
    await navigator.clipboard.writeText(dom.ioTextarea.value);
    dom.ioFeedback.textContent = t('fbJson');
  });

  dom.btnImportJson.addEventListener('click', () => {
    try {
      const parsed = JSON.parse(dom.ioTextarea.value);
      const decksObj = parsed.decks || parsed;
      if (decksObj.standard && Array.isArray(decksObj.bo3) && decksObj.bo3.length === 3) {
        state.decks = decksObj;
        if (parsed.deckNames) state.deckNames = { ...state.deckNames, ...parsed.deckNames };
        saveState();
        renderAll();
        dom.ioFeedback.textContent = t('fbImportOk');
      } else {
        dom.ioFeedback.textContent = t('fbImportBadSchema');
      }
    } catch {
      dom.ioFeedback.textContent = t('fbImportSyntax');
    }
  });

  if (!('closedBy' in HTMLDialogElement.prototype)) {
    const outside = (e, dialog) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    for (const dialog of document.querySelectorAll('dialog[closedby="any"]')) {
      let pressedOutside = false;
      dialog.addEventListener('pointerdown', (e) => { pressedOutside = outside(e, dialog); });
      dialog.addEventListener('pointerup', (e) => {
        if (pressedOutside && outside(e, dialog)) dialog.close();
      });
    }
  }
}

async function init() {
  loadState();
  bindEvents();
  applyLanguage();
  try {
    const res = await fetch(CARDS_URL);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    state.cards = await res.json();
    state.cardsById = new Map(state.cards.map((c) => [String(c.id), c]));
    renderAll();
  } catch (err) {
    dom.resultsCount.textContent = 'Error loading cards.json';
    dom.grid.innerHTML = `<p>Unable to load <code>${CARDS_URL}</code> (${err.message}).</p>`;
  }
}

init();
