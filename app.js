import { renderZoneMatrix } from './modules/zone-matrix.js?v=0.4.0';
import { renderRulesModal, syncGlossaryFilter } from './modules/rules-modal.js?v=0.4.0';
import { loadStarters, getStarterName, getStarterMergedCards } from './modules/starters.js?v=0.4.0';
import { createOnboardingController } from './modules/onboarding.js?v=0.4.0';
import { renderBo3Triptych } from './modules/bo3-triptych.js?v=0.4.0';
import {
  DIY_MAX_SLOTS,
  formatDiyStockBadge,
  getCombinedStock,
  computeDeckFeasibility,
  computeOfficialTradeSurplus,
} from './modules/diy-helpers.js?v=0.4.0';
import {
  sanitizeDiyPlan,
  collectSourceCardDemands,
  generateDiyPlanEntries,
  addManualDiySlot,
  toggleDiySlotStatus,
  releaseDiySlot,
  updateDiySlotNote,
  clearDiyPlan,
  renderDiyPlanModal,
} from './modules/diy-plan.js?v=0.4.0';
import { triggerPrintSheet } from './modules/diy-print.js?v=0.4.0';
import {
  createCurrentViewShareSelection,
  normalizeShareSelection,
  encodeShareBundleAsync,
  parseShareUrlHashAsync,
  buildSharedInstanceCollections,
  buildShareDiscordText,
  renderShareModal,
} from './modules/share-modal.js?v=0.4.0';
import {
  createCurrentViewExportSelection,
  normalizeExportSelection,
  isFullProfileExportSelection,
  buildSelectedExportPayload,
  parseImportCandidate,
  createDefaultImportSelection,
  normalizeImportSelection,
  renderIoModal,
} from './modules/io-modal.js?v=0.4.0';

const CARDS_URL = './data/cards.json?v=0.4.0';
const STARTERS_URL = './data/starters.json?v=0.4.0';
const STORAGE_KEY = 'stcg_ragnarok_data_v2';
const LEGACY_STORAGE_KEY = 'stcg_ragnarok_decks_v4';
const LANG_KEY = 'stcg_ragnarok_lang';
const DECK_COLLAPSED_KEY = 'stcg_ragnarok_deck_collapsed';
const COMPACT_CARDS_KEY = 'stcg_ragnarok_compact_cards';
const MOBILE_SNAP_KEY = 'stcg_ragnarok_mobile_snap';
const SHOW_STARTERS_KEY = 'stcg_ragnarok_show_starters';
const SHOW_DIY_KEY = 'stcg_ragnarok_show_diy';
const ONBOARDING_DONE_KEY = 'stcg_ragnarok_onboarding_done';
const LAST_EXPORT_KEY = 'stcg_ragnarok_last_export_at';
const MAX_IMPORT_BYTES = 512 * 1024;
const CARD_ID_RE = /^\d{3}(?:\.\d)?$/;
const STARTER_ID_RE = /^starter_[a-z0-9_]+$/;
const UNSAFE_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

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
    skipToCatalog: 'Skip to catalog',
    skipToDeck: 'Skip to deck',
    skipLinksAria: 'Quick navigation',
    catalogPanelAria: 'Card catalog',
    deckPanelAria: 'Deck builder',
    spaceGroupAria: 'Workspace mode',
    langGroupAria: 'Language',
    fmtGroupAria: 'Deck format',
    curveBoxAria: 'Rank and type distribution',
    cardNavAria: 'Card navigation',
    ioTextareaAria: 'Import or export data',
    mobileGridAria: 'Toggle grid or swipe card view',
    mobileMenuAria: 'Menu & Filters',
    closeAria: 'Close',
    spaceDecks: 'Decks',
    spaceCollection: 'Collection',
    btnMenu: 'Menu',
    fmtStandard: 'Standard',
    fmtBo3: 'BO3',
    fmtCollection: 'Collection',
    colAutoMissing: 'Missing Cards (Auto)',
    colAutoSurplus: 'Surplus to Trade (Auto)',
    newCollectionOption: '+ New collection...',
    newCollectionBase: 'Custom List',
    newBo3Option: '+ New BO3...',
    newBo3Base: 'BO3 Series',
    colSumCommons: 'Commons',
    colSumLegends: 'Legends',
    colSumSummons: 'Summons',
    colSumSurplus: 'Trade Surplus',
    btnColDiscord: 'Copy List (Discord)',
    descAutoMissing: '',
    descAutoSurplus: '',
    btnFilters: 'Filters & Sort',
    lblCollectionFilter: 'Collection',
    colAll: 'All',
    colOwned: 'Owned (≥ 1)',
    colMissing: 'Missing (0)',
    colStdReady: 'Standard Ready (≥2 C / ≥1 L)',
    colBo3Ready: 'BO3 Ready (≥4 C / ≥2 L)',
    colBothReady: 'BO3 + Standard Ready (≥6 C / ≥3 L)',
    colSurplusBo3: 'Surplus (> BO3: >4 C / >2 L)',
    colSurplus6: 'Surplus (> BO3+Std: >6 C / >3 L)',
    toggleOnlyOwned: 'Owned',
    toggleLimitCollection: 'Cap to stock',
    btnLoadDeck: 'Load',
    newDeckOption: '+ New deck...',
    newDeckBase: 'New Deck',
    copySuffix: '(Copy)',
    feasibilityOk: 'Collection: 100% buildable',
    feasibilityMissing: (n, list) => `Missing ${n} card(s) in collection: ${list}`,
    limitCollectionMsg: (owned) => `Collection limit reached (${owned} owned)`,
    stockLabel: (owned) => `Stock: ${owned}`,
    autoLinkedBadge: 'auto',
    ioScopeLabel: 'Scope',
    ioScopeFull: 'Full Profile (Collection + Decks)',
    ioScopeActive: 'Active Deck only',
    ioScopeDecks: 'All Decks (Library + BO3)',
    ioScopeCollection: 'Collection only',
    ioFormatLabel: 'Format',
    ioFmtDiscord: 'Discord / Text',
    ioImportModeLabel: 'Collection Import',
    ioModeReplace: 'Replace',
    ioModeMerge: 'Add / Merge',
    ioNote: 'Download as a .json file to transfer between browsers, or copy/paste JSON or Discord text.',
    btnCopy: 'Copy',
    btnDownloadJson: 'Download .json',
    btnUploadJson: 'Import .json file',
    btnImportJson: 'Import Text',
    fbCopied: 'Copied to clipboard.',
    fbImportedFile: 'File imported successfully.',
    btnDeckView: 'Deck View',
    btnCatalogView: 'Catalog',
    deckViewEmpty: 'Your active deck is empty. Switch back to Catalog to add cards.',
    descCollection: '',
    lblUnique: 'Unique',
    lblTotalCards: 'Total',
    lblSurplus: 'Surplus',
    colStatusOk: 'Tracked',
    surplusTag: (n) => `Surplus +${n}`,
    confirmClearTitle: 'Clear this deck?',
    confirmClearTitleCol: 'Clear your entire collection?',
    confirmClearDesc: 'This action will remove all cards from the active deck. Unsaved changes cannot be recovered.',
    confirmClearDescCol: 'This action will reset all official and DIY card quantities in this collection to 0.',
    confirmDelDeckTitle: (name) => `Delete "${name}"?`,
    confirmDelDeckDesc: (bo3List) =>
      bo3List.length
        ? `This deck is currently included in BO3: ${bo3List.join(', ')}. Deleting it will permanently remove it from your library.`
        : 'This deck will be permanently removed from your library.',
    confirmDelBo3Title: (name) => `Delete BO3 "${name}"?`,
    confirmDelBo3Desc: 'This BO3 series will be permanently deleted.',
    confirmDelColTitle: (name) => `Delete "${name}"?`,
    confirmDelColDesc: 'This custom collection will be permanently deleted.',
    newDeckAria: 'New deck',
    dupDeckAria: 'Duplicate deck',
    delDeckAria: 'Delete deck',
    newBo3Aria: 'New BO3 series',
    dupBo3Aria: 'Duplicate BO3 series',
    delBo3Aria: 'Delete BO3 series',
    newColAria: 'New custom list',
    dupColAria: 'Duplicate list',
    delColAria: 'Delete custom list',
    renameItemAria: (name) => `Rename ${name}`,
    selectDeckAria: 'Select active list',
    btnCancel: 'Cancel',
    btnConfirmClear: 'Yes, clear all',
    btnRules: 'Rules & Keywords',
    btnShare: 'Share',
    linkCopied: 'Link copied!',
    btnIo: 'Import / Export',
    searchLabel: 'Search a card or skill',
    searchPlaceholder: 'Search card, RD, skill...',
    lblType: 'Rank / Type',
    optAll: 'All',
    optAllFem: 'All',
    optR1: 'Rank 1',
    optR2: 'Rank 2',
    optR3: 'Rank 3',
    optRep: 'Replace',
    optSum: 'Summon (all)',
    lblRarity: 'Rarity',
    optCommon: 'Common',
    optLegend: 'Legend',
    lblPower: 'Power',
    opt5plus: '5+',
    lblKeyword: 'Keyword',
    optScaling: 'Scaling',
    optSummonAdd: 'Add / Spawn / Draw',
    optWhile: 'While in play',
    optNoAbility: 'No Abilities',
    lblSort: 'Sort by',
    sortRd: 'Sort: RD (asc)',
    sortNameAsc: 'Name (A → Z)',
    sortNameDesc: 'Name (Z → A)',
    sortPowDesc: 'Power (high → low)',
    sortPowAsc: 'Power (low → high)',
    sortRarDesc: 'Rarity (Legend → Common)',
    sortType: 'Rank / Type',
    btnReset: 'Reset',
    toggleHideSummon: 'Hide Summons',
    toggleCompactCards: 'Compact cards',
    toggleMobileSnap: 'Swipe mode',
    btnApplyClose: 'Close',
    btnCloseDeck: 'Close',
    collapseDeckBtn: 'Collapse',
    expandDeckBtn: 'Expand',
    collapseDeckAria: 'Collapse deck panel',
    expandDeckAria: 'Expand deck panel',
    rulesHint: 'Common: max 2/deck (4 in BO3) • Legend: max 1/deck (2 in BO3)',
    resultsCount: (shown, total) => `${shown} / ${total}`,
    deckNameLabel: 'Deck name',
    deckNamePlaceholder: 'Deck name...',
    defaultDeckName: 'My Ragnarok Deck',
    btnClear: 'Clear',
    lblTotalPower: 'Total Power',
    lblRatio: 'Ratio',
    statusValid: 'Valid',
    statusInvalid: 'Incomplete',
    descStandard: '',
    descBo3: '',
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
    modalZoneTitle: 'Effect Zone',
    modalBtnRemove: 'Remove',
    modalBtnAdd: 'Add to deck',
    prevAria: 'Previous card',
    nextAria: 'Next card',
    modalRuleNote: (inDeck, max, linked, bo3Total, bo3Max) =>
      `In active deck: ${inDeck} / ${max} copy(ies).` +
      (linked ? ` Linked Summon (auto-add): ${linked}.` : '') +
      (bo3Total != null ? ` BO3 total: ${bo3Total} / ${bo3Max}.` : ''),
    ioTitle: 'Import / Export',
    loadingCatalog: 'Loading cards\u2026',
    ioSecDiyData: 'DIY Data',
    ioDiyAll: 'All DIY data',
    ioTabExport: 'Export',
    ioTabImport: 'Import',
    ioExportSubtitle: 'Select exactly which collections, DIY data, decks, or BO3 series to export as JSON.',
    ioImportSubtitle: 'Load a .json file or paste JSON text, then choose which items to import.',
    ioSecCollectionDiy: 'Collection & DIY',
    ioColDiyAll: 'All collection & DIY data',
    ioOptOfficial: 'Official collection stock',
    ioOptDiyStock: 'DIY programmed stock',
    ioOptDiyPlan: 'DIY allocation plan (#001\u2013#120)',
    ioPreviewJsonSummary: 'Inspect generated JSON',
    ioBtnCopyJson: 'Copy JSON',
    ioBtnPreviewJson: 'Analyze JSON',
    ioPastePlaceholder: 'Paste a RDB .json export here...',
    ioStdAllDetected: 'All Standard decks in file',
    ioBo3AllDetected: 'All BO3 series in file',
    ioBtnImportSelected: 'Import selection',
    fbImportEmptySelection: 'Select at least one item to import.',
    fbImportedSelection: (n) => `Imported ${n} item(s) successfully.`,
    btnCopyDiscord: 'Copy for Discord',
    btnCopyJson: 'Copy JSON',
    fbDiscord: 'Discord summary copied to clipboard.',
    fbJson: 'JSON copied to clipboard.',
    fbImportOk: 'Decks imported successfully.',
    fbImportBadSchema: 'Invalid JSON format (valid deck, library or collection required).',
    fbImportSyntax: 'Invalid JSON: syntax error.',
    fbImportTooLarge: 'Import rejected: payload exceeds 512 KB.',
    btnQuickBackup: 'Backup .json',
    backupNever: 'Local save • Backup: Never',
    backupToday: 'Local save • Backup: Today',
    backupDaysAgo: (d) => `Local save • Backup: ${d}d ago`,
    backupStorageWarn: 'Local storage unavailable — export .json',
    shareImportTitle: 'Shared deck detected',
    shareImportDescStd: (name) => `Previewing shared Standard deck "${name}". Your local collection and decks remain intact.`,
    shareImportDescBo3: (name) => `Previewing shared BO3 series "${name}". Your local collection and decks remain intact.`,
    btnDismissShare: 'Dismiss',
    btnAcceptShare: 'Add to my decks',
    footerCreditPrefix: 'STCG: Ragnarok (Unofficial)',
    footerDiscord: 'Official STCG Discord',
    // Lot 1: Zone Matrix
    zoneOriginLabel: 'Origin',
    zoneCaptureLabel: 'Capture',
    zoneBuffLabel: 'Buff',
    zoneDebuffLabel: 'Debuff',
    zoneCrystalLabel: 'Blessing',
    zoneSrOrigin: 'Origin (0, 0)',
    zoneSrSummary: (count, details) => `Effect zone (${count}): ${details}`,
    zoneSrCell: (dx, dy, roles) => `(${dx}, ${dy}): ${roles}`,
    // Lot 2: Rules & Keywords Modal
    rulesTitle: 'Rules & Keywords',
    rulesTabBoard: 'Board & Turn',
    rulesTabAnatomy: 'Card Anatomy',
    rulesTabDeckbuilding: 'Deckbuilding & BO3',
    rulesTabGlossary: 'Keyword Glossary',
    rulesBoardIntro: 'STCG: Ragnarok is a 2-player tactical area-control card game played on a 3x5 Smart Board (3 battlefronts of 5 slots each).',
    rulesBoardAlly: 'Ally Initial (R1)',
    rulesBoardContested: 'Contested Center (3x3)',
    rulesBoardOpponent: 'Opponent Initial (R1)',
    rulesBoardSetupTitle: 'Initial Setup',
    rulesBoardTurnTitle: 'Turn Sequence & Slots',
    rulesBoardScoreTitle: 'End of Game & Scoring',
    rulesBoardSetupItems: [
      'Main Deck: exactly 16 cards placed face down (excluding Summon cards).',
      'Summon Deck & Graveyard: both are kept face up beside the board; Summon cards have no hand limit.',
      'Opening Hand & Mulligan: determine turn order by coin toss, draw 6 cards, then replace any unwanted cards and shuffle them back.',
      'Turn 1 Restriction: only Rank 1 cards can be played on the first turn (initial slots are Rank 1).',
    ],
    rulesBoardTurnItems: [
      'Draw Phase: starting from Turn 2, draw 1 card from your Main Deck each turn (even if you PASS).',
      'Play or PASS: play 1 card onto an owned slot where Card Rank <= Slot Rank (or play a Replace card onto an ally), or press PASS.',
      'Summons: draw eligible Summon cards from your Summon Deck whenever their conditions are met.',
      'Slot Control: capture neutral or opponent slots overlapped by gray capture tiles in your card’s 5x5 zone.',
    ],
    rulesBoardScoreItems: [
      'Game End: the match ends immediately when both players PASS consecutively.',
      'Independent Fronts: each of the 3 horizontal battlefronts is scored separately.',
      'Lane Winner Takes Points: only the higher-scoring player on each front adds that front’s points to their grand total.',
      'Victory: after all 3 fronts are totaled, the player with the highest grand total wins.',
    ],
    rulesAnatomyTitle: 'Card Anatomy',
    rulesAnatomyItems: [
      'Rank (top-left): 1 to 3 spheres (Rank 1-3), circular arrows for Replace, or a gold star/pentagram for Summon.',
      'Base Power & Rarity (top-right): initial power value; Silver font = Common (max 2/deck), Gold font = Legend (max 1/deck).',
      'Current Score (bottom-left): live board power after buffs/debuffs; if reduced to 0 (--), the unit is destroyed and removed.',
    ],
    rulesMatrixGuideTitle: '5x5 Effect Zone Guide',
    rulesSpecialTypesTitle: 'Special Card Types & Mechanics',
    rulesSpecialTypesItems: [
      'Replace: plays over an existing allied unit regardless of slot rank, triggering its destruction effects and/or transferring its score.',
      'Summon: kept in the separate Summon Deck (not counted toward the 16 Main Deck cards) and added to hand when triggered.',
      'Crystal: 5 elemental crystals (Water, Fire, Lightning, Dark, Ice) that bless nearby Awakened humans.',
      'Dragonknight: 10 Awakened humans can transform into their Dragonform once blessed by a Dragon Crystal.',
      'Item & Spell: base power 0 cards that apply buffs or attacks and are discarded after resolution.',
    ],
    rulesDeckStdTitle: 'Standard Deckbuilding',
    rulesDeckStdItems: [
      'Main Deck: exactly 16 cards (Summon cards are excluded and placed in the separate Summon Deck).',
      'Summon Deck: unlimited size and no hand-size limit; linked Summons are added automatically in the builder.',
      'Copy Limits: Common max 2 copies per character; Legend max 1 copy per character.',
      'Turn 1 Check: include enough Rank 1 cards so you always have a legal play on Turn 1.',
    ],
    rulesDeckBo3Title: 'Competitive BO3 & Collection',
    rulesDeckBo3Items: [
      '3 Distinct Decks: prepare 3 pre-constructed 16-card Main Decks (duplicate Main Decks are forbidden).',
      'Global BO3 Limits: across all 3 decks combined, Common max 4 copies and Legend max 2 copies.',
      'Starter Decks & Stock Cap: load official 16+4 Starter Decks anytime and toggle "Cap to stock" to build strictly from your Collection.',
    ],
    rulesGlossarySearchPlaceholder: 'Filter glossary keywords...',
    rulesGlossaryActiveFilter: (label) => `Catalog filter: ${label}`,
    rulesGlossaryClearFilter: 'Clear filter',
    rulesGlossaryCount: (shown, total) => `${shown} / ${total}`,
    rulesGlossaryEmpty: 'No matching glossary entries found.',
    rulesGlossaryFilterCatalog: 'Filter catalog',
    glossaryEntries: [
      { id: 'buff', keywordKey: 'buff', icon: 'arrow_upward', title: 'Buff (+X) / Boost', desc: 'Increases the power of targeted allied or affected units.' },
      { id: 'debuff', keywordKey: 'debuff', icon: 'arrow_downward', title: 'Debuff (-X) / Damage', desc: 'Reduces the power of targeted cards. Any unit reduced to 0 power is destroyed.' },
      { id: 'shield', keywordKey: 'shield', icon: 'shield', title: 'Shield (X)', desc: 'Grants a protective shield that absorbs up to X points of damage or debuff.' },
      { id: 'eliminate', keywordKey: 'eliminate', icon: 'dangerous', title: 'Eliminate', desc: 'Immediately destroys enemy or target units in the affected slots regardless of power.' },
      { id: 'destroy', keywordKey: 'destroy', icon: 'delete_forever', title: 'Destroy / When destroyed', desc: 'Triggers when a unit is destroyed or destroys specified cards in the effect zone.' },
      { id: 'bless', keywordKey: 'bless', icon: 'diamond', title: 'Bless', desc: 'Blesses affected cards via Dragon Crystals or blessing spells to enable Dragonform awakenings.' },
      { id: 'dragonform', keywordKey: 'dragonform', icon: 'auto_awesome', title: 'Dragonform', desc: 'Allows a blessed Awakened human to summon its Dragonform from the Summon Deck.' },
      { id: 'replace', keywordKey: 'replace', icon: 'autorenew', title: 'Replace', desc: 'Plays onto an existing allied card regardless of slot rank, triggering destruction effects and/or transferring its score.' },
      { id: 'ranks', keywordKey: 'ranks', icon: 'trending_up', title: 'Increase Position Ranks', desc: 'Raises the rank of targeted card slots (up to Rank 3) to enable higher-rank plays.' },
      { id: 'lifesteal', keywordKey: 'lifesteal', icon: 'water_drop', title: 'Lifesteal / Drain', desc: 'Deals damage or siphons life from affected units and adds that amount to this card’s power.' },
      { id: 'return', keywordKey: 'return', icon: 'replay', title: 'Return Damage', desc: 'Deals back damage to an attacking card equal to the incoming attack value.' },
      { id: 'scaling', keywordKey: 'scaling', icon: 'show_chart', title: 'Scaling', desc: 'Grows power dynamically based on enhanced/weakened units on the board or power thresholds.' },
      { id: 'summon-add', keywordKey: 'summon-add', icon: 'add_circle', title: 'Add / Spawn / Draw', desc: 'Adds a specific Summon card to your hand, spawns tokens on empty slots, or draws extra cards.' },
      { id: 'while', keywordKey: 'while', icon: 'schedule', title: 'While in play', desc: 'Continuous aura effect that remains active as long as the card stays on the board.' },
      { id: 'no-ability', keywordKey: 'no-ability', icon: 'block', title: 'No Abilities', desc: 'Vanilla unit with high base power and no triggered or continuous skill text.' },
      { id: 'triggers', keywordKey: null, icon: 'bolt', title: 'Triggers (When played / First destroyed)', desc: 'When played resolves immediately on placement; When first destroyed triggers only the first time the card is slain.' },
      { id: 'graveyard', keywordKey: null, icon: 'history', title: 'Graveyard', desc: 'Face-up discard pile of destroyed cards; select legends can revive slain allies back into battle.' },
      { id: 'score-bonus', keywordKey: null, icon: 'emoji_events', title: 'Score Bonus', desc: 'Grants bonus battlefront points at scoring if you win the card’s lane.' },
    ],
    // Lot 3: Starter Decks
    toggleStarterDecks: 'Starter Decks',
    toggleDiyFeatures: 'DIY Features',
    startersSectionLabel: 'Starter Decks',
    starterBadge: 'Starter',
    starterCreateOwn: 'New custom deck',
    starterLoadedMsg: (name) => `Loaded starter deck "${name}".`,
    starterMenuHeader: 'Starter Decks',
    starterReadOnlyMsg: 'Duplicate this starter deck to edit it.',
    // Lot 4: Guided Onboarding
    btnOnboarding: 'Guided Tour',
    onboardingStepCounter: (current, total) => `${current} / ${total}`,
    onboardingSkip: 'Skip',
    onboardingPrev: 'Back',
    onboardingNext: 'Next',
    onboardingFinish: 'Finish',
    onboardingCloseAria: 'Close guided tour',
    onboardingSteps: [
      {
        key: 'workspace',
        title: 'Decks & Collection',
        desc: 'Switch between the Decks builder (Standard & BO3) and your personal Collection tracker to monitor owned stock and surplus.',
      },
      {
        key: 'filters',
        title: 'Search & Filters',
        desc: 'Search by card name, RD code, or skill text, and filter by rank, rarity, power, or ability keyword.',
      },
      {
        key: 'catalog',
        title: 'Card Inspection & 5x5 Matrix',
        desc: 'Click any card to inspect its 5x5 capture/buff/debuff/blessing zone, and use + / - buttons to build your deck.',
      },
      {
        key: 'starters',
        title: 'Starter Decks & Custom Lists',
        desc: 'Load any of the 4 official 16+4 Starter Decks in one click or create your own custom Standard decks.',
      },
      {
        key: 'bo3',
        title: 'BO3 Competition & Rules',
        desc: 'Prepare 3 distinct decks in BO3 mode with the side-by-side Triptych view, export backups, or review full game rules in the Menu.',
      },
    ],
    // Lot 5: BO3 Triptych
    btnBo3Triptych: 'BO3 Triptych',
    triptychTitle: (seriesName) => `${seriesName || 'BO3'} — BO3 Triptych`,
    triptychSlotLabel: (num) => `#${num}`,
    triptychEmptySlot: 'Empty slot — click a BO3 tab to assign a deck.',
    triptychMainLabel: 'Main Deck',
    triptychSummonLabel: 'Summon Deck',
    triptychValid: 'Valid',
    triptychIncomplete: 'Incomplete',
    triptychDupWarning: 'Duplicate deck in this BO3 series.',
    triptychCopyDiscord: 'Copy for Discord',
    // v0.4.0: DIY Stock, Plan & Local A4 Print
    btnDiyPlan: 'DIY Plan',
    toggleIncludeDiy: 'Include DIY stock',
    diyStockTooltip: (off, diy) => `Official: ${off} + DIY: ${diy}`,
    modalDiyStockLabel: 'DIY Stock',
    modalDiyAddAria: (name) => `Add DIY copy of ${name}`,
    modalDiyRemAria: (name) => `Remove DIY copy of ${name}`,
    feasibilityOkDiy: (off, diy) => `Collection: 100% buildable (${off} official + ${diy} DIY)`,
    diyPlanTitle: 'DIY NFC Allocation Plan',
    diyPlanSlotsUsed: (used, max) => `${used} / ${max} slots`,
    diyPlanEmpty: 'No DIY slots planned yet. Generate from a deck or add a card manually.',
    diyGenTitle: '1-Click Generation',
    diyGenStandard: 'Standard Deck',
    diyGenBo3: 'BO3 Series',
    diyGenMissing: 'Missing Cards',
    diyGenClear: 'Clear list',
    diyGenIgnoreOwned: 'Ignore already owned copies (official + DIY)',
    diyGenFeedback: (added, skippedOwned, skippedOverflow) => {
      const parts = [`Added ${added} slot(s)`];
      if (skippedOwned > 0) parts.push(`${skippedOwned} already owned`);
      if (skippedOverflow > 0) parts.push(`${skippedOverflow} skipped (slot limit)`);
      return parts.join(' \u00b7 ');
    },
    diyFilterAll: 'All',
    diyFilterPlanned: 'Planned',
    diyFilterWritten: 'Written',
    diySearchPlaceholder: 'Search card, RD, numeric ID, NFC hex, #slot...',
    diySearchAria: 'Search DIY plan',
    diyManualLabel: 'Add card manually',
    diyManualAddBtn: 'Add',
    diyManualFullMsg: 'All 120 DIY slots are occupied. Release a slot before adding.',
    diyStatusPlanned: 'Planned',
    diyStatusWritten: 'Written',
    diyToggleStatusAria: (slot, nextLabel) => `Slot ${slot}: mark as ${nextLabel}`,
    diyCopyHexAria: (hex) => `Copy NFC hex ${hex}`,
    diyNotePlaceholder: 'Note (max 40)...',
    diyNoteAria: (slot) => `Note for slot ${slot}`,
    diyReleaseSlotAria: (slot) => `Release slot ${slot}`,
    diyExportCsv: 'Export CSV',
    diyPrintTech: 'Print Technical Sheet (A4)',
    diyPrintProxies: 'Print Proxies (3\u00d73)',
    diyProxySizeLabel: 'Proxy size',
    diyProxySize63: '63 \u00d7 88 mm (Standard)',
    diyProxySize60: '60 \u00d7 86 mm (Small)',
    diyProxyStyleLabel: 'Proxy style',
    diyProxyStylePure: 'Pure Art',
    diyProxyStyleMarker: 'Art + DIY Marker',
    diyClearPlan: 'Clear DIY Plan',
    confirmClearDiyTitle: 'Clear DIY plan?',
    confirmClearDiyDesc: 'This action will remove all planned slots (#001\u2013#120). Your DIY collection stock will remain untouched.',
    diyPrintEmptyMsg: 'Your DIY plan is empty. Add at least one slot before printing.',
    shareModalTitle: 'Share Lists & Decks',
    shareModalSubtitle: 'Choose what to share via a read-only web link or as formatted text for Discord.',
    sharePresetCurrent: 'Current view',
    sharePresetAll: 'Select all',
    sharePresetNone: 'Clear',
    shareSecCollection: 'Collection',
    shareSourceCollectionLabel: 'Source list',
    shareColAll: 'All collection lists',
    shareOptOwned: 'Owned cards (in collection)',
    shareOptMissing: 'Missing cards',
    shareOptSurplus: 'Surplus cards (trade)',
    shareCardCountMeta: (u, c) => `${u} cards \u00b7 ${c}\u00d7`,
    shareSurplusCountMeta: (u, c) => `${u} cards \u00b7 +${c}`,
    shareSecStandard: 'Standard Decks',
    shareStdAll: 'All Standard decks',
    shareSecBo3: 'BO3 Series',
    shareBo3All: 'All BO3 series',
    shareSummaryEmpty: 'Select at least one item to share.',
    shareSummaryCount: (n) => `${n} item(s) selected`,
    shareBtnCopyLink: 'Copy Share Link',
    shareBtnCopyDiscord: 'Copy for Discord',
    shareFbLinkCopied: 'Share link copied to clipboard.',
    shareFbDiscordCopied: 'Discord text copied to clipboard.',
    shareFbCopyFallback: 'Automatic copy blocked \u2014 select and copy below.',
    shareFallbackAria: 'Generated share content',
    shareLinkInstanceHint: 'The link opens a read-only viewer without modifying or exposing the recipient\u2019s collection.',
    shareDiscordEmpty: 'Empty',
    shareDiscordOwnedTitle: (colName) => `${colName} \u2014 Owned Cards`,
    shareDiscordMissingTitle: (colName) => `${colName} \u2014 Missing Cards`,
    shareDiscordSurplusTitle: (colName) => `${colName} \u2014 Surplus to Trade`,
    shareSliceOwned: (colName) => `Owned \u2014 ${colName}`,
    shareSliceMissing: (colName) => `Missing \u2014 ${colName}`,
    shareSliceSurplus: (colName) => `Surplus \u2014 ${colName}`,
    sharedModeBadge: 'Shared view',
    btnExitShare: 'Exit shared view',
    btnExitShareShort: 'Exit',
    sharedInstanceNotice: 'Read-only shared view \u2014 your personal collection is unavailable until you exit.',
    sharedReadOnlyMsg: 'Read-only shared view.',
  },
  fr: {
    pageTitle: 'STCG: Ragnarok — Card Browser & Deck Builder',
    subtitle: 'Catalogue complet (120 cartes) • Standard & Compétition BO3',
    skipToCatalog: 'Aller au catalogue',
    skipToDeck: 'Aller au deck',
    skipLinksAria: 'Navigation rapide',
    catalogPanelAria: 'Catalogue de cartes',
    deckPanelAria: 'Constructeur de deck',
    spaceGroupAria: 'Mode de travail',
    langGroupAria: 'Langue',
    fmtGroupAria: 'Format de deck',
    curveBoxAria: 'Répartition par rang et type',
    cardNavAria: 'Navigation entre cartes',
    ioTextareaAria: 'Données à importer ou exporter',
    mobileGridAria: 'Basculer vue grille ou plein écran',
    mobileMenuAria: 'Menu & Filtres',
    closeAria: 'Fermer',
    spaceDecks: 'Decks',
    spaceCollection: 'Collection',
    btnMenu: 'Menu',
    fmtStandard: 'Standard',
    fmtBo3: 'BO3',
    fmtCollection: 'Collection',
    colAutoMissing: 'Cartes manquantes (Auto)',
    colAutoSurplus: 'Surplus à échanger (Auto)',
    newCollectionOption: '+ Nouvelle collection...',
    newCollectionBase: 'Liste perso',
    newBo3Option: '+ Nouveau BO3...',
    newBo3Base: 'Série BO3',
    colSumCommons: 'Communes',
    colSumLegends: 'Légendaires',
    colSumSummons: 'Summons',
    colSumSurplus: 'Surplus échange',
    btnColDiscord: 'Copier la liste (Discord)',
    descAutoMissing: '',
    descAutoSurplus: '',
    btnFilters: 'Filtres & Tri',
    lblCollectionFilter: 'Collection',
    colAll: 'Toutes',
    colOwned: 'Possédées (≥ 1)',
    colMissing: 'Manquantes (0)',
    colStdReady: 'Prêt Standard (≥2 C / ≥1 L)',
    colBo3Ready: 'Prêt BO3 (≥4 C / ≥2 L)',
    colBothReady: 'Prêt BO3 + Standard (≥6 C / ≥3 L)',
    colSurplusBo3: 'Surplus (> BO3 : >4 C / >2 L)',
    colSurplus6: 'Surplus (> BO3+Std : >6 C / >3 L)',
    toggleOnlyOwned: 'Possédées',
    toggleLimitCollection: 'Max stock',
    btnLoadDeck: 'Charger',
    newDeckOption: '+ Nouveau deck...',
    newDeckBase: 'Nouveau deck',
    copySuffix: '(Copie)',
    feasibilityOk: 'Collection : 100 % constructible',
    feasibilityMissing: (n, list) => `Manque ${n} carte(s) en collection : ${list}`,
    limitCollectionMsg: (owned) => `Stock collection atteint (${owned} possédée(s))`,
    stockLabel: (owned) => `Stock : ${owned}`,
    autoLinkedBadge: 'auto',
    ioScopeLabel: 'Périmètre',
    ioScopeFull: 'Profil complet (Collection + Decks)',
    ioScopeActive: 'Deck actif uniquement',
    ioScopeDecks: 'Tous les decks (Bibliothèque + BO3)',
    ioScopeCollection: 'Collection uniquement',
    ioFormatLabel: 'Format',
    ioFmtDiscord: 'Discord / Texte',
    ioImportModeLabel: 'Import Collection',
    ioModeReplace: 'Remplacer',
    ioModeMerge: 'Additionner / Fusionner',
    ioNote: 'Téléchargez en fichier .json pour transférer entre navigateurs, ou copiez/collez le JSON ou texte Discord.',
    btnCopy: 'Copier',
    btnDownloadJson: 'Télécharger .json',
    btnUploadJson: 'Importer fichier .json',
    btnImportJson: 'Importer Texte',
    fbCopied: 'Copié dans le presse-papiers.',
    fbImportedFile: 'Fichier importé avec succès.',
    btnDeckView: 'Vue Deck',
    btnCatalogView: 'Catalogue',
    deckViewEmpty: 'Votre deck actif est vide. Revenez au Catalogue pour ajouter des cartes.',
    descCollection: '',
    lblUnique: 'Uniques',
    lblTotalCards: 'Total',
    lblSurplus: 'Surplus',
    colStatusOk: 'Suivi actif',
    surplusTag: (n) => `Surplus +${n}`,
    confirmClearTitle: 'Vider ce deck ?',
    confirmClearTitleCol: 'Vider toute votre collection ?',
    confirmClearDesc: 'Cette action va retirer toutes les cartes du deck actif. Sans export, elles seront perdues.',
    confirmClearDescCol: 'Cette action va remettre à 0 toutes les quantités officielles et DIY de cette collection.',
    confirmDelDeckTitle: (name) => `Supprimer « ${name} » ?`,
    confirmDelDeckDesc: (bo3List) =>
      bo3List.length
        ? `Ce deck est déjà inclus dans le(s) BO3 : ${bo3List.join(', ')}. Le supprimer le retirera définitivement de votre bibliothèque.`
        : 'Ce deck sera définitivement supprimé de votre bibliothèque.',
    confirmDelBo3Title: (name) => `Supprimer le BO3 « ${name} » ?`,
    confirmDelBo3Desc: 'Cette série BO3 sera définitivement supprimée.',
    confirmDelColTitle: (name) => `Supprimer « ${name} » ?`,
    confirmDelColDesc: 'Cette collection personnalisée sera définitivement supprimée.',
    newDeckAria: 'Nouveau deck',
    dupDeckAria: 'Dupliquer le deck',
    delDeckAria: 'Supprimer le deck',
    newBo3Aria: 'Nouvelle série BO3',
    dupBo3Aria: 'Dupliquer la série BO3',
    delBo3Aria: 'Supprimer la série BO3',
    newColAria: 'Nouvelle liste personnalisée',
    dupColAria: 'Dupliquer la liste',
    delColAria: 'Supprimer la liste personnalisée',
    renameItemAria: (name) => `Renommer ${name}`,
    selectDeckAria: 'Choisir la liste active',
    btnCancel: 'Annuler',
    btnConfirmClear: 'Oui, tout vider',
    btnRules: 'Règles & Mots-clés',
    btnShare: 'Partager',
    linkCopied: 'Lien copié !',
    btnIo: 'Import / Export',
    searchLabel: 'Rechercher une carte ou une compétence',
    searchPlaceholder: 'Rechercher carte, RD...',
    lblType: 'Rang / Type',
    optAll: 'Tous',
    optAllFem: 'Toutes',
    optR1: 'Rang 1',
    optR2: 'Rang 2',
    optR3: 'Rang 3',
    optRep: 'Replace',
    optSum: 'Summon (tous)',
    lblRarity: 'Rareté',
    optCommon: 'Commune',
    optLegend: 'Légendaire',
    lblPower: 'Puissance',
    opt5plus: '5 et +',
    lblKeyword: 'Mot-clé',
    optScaling: 'Scaling',
    optSummonAdd: 'Ajout / Spawn / Pioche',
    optWhile: 'While in play',
    optNoAbility: 'Sans capacité',
    lblSort: 'Trier par',
    sortRd: 'Tri : RD (croissant)',
    sortNameAsc: 'Nom (A → Z)',
    sortNameDesc: 'Nom (Z → A)',
    sortPowDesc: 'Puissance (décroissante)',
    sortPowAsc: 'Puissance (croissante)',
    sortRarDesc: 'Rareté (Légendaire → Commune)',
    sortType: 'Rang / Type',
    btnReset: 'Réinitialiser',
    toggleHideSummon: 'Masquer Summons',
    toggleCompactCards: 'Cartes réduites',
    toggleMobileSnap: 'Plein écran',
    btnApplyClose: 'Fermer',
    btnCloseDeck: 'Fermer',
    collapseDeckBtn: 'Réduire',
    expandDeckBtn: 'Déplier',
    collapseDeckAria: 'Réduire le panneau deck',
    expandDeckAria: 'Déplier le panneau deck',
    rulesHint: 'Commune : max 2/deck (4 en BO3) • Légendaire : max 1/deck (2 en BO3)',
    resultsCount: (shown, total) => `${shown} / ${total}`,
    deckNameLabel: 'Nom du deck',
    deckNamePlaceholder: 'Nom du deck...',
    defaultDeckName: 'Mon Deck Ragnarok',
    btnClear: 'Vider',
    lblTotalPower: 'Puissance tot.',
    lblRatio: 'Ratio',
    statusValid: 'Valide',
    statusInvalid: 'Incomplet',
    descStandard: '',
    descBo3: '',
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
    modalZoneTitle: "Zone d'effet",
    modalBtnRemove: 'Retirer',
    modalBtnAdd: 'Ajouter au deck',
    prevAria: 'Carte précédente',
    nextAria: 'Carte suivante',
    modalRuleNote: (inDeck, max, linked, bo3Total, bo3Max) =>
      `Dans le deck actif : ${inDeck} / ${max} exemplaire(s).` +
      (linked ? ` Summon lié (ajout auto) : ${linked}.` : '') +
      (bo3Total != null ? ` Total BO3 : ${bo3Total} / ${bo3Max}.` : ''),
    ioTitle: 'Import / Export',
    ioTabExport: 'Export',
    ioTabImport: 'Import',
    ioExportSubtitle: 'Choisissez exactement les collections, données DIY, decks ou séries BO3 à exporter en JSON.',
    ioImportSubtitle: 'Chargez un fichier .json ou collez du JSON, puis choisissez les éléments à importer.',
    ioSecCollectionDiy: 'Collection & DIY',
    ioColDiyAll: 'Toutes les données collection & DIY',
    ioOptOfficial: 'Stock officiel (collection)',
    ioOptDiyStock: 'Stock DIY programmé',
    ioOptDiyPlan: 'Plan d\u2019allocation DIY (#001\u2013#120)',
    ioPreviewJsonSummary: 'Inspecter le JSON généré',
    ioBtnCopyJson: 'Copier JSON',
    ioBtnPreviewJson: 'Analyser le JSON',
    ioPastePlaceholder: 'Collez un export .json RDB ici...',
    ioStdAllDetected: 'Tous les decks Standard du fichier',
    ioBo3AllDetected: 'Toutes les séries BO3 du fichier',
    ioBtnImportSelected: 'Importer la sélection',
    loadingCatalog: 'Chargement des cartes\u2026',
    ioSecDiyData: 'Données DIY',
    ioDiyAll: 'Toutes les données DIY',
    fbImportEmptySelection: 'Sélectionnez au moins un élément à importer.',
    fbImportedSelection: (n) => `${n} élément(s) importé(s) avec succès.`,
    btnCopyDiscord: 'Copier pour Discord',
    btnCopyJson: 'Copier le JSON',
    fbDiscord: 'Résumé Discord copié dans le presse-papiers.',
    fbJson: 'JSON copié dans le presse-papiers.',
    fbImportOk: 'Decks importés avec succès.',
    fbImportBadSchema: 'Format JSON invalide (deck, bibliothèque ou collection valide requis).',
    fbImportSyntax: 'JSON invalide : erreur de syntaxe.',
    fbImportTooLarge: 'Import refusé : données supérieures à 512 Ko.',
    btnQuickBackup: 'Export .json',
    backupNever: 'Sauvegarde locale • Export : Jamais',
    backupToday: "Sauvegarde locale • Export : Aujourd'hui",
    backupDaysAgo: (d) => `Sauvegarde locale • Export : il y a ${d} j`,
    backupStorageWarn: 'Stockage local indisponible — exportez en .json',
    shareImportTitle: 'Deck partagé détecté',
    shareImportDescStd: (name) => `Aperçu du deck Standard partagé « ${name} ». Votre collection et vos decks locaux restent intacts.`,
    shareImportDescBo3: (name) => `Aperçu de la série BO3 partagée « ${name} ». Votre collection et vos decks locaux restent intacts.`,
    btnDismissShare: 'Ignorer',
    btnAcceptShare: 'Ajouter à mes decks',
    footerCreditPrefix: 'STCG: Ragnarok (Non-officiel)',
    footerDiscord: 'Discord officiel STCG',
    // Lot 1: Zone Matrix
    zoneOriginLabel: 'Origine',
    zoneCaptureLabel: 'Capture',
    zoneBuffLabel: 'Buff',
    zoneDebuffLabel: 'Debuff',
    zoneCrystalLabel: 'Bénédiction',
    zoneSrOrigin: 'Origine (0, 0)',
    zoneSrSummary: (count, details) => `Zone d'effet (${count}) : ${details}`,
    zoneSrCell: (dx, dy, roles) => `(${dx}, ${dy}) : ${roles}`,
    // Lot 2: Rules & Keywords Modal
    rulesTitle: 'Règles & Mots-clés',
    rulesTabBoard: 'Plateau & Tour',
    rulesTabAnatomy: 'Anatomie',
    rulesTabDeckbuilding: 'Decks & BO3',
    rulesTabGlossary: 'Glossaire',
    rulesBoardIntro: 'STCG: Ragnarok est un jeu de cartes tactique de contrôle de zone pour 2 joueurs sur un Smart Board 3x5 (3 fronts de 5 emplacements).',
    rulesBoardAlly: 'Initial allié (R1)',
    rulesBoardContested: 'Centre contesté (3x3)',
    rulesBoardOpponent: 'Initial adverse (R1)',
    rulesBoardSetupTitle: 'Mise en place initiale',
    rulesBoardTurnTitle: 'Séquence de tour & Emplacements',
    rulesBoardScoreTitle: 'Fin de partie & Score',
    rulesBoardSetupItems: [
      'Main Deck : exactement 16 cartes face cachée (hors cartes Summon).',
      'Summon Deck & Cimetière : gardés face visible à côté du plateau ; aucune limite de main pour les Summons.',
      'Main de départ & Mulligan : ordre du tour à pile ou face, pioche de 6 cartes, puis remplacement des cartes non désirées avant mélange.',
      'Restriction du Tour 1 : seules les cartes de Rang 1 peuvent être jouées au premier tour (les emplacements initiaux sont Rang 1).',
    ],
    rulesBoardTurnItems: [
      'Phase de pioche : à partir du Tour 2, piochez 1 carte de votre Main Deck chaque tour (même si vous faites PASS).',
      'Jouer ou PASS : posez 1 carte sur un emplacement possédé où Rang carte <= Rang emplacement (ou une carte Replace sur un allié), ou passez.',
      'Invocations : piochez les cartes Summon éligibles depuis votre Summon Deck dès que leurs conditions sont remplies.',
      'Contrôle de case : capturez les emplacements neutres ou adverses recouverts par les tuiles grises de la zone 5x5.',
    ],
    rulesBoardScoreItems: [
      'Fin de partie : la partie se termine immédiatement lorsque les deux joueurs font PASS consécutivement.',
      'Fronts indépendants : chacun des 3 fronts horizontaux est scoré séparément.',
      'Le vainqueur du front prend les points : seul le joueur ayant le score le plus élevé sur un front ajoute ces points à son total général.',
      'Victoire : après décompte des 3 fronts, le joueur au total général le plus élevé l’emporte.',
    ],
    rulesAnatomyTitle: 'Anatomie d’une carte',
    rulesAnatomyItems: [
      'Rang (haut-gauche) : 1 à 3 sphères (Rang 1-3), flèches circulaires pour Replace, ou pentagramme doré pour Summon.',
      'Puissance de base & Rareté (haut-droite) : valeur initiale ; police argentée = Commune (max 2/deck), dorée = Légendaire (max 1/deck).',
      'Score courant (bas-gauche) : puissance actuelle sur le plateau après buffs/affaiblissements ; à 0 (--), l’unité est détruite.',
    ],
    rulesMatrixGuideTitle: 'Guide de la zone d’effet 5x5',
    rulesSpecialTypesTitle: 'Types spéciaux & Mécaniques',
    rulesSpecialTypesItems: [
      'Replace : se joue par-dessus une unité alliée existante quel que soit le rang du slot, déclenchant ses effets de destruction et/ou absorbant son score.',
      'Summon : placée dans le Summon Deck séparé (hors des 16 cartes du Main Deck) et ajoutée en main lors du déclenchement.',
      'Cristal : 5 cristaux élémentaires (Eau, Feu, Foudre, Ténèbres, Glace) qui bénissent les humains éveillés à proximité.',
      'Dragonknight : 10 humains éveillés peuvent se transformer en Dragonform une fois bénis par un Dragon Crystal.',
      'Objet & Sort : cartes de puissance 0 qui appliquent des buffs ou attaques puis sont défaussées après résolution.',
    ],
    rulesDeckStdTitle: 'Construction Standard',
    rulesDeckStdItems: [
      'Main Deck : exactement 16 cartes (les cartes Summon sont exclues et vont dans le Summon Deck).',
      'Summon Deck : taille illimitée et aucune limite de main ; les Summons liées sont ajoutées automatiquement dans le builder.',
      'Limites d’exemplaires : Commune max 2 copies par personnage ; Légendaire max 1 copie par personnage.',
      'Vérification Tour 1 : incluez assez de cartes Rang 1 pour toujours avoir un coup légal au Tour 1.',
    ],
    rulesDeckBo3Title: 'Compétition BO3 & Collection',
    rulesDeckBo3Items: [
      '3 decks distincts : préparez 3 Main Decks pré-construits de 16 cartes (doublons strictement interdits).',
      'Limites globales BO3 : sur les 3 decks réunis, Commune max 4 copies et Légendaire max 2 copies.',
      'Starters & Max stock : chargez les 4 Starter Decks officiels (16+4) et activez « Max stock » pour construire selon votre Collection.',
    ],
    rulesGlossarySearchPlaceholder: 'Filtrer les mots-clés du glossaire...',
    rulesGlossaryActiveFilter: (label) => `Filtre catalogue : ${label}`,
    rulesGlossaryClearFilter: 'Effacer le filtre',
    rulesGlossaryCount: (shown, total) => `${shown} / ${total}`,
    rulesGlossaryEmpty: 'Aucune entrée de glossaire correspondante.',
    rulesGlossaryFilterCatalog: 'Filtrer le catalogue',
    glossaryEntries: [
      { id: 'buff', keywordKey: 'buff', icon: 'arrow_upward', title: 'Buff (+X) / Boost', desc: 'Augmente la puissance des unités alliées ou ciblées dans la zone d’effet.' },
      { id: 'debuff', keywordKey: 'debuff', icon: 'arrow_downward', title: 'Debuff (-X) / Dégâts', desc: 'Réduit la puissance des cartes ciblées. Toute unité réduite à 0 est détruite.' },
      { id: 'shield', keywordKey: 'shield', icon: 'shield', title: 'Shield / Bouclier (X)', desc: 'Confère un bouclier absorbant jusqu’à X points de dégâts ou d’affaiblissement.' },
      { id: 'eliminate', keywordKey: 'eliminate', icon: 'dangerous', title: 'Eliminate / Éliminer', desc: 'Détruit immédiatement les unités ennemies ou ciblées quelle que soit leur puissance.' },
      { id: 'destroy', keywordKey: 'destroy', icon: 'delete_forever', title: 'Destroy / À la destruction', desc: 'Se déclenche lorsqu’une unité est détruite ou détruit les cartes désignées.' },
      { id: 'bless', keywordKey: 'bless', icon: 'diamond', title: 'Bless / Bénir', desc: 'Bénit les cartes via les Dragon Crystals ou sorts de bénédiction pour permettre l’éveil Dragonform.' },
      { id: 'dragonform', keywordKey: 'dragonform', icon: 'auto_awesome', title: 'Dragonform', desc: 'Permet à un humain éveillé béni d’invoquer sa forme Dragon depuis le Summon Deck.' },
      { id: 'replace', keywordKey: 'replace', icon: 'autorenew', title: 'Replace', desc: 'Se pose sur une carte alliée quel que soit le rang du slot, déclenchant ses effets de destruction et/ou transférant son score.' },
      { id: 'ranks', keywordKey: 'ranks', icon: 'trending_up', title: 'Augmenter le rang des slots', desc: 'Élève le rang des emplacements ciblés (jusqu’au Rang 3) pour jouer des cartes plus fortes.' },
      { id: 'lifesteal', keywordKey: 'lifesteal', icon: 'water_drop', title: 'Vol de vie / Drain', desc: 'Inflige des dégâts ou draine la vie des unités affectées et ajoute ce montant à sa puissance.' },
      { id: 'return', keywordKey: 'return', icon: 'replay', title: 'Return Damage / Renvoi', desc: 'Renvoie à l’attaquant des dégâts égaux à la valeur de l’attaque subie.' },
      { id: 'scaling', keywordKey: 'scaling', icon: 'show_chart', title: 'Scaling / Évolutif', desc: 'Gagne dynamiquement en puissance selon les unités renforcées/affaiblies ou des seuils de score.' },
      { id: 'summon-add', keywordKey: 'summon-add', icon: 'add_circle', title: 'Ajout / Spawn / Pioche', desc: 'Ajoute une carte Summon en main, invoque des jetons sur des cases vides ou fait piocher.' },
      { id: 'while', keywordKey: 'while', icon: 'schedule', title: 'While in play / Tant qu’en jeu', desc: 'Effet d’aura continu actif tant que la carte reste présente sur le plateau.' },
      { id: 'no-ability', keywordKey: 'no-ability', icon: 'block', title: 'Sans capacité', desc: 'Unité sans texte de compétence, dotée d’une puissance de base élevée.' },
      { id: 'triggers', keywordKey: null, icon: 'bolt', title: 'Déclencheurs (When played / First destroyed)', desc: 'When played s’active à la pose ; When first destroyed ne se déclenche qu’à la première destruction.' },
      { id: 'graveyard', keywordKey: null, icon: 'history', title: 'Graveyard / Cimetière', desc: 'Défausse face visible des cartes détruites ; certaines légendes peuvent réanimer un allié.' },
      { id: 'score-bonus', keywordKey: null, icon: 'emoji_events', title: 'Score Bonus', desc: 'Accorde un bonus de points au décompte si vous remportez le front de la carte.' },
    ],
    // Lot 3: Starter Decks
    toggleStarterDecks: 'Starter Decks',
    toggleDiyFeatures: 'Fonctions DIY',
    startersSectionLabel: 'Starter Decks',
    starterBadge: 'Starter',
    starterCreateOwn: 'Nouveau deck perso',
    starterLoadedMsg: (name) => `Starter « ${name} » chargé.`,
    starterMenuHeader: 'Starter Decks',
    starterReadOnlyMsg: 'Dupliquez ce deck starter pour le modifier.',
    // Lot 4: Guided Onboarding
    btnOnboarding: 'Visite guidée',
    onboardingStepCounter: (current, total) => `${current} / ${total}`,
    onboardingSkip: 'Passer',
    onboardingPrev: 'Précédent',
    onboardingNext: 'Suivant',
    onboardingFinish: 'Terminer',
    onboardingCloseAria: 'Fermer la visite guidée',
    onboardingSteps: [
      {
        key: 'workspace',
        title: 'Decks & Collection',
        desc: 'Basculez entre le constructeur de Decks (Standard & BO3) et le suivi de votre Collection pour contrôler votre stock et vos surplus.',
      },
      {
        key: 'filters',
        title: 'Recherche & Filtres',
        desc: 'Recherchez par nom, code RD ou compétence, et filtrez par rang, rareté, puissance ou mot-clé.',
      },
      {
        key: 'catalog',
        title: 'Inspection & Matrice 5x5',
        desc: 'Cliquez sur une carte pour inspecter sa zone 5x5 (capture, buff, debuff, bénédiction) et utilisez + / - pour construire votre deck.',
      },
      {
        key: 'starters',
        title: 'Starter Decks & Decks perso',
        desc: 'Chargez l’un des 4 Starter Decks officiels (16+4) en un clic ou créez vos propres decks Standard.',
      },
      {
        key: 'bo3',
        title: 'Compétition BO3 & Règles',
        desc: 'Préparez 3 decks distincts en BO3 avec la vue Triptyque côte à côte, exportez vos sauvegardes ou consultez les règles depuis le Menu.',
      },
    ],
    // Lot 5: BO3 Triptych
    btnBo3Triptych: 'Triptyque BO3',
    triptychTitle: (seriesName) => `${seriesName || 'BO3'} — Triptyque BO3`,
    triptychSlotLabel: (num) => `#${num}`,
    triptychEmptySlot: 'Slot vide — cliquez sur un onglet BO3 pour assigner un deck.',
    triptychMainLabel: 'Main Deck',
    triptychSummonLabel: 'Summon Deck',
    triptychValid: 'Valide',
    triptychIncomplete: 'Incomplet',
    triptychDupWarning: 'Deck en double dans cette série BO3.',
    triptychCopyDiscord: 'Copier pour Discord',
    // v0.4.0: DIY Stock, Plan & Local A4 Print
    btnDiyPlan: 'Plan DIY',
    toggleIncludeDiy: 'Inclure le stock DIY',
    diyStockTooltip: (off, diy) => `Officiel : ${off} + DIY : ${diy}`,
    modalDiyStockLabel: 'Stock DIY',
    modalDiyAddAria: (name) => `Ajouter un exemplaire DIY de ${name}`,
    modalDiyRemAria: (name) => `Retirer un exemplaire DIY de ${name}`,
    feasibilityOkDiy: (off, diy) => `Collection : 100 % constructible (${off} officiel + ${diy} DIY)`,
    diyPlanTitle: "Plan d'allocation NFC DIY",
    diyPlanSlotsUsed: (used, max) => `${used} / ${max} slots`,
    diyPlanEmpty: 'Aucun slot DIY planifié. Générez depuis un deck ou ajoutez une carte manuellement.',
    diyGenTitle: 'Génération en 1 clic',
    diyGenStandard: 'Deck Standard',
    diyGenBo3: 'Série BO3',
    diyGenMissing: 'Cartes manquantes',
    diyGenClear: 'Vider la liste',
    diyGenIgnoreOwned: 'Ignorer les exemplaires déjà possédés (officiel + DIY)',
    diyGenFeedback: (added, skippedOwned, skippedOverflow) => {
      const parts = [`${added} slot(s) ajouté(s)`];
      if (skippedOwned > 0) parts.push(`${skippedOwned} déjà possédé(s)`);
      if (skippedOverflow > 0) parts.push(`${skippedOverflow} ignoré(s) (limite 120)`);
      return parts.join(' \u00b7 ');
    },
    diyFilterAll: 'Tous',
    diyFilterPlanned: 'À faire',
    diyFilterWritten: 'Programmées',
    diySearchPlaceholder: 'Rechercher carte, RD, ID numérique, NFC hex, #slot...',
    diySearchAria: 'Rechercher dans le plan DIY',
    diyManualLabel: 'Ajouter une carte manuellement',
    diyManualAddBtn: 'Ajouter',
    diyManualFullMsg: "Les 120 slots DIY sont occupés. Libérez un slot avant d'ajouter.",
    diyStatusPlanned: 'À faire',
    diyStatusWritten: 'Programmée',
    diyToggleStatusAria: (slot, nextLabel) => `Slot ${slot} : passer à ${nextLabel}`,
    diyCopyHexAria: (hex) => `Copier le hex NFC ${hex}`,
    diyNotePlaceholder: 'Note (40 car. max)...',
    diyNoteAria: (slot) => `Note pour le slot ${slot}`,
    diyReleaseSlotAria: (slot) => `Libérer le slot ${slot}`,
    diyExportCsv: 'Exporter CSV',
    diyPrintTech: 'Imprimer planche technique (A4)',
    diyPrintProxies: 'Imprimer proxies (3\u00d73)',
    diyProxySizeLabel: 'Format proxy',
    diyProxySize63: '63 \u00d7 88 mm (Standard)',
    diyProxySize60: '60 \u00d7 86 mm (Petit)',
    diyProxyStyleLabel: 'Style proxy',
    diyProxyStylePure: 'Pur visuel',
    diyProxyStyleMarker: 'Visuel + repère DIY',
    diyClearPlan: 'Vider le plan DIY',
    confirmClearDiyTitle: 'Vider le plan DIY ?',
    confirmClearDiyDesc: 'Cette action va supprimer tous les slots planifiés (#001\u2013#120). Votre stock DIY en collection reste intact.',
    diyPrintEmptyMsg: "Votre plan DIY est vide. Ajoutez au moins un slot avant d'imprimer.",
    shareModalTitle: 'Partager listes & decks',
    shareModalSubtitle: 'Choisissez les éléments à partager via un lien de consultation ou en texte formaté pour Discord.',
    sharePresetCurrent: 'Vue actuelle',
    sharePresetAll: 'Tout cocher',
    sharePresetNone: 'Tout décocher',
    shareSecCollection: 'Collection',
    shareSourceCollectionLabel: 'Liste source',
    shareColAll: 'Toutes les listes de collection',
    shareOptOwned: 'Cartes possédées (dans la collection)',
    shareOptMissing: 'Cartes manquantes',
    shareOptSurplus: 'Cartes en surplus (échange)',
    shareCardCountMeta: (u, c) => `${u} cartes \u00b7 ${c}\u00d7`,
    shareSurplusCountMeta: (u, c) => `${u} cartes \u00b7 +${c}`,
    shareSecStandard: 'Decks Standard',
    shareStdAll: 'Tous mes decks Standard',
    shareSecBo3: 'Séries BO3',
    shareBo3All: 'Toutes mes séries BO3',
    shareSummaryEmpty: 'Sélectionnez au moins un élément à partager.',
    shareSummaryCount: (n) => `${n} élément(s) sélectionné(s)`,
    shareBtnCopyLink: 'Copier le lien',
    shareBtnCopyDiscord: 'Copier pour Discord',
    shareFbLinkCopied: 'Lien de partage copié dans le presse-papiers.',
    shareFbDiscordCopied: 'Texte Discord copié dans le presse-papiers.',
    shareFbCopyFallback: 'Copie automatique bloquée \u2014 copiez le texte ci-dessous.',
    shareFallbackAria: 'Contenu de partage généré',
    shareLinkInstanceHint: 'Le lien ouvre une instance en lecture seule sans modifier ni afficher la collection du destinataire.',
    shareDiscordEmpty: 'Vide',
    shareDiscordOwnedTitle: (colName) => `${colName} \u2014 Cartes possédées`,
    shareDiscordMissingTitle: (colName) => `${colName} \u2014 Cartes manquantes`,
    shareDiscordSurplusTitle: (colName) => `${colName} \u2014 Surplus à échanger`,
    shareSliceOwned: (colName) => `Possédées \u2014 ${colName}`,
    shareSliceMissing: (colName) => `Manquantes \u2014 ${colName}`,
    shareSliceSurplus: (colName) => `Surplus \u2014 ${colName}`,
    sharedModeBadge: 'Partage',
    btnExitShare: 'Quitter le partage',
    btnExitShareShort: 'Quitter',
    sharedInstanceNotice: 'Consultation d\u2019un partage (lecture seule) \u2014 votre collection personnelle est indisponible tant que vous ne quittez pas.',
    sharedReadOnlyMsg: 'Consultation d\u2019un partage en lecture seule.',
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
  cardsLoaded: false,
  starters: [],
  showStarterDecks: true,
  showDiyFeatures: true,
  rulesActiveTab: 'board',
  rulesSearchQuery: '',
  onboardingRestoreState: null,
  format: 'standard',
  deckFormat: 'standard',
  deckView: false,
  deckCollapsed: true,
  compactCards: true,
  mobileSnap: true,
  activeBo3Index: 0,
  activeLibraryId: 'deck_1',
  activeStarterId: null,
  library: [
    { id: 'deck_1', name: 'My Ragnarok Deck', cards: {} },
  ],
  activeBo3LibraryId: 'bo3_1',
  bo3Library: [
    {
      id: 'bo3_1',
      name: 'BO3 Series 1',
      decks: [{}, {}, {}],
      deckNames: ['Deck 1', 'Deck 2', 'Deck 3'],
    },
  ],
  activeCollectionView: 'main',
  collections: [
    { id: 'main', name: 'My Collection', cards: {}, diyCollection: {} },
  ],
  deckNames: {
    standard: 'My Ragnarok Deck',
    bo3: ['Deck 1', 'Deck 2', 'Deck 3'],
    collection: 'My Collection',
  },
  decks: {
    standard: {},
    bo3: [{}, {}, {}],
    collection: {},
    diyCollection: {},
  },
  diyPlan: [],
  includeDiyInFeasibility: false,
  diyPlanUi: {
    ignoreOwned: true,
    statusFilter: 'all',
    searchQuery: '',
    proxySize: '63x88',
    proxyStyle: 'pure',
    feedbackMessage: '',
  },
  filters: {
    search: '',
    type: 'all',
    rarity: 'all',
    power: 'all',
    keyword: 'all',
    collection: 'all',
    onlyOwned: false,
    limitCollection: false,
    hideSummon: true,
    sort: 'id-asc',
  },
  modalCardId: null,
  storageOk: true,
  lastExportAt: null,
  pendingSharedPayload: null,
  shareSelection: null,
  sharedSession: null,
  ioUi: {
    activeTab: 'export',
    exportSelection: null,
    importMode: 'merge',
    importRawText: '',
    importCandidate: null,
    importSelection: null,
    feedbackMessage: '',
    feedbackIsError: false,
  },
};

function isSharedMode() {
  return Boolean(state.sharedSession);
}

function safeStorageGet(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    state.storageOk = false;
    return null;
  }
}

function safeStorageSet(key, val) {
  try {
    localStorage.setItem(key, val);
    state.storageOk = true;
    return true;
  } catch {
    state.storageOk = false;
    return false;
  }
}

function isPlainObject(obj) {
  return Boolean(obj) && typeof obj === 'object' && !Array.isArray(obj);
}

function sanitizeName(raw, fallback = 'Deck') {
  if (typeof raw !== 'string') return fallback;
  const cleaned = raw.replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, 40);
  return cleaned || fallback;
}

function sanitizeItemId(raw, prefix, idx) {
  if (typeof raw === 'string') {
    const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40);
    if (cleaned && !UNSAFE_KEYS.has(cleaned)) return cleaned;
  }
  return `${prefix}_${Date.now()}_${idx}`;
}

function isValidCardKey(key) {
  if (typeof key !== 'string' || UNSAFE_KEYS.has(key)) return false;
  if (!CARD_ID_RE.test(key)) return false;
  if (state.cardsById.size > 0) return state.cardsById.has(key);
  return true;
}

function sanitizeCardMap(rawMap, maxQty = 999) {
  const clean = {};
  if (!isPlainObject(rawMap)) return clean;
  for (const [k, v] of Object.entries(rawMap)) {
    if (!isValidCardKey(k)) continue;
    const num = Number(v);
    if (!Number.isFinite(num)) continue;
    const qty = Math.min(maxQty, Math.max(0, Math.trunc(num)));
    if (qty > 0) clean[k] = qty;
  }
  return clean;
}

function sanitizeLibraryArray(rawLib) {
  if (!Array.isArray(rawLib)) return null;
  const out = [];
  const seen = new Set();
  for (let i = 0; i < Math.min(rawLib.length, 200); i += 1) {
    const item = rawLib[i];
    if (!isPlainObject(item)) continue;
    let id = sanitizeItemId(item.id, 'deck', i + 1);
    if (seen.has(id)) id = `${id}_${i + 1}`;
    seen.add(id);
    const entry = {
      id,
      name: sanitizeName(item.name, `Deck ${i + 1}`),
      cards: sanitizeCardMap(item.cards, 99),
    };
    if (
      typeof item.starterId === 'string' &&
      !UNSAFE_KEYS.has(item.starterId) &&
      STARTER_ID_RE.test(item.starterId)
    ) {
      entry.starterId = item.starterId;
    }
    out.push(entry);
  }
  return out.length > 0 ? out : null;
}

function sanitizeBo3LibraryArray(rawBo3Lib) {
  if (!Array.isArray(rawBo3Lib)) return null;
  const out = [];
  const seen = new Set();
  for (let i = 0; i < Math.min(rawBo3Lib.length, 100); i += 1) {
    const item = rawBo3Lib[i];
    if (!isPlainObject(item) || !Array.isArray(item.decks) || item.decks.length !== 3) continue;
    let id = sanitizeItemId(item.id, 'bo3', i + 1);
    if (seen.has(id)) id = `${id}_${i + 1}`;
    seen.add(id);
    const rawNames = Array.isArray(item.deckNames) ? item.deckNames : [];
    const rawSources = Array.isArray(item.sourceIds) ? item.sourceIds : [];
    out.push({
      id,
      name: sanitizeName(item.name, `BO3 Series ${i + 1}`),
      decks: [0, 1, 2].map((idx) => sanitizeCardMap(item.decks[idx], 99)),
      deckNames: [0, 1, 2].map((idx) => sanitizeName(rawNames[idx], `Deck ${idx + 1}`)),
      sourceIds: [0, 1, 2].map((idx) =>
        typeof rawSources[idx] === 'string' && !UNSAFE_KEYS.has(rawSources[idx])
          ? rawSources[idx].slice(0, 40)
          : null
      ),
    });
  }
  return out.length > 0 ? out : null;
}

function sanitizeCollectionsArray(rawCols) {
  if (!Array.isArray(rawCols)) return null;
  const out = [];
  const seen = new Set();
  for (let i = 0; i < Math.min(rawCols.length, 100); i += 1) {
    const item = rawCols[i];
    if (!isPlainObject(item)) continue;
    let id = item.id === 'main' ? 'main' : sanitizeItemId(item.id, 'col', i + 1);
    if (id.startsWith('__') || seen.has(id)) id = `col_${i + 1}`;
    seen.add(id);
    out.push({
      id,
      name: sanitizeName(item.name, id === 'main' ? 'My Collection' : `Custom List ${i + 1}`),
      cards: sanitizeCardMap(item.cards, 999),
      diyCollection: sanitizeCardMap(item.diyCollection, 999),
    });
  }
  if (!out.some((c) => c.id === 'main')) {
    out.unshift({ id: 'main', name: 'My Collection', cards: {}, diyCollection: {} });
  }
  return out;
}

function purgeUnknownCardIdsInState() {
  for (const d of state.library) d.cards = sanitizeCardMap(d.cards, 99);
  for (const b of state.bo3Library) b.decks = b.decks.map((m) => sanitizeCardMap(m, 99));
  for (const c of state.collections) {
    c.cards = sanitizeCardMap(c.cards, 999);
    c.diyCollection = sanitizeCardMap(c.diyCollection, 999);
  }
  state.diyPlan = sanitizeDiyPlan(state.diyPlan, state.cardsById);
  syncLibraryToStandard();
  syncBo3LibraryToActive();
  syncCollectionsToMain();
}

function toBase64UrlUtf8(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64UrlUtf8(b64) {
  const norm = b64.replace(/-/g, '+').replace(/_/g, '/');
  const padded = norm + '='.repeat((4 - (norm.length % 4)) % 4);
  const bin = atob(padded);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

function serializeCompactCardPairs(cardMap) {
  return Object.entries(cardMap)
    .filter(([id, q]) => isValidCardKey(id) && q > 0)
    .sort(([a], [b]) => rdNum(a) - rdNum(b))
    .map(([id, q]) => `${id}:${Math.min(99, Math.trunc(q))}`)
    .join(',');
}

function parseCompactCardPairs(rawStr) {
  const out = {};
  if (typeof rawStr !== 'string' || !rawStr.trim()) return out;
  for (const part of rawStr.split(',')) {
    const [idRaw, qtyRaw] = part.split(':');
    const id = (idRaw || '').trim();
    if (!isValidCardKey(id)) continue;
    const qty = Math.min(99, Math.max(0, Math.trunc(Number(qtyRaw) || 0)));
    if (qty > 0) out[id] = qty;
  }
  return out;
}

function encodeSharePayload() {
  if (state.format === 'bo3') {
    const series = getActiveBo3Series();
    const obj = {
      v: 2,
      f: 'bo3',
      sn: sanitizeName(series.name, 'BO3 Series'),
      dn: series.deckNames.map((n, i) => sanitizeName(n, `Deck ${i + 1}`)),
      d: series.decks.map((m) => serializeCompactCardPairs(m)),
    };
    return `v2.${toBase64UrlUtf8(JSON.stringify(obj))}`;
  }
  const active = getActiveLibraryDeck();
  const obj = {
    v: 2,
    f: 'std',
    n: sanitizeName(active.name, 'Shared Deck'),
    c: serializeCompactCardPairs(active.cards),
  };
  return `v2.${toBase64UrlUtf8(JSON.stringify(obj))}`;
}

function parseShareHash(hashStr) {
  if (typeof hashStr !== 'string' || !hashStr.startsWith('#deck=')) return null;
  const encoded = hashStr.slice(6).trim();
  if (!encoded || encoded.length > MAX_IMPORT_BYTES) return null;

  try {
    if (encoded.startsWith('v2.')) {
      const jsonStr = fromBase64UrlUtf8(encoded.slice(3));
      const parsed = JSON.parse(jsonStr);
      if (!isPlainObject(parsed)) return null;
      if (parsed.f === 'bo3' && Array.isArray(parsed.d) && parsed.d.length === 3) {
        const rawNames = Array.isArray(parsed.dn) ? parsed.dn : [];
        return {
          format: 'bo3',
          seriesName: sanitizeName(parsed.sn, 'Shared BO3'),
          deckNames: [0, 1, 2].map((i) => sanitizeName(rawNames[i], `Deck ${i + 1}`)),
          decks: [0, 1, 2].map((i) => parseCompactCardPairs(parsed.d[i])),
        };
      }
      if (parsed.f === 'std' && typeof parsed.c === 'string') {
        return {
          format: 'standard',
          name: sanitizeName(parsed.n, 'Shared Deck'),
          cards: parseCompactCardPairs(parsed.c),
        };
      }
      return null;
    }

    // Legacy v0.1 / v0.2 #deck=<base64> compatibility
    const jsonStr = fromBase64UrlUtf8(encoded);
    const decoded = JSON.parse(jsonStr);
    if (!isPlainObject(decoded) || !isPlainObject(decoded.decks)) return null;
    if (decoded.format === 'bo3' && Array.isArray(decoded.decks.bo3) && decoded.decks.bo3.length === 3) {
      const rawNames = Array.isArray(decoded.deckNames?.bo3) ? decoded.deckNames.bo3 : [];
      return {
        format: 'bo3',
        seriesName: 'Shared BO3',
        deckNames: [0, 1, 2].map((i) => sanitizeName(rawNames[i], `Deck ${i + 1}`)),
        decks: [0, 1, 2].map((i) => sanitizeCardMap(decoded.decks.bo3[i], 99)),
      };
    }
    if (isPlainObject(decoded.decks.standard)) {
      return {
        format: 'standard',
        name: sanitizeName(decoded.deckNames?.standard, 'Shared Deck'),
        cards: sanitizeCardMap(decoded.decks.standard, 99),
      };
    }
  } catch {
    return null;
  }
  return null;
}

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
  wrapOnlyOwned: document.getElementById('wrap-only-owned'),
  wrapLimitCollection: document.getElementById('wrap-limit-collection'),
  toggleHideSummon: document.getElementById('toggle-hide-summon'),
  toggleOnlyOwned: document.getElementById('toggle-only-owned'),
  toggleLimitCollection: document.getElementById('toggle-limit-collection'),
  toggleCompactCards: document.getElementById('toggle-compact-cards'),
  toggleStarterDecks: document.getElementById('toggle-starter-decks'),
  toggleDiyFeatures: document.getElementById('toggle-diy-features'),
  multiDeckBar: document.getElementById('multi-deck-bar'),
  deckSelector: document.getElementById('deck-selector'),
  deckSelectorLabel: document.getElementById('deck-selector-label'),
  deckSelectorMenu: document.getElementById('deck-selector-menu'),
  btnNewDeck: document.getElementById('btn-new-deck'),
  btnDupDeck: document.getElementById('btn-dup-deck'),
  btnDelDeck: document.getElementById('btn-del-deck'),
  bo3SlotMenu: document.getElementById('bo3-slot-menu'),
  deckTitleWrap: document.getElementById('deck-title-wrap'),
  btnEditBo3Name: document.getElementById('btn-edit-bo3-name'),
  deckStats: document.getElementById('deck-stats'),
  diyFeasibilityControl: document.getElementById('diy-feasibility-control'),
  toggleIncludeDiy: document.getElementById('toggle-include-diy'),
  feasibilityBar: document.getElementById('feasibility-bar'),
  feasibilityText: document.getElementById('feasibility-text'),
  toggleMobileSnap: document.getElementById('toggle-mobile-snap'),
  btnMobileMenu: document.getElementById('btn-mobile-menu'),
  btnMobileDeck: document.getElementById('btn-mobile-deck'),
  btnMobileGrid: document.getElementById('btn-mobile-grid'),
  mobileDeckLabel: document.getElementById('mobile-deck-label'),
  btnMobileCloseMenu: document.getElementById('btn-mobile-close-menu'),
  btnMobileCloseDeck: document.getElementById('btn-mobile-close-deck'),
  sortBy: document.getElementById('sort-by'),
  btnResetFilters: document.getElementById('btn-reset-filters'),
  spaceButtons: document.querySelectorAll('.space-btn'),
  deckSubmodeBar: document.getElementById('deck-submode-bar'),
  fmtButtons: document.querySelectorAll('.fmt-btn'),
  langButtons: document.querySelectorAll('.lang-btn'),
  curveBox: document.getElementById('curve-box'),
  collectionSummaryBox: document.getElementById('collection-summary-box'),
  colSumCommon: document.getElementById('col-sum-common'),
  colSumLegend: document.getElementById('col-sum-legend'),
  colSumSummon: document.getElementById('col-sum-summon'),
  colSumSurplus: document.getElementById('col-sum-surplus'),
  btnColDiscord: document.getElementById('btn-col-discord'),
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
  deckTopRow: document.querySelector('.deck-top-row'),
  sharedHeaderBar: document.getElementById('shared-header-bar'),
  btnExitShare: document.getElementById('btn-exit-share'),
  sharedInstanceNotice: document.getElementById('shared-instance-notice'),
  sharedInstanceNoticeText: document.getElementById('shared-instance-notice-text'),
  btnDeckView: document.getElementById('btn-deck-view'),
  btnDeckDiyPlan: document.getElementById('btn-deck-diy-plan'),
  btnDeckShare: document.getElementById('btn-deck-share'),
  btnBo3Triptych: document.getElementById('btn-bo3-triptych'),
  btnToggleDeck: document.getElementById('btn-toggle-deck'),
  btnClearDeck: document.getElementById('btn-clear-deck'),
  confirmClearDialog: document.getElementById('confirm-clear-dialog'),
  confirmClearTitle: document.getElementById('confirm-clear-title'),
  confirmClearDesc: document.getElementById('confirm-clear-desc'),
  btnShare: document.getElementById('btn-share'),
  btnRules: document.getElementById('btn-rules'),
  btnOnboarding: document.getElementById('btn-onboarding'),
  btnDiyPlan: document.getElementById('btn-diy-plan'),
  btnHeaderMenu: document.getElementById('btn-header-menu'),
  headerMenuPanel: document.getElementById('header-menu-panel'),
  btnToggleFilters: document.getElementById('btn-toggle-filters'),
  headerControls: document.getElementById('header-controls'),
  toolbar: document.querySelector('.toolbar'),
  filtersDrawer: document.getElementById('filters-drawer'),
  cardDialog: document.getElementById('card-dialog'),
  modalImg: document.getElementById('modal-card-img'),
  modalTitle: document.getElementById('modal-card-title'),
  modalBadges: document.getElementById('modal-card-badges'),
  modalSkill: document.getElementById('modal-card-skill'),
  modalZoneMatrix: document.getElementById('modal-zone-matrix'),
  modalZone: document.getElementById('modal-card-zone'),
  modalRuleNote: document.getElementById('modal-card-rule-note'),
  modalDiyBox: document.getElementById('modal-diy-box'),
  modalDiyQty: document.getElementById('modal-diy-qty'),
  modalDiyAdd: document.getElementById('modal-diy-add'),
  modalDiyRemove: document.getElementById('modal-diy-remove'),
  modalBtnAdd: document.getElementById('modal-btn-add'),
  modalBtnRemove: document.getElementById('modal-btn-remove'),
  modalBtnPrev: document.getElementById('modal-btn-prev'),
  modalBtnNext: document.getElementById('modal-btn-next'),
  modalNavPos: document.getElementById('modal-nav-pos'),
  ioDialog: document.getElementById('io-dialog'),
  ioDialogBody: document.getElementById('io-dialog-body'),
  btnIo: document.getElementById('btn-io'),
  rulesDialog: document.getElementById('rules-dialog'),
  rulesDialogBody: document.getElementById('rules-dialog-body'),
  bo3TriptychDialog: document.getElementById('bo3-triptych-dialog'),
  bo3TriptychBody: document.getElementById('bo3-triptych-body'),
  diyPlanDialog: document.getElementById('diy-plan-dialog'),
  diyPlanBody: document.getElementById('diy-plan-body'),
  printSheet: document.getElementById('print-sheet'),
  onboardingOverlay: document.getElementById('onboarding-overlay'),
  backupBar: document.getElementById('backup-bar'),
  backupStatusText: document.getElementById('backup-status-text'),
  btnQuickBackup: document.getElementById('btn-quick-backup'),
  shareDialog: document.getElementById('share-dialog'),
  shareDialogBody: document.getElementById('share-dialog-body'),
  shareImportDialog: document.getElementById('share-import-dialog'),
  shareImportDesc: document.getElementById('share-import-desc'),
  shareImportFeasibility: document.getElementById('share-import-feasibility'),
  shareImportFeasibilityText: document.getElementById('share-import-feasibility-text'),
  shareImportPreview: document.getElementById('share-import-preview'),
  btnCloseShareImport: document.getElementById('btn-close-share-import'),
  btnDismissShare: document.getElementById('btn-dismiss-share'),
  btnAcceptShare: document.getElementById('btn-accept-share'),
};

let onboardingCtrl = null;
let pendingConfirmAction = 'clear';

function isMobileViewport() {
  return window.matchMedia('(max-width: 900px)').matches;
}

function renderRulesDialogContent() {
  if (!dom.rulesDialogBody) return;
  const existingSearch = dom.rulesDialogBody.querySelector('#glossary-search');
  if (existingSearch) {
    state.rulesSearchQuery = existingSearch.value;
  }
  renderRulesModal(dom.rulesDialogBody, {
    activeTab: state.rulesActiveTab,
    keywordFilter: state.filters.keyword,
    searchQuery: state.rulesSearchQuery,
    t,
    onTabChange: (tabId) => {
      state.rulesActiveTab = tabId;
    },
    onSelectKeyword: (kw, { closeDialog = true } = {}) => {
      state.filters.keyword = kw || 'all';
      if (dom.filterKeyword) dom.filterKeyword.value = state.filters.keyword;
      if (state.filters.keyword !== 'all') {
        state.deckView = false;
      }
      renderCatalog();
      renderDeckPanel();
      syncGlossaryFilter(dom.rulesDialogBody, state.filters.keyword, undefined, t);
      if (closeDialog && dom.rulesDialog?.open) {
        dom.rulesDialog.close();
      }
    },
  });
}

function applyLanguage() {
  document.documentElement.lang = state.lang;
  document.title = t('pageTitle');

  dom.langButtons.forEach((b) => b.classList.toggle('is-active', b.dataset.lang === state.lang));

  document.querySelectorAll('[data-i18n]').forEach((el) => {
    const key = el.dataset.i18n;
    const val = t(key);
    if (typeof val === 'string') {
      el.textContent = val;
    }
  });

  dom.searchInput.placeholder = t('searchPlaceholder');
  dom.deckNameInput.placeholder = t('deckNamePlaceholder');
  renderRulesDialogContent();
  onboardingCtrl?.refresh();

  // Dynamic bilingual ARIA labels
  document.querySelector('.skip-links')?.setAttribute('aria-label', t('skipLinksAria'));
  document.getElementById('catalog-panel')?.setAttribute('aria-label', t('catalogPanelAria'));
  dom.deckPanel?.setAttribute('aria-label', t('deckPanelAria'));
  document.querySelector('.space-switch')?.setAttribute('aria-label', t('spaceGroupAria'));
  document.querySelector('.lang-switch')?.setAttribute('aria-label', t('langGroupAria'));
  dom.deckSubmodeBar?.setAttribute('aria-label', t('fmtGroupAria'));
  dom.curveBox?.setAttribute('aria-label', t('curveBoxAria'));
  document.querySelector('.modal-nav')?.setAttribute('aria-label', t('cardNavAria'));
  dom.btnMobileGrid?.setAttribute('aria-label', t('mobileGridAria'));
  dom.btnMobileGrid.title = t('mobileGridAria');
  dom.btnMobileMenu?.setAttribute('aria-label', t('mobileMenuAria'));
  dom.filterType?.setAttribute('aria-label', t('lblType'));
  dom.filterRarity?.setAttribute('aria-label', t('lblRarity'));
  dom.filterPower?.setAttribute('aria-label', t('lblPower'));
  dom.filterKeyword?.setAttribute('aria-label', t('lblKeyword'));
  dom.sortBy?.setAttribute('aria-label', t('lblSort'));
  dom.filterCollection?.setAttribute('aria-label', t('lblCollectionFilter'));
  dom.btnClearDeck?.setAttribute('aria-label', t('btnClear'));
  dom.btnClearDeck.title = t('btnClear');
  if (dom.btnDeckDiyPlan) {
    dom.btnDeckDiyPlan.setAttribute('aria-label', t('btnDiyPlan'));
    dom.btnDeckDiyPlan.title = t('btnDiyPlan');
  }
  if (dom.btnDeckShare) {
    dom.btnDeckShare.setAttribute('aria-label', t('btnShare'));
    dom.btnDeckShare.title = t('btnShare');
  }
  if (dom.btnBo3Triptych) {
    dom.btnBo3Triptych.setAttribute('aria-label', t('btnBo3Triptych'));
    dom.btnBo3Triptych.title = t('btnBo3Triptych');
  }
  dom.deckSelector?.setAttribute('aria-label', t('selectDeckAria'));
  document.querySelectorAll('.dialog-close').forEach((btn) => {
    btn.setAttribute('aria-label', t('closeAria'));
  });
}

function loadState() {
  const savedLang = safeStorageGet(LANG_KEY);
  if (savedLang === 'en' || savedLang === 'fr') {
    state.lang = savedLang;
  }
  const savedCollapsed = safeStorageGet(DECK_COLLAPSED_KEY);
  state.deckCollapsed = savedCollapsed !== null ? savedCollapsed === 'true' : true;
  const savedCompact = safeStorageGet(COMPACT_CARDS_KEY);
  if (savedCompact !== null) state.compactCards = savedCompact === 'true';
  const savedSnap = safeStorageGet(MOBILE_SNAP_KEY);
  if (savedSnap !== null) state.mobileSnap = savedSnap === 'true';
  const savedShowStarters = safeStorageGet(SHOW_STARTERS_KEY);
  state.showStarterDecks = savedShowStarters !== null ? savedShowStarters === 'true' : true;
  const savedShowDiy = safeStorageGet(SHOW_DIY_KEY);
  state.showDiyFeatures = savedShowDiy !== null ? savedShowDiy === 'true' : true;
  state.lastExportAt = safeStorageGet(LAST_EXPORT_KEY) || null;

  try {
    const raw = safeStorageGet(STORAGE_KEY) || safeStorageGet(LEGACY_STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (!isPlainObject(parsed)) return;

    const cleanLib = sanitizeLibraryArray(parsed.library);
    if (parsed.schemaVersion === 2 && cleanLib) {
      state.library = cleanLib;
      state.activeLibraryId =
        typeof parsed.activeLibraryId === 'string' && cleanLib.some((d) => d.id === parsed.activeLibraryId)
          ? parsed.activeLibraryId
          : cleanLib[0].id;

      const cleanBo3 = sanitizeBo3LibraryArray(parsed.bo3Library);
      if (cleanBo3) {
        state.bo3Library = cleanBo3;
        state.activeBo3LibraryId =
          typeof parsed.activeBo3LibraryId === 'string' && cleanBo3.some((b) => b.id === parsed.activeBo3LibraryId)
            ? parsed.activeBo3LibraryId
            : cleanBo3[0].id;
      } else if (Array.isArray(parsed.bo3) && parsed.bo3.length === 3) {
        state.bo3Library[0].decks = parsed.bo3.map((m) => sanitizeCardMap(m, 99));
        if (Array.isArray(parsed.deckNames?.bo3)) {
          state.bo3Library[0].deckNames = [0, 1, 2].map((i) =>
            sanitizeName(parsed.deckNames.bo3[i], `Deck ${i + 1}`)
          );
        }
      }

      const cleanCols = sanitizeCollectionsArray(parsed.collections);
      if (cleanCols) {
        state.collections = cleanCols;
        const reqView = typeof parsed.activeCollectionView === 'string' ? parsed.activeCollectionView : 'main';
        state.activeCollectionView =
          reqView === '__missing__' || reqView === '__surplus__' || cleanCols.some((c) => c.id === reqView)
            ? reqView
            : 'main';
        if (isPlainObject(parsed.diyCollection) && Object.keys(getMainCollection().diyCollection).length === 0) {
          getMainCollection().diyCollection = sanitizeCardMap(parsed.diyCollection, 999);
        }
      } else if (isPlainObject(parsed.collection)) {
        state.collections[0].cards = sanitizeCardMap(parsed.collection, 999);
        state.collections[0].diyCollection = sanitizeCardMap(parsed.diyCollection, 999);
        if (parsed.deckNames?.collection) {
          state.collections[0].name = sanitizeName(parsed.deckNames.collection, 'My Collection');
        }
      }
      state.diyPlan = sanitizeDiyPlan(parsed.diyPlan, state.cardsById);
      state.includeDiyInFeasibility = Boolean(parsed.includeDiyInFeasibility);
      syncLibraryToStandard();
      syncBo3LibraryToActive();
      syncCollectionsToMain();
      return;
    }

    // Legacy v1/v4 migration (sanitized)
    const decksObj = isPlainObject(parsed.decks) ? parsed.decks : parsed;
    if (isPlainObject(decksObj.standard)) {
      const cleanStd = sanitizeCardMap(decksObj.standard, 99);
      state.decks.standard = cleanStd;
      state.library[0].cards = { ...cleanStd };
    }
    if (Array.isArray(decksObj.bo3) && decksObj.bo3.length === 3) {
      state.bo3Library[0].decks = decksObj.bo3.map((m) => sanitizeCardMap(m, 99));
    }
    if (isPlainObject(decksObj.collection)) {
      state.collections[0].cards = sanitizeCardMap(decksObj.collection, 999);
    }
    if (isPlainObject(parsed.deckNames)) {
      if (parsed.deckNames.standard) {
        state.library[0].name = sanitizeName(parsed.deckNames.standard, 'My Ragnarok Deck');
      }
      if (Array.isArray(parsed.deckNames.bo3)) {
        state.bo3Library[0].deckNames = [0, 1, 2].map((i) =>
          sanitizeName(parsed.deckNames.bo3[i], `Deck ${i + 1}`)
        );
      }
      if (parsed.deckNames.collection) {
        state.collections[0].name = sanitizeName(parsed.deckNames.collection, 'My Collection');
      }
    }
    syncLibraryToStandard();
    syncBo3LibraryToActive();
    syncCollectionsToMain();
  } catch {
    // Ignore corrupted storage
  }
}

function getActiveLibraryDeck() {
  return state.library.find((d) => d.id === state.activeLibraryId) || state.library[0];
}

function getActiveStarterPreview() {
  if (isSharedMode()) return null;
  if (state.format !== 'standard' || !state.showStarterDecks || !state.activeStarterId) return null;
  return state.starters.find((s) => s.id === state.activeStarterId) || null;
}

function isStarterPreviewActive() {
  return Boolean(getActiveStarterPreview());
}

function syncLibraryToStandard() {
  const active = getActiveLibraryDeck();
  if (active) {
    state.activeLibraryId = active.id;
    state.decks.standard = active.cards;
    state.deckNames.standard = active.name;
  }
}

function getActiveBo3Series() {
  return state.bo3Library.find((b) => b.id === state.activeBo3LibraryId) || state.bo3Library[0];
}

function syncBo3LibraryToActive() {
  const active = getActiveBo3Series();
  if (active) {
    state.activeBo3LibraryId = active.id;
    state.decks.bo3 = active.decks;
    state.deckNames.bo3 = active.deckNames;
  }
}

function getMainCollection() {
  return state.collections.find((c) => c.id === 'main') || state.collections[0];
}

function getActiveCollectionObj() {
  return state.collections.find((c) => c.id === state.activeCollectionView) || getMainCollection();
}

function getDiyTargetCollection() {
  if (
    state.format === 'collection' &&
    state.activeCollectionView !== '__missing__' &&
    state.activeCollectionView !== '__surplus__'
  ) {
    return getActiveCollectionObj();
  }
  return getMainCollection();
}

function syncCollectionsToMain() {
  const mainCol = getMainCollection();
  if (mainCol) {
    if (!isPlainObject(mainCol.diyCollection)) mainCol.diyCollection = {};
    state.decks.collection = mainCol.cards;
    state.decks.diyCollection = mainCol.diyCollection;
    state.deckNames.collection = mainCol.name;
  }
}

function computeAutoMapForCollection(colObj, viewType) {
  const mainCards = colObj?.cards || {};
  const mainDiy = colObj?.diyCollection || {};
  const out = {};
  for (const card of state.cards) {
    const official = mainCards[card.id] || 0;
    if (viewType === '__missing__') {
      const effective = getCombinedStock(mainCards, mainDiy, card.id, getEffectiveIncludeDiy());
      const target =
        state.filters.collection === 'std-ready'
          ? deckCopyLimit(card)
          : state.filters.collection === 'bo3-ready'
            ? bo3GlobalLimit(card)
            : state.filters.collection === 'both-ready'
              ? (isLegend(card) ? 3 : 6)
              : 1;
      if (effective < target) out[card.id] = target - effective;
    } else if (viewType === '__surplus__') {
      const limit = state.filters.collection === 'surplus-6' ? (isLegend(card) ? 3 : 6) : bo3GlobalLimit(card);
      if (official > limit) out[card.id] = official - limit;
    }
  }
  return out;
}

function getAutoCollectionMap(viewType) {
  return computeAutoMapForCollection(getMainCollection(), viewType);
}

function getCollectionSlicesForShare(collectionId) {
  const colObj = state.collections.find((c) => c.id === collectionId) || getMainCollection();
  return {
    collectionName: colObj.name || 'My Collection',
    ownedMap: sanitizeCardMap(colObj.cards, 999),
    missingMap: computeAutoMapForCollection(colObj, '__missing__'),
    surplusMap: computeAutoMapForCollection(colObj, '__surplus__'),
  };
}

function saveState() {
  if (isSharedMode()) return;
  syncLibraryToStandard();
  syncBo3LibraryToActive();
  syncCollectionsToMain();
  safeStorageSet(
    STORAGE_KEY,
    JSON.stringify({
      schemaVersion: 2,
      updatedAt: new Date().toISOString(),
      activeLibraryId: state.activeLibraryId,
      library: state.library,
      activeBo3LibraryId: state.activeBo3LibraryId,
      bo3Library: state.bo3Library,
      activeCollectionView: state.activeCollectionView,
      collections: state.collections,
      bo3: state.decks.bo3,
      collection: state.decks.collection,
      diyCollection: state.decks.diyCollection,
      diyPlan: state.diyPlan,
      includeDiyInFeasibility: state.includeDiyInFeasibility,
      deckNames: state.deckNames,
    })
  );
  renderBackupBar();
}

function hasAnyUserSavedData() {
  if (Object.values(getMainCollection().cards).some((q) => q > 0)) return true;
  if (Object.values(getMainCollection().diyCollection || {}).some((q) => q > 0)) return true;
  if (state.diyPlan.length > 0) return true;
  if (state.library.some((d) => Object.values(d.cards).some((q) => q > 0))) return true;
  if (state.bo3Library.some((b) => b.decks.some((d) => Object.values(d).some((q) => q > 0)))) return true;
  return false;
}

function renderBackupBar() {
  if (!dom.backupBar || !dom.backupStatusText) return;
  dom.backupBar.classList.remove('is-due', 'is-error');

  if (!state.storageOk) {
    dom.backupBar.classList.add('is-error');
    dom.backupStatusText.textContent = t('backupStorageWarn');
    return;
  }

  const hasData = hasAnyUserSavedData();
  if (!state.lastExportAt) {
    dom.backupStatusText.textContent = t('backupNever');
    if (hasData) dom.backupBar.classList.add('is-due');
    return;
  }

  const ts = Date.parse(state.lastExportAt);
  if (Number.isNaN(ts)) {
    dom.backupStatusText.textContent = t('backupNever');
    if (hasData) dom.backupBar.classList.add('is-due');
    return;
  }

  const days = Math.max(0, Math.floor((Date.now() - ts) / 86400000));
  dom.backupStatusText.textContent = days === 0 ? t('backupToday') : t('backupDaysAgo', days);
  if (hasData && days >= 7) dom.backupBar.classList.add('is-due');
}

function recordJsonExportTimestamp() {
  const iso = new Date().toISOString();
  state.lastExportAt = iso;
  safeStorageSet(LAST_EXPORT_KEY, iso);
  renderBackupBar();
}

function getActiveDeckMap() {
  if (state.format === 'collection') {
    if (state.activeCollectionView === '__missing__' || state.activeCollectionView === '__surplus__') {
      return getMainCollection().cards;
    }
    return getActiveCollectionObj().cards;
  }
  if (state.format === 'standard') {
    const starter = getActiveStarterPreview();
    if (starter) return sanitizeCardMap(getStarterMergedCards(starter), 99);
    return getActiveLibraryDeck().cards;
  }
  return state.decks.bo3[state.activeBo3Index];
}

function getBo3TotalCount(cardId) {
  return state.decks.bo3.reduce((sum, d) => sum + (d[cardId] || 0), 0);
}

function getBo3UsageForDeck(deck) {
  const fp = mainDeckFingerprint(deck.cards);
  const usedIn = [];
  if (!fp.length) return usedIn;
  for (const series of state.bo3Library) {
    const matched = [0, 1, 2].some((i) => fp === mainDeckFingerprint(series.decks[i]));
    if (matched) usedIn.push(series.name);
  }
  return usedIn;
}

function getOwnedStock(cardId) {
  return state.decks.collection[String(cardId)] || 0;
}

function getDiyStock(cardId) {
  return state.decks.diyCollection?.[String(cardId)] || 0;
}

function isDiyEnabled() {
  return Boolean(state.showDiyFeatures) && !isSharedMode();
}

function getEffectiveIncludeDiy() {
  return isDiyEnabled() && Boolean(state.includeDiyInFeasibility);
}

function getEffectiveStock(cardId) {
  return getCombinedStock(
    state.decks.collection,
    state.decks.diyCollection,
    cardId,
    getEffectiveIncludeDiy()
  );
}

function getUsedInFormat(cardId) {
  if (state.format === 'bo3') return getBo3TotalCount(cardId);
  if (state.format === 'standard') return getActiveDeckMap()[cardId] || 0;
  return 0;
}

function getFormatMissingCards() {
  const deckMaps = state.format === 'bo3'
    ? state.decks.bo3
    : state.format === 'standard'
      ? [getActiveDeckMap()]
      : [];
  return computeDeckFeasibility(
    deckMaps,
    state.cardsById,
    getMainCollection().cards,
    getMainCollection().diyCollection,
    { includeDiy: getEffectiveIncludeDiy(), rdNum }
  ).missing;
}

function canAddCard(card) {
  if (isSharedMode()) {
    return { ok: false, reason: t('sharedReadOnlyMsg') };
  }
  if (state.format === 'collection') {
    return { ok: true, reason: '' };
  }
  if (isStarterPreviewActive()) {
    return { ok: false, reason: t('starterReadOnlyMsg') };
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

  if (state.filters.limitCollection) {
    const owned = getEffectiveStock(card.id);
    const used = getUsedInFormat(card.id);
    if (used >= owned) {
      return { ok: false, reason: t('limitCollectionMsg', owned) };
    }
  }

  return { ok: true, reason: '' };
}

function selectStarterInStandard(starter) {
  if (!starter || !starter.id) return;
  state.activeStarterId = starter.id;
  state.deckFormat = 'standard';
  state.format = 'standard';
  renderAll();
}

function createNewDeck() {
  if (isSharedMode()) return;
  const num = state.library.length + 1;
  const newId = `deck_${Date.now()}`;
  const name = `${t('newDeckBase')} ${num}`;
  state.library.push({ id: newId, name, cards: {} });
  state.activeStarterId = null;
  state.activeLibraryId = newId;
  state.deckView = false;
  saveState();
  renderAll();
  dom.deckNameInput.focus();
  dom.deckNameInput.select();
}

function duplicateActiveDeck() {
  if (isSharedMode()) return;
  const starter = getActiveStarterPreview();
  const newId = `deck_${Date.now()}`;
  if (starter) {
    const baseName = sanitizeName(getStarterName(starter, state.lang), starter.id);
    state.library.push({
      id: newId,
      name: baseName.slice(0, 40),
      cards: sanitizeCardMap(getStarterMergedCards(starter), 99),
    });
    state.activeStarterId = null;
  } else {
    const src = getActiveLibraryDeck();
    state.library.push({
      id: newId,
      name: `${src.name} ${t('copySuffix')}`.slice(0, 40),
      cards: { ...src.cards },
    });
  }
  state.activeLibraryId = newId;
  saveState();
  renderAll();
}

function deleteActiveDeck() {
  if (isSharedMode()) return;
  if (state.library.length <= 1) return;
  const idx = state.library.findIndex((d) => d.id === state.activeLibraryId);
  state.library.splice(idx, 1);
  state.activeLibraryId = state.library[Math.max(0, idx - 1)].id;
  saveState();
  renderAll();
}

function createNewBo3Series() {
  if (isSharedMode()) return;
  const num = state.bo3Library.length + 1;
  const newId = `bo3_${Date.now()}`;
  state.bo3Library.push({
    id: newId,
    name: `${t('newBo3Base')} ${num}`,
    decks: [{}, {}, {}],
    deckNames: ['Deck 1 — Aggro', 'Deck 2 — Control', 'Deck 3 — Combo'],
  });
  state.activeBo3LibraryId = newId;
  state.activeBo3Index = 0;
  saveState();
  renderAll();
}

function duplicateActiveBo3Series() {
  if (isSharedMode()) return;
  const src = getActiveBo3Series();
  const newId = `bo3_${Date.now()}`;
  state.bo3Library.push({
    id: newId,
    name: `${src.name} ${t('copySuffix')}`.slice(0, 40),
    decks: src.decks.map((d) => ({ ...d })),
    deckNames: [...src.deckNames],
  });
  state.activeBo3LibraryId = newId;
  saveState();
  renderAll();
}

function deleteActiveBo3Series() {
  if (isSharedMode()) return;
  if (state.bo3Library.length <= 1) return;
  const idx = state.bo3Library.findIndex((b) => b.id === state.activeBo3LibraryId);
  state.bo3Library.splice(idx, 1);
  state.activeBo3LibraryId = state.bo3Library[Math.max(0, idx - 1)].id;
  saveState();
  renderAll();
}

function createNewCollection(initialCards = {}, initialDiy = {}) {
  if (isSharedMode()) return;
  const num = state.collections.length + 1;
  const newId = `col_${Date.now()}`;
  state.collections.push({
    id: newId,
    name: `${t('newCollectionBase')} ${num}`,
    cards: sanitizeCardMap(initialCards, 999),
    diyCollection: sanitizeCardMap(initialDiy, 999),
  });
  state.activeCollectionView = newId;
  saveState();
  renderAll();
  dom.deckNameInput.focus();
  dom.deckNameInput.select();
}

function duplicateActiveCollection() {
  if (isSharedMode()) return;
  let cardsToCopy;
  let diyToCopy = {};
  let baseName;
  if (state.activeCollectionView === '__missing__' || state.activeCollectionView === '__surplus__') {
    cardsToCopy = getAutoCollectionMap(state.activeCollectionView);
    baseName = state.activeCollectionView === '__missing__' ? t('colAutoMissing') : t('colAutoSurplus');
  } else {
    const src = getActiveCollectionObj();
    cardsToCopy = { ...src.cards };
    diyToCopy = sanitizeCardMap(src.diyCollection, 999);
    baseName = src.name;
  }
  const newId = `col_${Date.now()}`;
  state.collections.push({
    id: newId,
    name: `${baseName} ${t('copySuffix')}`.slice(0, 40),
    cards: cardsToCopy,
    diyCollection: diyToCopy,
  });
  state.activeCollectionView = newId;
  saveState();
  renderAll();
}

function deleteActiveCollection() {
  if (isSharedMode()) return;
  if (state.activeCollectionView === 'main' || state.activeCollectionView.startsWith('__')) return;
  const idx = state.collections.findIndex((c) => c.id === state.activeCollectionView);
  if (idx <= 0) return;
  state.collections.splice(idx, 1);
  state.activeCollectionView = 'main';
  saveState();
  renderAll();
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

function expandDeckPanelIfCollapsed() {
  if (state.format !== 'collection' && !isSharedMode() && !isMobileViewport() && state.deckCollapsed) {
    state.deckCollapsed = false;
    safeStorageSet(DECK_COLLAPSED_KEY, 'false');
    document.body.classList.remove('is-controls-compact');
    document.documentElement.style.removeProperty('--toolbar-hold');
  }
}

function addCard(cardId) {
  if (isSharedMode()) return;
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

  expandDeckPanelIfCollapsed();
  saveState();
  renderAll();
}

function removeCard(cardId) {
  if (isSharedMode() || isStarterPreviewActive()) return;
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
  expandDeckPanelIfCollapsed();
  saveState();
  renderAll();
}

function getFilteredSortedCards() {
  const q = state.filters.search.trim().toLowerCase();
  dom.deckFormatDesc.hidden = !dom.deckFormatDesc.textContent;

  const activeDeck = getActiveDeckMap();
  const filtered = state.cards.filter((c) => {
    if (state.deckView) {
      return (activeDeck[c.id] || 0) > 0;
    }
    if (state.filters.hideSummon && isSummon(c)) return false;
    if (q) {
      const inName = c.name.toLowerCase().includes(q);
      const inSkill = (c.skill || '').toLowerCase().includes(q);
      const inRd =
        String(c.id).toLowerCase().includes(q) ||
        (c.rd_code || '').toLowerCase().includes(q) ||
        String(c.numeric_id || '').includes(q) ||
        (c.nfc_hex || '').toLowerCase().includes(q);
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
    if (state.format !== 'collection' && state.filters.onlyOwned) {
      const owned = getEffectiveStock(c.id);
      if (owned <= 0) return false;
      if (state.filters.limitCollection && getUsedInFormat(c.id) >= owned && (activeDeck[c.id] || 0) === 0) {
        return false;
      }
    }
    if (state.format === 'collection') {
      if (isSharedMode()) {
        if ((activeDeck[c.id] || 0) <= 0) return false;
      } else if (state.activeCollectionView === '__missing__' || state.activeCollectionView === '__surplus__') {
        const autoMap = getAutoCollectionMap(state.activeCollectionView);
        if (!autoMap[c.id]) return false;
      } else if (state.filters.collection !== 'all') {
        const qty = activeDeck[c.id] || 0;
        const leg = isLegend(c);
        switch (state.filters.collection) {
          case 'owned': if (qty < 1) return false; break;
          case 'missing': if (qty !== 0) return false; break;
          case 'std-ready': if (qty < (leg ? 1 : 2)) return false; break;
          case 'bo3-ready': if (qty < (leg ? 2 : 4)) return false; break;
          case 'both-ready': if (qty < (leg ? 3 : 6)) return false; break;
          case 'surplus-bo3': if (qty <= (leg ? 2 : 4)) return false; break;
          case 'surplus-6': if (qty <= (leg ? 3 : 6)) return false; break;
        }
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

function makeIcon(name, extraClass = '') {
  const span = document.createElement('span');
  span.className = extraClass ? `material-symbols-outlined ${extraClass}` : 'material-symbols-outlined';
  span.setAttribute('aria-hidden', 'true');
  span.textContent = name;
  return span;
}

function formatTypeLabel(type) {
  if (type === '1') return t('rankLabel', 1);
  if (type === '2') return t('rankLabel', 2);
  if (type === '3') return t('rankLabel', 3);
  if (type === 'replace') return t('optRep');
  if (type === 'replace summon') return `${t('optRep')} · Summon`;
  const n = parseInt(type, 10);
  if (n) return `${t('rankLabel', n)} · Summon`;
  return type;
}

function renderCatalog() {
  if (!state.cardsLoaded) {
    dom.resultsCount.textContent = t('loadingCatalog');
    return;
  }
  const list = getFilteredSortedCards();
  dom.deckFormatDesc.hidden = !dom.deckFormatDesc.textContent;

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

    thumbBtn.append(img);

    if (state.deckView && inDeck > 0) {
      const qtyPill = document.createElement('span');
      qtyPill.className = 'deck-qty-pill';
      qtyPill.textContent = `${inDeck}×`;
      thumbBtn.append(qtyPill);
    }

    if (state.format === 'collection') {
      const bo3Max = bo3GlobalLimit(card);
      const sharedCol = isSharedMode() ? getActiveCollectionObj() : null;
      if (sharedCol?.sliceKind === 'surplus' && inDeck > 0) {
        const surPill = document.createElement('span');
        surPill.className = 'surplus-pill';
        surPill.textContent = t('surplusTag', inDeck);
        thumbBtn.append(surPill);
      } else if (sharedCol?.sliceKind !== 'missing' && inDeck > bo3Max) {
        const surPill = document.createElement('span');
        surPill.className = 'surplus-pill';
        surPill.textContent = t('surplusTag', inDeck - bo3Max);
        thumbBtn.append(surPill);
      }
      if (!state.deckView && isDiyEnabled()) {
        const targetCol = state.activeCollectionView.startsWith('__') ? getMainCollection() : getActiveCollectionObj();
        const diyQty = targetCol.diyCollection?.[card.id] || 0;
        const badgeText = formatDiyStockBadge(inDeck, diyQty);
        if (badgeText) {
          const diyBadge = document.createElement('span');
          diyBadge.className = 'diy-stock-badge';
          diyBadge.title = t('diyStockTooltip', inDeck, diyQty);
          diyBadge.append(makeIcon('memory', 'diy-badge-icon'), document.createTextNode(badgeText));
          thumbBtn.append(diyBadge);
        }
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
      rankPill.appendChild(makeIcon('autorenew'));
    } else if (card.type.includes('replace')) {
      rankPill.append(makeIcon('autorenew'), makeIcon('star'));
    } else {
      const count = parseInt(card.type, 10) || 0;
      for (let i = 0; i < count; i += 1) {
        const dot = document.createElement('span');
        dot.className = 'rank-dot';
        rankPill.appendChild(dot);
      }
      rankPill.appendChild(makeIcon('star'));
    }

    const powerPill = document.createElement('span');
    powerPill.className = 'power-pill-sm';
    powerPill.append(makeIcon('bolt'), document.createTextNode(String(card.power)));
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
    btnRem.appendChild(makeIcon('remove'));
    btnRem.disabled = inDeck === 0 || isStarterPreviewActive() || isSharedMode();
    btnRem.setAttribute('aria-label', t('remAria', card.name));
    btnRem.addEventListener('click', () => removeCard(card.id));

    const readout = document.createElement('span');
    readout.className = 'qty-readout';
    if (state.format === 'collection') {
      if (isSharedMode()) {
        const sliceKind = getActiveCollectionObj()?.sliceKind;
        if (sliceKind === 'missing') readout.textContent = `\u2212${inDeck}`;
        else if (sliceKind === 'surplus') readout.textContent = `+${inDeck}`;
        else readout.textContent = `${inDeck}\u00d7`;
      } else if (state.activeCollectionView === '__missing__' || state.activeCollectionView === '__surplus__') {
        const autoQty = getAutoCollectionMap(state.activeCollectionView)[card.id] || 0;
        const tag = state.activeCollectionView === '__missing__' ? `\u2212${autoQty}` : `+${autoQty}`;
        readout.textContent = `${inDeck}\u00d7 (${tag})`;
      } else {
        readout.textContent = `${inDeck}\u00d7`;
      }
    } else if (isSharedMode()) {
      const used = getUsedInFormat(card.id);
      readout.textContent = state.format === 'bo3'
        ? `${inDeck}/${perDeckMax} (BO3: ${used}/${bo3GlobalLimit(card)})`
        : `${inDeck} / ${perDeckMax}`;
    } else {
      const official = getOwnedStock(card.id);
      const diy = getDiyStock(card.id);
      const owned = getEffectiveStock(card.id);
      const used = getUsedInFormat(card.id);
      const short = used > owned;
      readout.textContent = state.format === 'bo3'
        ? `${inDeck}/${perDeckMax} (BO3: ${used}/${bo3GlobalLimit(card)})`
        : `${inDeck} / ${perDeckMax}`;

      const stockChip = document.createElement('span');
      stockChip.className = `stock-chip ${short ? 'is-short' : owned === 0 ? 'is-empty' : 'is-ok'}`;
      if (getEffectiveIncludeDiy() && diy > 0) {
        stockChip.title = short
          ? `${used} / ${owned} (${t('diyStockTooltip', official, diy)})`
          : t('diyStockTooltip', official, diy);
      } else {
        stockChip.title = short ? `${used} / ${owned}` : t('stockLabel', owned);
      }
      const stockIcon = document.createElement('span');
      stockIcon.className = 'material-symbols-outlined stock-icon';
      stockIcon.setAttribute('aria-hidden', 'true');
      stockIcon.textContent = 'inventory_2';
      stockChip.append(stockIcon, document.createTextNode(String(owned)));
      readout.appendChild(document.createTextNode(' '));
      readout.appendChild(stockChip);
    }

    const btnAdd = document.createElement('button');
    btnAdd.type = 'button';
    btnAdd.className = 'qty-btn add';
    btnAdd.appendChild(makeIcon('add'));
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

function closeDeckSelectorMenu() {
  dom.deckSelectorMenu.hidden = true;
  dom.deckSelector.setAttribute('aria-expanded', 'false');
}

function renderDeckSelectorMenu() {
  const isBo3 = state.format === 'bo3';
  const isCol = state.format === 'collection';
  const rows = [];

  const makeRow = ({ name, countText, selected, editable, onSelect, onRename }) => {
    const row = document.createElement('div');
    row.className = `deck-menu-row${selected ? ' is-selected' : ''}`;

    const selectBtn = document.createElement('button');
    selectBtn.type = 'button';
    selectBtn.className = 'deck-menu-select-btn';

    const nameSpan = document.createElement('span');
    nameSpan.className = 'deck-menu-name';
    nameSpan.textContent = name;
    selectBtn.appendChild(nameSpan);

    if (countText) {
      const countSpan = document.createElement('span');
      countSpan.className = 'deck-menu-count';
      countSpan.textContent = countText;
      selectBtn.appendChild(countSpan);
    }

    selectBtn.addEventListener('click', () => {
      onSelect();
      closeDeckSelectorMenu();
    });
    row.appendChild(selectBtn);

    if (editable) {
      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'deck-menu-edit-btn';
      const renameLbl = t('renameItemAria', name);
      editBtn.title = renameLbl;
      editBtn.setAttribute('aria-label', renameLbl);
      editBtn.appendChild(makeIcon('edit'));

      editBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const input = document.createElement('input');
        input.type = 'text';
        input.className = 'deck-inline-input';
        input.maxLength = 40;
        input.value = name;
        let done = false;
        const commit = (save) => {
          if (done) return;
          done = true;
          if (save) {
            const nextName = input.value.trim();
            if (nextName) onRename(nextName);
          }
          renderAll();
        };
        input.addEventListener('keydown', (ke) => {
          if (ke.key === 'Enter') {
            ke.preventDefault();
            commit(true);
          } else if (ke.key === 'Escape') {
            ke.preventDefault();
            commit(false);
          }
        });
        input.addEventListener('blur', () => commit(true));
        input.addEventListener('click', (ce) => ce.stopPropagation());
        row.replaceChildren(input);
        input.focus();
        input.select();
      });
      row.appendChild(editBtn);
    }
    return row;
  };

  const shared = isSharedMode();

  if (isCol) {
    for (const c of state.collections) {
      const count = Object.values(c.cards).filter((q) => q > 0).length;
      rows.push(
        makeRow({
          name: c.name,
          countText: `(${count})`,
          selected: state.activeCollectionView === c.id,
          editable: !shared,
          onSelect: () => {
            state.activeCollectionView = c.id;
            saveState();
            renderAll();
          },
          onRename: (nextName) => {
            c.name = nextName;
            saveState();
          },
        })
      );
    }
    if (!shared) {
      rows.push(
        makeRow({
          name: t('colAutoMissing'),
          selected: state.activeCollectionView === '__missing__',
          editable: false,
          onSelect: () => {
            state.activeCollectionView = '__missing__';
            saveState();
            renderAll();
          },
        }),
        makeRow({
          name: t('colAutoSurplus'),
          selected: state.activeCollectionView === '__surplus__',
          editable: false,
          onSelect: () => {
            state.activeCollectionView = '__surplus__';
            saveState();
            renderAll();
          },
        }),
        makeRow({
          name: t('newCollectionOption'),
          selected: false,
          editable: false,
          onSelect: () => createNewCollection(),
        })
      );
    }
  } else if (isBo3) {
    for (const b of state.bo3Library) {
      const ready = b.decks.filter((d) => getDeckCounts(d).mainCount === 16).length;
      rows.push(
        makeRow({
          name: b.name,
          countText: `${ready}/3`,
          selected: state.activeBo3LibraryId === b.id,
          editable: !shared,
          onSelect: () => {
            state.activeBo3LibraryId = b.id;
            if (shared) state.activeBo3Index = 0;
            syncBo3LibraryToActive();
            saveState();
            renderAll();
          },
          onRename: (nextName) => {
            b.name = nextName;
            saveState();
          },
        })
      );
    }
    if (!shared) {
      rows.push(
        makeRow({
          name: t('newBo3Option'),
          selected: false,
          editable: false,
          onSelect: () => createNewBo3Series(),
        })
      );
    }
  } else {
    const starterPreview = getActiveStarterPreview();
    for (const d of state.library) {
      const { mainCount } = getDeckCounts(d.cards);
      rows.push(
        makeRow({
          name: d.name,
          countText: `${mainCount}/16`,
          selected: !starterPreview && state.activeLibraryId === d.id,
          editable: false,
          onSelect: () => {
            state.activeStarterId = null;
            state.activeLibraryId = d.id;
            syncLibraryToStandard();
            saveState();
            renderAll();
          },
          onRename: (nextName) => {
            d.name = nextName;
            saveState();
          },
        })
      );
    }
    if (!shared) {
      rows.push(
        makeRow({
          name: t('newDeckOption'),
          selected: false,
          editable: false,
          onSelect: () => createNewDeck(),
        })
      );
      if (state.showStarterDecks && state.starters.length > 0) {
        const secHeader = document.createElement('div');
        secHeader.className = 'deck-menu-section-label';
        secHeader.textContent = t('starterMenuHeader');
        rows.push(secHeader);
        for (const starter of state.starters) {
          rows.push(
            makeRow({
              name: getStarterName(starter, state.lang),
              countText: '16/16',
              selected: starterPreview?.id === starter.id,
              editable: false,
              onSelect: () => selectStarterInStandard(starter),
            })
          );
        }
      }
    }
  }

  dom.deckSelectorMenu.replaceChildren(...rows);
}

function renderDeckPanel() {
  const shared = isSharedMode();
  const isBo3 = state.format === 'bo3';
  const isCol = state.format === 'collection';
  const isAutoCol = isCol && state.activeCollectionView.startsWith('__');

  if (shared && state.sharedSession.hasCollection) {
    const colName = state.sharedSession.collectionName;
    for (const c of state.collections) {
      if (c.sliceKind === 'owned') c.name = t('shareSliceOwned', colName);
      else if (c.sliceKind === 'missing') c.name = t('shareSliceMissing', colName);
      else if (c.sliceKind === 'surplus') c.name = t('shareSliceSurplus', colName);
    }
  }

  if (dom.sharedHeaderBar) dom.sharedHeaderBar.hidden = !shared;
  if (dom.sharedInstanceNotice) {
    dom.sharedInstanceNotice.hidden = !shared;
    if (shared && dom.sharedInstanceNoticeText) {
      dom.sharedInstanceNoticeText.textContent = t('sharedInstanceNotice');
    }
  }
  if (dom.btnOnboarding) dom.btnOnboarding.hidden = shared;
  if (dom.btnDiyPlan) dom.btnDiyPlan.hidden = !isDiyEnabled();
  if (dom.btnShare) dom.btnShare.hidden = shared;
  if (dom.btnIo) dom.btnIo.hidden = shared;
  const starterToggleLabel = dom.toggleStarterDecks?.closest('label');
  if (starterToggleLabel) starterToggleLabel.hidden = shared;
  const diyToggleLabel = dom.toggleDiyFeatures?.closest('label');
  if (diyToggleLabel) diyToggleLabel.hidden = shared;

  dom.spaceButtons.forEach((b) => {
    if (b.dataset.space === 'decks') {
      b.hidden = shared && !state.sharedSession.hasDecks;
    } else if (b.dataset.space === 'collection') {
      b.hidden = shared && !state.sharedSession.hasCollection;
    }
    b.classList.toggle('is-active', b.dataset.space === (isCol ? 'collection' : 'decks'));
  });
  dom.deckSubmodeBar.hidden = isCol || (shared && (!state.sharedSession.hasStandard || !state.sharedSession.hasBo3));
  dom.multiDeckBar.hidden = false;
  dom.deckPanel?.classList.toggle('is-collection', isCol);
  dom.deckPanel?.classList.toggle('is-bo3', isBo3);
  if (dom.deckTopRow && dom.multiDeckBar) {
    if (isCol) {
      if (dom.multiDeckBar.parentElement !== dom.deckTopRow) {
        dom.deckTopRow.prepend(dom.multiDeckBar);
      }
    } else if (dom.multiDeckBar.parentElement === dom.deckTopRow) {
      const insertAfter = dom.sharedInstanceNotice || dom.deckTopRow;
      insertAfter.after(dom.multiDeckBar);
    }
  }
  dom.bo3Tabs.hidden = !isBo3;
  if ((!isBo3 || (state.deckCollapsed && !dom.filtersDrawer?.classList.contains('is-open')) || shared) && dom.bo3SlotMenu) {
    dom.bo3SlotMenu.hidden = true;
  }
  dom.deckTitleWrap.hidden = isCol;
  if (dom.btnEditBo3Name) {
    const starterActive = Boolean(getActiveStarterPreview());
    dom.btnEditBo3Name.hidden = isCol || shared || starterActive;
    const curName = isBo3
      ? (state.deckNames.bo3[state.activeBo3Index] || `Deck ${state.activeBo3Index + 1}`)
      : (getActiveLibraryDeck().name || t('defaultDeckName'));
    const renameLbl = t('renameItemAria', curName);
    dom.btnEditBo3Name.setAttribute('aria-label', renameLbl);
    dom.btnEditBo3Name.title = renameLbl;
  }
  if (dom.deckNameInput && dom.deckNameInput.dataset.editing !== 'true') {
    dom.deckNameInput.readOnly = true;
    dom.deckNameInput.tabIndex = -1;
  }
  dom.deckStats.hidden = false;
  dom.collectionFilterField.hidden = !isCol || shared;
  dom.wrapHideSummon.hidden = false;
  dom.wrapOnlyOwned.hidden = isCol || shared;
  dom.wrapLimitCollection.hidden = isCol || shared;
  dom.btnDeckView.hidden = isCol;
  if (dom.btnBo3Triptych) dom.btnBo3Triptych.hidden = !isBo3;
  if (dom.btnDeckDiyPlan) {
    const diyOn = isDiyEnabled();
    dom.btnDeckDiyPlan.hidden = !diyOn;
    if (isCol && dom.btnColDiscord) {
      if (dom.btnDeckDiyPlan.parentElement !== dom.collectionSummaryBox) {
        dom.btnColDiscord.before(dom.btnDeckDiyPlan);
      }
      dom.btnDeckDiyPlan.classList.add('col-diy-plan-btn');
    } else if (dom.diyFeasibilityControl) {
      if (dom.btnDeckDiyPlan.parentElement !== dom.diyFeasibilityControl) {
        dom.diyFeasibilityControl.appendChild(dom.btnDeckDiyPlan);
      }
      dom.btnDeckDiyPlan.classList.remove('col-diy-plan-btn');
    }
  }
  if (dom.btnDeckShare) dom.btnDeckShare.hidden = shared;
  if (dom.btnClearDeck) dom.btnClearDeck.hidden = shared;
  dom.btnNewDeck.hidden = shared;
  dom.btnDupDeck.hidden = shared;
  dom.btnDelDeck.hidden = shared;
  if (dom.diyFeasibilityControl) dom.diyFeasibilityControl.hidden = isCol || !isDiyEnabled();
  if (dom.backupBar) dom.backupBar.hidden = shared;
  dom.curveBox.hidden = isCol;
  dom.collectionSummaryBox.hidden = !isCol;

  dom.toggleOnlyOwned.checked = state.filters.onlyOwned;
  dom.toggleLimitCollection.checked = state.filters.limitCollection;
  if (dom.toggleIncludeDiy) dom.toggleIncludeDiy.checked = state.includeDiyInFeasibility;
  if (dom.toggleStarterDecks) dom.toggleStarterDecks.checked = state.showStarterDecks;
  if (dom.toggleDiyFeatures) dom.toggleDiyFeatures.checked = state.showDiyFeatures;

  if (isCol) {
    if (state.activeCollectionView === '__missing__') {
      dom.deckSelectorLabel.textContent = t('colAutoMissing');
    } else if (state.activeCollectionView === '__surplus__') {
      dom.deckSelectorLabel.textContent = t('colAutoSurplus');
    } else {
      const colObj = getActiveCollectionObj();
      const count = Object.values(colObj.cards).filter((q) => q > 0).length;
      dom.deckSelectorLabel.textContent = `${colObj.name} (${count})`;
    }
    dom.btnDelDeck.disabled = state.activeCollectionView === 'main' || isAutoCol;
    dom.btnNewDeck.title = t('newColAria');
    dom.btnNewDeck.setAttribute('aria-label', t('newColAria'));
    dom.btnDupDeck.title = t('dupColAria');
    dom.btnDupDeck.setAttribute('aria-label', t('dupColAria'));
    dom.btnDelDeck.title = t('delColAria');
    dom.btnDelDeck.setAttribute('aria-label', t('delColAria'));
  } else if (isBo3) {
    const b = getActiveBo3Series();
    const ready = b.decks.filter((d) => getDeckCounts(d).mainCount === 16).length;
    dom.deckSelectorLabel.textContent = `${b.name} (${ready}/3)`;
    dom.btnDelDeck.disabled = state.bo3Library.length <= 1;
    dom.btnNewDeck.title = t('newBo3Aria');
    dom.btnNewDeck.setAttribute('aria-label', t('newBo3Aria'));
    dom.btnDupDeck.title = t('dupBo3Aria');
    dom.btnDupDeck.setAttribute('aria-label', t('dupBo3Aria'));
    dom.btnDelDeck.title = t('delBo3Aria');
    dom.btnDelDeck.setAttribute('aria-label', t('delBo3Aria'));
  } else {
    const starterPreview = getActiveStarterPreview();
    if (starterPreview) {
      dom.deckSelectorLabel.textContent = `${getStarterName(starterPreview, state.lang)} (16/16)`;
      dom.btnDelDeck.disabled = true;
    } else {
      const d = getActiveLibraryDeck();
      const { mainCount } = getDeckCounts(d.cards);
      dom.deckSelectorLabel.textContent = `${d.name} (${mainCount}/16)`;
      dom.btnDelDeck.disabled = state.library.length <= 1;
    }
    dom.btnNewDeck.title = t('newDeckAria');
    dom.btnNewDeck.setAttribute('aria-label', t('newDeckAria'));
    dom.btnDupDeck.title = t('dupDeckAria');
    dom.btnDupDeck.setAttribute('aria-label', t('dupDeckAria'));
    dom.btnDelDeck.title = t('delDeckAria');
    dom.btnDelDeck.setAttribute('aria-label', t('delDeckAria'));
  }

  if (!dom.deckSelectorMenu.hidden) {
    renderDeckSelectorMenu();
  }

  document.body.classList.toggle('is-mobile-snap', state.mobileSnap);
  dom.toggleMobileSnap.checked = state.mobileSnap;
  dom.btnMobileGrid.classList.toggle('is-active-view', !state.mobileSnap);
  dom.btnMobileGrid.setAttribute('aria-pressed', String(!state.mobileSnap));

  dom.workspace.classList.toggle('is-deck-collapsed', state.deckCollapsed);
  dom.deckPanel.classList.toggle('is-collapsed', state.deckCollapsed);
  const toggleIcon = dom.btnToggleDeck.querySelector('.btn-icon');
  const toggleLabel = dom.btnToggleDeck.querySelector('.btn-label');
  if (toggleIcon) toggleIcon.textContent = state.deckCollapsed ? 'expand_more' : 'expand_less';
  if (toggleLabel) toggleLabel.textContent = state.deckCollapsed ? t('expandDeckBtn') : t('collapseDeckBtn');
  dom.btnToggleDeck.title = state.deckCollapsed ? t('expandDeckAria') : t('collapseDeckAria');
  dom.btnToggleDeck.setAttribute('aria-expanded', String(!state.deckCollapsed));
  dom.btnToggleDeck.setAttribute('aria-label', state.deckCollapsed ? t('expandDeckAria') : t('collapseDeckAria'));

  const deckViewIcon = dom.btnDeckView.querySelector('.btn-icon');
  const deckViewLabel = dom.btnDeckView.querySelector('.btn-label');
  const dvText = state.deckView ? t('btnCatalogView') : t('btnDeckView');
  if (deckViewIcon) deckViewIcon.textContent = state.deckView ? 'library_books' : 'grid_view';
  if (deckViewLabel) deckViewLabel.textContent = dvText;
  dom.btnDeckView.title = dvText;
  dom.btnDeckView.setAttribute('aria-label', dvText);
  dom.btnDeckView.classList.toggle('is-active-view', state.deckView);
  dom.btnDeckView.setAttribute('aria-pressed', String(state.deckView));

  dom.fmtButtons.forEach((b) => {
    if (b.dataset.format === 'standard') b.hidden = shared && !state.sharedSession.hasStandard;
    if (b.dataset.format === 'bo3') b.hidden = shared && !state.sharedSession.hasBo3;
    b.classList.toggle('is-active', b.dataset.format === state.format);
  });

  const starterPreview = getActiveStarterPreview();
  dom.deckNameInput.disabled = isAutoCol || Boolean(starterPreview) || shared;
  if (dom.btnClearDeck) dom.btnClearDeck.disabled = Boolean(starterPreview) || shared;
  if (isCol) {
    if (state.activeCollectionView === '__missing__') {
      dom.deckNameInput.value = t('colAutoMissing');
      dom.deckFormatDesc.textContent = t('descAutoMissing');
    } else if (state.activeCollectionView === '__surplus__') {
      dom.deckNameInput.value = t('colAutoSurplus');
      dom.deckFormatDesc.textContent = t('descAutoSurplus');
    } else {
      dom.deckNameInput.value = getActiveCollectionObj().name || 'My Collection';
      dom.deckFormatDesc.textContent = t('descCollection');
    }
  } else if (isBo3) {
    dom.deckNameInput.value = state.deckNames.bo3[state.activeBo3Index] || `Deck ${state.activeBo3Index + 1}`;
    dom.deckFormatDesc.textContent = t('descBo3');
    dom.bo3TabButtons.forEach((btn, idx) => {
      btn.classList.toggle('is-active', idx === state.activeBo3Index);
      const nameSpan = btn.querySelector('.bo3-tab-name');
      if (nameSpan) nameSpan.textContent = state.deckNames.bo3[idx] || `Deck ${idx + 1}`;
      const { mainCount } = getDeckCounts(state.decks.bo3[idx]);
      const span = btn.querySelector('.tab-count');
      span.textContent = `${mainCount}/16`;
      span.classList.toggle('is-valid', mainCount === 16);
    });
  } else {
    dom.deckNameInput.value = starterPreview
      ? getStarterName(starterPreview, state.lang)
      : getActiveLibraryDeck().name || t('defaultDeckName');
    dom.deckFormatDesc.textContent = t('descStandard');
  }

  dom.deckFormatDesc.hidden = !dom.deckFormatDesc.textContent;

  const activeDeck = getActiveDeckMap();
  const displayDeckMap = isAutoCol ? getAutoCollectionMap(state.activeCollectionView) : activeDeck;
  const { mainCount, summonCount, totalPower, curve } = getDeckCounts(displayDeckMap);
  const uniqueOwned = Object.values(displayDeckMap).filter((q) => q > 0).length;
  const totalCopies = mainCount + summonCount;

  if (isCol) {
    let cUniq = 0, cQty = 0, cTot = 0;
    let lUniq = 0, lQty = 0, lTot = 0;
    let sUniq = 0, sQty = 0, sTot = 0;
    const refMap = isAutoCol ? getMainCollection().cards : activeDeck;
    for (const c of state.cards) {
      const q = refMap[c.id] || 0;
      if (isSummon(c)) {
        sTot += 1;
        if (q > 0) { sUniq += 1; sQty += q; }
      } else if (isLegend(c)) {
        lTot += 1;
        if (q > 0) { lUniq += 1; lQty += q; }
      } else {
        cTot += 1;
        if (q > 0) { cUniq += 1; cQty += q; }
      }
    }
    const activeColObj = getActiveCollectionObj();
    let surplusTot = 0;
    if (shared && activeColObj?.sliceKind === 'surplus') {
      surplusTot = Object.values(refMap).reduce((sum, q) => sum + (q > 0 ? q : 0), 0);
    } else if (shared && activeColObj?.sliceKind === 'missing') {
      surplusTot = 0;
    } else {
      surplusTot = computeOfficialTradeSurplus(refMap, state.cards, bo3GlobalLimit).totalSurplus;
    }
    dom.colSumCommon.textContent = state.cardsLoaded ? `${cUniq}/${cTot} (${cQty}\u00d7)` : '…';
    dom.colSumLegend.textContent = state.cardsLoaded ? `${lUniq}/${lTot} (${lQty}\u00d7)` : '…';
    dom.colSumSummon.textContent = state.cardsLoaded ? `${sUniq}/${sTot} (${sQty}\u00d7)` : '…';
    dom.colSumSurplus.textContent = state.cardsLoaded ? `+${surplusTot}` : '…';
  }

  const statLabels = document.querySelectorAll('.deck-stats .stat-label');
  const mainStatBox = dom.mainCount.closest('.stat-box');
  if (isCol) {
    mainStatBox?.classList.remove('is-complete', 'is-incomplete');
    statLabels[0].textContent = t('lblUnique');
    statLabels[1].textContent = t('lblTotalCards');
    statLabels[2].textContent = t('lblSurplus');
    const activeColObj = getActiveCollectionObj();
    let surplusCount = 0;
    if (shared && activeColObj?.sliceKind === 'surplus') {
      surplusCount = totalCopies;
    } else if (shared && activeColObj?.sliceKind === 'missing') {
      surplusCount = 0;
    } else {
      surplusCount = computeOfficialTradeSurplus(activeDeck, state.cards, bo3GlobalLimit).totalSurplus;
    }
    dom.mainCount.textContent = state.cardsLoaded ? `${uniqueOwned} / ${state.cards.length}` : '…';
    dom.summonCount.textContent = `${totalCopies}`;
    dom.totalPower.textContent = `${surplusCount}`;
    dom.mobileDeckLabel.textContent = `Col. ${totalCopies}`;
  } else {
    mainStatBox?.classList.toggle('is-complete', mainCount === 16);
    mainStatBox?.classList.toggle('is-incomplete', mainCount !== 16);

    let legMain = 0;
    let comMain = 0;
    for (const [idStr, qty] of Object.entries(displayDeckMap)) {
      const card = state.cardsById.get(String(idStr));
      if (!card || qty <= 0 || isSummon(card)) continue;
      if (isLegend(card)) legMain += qty;
      else comMain += qty;
    }

    statLabels[0].textContent = 'Main Deck';
    statLabels[1].textContent = t('lblRatio');
    statLabels[2].textContent = t('lblTotalPower');
    dom.mainCount.textContent = `${mainCount} / 16`;
    const legSpan = document.createElement('span');
    legSpan.className = 'ratio-legend';
    legSpan.textContent = String(legMain);
    const sepSpan = document.createElement('span');
    sepSpan.className = 'ratio-sep';
    sepSpan.textContent = '/';
    const comSpan = document.createElement('span');
    comSpan.className = 'ratio-common';
    comSpan.textContent = String(comMain);
    dom.summonCount.replaceChildren(legSpan, sepSpan, comSpan);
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
    dom.deckStatusBadge.textContent = t('colStatusOk');
    dom.deckStatusBadge.className = 'status-badge is-valid';
  } else {
    if (mainCount > 16) {
      allValid = false;
      messages.push({ type: 'error', text: t('valOver', mainCount) });
    } else if (mainCount < 16) {
      allValid = false;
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

  const statusRow = dom.deckStatusBadge?.closest('.status-row');
  if (statusRow) statusRow.hidden = !isCol;

  const hasAnyUsed = isBo3
    ? state.decks.bo3.some((d) => Object.values(d).some((q) => q > 0))
    : totalCopies > 0;
  // Unified compact layout: feasibility is surfaced per-card via stock chips (e.g. 1/0).
  dom.feasibilityBar.hidden = true;
  if (false) {
    dom.feasibilityBar.hidden = false;
    const deckMaps = isBo3 ? state.decks.bo3 : [getActiveDeckMap()];
    const feas = computeDeckFeasibility(
      deckMaps,
      state.cardsById,
      getMainCollection().cards,
      getMainCollection().diyCollection,
      { includeDiy: getEffectiveIncludeDiy(), rdNum }
    );
    if (feas.isBuildable) {
      dom.feasibilityBar.classList.remove('is-missing');
      dom.feasibilityText.textContent =
        getEffectiveIncludeDiy() && feas.diyCovered > 0
          ? t('feasibilityOkDiy', feas.officialCovered, feas.diyCovered)
          : t('feasibilityOk');
    } else {
      dom.feasibilityBar.classList.add('is-missing');
      const listStr =
        feas.missing
          .slice(0, 4)
          .map((m) => `${m.missing}× ${m.card.name}`)
          .join(', ') + (feas.missing.length > 4 ? ` (+${feas.missing.length - 4})` : '');
      dom.feasibilityText.textContent = t('feasibilityMissing', feas.totalMissing, listStr);
    }
  }

  const mainItems = [];
  const summonItems = [];
  const linkedActiveIds = new Set();
  for (const [idStr, qty] of Object.entries(activeDeck)) {
    if (qty <= 0) continue;
    const c = state.cardsById.get(String(idStr));
    if (c?.linked_summons) {
      for (const sid of c.linked_summons) linkedActiveIds.add(String(sid));
    }
  }

  const entries = Object.entries(displayDeckMap)
    .map(([id, qty]) => ({ card: state.cardsById.get(String(id)), qty }))
    .filter((e) => e.card && e.qty > 0)
    .sort((a, b) => rdNum(a.card.id) - rdNum(b.card.id));

  for (const { card, qty } of entries) {
    const li = document.createElement('li');
    li.className = 'deck-row';

    const leftDiv = document.createElement('div');
    leftDiv.className = 'deck-row-left';

    const nameBtn = document.createElement('button');
    nameBtn.type = 'button';
    nameBtn.className = 'deck-row-name-btn';
    const rowTitle = document.createElement('span');
    rowTitle.className = 'deck-row-title';
    rowTitle.textContent = card.name;
    const rowPwr = document.createElement('span');
    rowPwr.className = 'deck-row-pwr';
    rowPwr.append(document.createTextNode('('), makeIcon('bolt'), document.createTextNode(`${card.power})`));
    nameBtn.append(rowTitle, rowPwr);
    nameBtn.title = `${card.rd_code} — ${card.name} — ${card.skill}`;
    nameBtn.addEventListener('click', () => openCardModal(card.id));
    leftDiv.appendChild(nameBtn);

    if (isSummon(card) && linkedActiveIds.has(String(card.id))) {
      const autoBadge = document.createElement('span');
      autoBadge.className = 'auto-badge';
      autoBadge.append(makeIcon('link'), document.createTextNode(t('autoLinkedBadge')));
      leftDiv.appendChild(autoBadge);
    }

    if (!isCol && !shared) {
      const owned = getEffectiveStock(card.id);
      const used = getUsedInFormat(card.id);
      if (used > owned) {
        const shortChip = document.createElement('span');
        shortChip.className = 'stock-chip is-short';
        shortChip.append(makeIcon('warning', 'stock-icon'), document.createTextNode(`${used}/${owned}`));
        shortChip.title = t('stockLabel', owned);
        leftDiv.appendChild(shortChip);
      }
    }

    const controls = document.createElement('div');
    controls.className = 'deck-row-controls';

    const qtySpan = document.createElement('span');
    qtySpan.textContent = `${qty}\u00d7`;

    if (shared) {
      controls.append(qtySpan);
    } else {
      const btnMinus = document.createElement('button');
      btnMinus.type = 'button';
      btnMinus.className = 'mini-btn';
      btnMinus.appendChild(makeIcon('remove'));
      btnMinus.disabled = isStarterPreviewActive();
      btnMinus.setAttribute('aria-label', t('remAria', card.name));
      btnMinus.addEventListener('click', () => removeCard(card.id));

      const btnPlus = document.createElement('button');
      btnPlus.type = 'button';
      btnPlus.className = 'mini-btn';
      btnPlus.appendChild(makeIcon('add'));
      btnPlus.setAttribute('aria-label', t('addAria', card.name));
      const addCheck = canAddCard(card);
      btnPlus.disabled = !addCheck.ok;
      if (!addCheck.ok) btnPlus.title = addCheck.reason;
      btnPlus.addEventListener('click', () => addCard(card.id));

      controls.append(btnMinus, qtySpan, btnPlus);
    }
    li.append(leftDiv, controls);

    if (isSummon(card)) summonItems.push(li);
    else mainItems.push(li);
  }

  dom.mainDeckList.replaceChildren(...mainItems);
  dom.summonDeckList.replaceChildren(...summonItems);
}

function formatDiscordText(scope = state.format) {
  const formatDeckBlock = (title, deckMap) => {
    const { mainCount, summonCount, totalPower } = getDeckCounts(deckMap);
    const entries = Object.entries(deckMap)
      .map(([id, qty]) => ({ card: state.cardsById.get(String(id)), qty }))
      .filter((e) => e.card && e.qty > 0)
      .sort((a, b) => rdNum(a.card.id) - rdNum(b.card.id));
    const mains = entries.filter((e) => !isSummon(e.card)).map((e) => `- ${e.qty}x [${e.card.rd_code}] ${e.card.name} (Pwr ${e.card.power}, ${isLegend(e.card) ? t('legendLabel') : t('commonLabel')})`);
    const summons = entries.filter((e) => isSummon(e.card)).map((e) => `- ${e.qty}x [${e.card.rd_code}] ${e.card.name} (Pwr ${e.card.power})`);
    return `**${title}** (Main ${mainCount}/16 | Summon ${summonCount} | Power ${totalPower})\n${mains.join('\n') || '_Empty_'}${summons.length ? `\n*Summon:*\n${summons.join('\n')}` : ''}`;
  };

  if (scope === 'collection') {
    const isAuto = state.activeCollectionView === '__missing__' || state.activeCollectionView === '__surplus__';
    const sourceMap = isAuto ? getAutoCollectionMap(state.activeCollectionView) : getActiveCollectionObj().cards;
    const title = state.activeCollectionView === '__missing__'
      ? t('colAutoMissing')
      : state.activeCollectionView === '__surplus__'
        ? t('colAutoSurplus')
        : getActiveCollectionObj().name;
    const colEntries = Object.entries(sourceMap)
      .map(([id, qty]) => ({ card: state.cardsById.get(String(id)), qty }))
      .filter((e) => e.card && e.qty > 0)
      .sort((a, b) => rdNum(a.card.id) - rdNum(b.card.id));
    const lines = colEntries.map((e) => `- ${e.qty}× [${e.card.rd_code}] ${e.card.name}`);
    return `**STCG: Ragnarok — ${title}** (${lines.length} unique)\n${lines.join('\n') || '_Empty_'}`;
  }

  if (scope === 'active-deck') {
    if (state.format === 'bo3') {
      return `**STCG: Ragnarok — BO3 Slot ${state.activeBo3Index + 1}**\n${formatDeckBlock(state.deckNames.bo3[state.activeBo3Index] || `Deck ${state.activeBo3Index + 1}`, state.decks.bo3[state.activeBo3Index])}`;
    }
    const active = getActiveLibraryDeck();
    return `**STCG: Ragnarok — Standard**\n${formatDeckBlock(active.name, active.cards)}`;
  }

  if (scope === 'all-decks' || scope === 'full') {
    const libBlock = state.library.map((d) => formatDeckBlock(d.name, d.cards)).join('\n\n');
    const bo3Block = state.decks.bo3
      .map((d, i) => formatDeckBlock(state.deckNames.bo3[i] || `Deck ${i + 1}`, d))
      .join('\n\n');
    let out = `**STCG: Ragnarok — Library Decks**\n\n${libBlock}\n\n**STCG: Ragnarok — BO3 Competition**\n\n${bo3Block}`;
    if (scope === 'full') out += `\n\n${formatDiscordText('collection')}`;
    return out;
  }

  if (state.format === 'standard') {
    const active = getActiveLibraryDeck();
    return `**STCG: Ragnarok — Standard**\n${formatDeckBlock(active.name, active.cards)}`;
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

  const bType = document.createElement('span');
  bType.className = 'badge';
  bType.title = formatTypeLabel(card.type);
  bType.setAttribute('aria-label', formatTypeLabel(card.type));
  if (card.type === '1' || card.type === '2' || card.type === '3') {
    bType.classList.add('badge-rank-spheres');
    const activeCount = Number(card.type);
    for (let i = 0; i < 3; i += 1) {
      const dot = document.createElement('span');
      dot.className = `modal-rank-dot${i < activeCount ? ' is-active' : ''}`;
      dot.setAttribute('aria-hidden', 'true');
      bType.appendChild(dot);
    }
  } else if (card.type === 'replace') {
    bType.append(makeIcon('autorenew'), document.createTextNode(t('optRep')));
  } else if (card.type === 'replace summon') {
    bType.append(makeIcon('autorenew'), makeIcon('star'), document.createTextNode(t('optRep')));
  } else {
    const activeCount = parseInt(card.type, 10) || 0;
    bType.classList.add('badge-rank-spheres');
    for (let i = 0; i < 3; i += 1) {
      const dot = document.createElement('span');
      dot.className = `modal-rank-dot${i < activeCount ? ' is-active' : ''}`;
      dot.setAttribute('aria-hidden', 'true');
      bType.appendChild(dot);
    }
    bType.appendChild(makeIcon('star'));
  }

  const bPower = document.createElement('span');
  bPower.className = 'badge';
  bPower.title = t('initPowerTip', card.power);
  bPower.append(makeIcon('bolt'), document.createTextNode(String(card.power)));

  const bRarity = document.createElement('span');
  bRarity.className = `badge ${legend ? 'badge-legend' : 'badge-common'}`;
  bRarity.textContent = legend ? t('legendLabel') : t('commonLabel');

  dom.modalBadges.replaceChildren(bType, bPower, bRarity);
  dom.modalSkill.textContent = card.skill;
  renderZoneMatrix(dom.modalZoneMatrix, card.zone, t, dom.modalZone);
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

  const shared = isSharedMode();
  dom.modalBtnRemove.disabled = inDeck === 0 || isStarterPreviewActive() || shared;
  dom.modalBtnAdd.disabled = !check.ok || shared;

  if (dom.modalDiyBox) {
    dom.modalDiyBox.hidden = !isDiyEnabled();
    const targetCol = getDiyTargetCollection();
    const diyQty = targetCol.diyCollection?.[card.id] || 0;
    if (dom.modalDiyQty) dom.modalDiyQty.textContent = String(diyQty);
    if (dom.modalDiyRemove) {
      dom.modalDiyRemove.disabled = diyQty <= 0;
      dom.modalDiyRemove.setAttribute('aria-label', t('modalDiyRemAria', card.name));
    }
    if (dom.modalDiyAdd) {
      dom.modalDiyAdd.disabled = diyQty >= 999;
      dom.modalDiyAdd.setAttribute('aria-label', t('modalDiyAddAria', card.name));
    }
  }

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

function renderBo3TriptychView() {
  if (!dom.bo3TriptychBody) return;
  const series = getActiveBo3Series();
  renderBo3Triptych(dom.bo3TriptychBody, {
    series,
    starters: state.starters,
    cardsById: state.cardsById,
    lang: state.lang,
    getDeckCounts,
    isSummon,
    isLegend,
    rdNum,
    mainDeckFingerprint,
    getMissingCards: (decks) => (isSharedMode() ? [] : getMissingCardsForMaps(decks)),
    t,
    onInspectCard: (cardId) => openCardModal(cardId),
    onCopyDiscord: async () => {
      await navigator.clipboard.writeText(formatDiscordText('bo3'));
    },
  });
}

function adjustCardDiyStock(cardId, delta) {
  if (!isDiyEnabled()) return;
  const card = state.cardsById.get(String(cardId));
  if (!card) return;
  const targetCol = getDiyTargetCollection();
  if (!isPlainObject(targetCol.diyCollection)) targetCol.diyCollection = {};
  const prev = targetCol.diyCollection[card.id] || 0;
  const next = Math.min(999, Math.max(0, prev + delta));
  if (next <= 0) delete targetCol.diyCollection[card.id];
  else targetCol.diyCollection[card.id] = next;
  saveState();
  renderAll();
}

function triggerDiyCsvDownload(csvText) {
  const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `stcg-ragnarok-diy-plan-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function getStandardDeckMapForDiyPlan() {
  const starter = getActiveStarterPreview();
  if (starter) return sanitizeCardMap(getStarterMergedCards(starter), 99);
  return getActiveLibraryDeck().cards;
}

function renderDiyPlanView() {
  if (!dom.diyPlanBody) return;
  renderDiyPlanModal(dom.diyPlanBody, {
    plan: state.diyPlan,
    cards: state.cards,
    cardsById: state.cardsById,
    maxSlots: DIY_MAX_SLOTS,
    ignoreOwned: state.diyPlanUi.ignoreOwned,
    statusFilter: state.diyPlanUi.statusFilter,
    searchQuery: state.diyPlanUi.searchQuery,
    proxySize: state.diyPlanUi.proxySize,
    proxyStyle: state.diyPlanUi.proxyStyle,
    feedbackMessage: state.diyPlanUi.feedbackMessage,
    rdNum,
    t,
    onGenerate: (source, { ignoreOwned }) => {
      const mainCol = getMainCollection();
      const demands = collectSourceCardDemands({
        source,
        standardDeckMap: getStandardDeckMapForDiyPlan(),
        bo3Decks: state.decks.bo3,
        cards: state.cards,
        cardsById: state.cardsById,
        collectionFilter: state.filters.collection,
        deckCopyLimit,
        bo3GlobalLimit,
        isLegend,
      });
      const res = generateDiyPlanEntries({
        plan: [],
        demands,
        officialMap: mainCol.cards,
        diyMap: mainCol.diyCollection,
        ignoreOwned,
        maxSlots: DIY_MAX_SLOTS,
        cardsById: state.cardsById,
        rdNum,
      });
      state.diyPlan = res.nextPlan;
      state.diyPlanUi.ignoreOwned = ignoreOwned;
      state.diyPlanUi.feedbackMessage = t(
        'diyGenFeedback',
        res.addedCount,
        res.skippedOwnedCount,
        res.skippedOverflowCount
      );
      saveState();
      renderAll();
      return res;
    },
    onManualAdd: (cardId) => {
      const res = addManualDiySlot(state.diyPlan, cardId, state.cardsById, {
        maxSlots: DIY_MAX_SLOTS,
      });
      if (res.error === 'full') {
        state.diyPlanUi.feedbackMessage = t('diyManualFullMsg');
        return res;
      }
      if (res.error) return res;
      state.diyPlan = res.nextPlan;
      state.diyPlanUi.feedbackMessage = '';
      saveState();
      renderAll();
      return res;
    },
    onToggleStatus: (slot) => {
      const mainCol = getMainCollection();
      const res = toggleDiySlotStatus(state.diyPlan, mainCol.diyCollection, slot);
      state.diyPlan = res.nextPlan;
      mainCol.diyCollection = res.nextDiyCollection;
      syncCollectionsToMain();
      saveState();
      renderAll();
    },
    onReleaseSlot: (slot) => {
      const mainCol = getMainCollection();
      const res = releaseDiySlot(state.diyPlan, mainCol.diyCollection, slot);
      state.diyPlan = res.nextPlan;
      mainCol.diyCollection = res.nextDiyCollection;
      syncCollectionsToMain();
      saveState();
      renderAll();
    },
    onNoteChange: (slot, cleanNote) => {
      state.diyPlan = updateDiySlotNote(state.diyPlan, slot, cleanNote);
      saveState();
    },
    onFilterChange: ({ status, search }) => {
      state.diyPlanUi.statusFilter = status;
      state.diyPlanUi.searchQuery = search;
    },
    onIgnoreOwnedChange: (val) => {
      state.diyPlanUi.ignoreOwned = Boolean(val);
    },
    onProxyOptionsChange: ({ size, style }) => {
      if (size === '60x86' || size === '63x88') state.diyPlanUi.proxySize = size;
      if (style === 'marker' || style === 'pure') state.diyPlanUi.proxyStyle = style;
    },
    onExportCsv: (csv) => {
      triggerDiyCsvDownload(csv);
    },
    onPrintTech: () => {
      if (state.diyPlan.length === 0) return { ok: false, reason: 'empty' };
      return triggerPrintSheet(dom.printSheet, state.diyPlan, state.cardsById, { level: 'tech' });
    },
    onPrintProxies: ({ size, style }) => {
      if (state.diyPlan.length === 0) return { ok: false, reason: 'empty' };
      return triggerPrintSheet(dom.printSheet, state.diyPlan, state.cardsById, {
        level: 'proxies',
        size,
        style,
      });
    },
    onRequestClear: () => {
      pendingConfirmAction = 'clear-diy-plan';
      dom.confirmClearTitle.textContent = t('confirmClearDiyTitle');
      dom.confirmClearDesc.textContent = t('confirmClearDiyDesc');
      dom.confirmClearDialog.returnValue = '';
      dom.confirmClearDialog.showModal();
    },
    onInspectCard: (cardId) => openCardModal(cardId),
  });
}

function openDiyPlanModal() {
  if (!isDiyEnabled()) return;
  state.diyPlanUi.feedbackMessage = '';
  renderDiyPlanView();
  if (!dom.diyPlanDialog?.open) {
    dom.diyPlanDialog?.showModal();
  }
}

async function copyTextToClipboard(text) {
  if (!text) return false;
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const prevFocus = document.activeElement;
      const field = document.createElement('textarea');
      field.value = text;
      field.setAttribute('readonly', '');
      field.style.position = 'fixed';
      field.style.top = '0';
      field.style.opacity = '0';
      document.body.appendChild(field);
      field.select();
      const copied = document.execCommand('copy');
      field.remove();
      prevFocus?.focus?.({ preventScroll: true });
      return Boolean(copied);
    } catch {
      return false;
    }
  }
}

function getCurrentViewSharePreset() {
  return createCurrentViewShareSelection({
    format: state.format,
    activeLibraryId: state.activeLibraryId,
    activeBo3LibraryId: state.activeBo3LibraryId,
    activeCollectionView: state.activeCollectionView,
    collections: state.collections,
    library: state.library,
    bo3Library: state.bo3Library,
  });
}

function renderShareModalView() {
  if (!dom.shareDialogBody || isSharedMode()) return;
  if (!state.shareSelection) {
    state.shareSelection = getCurrentViewSharePreset();
  } else {
    state.shareSelection = normalizeShareSelection(state.shareSelection, {
      collections: state.collections,
      library: state.library,
      bo3Library: state.bo3Library,
    });
  }

  renderShareModal(dom.shareDialogBody, {
    selection: state.shareSelection,
    collections: state.collections,
    showDiy: isDiyEnabled(),
    getCollectionSlices: (colId) => getCollectionSlicesForShare(colId),
    library: state.library,
    bo3Library: state.bo3Library,
    getDeckCounts,
    t,
    onSelectionChange: (nextSel) => {
      state.shareSelection = normalizeShareSelection(nextSel, {
        collections: state.collections,
        library: state.library,
        bo3Library: state.bo3Library,
      });
      renderShareModalView();
    },
    onSelectCurrentView: () => {
      state.shareSelection = getCurrentViewSharePreset();
      renderShareModalView();
    },
    onCopyLink: async (sel) => {
      const slices = getCollectionSlicesForShare(sel.collectionId);
      const encoded = await encodeShareBundleAsync({
        selection: sel,
        collectionName: slices.collectionName,
        ownedMap: slices.ownedMap,
        missingMap: slices.missingMap,
        surplusMap: slices.surplusMap,
        library: state.library,
        bo3Library: state.bo3Library,
        cardsById: state.cardsById,
        rdNum,
      });
      if (!encoded) return { ok: false, text: '' };
      const url = `${location.origin}${location.pathname}#share=${encoded}`;
      const ok = await copyTextToClipboard(url);
      return { ok, text: url };
    },
    onCopyDiscord: async (sel) => {
      const slices = getCollectionSlicesForShare(sel.collectionId);
      const text = buildShareDiscordText({
        selection: sel,
        collectionName: slices.collectionName,
        ownedMap: slices.ownedMap,
        missingMap: slices.missingMap,
        surplusMap: slices.surplusMap,
        library: state.library,
        bo3Library: state.bo3Library,
        cardsById: state.cardsById,
        rdNum,
        isSummon,
        isLegend,
        getDeckCounts,
        t,
      });
      if (!text) return { ok: false, text: '' };
      const ok = await copyTextToClipboard(text);
      return { ok, text };
    },
  });
}

function openShareModal() {
  if (isSharedMode() || !dom.shareDialog) return;
  state.shareSelection = getCurrentViewSharePreset();
  renderShareModalView();
  if (!dom.shareDialog.open) {
    dom.shareDialog.showModal();
  }
}

function enterSharedSession(bundle) {
  if (!bundle) return false;
  if (dom.shareDialog?.open) dom.shareDialog.close();
  if (dom.ioDialog?.open) dom.ioDialog.close();
  if (dom.diyPlanDialog?.open) dom.diyPlanDialog.close();
  if (dom.confirmClearDialog?.open) dom.confirmClearDialog.close();
  if (dom.shareImportDialog?.open) dom.shareImportDialog.close();

  state.sharedSession = bundle;
  state.pendingSharedPayload = null;
  state.activeStarterId = null;
  state.diyPlan = [];
  state.includeDiyInFeasibility = false;

  state.library = bundle.hasStandard
    ? bundle.standardDecks.map((d) => ({
        id: d.id,
        name: d.name,
        cards: sanitizeCardMap(d.cards, 99),
      }))
    : [{ id: 'shared_std_empty', name: 'Shared Deck', cards: {} }];
  state.activeLibraryId = state.library[0].id;

  state.bo3Library = bundle.hasBo3
    ? bundle.bo3Series.map((b) => ({
        id: b.id,
        name: b.name,
        deckNames: [...b.deckNames],
        decks: b.decks.map((m) => sanitizeCardMap(m, 99)),
        sourceIds: [null, null, null],
      }))
    : [
        {
          id: 'shared_bo3_empty',
          name: 'Shared BO3',
          deckNames: ['Deck 1', 'Deck 2', 'Deck 3'],
          decks: [{}, {}, {}],
          sourceIds: [null, null, null],
        },
      ];
  state.activeBo3LibraryId = state.bo3Library[0].id;
  state.activeBo3Index = 0;

  state.collections = buildSharedInstanceCollections(bundle, t);
  state.activeCollectionView = state.collections[0].id;

  syncLibraryToStandard();
  syncBo3LibraryToActive();
  syncCollectionsToMain();

  if (bundle.hasStandard) {
    state.format = 'standard';
    state.deckFormat = 'standard';
    state.filters.hideSummon = true;
  } else if (bundle.hasBo3) {
    state.format = 'bo3';
    state.deckFormat = 'bo3';
    state.filters.hideSummon = true;
  } else {
    state.format = 'collection';
    state.deckFormat = 'standard';
    state.filters.hideSummon = false;
  }

  state.deckView = false;
  state.deckCollapsed = false;
  state.filters.search = '';
  state.filters.type = 'all';
  state.filters.rarity = 'all';
  state.filters.power = 'all';
  state.filters.keyword = 'all';
  state.filters.collection = 'all';
  state.filters.onlyOwned = false;
  state.filters.limitCollection = false;

  if (dom.searchInput) dom.searchInput.value = '';
  if (dom.filterType) dom.filterType.value = 'all';
  if (dom.filterRarity) dom.filterRarity.value = 'all';
  if (dom.filterPower) dom.filterPower.value = 'all';
  if (dom.filterKeyword) dom.filterKeyword.value = 'all';
  if (dom.filterCollection) dom.filterCollection.value = 'all';
  if (dom.toggleHideSummon) dom.toggleHideSummon.checked = state.filters.hideSummon;
  if (dom.toggleOnlyOwned) dom.toggleOnlyOwned.checked = false;
  if (dom.toggleLimitCollection) dom.toggleLimitCollection.checked = false;

  renderAll();
  return true;
}

function exitSharedSession() {
  if (!state.sharedSession) return;
  state.sharedSession = null;

  if (location.hash.startsWith('#share=') || location.hash.startsWith('#deck=')) {
    history.replaceState(null, '', `${location.pathname}${location.search}`);
  }

  state.activeStarterId = null;
  state.library = [{ id: 'deck_1', name: 'My Ragnarok Deck', cards: {} }];
  state.activeLibraryId = 'deck_1';
  state.bo3Library = [
    {
      id: 'bo3_1',
      name: 'BO3 Series 1',
      decks: [{}, {}, {}],
      deckNames: ['Deck 1', 'Deck 2', 'Deck 3'],
    },
  ];
  state.activeBo3LibraryId = 'bo3_1';
  state.activeBo3Index = 0;
  state.collections = [{ id: 'main', name: 'My Collection', cards: {}, diyCollection: {} }];
  state.activeCollectionView = 'main';
  state.diyPlan = [];
  state.includeDiyInFeasibility = false;

  loadState();
  purgeUnknownCardIdsInState();

  state.format = 'standard';
  state.deckFormat = 'standard';
  state.deckView = false;
  state.filters.hideSummon = true;
  if (dom.toggleHideSummon) dom.toggleHideSummon.checked = true;

  renderAll();
}

function getCurrentViewExportPreset() {
  return createCurrentViewExportSelection({
    format: state.format,
    activeLibraryId: state.activeLibraryId,
    activeBo3LibraryId: state.activeBo3LibraryId,
    activeCollectionView: state.activeCollectionView,
    collections: state.collections,
    library: state.library,
    bo3Library: state.bo3Library,
    diyPlan: state.diyPlan,
  });
}

function buildIoExportJson(sel) {
  syncLibraryToStandard();
  syncBo3LibraryToActive();
  syncCollectionsToMain();
  const slices = getCollectionSlicesForShare(sel?.collectionId);
  const payload = buildSelectedExportPayload({
    selection: sel,
    collections: state.collections,
    missingMap: slices.missingMap,
    surplusMap: slices.surplusMap,
    library: state.library,
    bo3Library: state.bo3Library,
    activeLibraryId: state.activeLibraryId,
    activeBo3LibraryId: state.activeBo3LibraryId,
    activeCollectionView: state.activeCollectionView,
    diyPlan: state.diyPlan,
    includeDiyInFeasibility: state.includeDiyInFeasibility,
    deckNames: state.deckNames,
  });
  return payload ? JSON.stringify(payload, null, 2) : '';
}

function applySelectedImport(candidate, selection, mode) {
  const mergeMode = mode === 'merge';
  const mainCol = getMainCollection();
  let importedCount = 0;

  if (selection.official) {
    const clean = sanitizeCardMap(candidate.officialCards, 999);
    if (mergeMode) {
      for (const [id, qty] of Object.entries(clean)) {
        mainCol.cards[id] = Math.min(999, (mainCol.cards[id] || 0) + qty);
      }
    } else {
      mainCol.cards = clean;
    }
    importedCount += 1;
  }

  if (selection.diyStock) {
    const cleanDiy = sanitizeCardMap(candidate.diyStockCards, 999);
    if (!isPlainObject(mainCol.diyCollection)) mainCol.diyCollection = {};
    if (mergeMode) {
      for (const [id, qty] of Object.entries(cleanDiy)) {
        mainCol.diyCollection[id] = Math.min(999, (mainCol.diyCollection[id] || 0) + qty);
      }
    } else {
      mainCol.diyCollection = cleanDiy;
    }
    importedCount += 1;
  }

  if (selection.diyPlan) {
    const cleanIncoming = sanitizeDiyPlan(candidate.diyPlan, state.cardsById);
    if (!mergeMode) {
      state.diyPlan = cleanIncoming;
    } else {
      const occupied = new Set(state.diyPlan.map((e) => e.slot));
      const merged = [...state.diyPlan];
      for (const entry of cleanIncoming) {
        if (!occupied.has(entry.slot)) {
          occupied.add(entry.slot);
          merged.push(entry);
        }
      }
      state.diyPlan = merged.sort((a, b) => a.slot - b.slot);
    }
    if (typeof candidate.includeDiyInFeasibility === 'boolean') {
      state.includeDiyInFeasibility = candidate.includeDiyInFeasibility;
    }
    importedCount += 1;
  }

  if (selection.standardIds.length > 0) {
    const stdSet = new Set(selection.standardIds);
    const chosen = candidate.standardDecks.filter((d) => stdSet.has(d.id));
    for (const deck of chosen) {
      const newId = `deck_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      state.library.push({
        id: newId,
        name: sanitizeName(deck.name, `${t('newDeckBase')} ${state.library.length + 1}`),
        cards: sanitizeCardMap(deck.cards, 99),
      });
      state.activeLibraryId = newId;
      importedCount += 1;
    }
  }

  if (selection.bo3Ids.length > 0) {
    const bo3Set = new Set(selection.bo3Ids);
    const chosen = candidate.bo3Series.filter((b) => bo3Set.has(b.id));
    for (const series of chosen) {
      const newId = `bo3_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      state.bo3Library.push({
        id: newId,
        name: sanitizeName(series.name, `${t('newBo3Base')} ${state.bo3Library.length + 1}`),
        decks: series.decks.map((dm) => sanitizeCardMap(dm, 99)),
        deckNames: series.deckNames.map((n, i) => sanitizeName(n, `Deck ${i + 1}`)),
        sourceIds: [null, null, null],
      });
      state.activeBo3LibraryId = newId;
      importedCount += 1;
    }
  }

  if (importedCount === 0) return 0;

  syncLibraryToStandard();
  syncBo3LibraryToActive();
  syncCollectionsToMain();
  saveState();
  return importedCount;
}

function renderIoModalView() {
  if (!dom.ioDialogBody || isSharedMode()) return;
  if (!state.ioUi.exportSelection) {
    state.ioUi.exportSelection = getCurrentViewExportPreset();
  } else {
    state.ioUi.exportSelection = normalizeExportSelection(state.ioUi.exportSelection, {
      collections: state.collections,
      library: state.library,
      bo3Library: state.bo3Library,
    });
  }

  const analyzeText = (rawText) => {
    state.ioUi.importRawText = rawText;
    if (!rawText || !rawText.trim()) {
      state.ioUi.importCandidate = null;
      state.ioUi.importSelection = null;
      state.ioUi.feedbackMessage = t('fbImportBadSchema');
      state.ioUi.feedbackIsError = true;
      renderIoModalView();
      return;
    }
    if (rawText.length > MAX_IMPORT_BYTES) {
      state.ioUi.importCandidate = null;
      state.ioUi.importSelection = null;
      state.ioUi.feedbackMessage = t('fbImportTooLarge');
      state.ioUi.feedbackIsError = true;
      renderIoModalView();
      return;
    }
    try {
      const parsed = JSON.parse(rawText);
      const candidate = parseImportCandidate(parsed, state.cardsById);
      if (!candidate) {
        state.ioUi.importCandidate = null;
        state.ioUi.importSelection = null;
        state.ioUi.feedbackMessage = t('fbImportBadSchema');
        state.ioUi.feedbackIsError = true;
      } else {
        state.ioUi.importCandidate = candidate;
        state.ioUi.importSelection = createDefaultImportSelection(candidate);
        state.ioUi.feedbackMessage = '';
        state.ioUi.feedbackIsError = false;
      }
    } catch {
      state.ioUi.importCandidate = null;
      state.ioUi.importSelection = null;
      state.ioUi.feedbackMessage = t('fbImportSyntax');
      state.ioUi.feedbackIsError = true;
    }
    renderIoModalView();
  };

  renderIoModal(dom.ioDialogBody, {
    activeTab: state.ioUi.activeTab,
    exportSelection: state.ioUi.exportSelection,
    importMode: state.ioUi.importMode,
    importRawText: state.ioUi.importRawText,
    importCandidate: state.ioUi.importCandidate,
    importSelection: state.ioUi.importSelection,
    feedbackMessage: state.ioUi.feedbackMessage,
    feedbackIsError: state.ioUi.feedbackIsError,
    collections: state.collections,
    showDiy: isDiyEnabled(),
    getCollectionSlices: (colId) => getCollectionSlicesForShare(colId),
    library: state.library,
    bo3Library: state.bo3Library,
    diyPlan: state.diyPlan,
    getDeckCounts,
    getExportJsonText: (sel) => buildIoExportJson(sel),
    t,
    onTabChange: (tabKey) => {
      state.ioUi.activeTab = tabKey === 'import' ? 'import' : 'export';
      state.ioUi.feedbackMessage = '';
      state.ioUi.feedbackIsError = false;
      renderIoModalView();
    },
    onExportSelectionChange: (nextSel) => {
      state.ioUi.exportSelection = normalizeExportSelection(nextSel, {
        collections: state.collections,
        library: state.library,
        bo3Library: state.bo3Library,
      });
      renderIoModalView();
    },
    onSelectCurrentView: () => {
      state.ioUi.exportSelection = getCurrentViewExportPreset();
      renderIoModalView();
    },
    onDownloadJson: (sel) => {
      const jsonText = buildIoExportJson(sel);
      if (!jsonText) return;
      const isFull = isFullProfileExportSelection(sel, {
        library: state.library,
        bo3Library: state.bo3Library,
      });
      const blob = new Blob([jsonText], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const suffix = isFull ? 'full' : 'selection';
      a.download = `stcg-ragnarok-${suffix}-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      if (isFull) recordJsonExportTimestamp();
    },
    onCopyJson: async (sel) => {
      const jsonText = buildIoExportJson(sel);
      if (!jsonText) return { ok: false, text: '' };
      const ok = await copyTextToClipboard(jsonText);
      return { ok, text: jsonText };
    },
    onImportModeChange: (mode) => {
      state.ioUi.importMode = mode === 'replace' ? 'replace' : 'merge';
      renderIoModalView();
    },
    onImportRawTextChange: (text) => {
      state.ioUi.importRawText = text;
    },
    onImportFileSelected: async (file) => {
      if (file.size > MAX_IMPORT_BYTES) {
        state.ioUi.importCandidate = null;
        state.ioUi.importSelection = null;
        state.ioUi.feedbackMessage = t('fbImportTooLarge');
        state.ioUi.feedbackIsError = true;
        renderIoModalView();
        return;
      }
      try {
        const text = await file.text();
        analyzeText(text);
      } catch {
        state.ioUi.feedbackMessage = t('fbImportSyntax');
        state.ioUi.feedbackIsError = true;
        renderIoModalView();
      }
    },
    onParseImportText: analyzeText,
    onImportSelectionChange: (nextSel) => {
      state.ioUi.importSelection = normalizeImportSelection(nextSel, state.ioUi.importCandidate);
      renderIoModalView();
    },
    onApplyImport: (candidate, sel, mode) => {
      const count = applySelectedImport(candidate, sel, mode);
      if (count > 0) {
        state.ioUi.feedbackMessage = t('fbImportedSelection', count);
        state.ioUi.feedbackIsError = false;
        renderAll();
      } else {
        state.ioUi.feedbackMessage = t('fbImportEmptySelection');
        state.ioUi.feedbackIsError = true;
        renderIoModalView();
      }
    },
  });
}

function openIoModal() {
  if (isSharedMode() || !dom.ioDialog) return;
  state.ioUi.exportSelection = getCurrentViewExportPreset();
  state.ioUi.feedbackMessage = '';
  state.ioUi.feedbackIsError = false;
  renderIoModalView();
  if (!dom.ioDialog.open) {
    dom.ioDialog.showModal();
  }
}

function renderAll() {
  applyLanguage();
  renderCatalog();
  renderDeckPanel();
  renderBackupBar();
  if (dom.bo3TriptychDialog?.open) renderBo3TriptychView();
  if (dom.diyPlanDialog?.open) renderDiyPlanView();
  if (dom.shareDialog?.open) renderShareModalView();
  if (dom.ioDialog?.open) renderIoModalView();
  if (dom.cardDialog.open) syncCardModal();
  if (dom.shareImportDialog?.open) syncShareImportModal();
}

function getMissingCardsForMaps(deckMaps) {
  return computeDeckFeasibility(
    deckMaps,
    state.cardsById,
    getMainCollection().cards,
    getMainCollection().diyCollection,
    { includeDiy: state.includeDiyInFeasibility, rdNum }
  ).missing;
}

function syncShareImportModal() {
  const payload = state.pendingSharedPayload;
  if (!payload || !dom.shareImportDialog) return;

  const makePreviewBlock = (title, cardMap) => {
    const clean = sanitizeCardMap(cardMap, 99);
    const { mainCount, summonCount, totalPower } = getDeckCounts(clean);
    const block = document.createElement('div');
    block.className = 'share-preview-block';

    const head = document.createElement('div');
    head.className = 'share-preview-head';
    const nameEl = document.createElement('span');
    nameEl.textContent = title;
    const metaEl = document.createElement('span');
    metaEl.textContent = `Main ${mainCount}/16 · Summon ${summonCount} · Pwr ${totalPower}`;
    head.append(nameEl, metaEl);

    const listP = document.createElement('p');
    listP.className = 'share-preview-cards';
    const entries = Object.entries(clean)
      .map(([id, qty]) => ({ card: state.cardsById.get(id), qty }))
      .filter((e) => e.card && e.qty > 0)
      .sort((a, b) => rdNum(a.card.id) - rdNum(b.card.id));
    listP.textContent = entries.length
      ? entries.map((e) => `${e.qty}× ${e.card.name}`).join(', ')
      : '—';

    block.append(head, listP);
    return { block, clean };
  };

  if (payload.format === 'bo3') {
    dom.shareImportDesc.textContent = t('shareImportDescBo3', payload.seriesName);
    const rendered = payload.decks.map((dm, idx) =>
      makePreviewBlock(payload.deckNames[idx] || `Deck ${idx + 1}`, dm)
    );
    dom.shareImportPreview.replaceChildren(...rendered.map((r) => r.block));
    const missing = getMissingCardsForMaps(rendered.map((r) => r.clean));
    dom.shareImportFeasibility.hidden = false;
    if (missing.length === 0) {
      dom.shareImportFeasibility.classList.remove('is-missing');
      dom.shareImportFeasibilityText.textContent = t('feasibilityOk');
    } else {
      dom.shareImportFeasibility.classList.add('is-missing');
      const listStr =
        missing.slice(0, 4).map((m) => `${m.missing}× ${m.card.name}`).join(', ') +
        (missing.length > 4 ? ` (+${missing.length - 4})` : '');
      const totalMissing = missing.reduce((s, m) => s + m.missing, 0);
      dom.shareImportFeasibilityText.textContent = t('feasibilityMissing', totalMissing, listStr);
    }
  } else {
    dom.shareImportDesc.textContent = t('shareImportDescStd', payload.name);
    const { block, clean } = makePreviewBlock(payload.name, payload.cards);
    dom.shareImportPreview.replaceChildren(block);
    const missing = getMissingCardsForMaps([clean]);
    dom.shareImportFeasibility.hidden = false;
    if (missing.length === 0) {
      dom.shareImportFeasibility.classList.remove('is-missing');
      dom.shareImportFeasibilityText.textContent = t('feasibilityOk');
    } else {
      dom.shareImportFeasibility.classList.add('is-missing');
      const listStr =
        missing.slice(0, 4).map((m) => `${m.missing}× ${m.card.name}`).join(', ') +
        (missing.length > 4 ? ` (+${missing.length - 4})` : '');
      const totalMissing = missing.reduce((s, m) => s + m.missing, 0);
      dom.shareImportFeasibilityText.textContent = t('feasibilityMissing', totalMissing, listStr);
    }
  }
}

function clearShareHash() {
  if (location.hash.startsWith('#deck=')) {
    history.replaceState(null, '', `${location.pathname}${location.search}`);
  }
}

function openShareImportModalIfNeeded() {
  if (!state.pendingSharedPayload || !dom.shareImportDialog) return;
  syncShareImportModal();
  if (!dom.shareImportDialog.open) {
    dom.shareImportDialog.showModal();
  }
}

function bindEvents() {
  dom.langButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      state.lang = btn.dataset.lang;
      safeStorageSet(LANG_KEY, state.lang);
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
    syncGlossaryFilter(dom.rulesDialogBody, state.filters.keyword, undefined, t);
  });
  dom.filterCollection.addEventListener('change', (e) => {
    state.filters.collection = e.target.value;
    renderCatalog();
  });
  dom.toggleOnlyOwned.addEventListener('change', (e) => {
    state.filters.onlyOwned = e.target.checked;
    renderCatalog();
  });
  dom.toggleLimitCollection.addEventListener('change', (e) => {
    state.filters.limitCollection = e.target.checked;
    renderAll();
  });
  dom.toggleIncludeDiy?.addEventListener('change', (e) => {
    state.includeDiyInFeasibility = e.target.checked;
    saveState();
    renderAll();
  });
  dom.sortBy.addEventListener('change', (e) => {
    state.filters.sort = e.target.value;
    renderCatalog();
  });
  dom.btnResetFilters.addEventListener('click', () => {
    state.filters = { search: '', type: 'all', rarity: 'all', power: 'all', keyword: 'all', collection: 'all', hideSummon: true, onlyOwned: false, limitCollection: false, sort: 'id-asc' };
    state.rulesSearchQuery = '';
    dom.searchInput.value = '';
    dom.filterType.value = 'all';
    dom.filterRarity.value = 'all';
    dom.filterPower.value = 'all';
    dom.filterKeyword.value = 'all';
    dom.filterCollection.value = 'all';
    dom.toggleHideSummon.checked = true;
    dom.toggleOnlyOwned.checked = false;
    dom.toggleLimitCollection.checked = false;
    dom.sortBy.value = 'id-asc';
    renderAll();
    syncGlossaryFilter(dom.rulesDialogBody, 'all', '', t);
  });

  dom.spaceButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      if (btn.dataset.space === 'collection') {
        state.format = 'collection';
        state.deckView = false;
      } else {
        state.format = state.deckFormat || 'standard';
      }
      renderAll();
    });
  });

  dom.fmtButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      state.deckFormat = btn.dataset.format;
      state.format = state.deckFormat;
      renderAll();
    });
  });

  let suppressScrollCompact = false;
  let savedCatalogScrollY = 0;

  const syncCompactMetrics = (useCurrentToolbarHold = true) => {
    const rootStyle = document.documentElement.style;
    const wasCompact = document.body.classList.contains('is-controls-compact');
    if (wasCompact) document.body.classList.remove('is-controls-compact');
    const tbRect = dom.toolbar.getBoundingClientRect();
    const dpRect = dom.deckPanel.getBoundingClientRect();
    const tbHold = dom.toolbar.offsetHeight + 16;
    const overhang = state.deckCollapsed ? 6 : 0;
    rootStyle.setProperty('--tb-left', `${tbRect.left - overhang}px`);
    rootStyle.setProperty('--tb-width', `${tbRect.width + overhang}px`);
    rootStyle.setProperty('--dp-left', `${dpRect.left}px`);
    rootStyle.setProperty('--dp-width', `${dpRect.width + overhang}px`);
    if (useCurrentToolbarHold) {
      rootStyle.setProperty('--toolbar-hold', `${tbHold}px`);
    }
    if (wasCompact) document.body.classList.add('is-controls-compact');
  };

  dom.btnDeckView.addEventListener('click', () => {
    const enteringDeckView = !state.deckView;
    const wasCompact = document.body.classList.contains('is-controls-compact');
    if (enteringDeckView) {
      savedCatalogScrollY = window.scrollY;
    }
    suppressScrollCompact = true;
    state.deckView = enteringDeckView;
    document.body.classList.remove('is-mobile-deck-open');
    dom.btnMobileDeck.setAttribute('aria-expanded', 'false');
    renderAll();

    if (wasCompact) {
      syncCompactMetrics(false);
      document.documentElement.style.setProperty('--toolbar-hold', enteringDeckView ? '34px' : `${dom.toolbar.offsetHeight + 16}px`);
      document.body.classList.add('is-controls-compact');
      if (!enteringDeckView && savedCatalogScrollY > 100) {
        window.scrollTo({ top: savedCatalogScrollY, behavior: 'instant' });
      }
    }
    requestAnimationFrame(() => {
      suppressScrollCompact = false;
    });
  });

  const openDeckSelectorMenu = (focusSelected = false) => {
    renderDeckSelectorMenu();
    dom.deckSelectorMenu.hidden = false;
    dom.deckSelector.setAttribute('aria-expanded', 'true');
    if (focusSelected) {
      const target =
        dom.deckSelectorMenu.querySelector('.deck-menu-row.is-selected .deck-menu-select-btn') ||
        dom.deckSelectorMenu.querySelector('.deck-menu-select-btn');
      target?.focus();
    }
  };

  dom.deckSelector.addEventListener('click', (e) => {
    e.stopPropagation();
    if (dom.deckSelectorMenu.hidden) openDeckSelectorMenu(false);
    else closeDeckSelectorMenu();
  });

  dom.deckSelector.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      openDeckSelectorMenu(true);
    } else if (e.key === 'Escape' && !dom.deckSelectorMenu.hidden) {
      e.preventDefault();
      closeDeckSelectorMenu();
    }
  });

  dom.deckSelectorMenu.addEventListener('keydown', (e) => {
    if (e.target.classList.contains('deck-inline-input')) return;
    const selectBtns = [...dom.deckSelectorMenu.querySelectorAll('.deck-menu-select-btn')];
    if (!selectBtns.length) return;
    const curRow = e.target.closest('.deck-menu-row');
    const rowSelectBtn = curRow?.querySelector('.deck-menu-select-btn');
    const curIdx = selectBtns.indexOf(rowSelectBtn);

    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      closeDeckSelectorMenu();
      dom.deckSelector.focus();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      const next = selectBtns[(curIdx + 1) % selectBtns.length] || selectBtns[0];
      next.focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      const prev = selectBtns[(curIdx - 1 + selectBtns.length) % selectBtns.length] || selectBtns[0];
      prev.focus();
    } else if (e.key === 'Home') {
      e.preventDefault();
      selectBtns[0].focus();
    } else if (e.key === 'End') {
      e.preventDefault();
      selectBtns[selectBtns.length - 1].focus();
    } else if (e.key === 'ArrowRight') {
      const editBtn = curRow?.querySelector('.deck-menu-edit-btn');
      if (editBtn) {
        e.preventDefault();
        editBtn.focus();
      }
    } else if (e.key === 'ArrowLeft' && rowSelectBtn) {
      e.preventDefault();
      rowSelectBtn.focus();
    }
  });

  document.addEventListener('click', (e) => {
    if (!e.target.closest('.deck-dropdown-wrap')) {
      closeDeckSelectorMenu();
    }
  });
  dom.btnNewDeck.addEventListener('click', () => {
    if (state.format === 'collection') createNewCollection();
    else if (state.format === 'bo3') createNewBo3Series();
    else createNewDeck();
  });
  dom.btnDupDeck.addEventListener('click', () => {
    if (state.format === 'collection') duplicateActiveCollection();
    else if (state.format === 'bo3') duplicateActiveBo3Series();
    else duplicateActiveDeck();
  });

  dom.btnDelDeck.addEventListener('click', () => {
    if (state.format === 'collection') {
      if (state.activeCollectionView === 'main' || state.activeCollectionView.startsWith('__')) return;
      const colObj = getActiveCollectionObj();
      pendingConfirmAction = 'delete-col';
      dom.confirmClearTitle.textContent = t('confirmDelColTitle', colObj.name);
      dom.confirmClearDesc.textContent = t('confirmDelColDesc');
      dom.confirmClearDialog.returnValue = '';
      dom.confirmClearDialog.showModal();
      return;
    }
    if (state.format === 'bo3') {
      if (state.bo3Library.length <= 1) return;
      const series = getActiveBo3Series();
      pendingConfirmAction = 'delete-bo3';
      dom.confirmClearTitle.textContent = t('confirmDelBo3Title', series.name);
      dom.confirmClearDesc.textContent = t('confirmDelBo3Desc');
      dom.confirmClearDialog.returnValue = '';
      dom.confirmClearDialog.showModal();
      return;
    }
    if (state.library.length <= 1) return;
    const active = getActiveLibraryDeck();
    const usedInBo3 = getBo3UsageForDeck(active);
    pendingConfirmAction = 'delete-deck';
    dom.confirmClearTitle.textContent = t('confirmDelDeckTitle', active.name);
    dom.confirmClearDesc.textContent = t('confirmDelDeckDesc', usedInBo3);
    dom.confirmClearDialog.returnValue = '';
    dom.confirmClearDialog.showModal();
  });

  let openBo3SlotIdx = null;

  const closeBo3SlotMenu = () => {
    openBo3SlotIdx = null;
    dom.bo3SlotMenu.hidden = true;
    dom.bo3TabButtons.forEach((b) => b.setAttribute('aria-expanded', 'false'));
  };

  const openBo3SlotMenu = (idx) => {
    openBo3SlotIdx = idx;
    const series = getActiveBo3Series();
    series.sourceIds = series.sourceIds || [null, null, null];

    const currentSlotFp = mainDeckFingerprint(state.decks.bo3[idx]);

    const items = state.library.map((d) => {
      const fp = mainDeckFingerprint(d.cards);
      const usedOtherIdx = [0, 1, 2].find(
        (otherIdx) => otherIdx !== idx && fp.length > 0 && fp === mainDeckFingerprint(state.decks.bo3[otherIdx])
      );
      const isLocked = usedOtherIdx !== undefined;
      const isCurrent = fp.length > 0 && fp === currentSlotFp;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `bo3-slot-option${isCurrent ? ' is-selected' : ''}`;
      btn.disabled = isLocked;

      const titleSpan = document.createElement('span');
      titleSpan.textContent = d.name;

      const metaSpan = document.createElement('span');
      metaSpan.className = 'bo3-slot-meta';
      const { mainCount } = getDeckCounts(d.cards);
      metaSpan.textContent = `${mainCount}/16`;

      if (isLocked) {
        const lockIcon = document.createElement('span');
        lockIcon.className = 'material-symbols-outlined';
        lockIcon.setAttribute('aria-hidden', 'true');
        lockIcon.textContent = 'lock';
        metaSpan.prepend(lockIcon);
      } else if (isCurrent) {
        const checkIcon = document.createElement('span');
        checkIcon.className = 'material-symbols-outlined';
        checkIcon.setAttribute('aria-hidden', 'true');
        checkIcon.textContent = 'check';
        metaSpan.prepend(checkIcon);
      }

      btn.append(titleSpan, metaSpan);
      btn.addEventListener('click', () => {
        state.decks.bo3[idx] = { ...d.cards };
        state.deckNames.bo3[idx] = d.name;
        series.sourceIds[idx] = null;
        closeBo3SlotMenu();
        saveState();
        renderAll();
      });
      return btn;
    });

    const newBtn = document.createElement('button');
    newBtn.type = 'button';
    newBtn.className = 'bo3-slot-option';
    newBtn.textContent = t('newDeckOption');
    newBtn.addEventListener('click', () => {
      state.decks.bo3[idx] = {};
      state.deckNames.bo3[idx] = `Deck ${idx + 1}`;
      series.sourceIds[idx] = null;
      state.activeBo3Index = idx;
      state.deckView = false;
      closeBo3SlotMenu();
      saveState();
      renderAll();
      if (dom.btnEditBo3Name && !dom.btnEditBo3Name.hidden) {
        dom.btnEditBo3Name.click();
      }
    });
    items.push(newBtn);

    if (state.showStarterDecks && state.starters.length > 0) {
      const secHeader = document.createElement('div');
      secHeader.className = 'bo3-slot-section-label';
      secHeader.textContent = t('starterMenuHeader');
      items.push(secHeader);

      for (const starter of state.starters) {
        const mergedCards = sanitizeCardMap(getStarterMergedCards(starter), 99);
        const fp = mainDeckFingerprint(mergedCards);
        const usedOtherIdx = [0, 1, 2].find(
          (otherIdx) => otherIdx !== idx && fp.length > 0 && fp === mainDeckFingerprint(state.decks.bo3[otherIdx])
        );
        const isLocked = usedOtherIdx !== undefined;
        const isCurrent = fp.length > 0 && fp === currentSlotFp;

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `bo3-slot-option${isCurrent ? ' is-selected' : ''}`;
        btn.disabled = isLocked;

        const titleSpan = document.createElement('span');
        titleSpan.textContent = getStarterName(starter, state.lang);

        const metaSpan = document.createElement('span');
        metaSpan.className = 'bo3-slot-meta';
        const { mainCount } = getDeckCounts(mergedCards);
        metaSpan.textContent = `${mainCount}/16`;

        if (isLocked) {
          metaSpan.prepend(makeIcon('lock'));
        } else if (isCurrent) {
          metaSpan.prepend(makeIcon('check'));
        }

        btn.append(titleSpan, metaSpan);
        btn.addEventListener('click', () => {
          state.decks.bo3[idx] = { ...mergedCards };
          state.deckNames.bo3[idx] = getStarterName(starter, state.lang);
          series.sourceIds[idx] = null;
          closeBo3SlotMenu();
          saveState();
          renderAll();
        });
        items.push(btn);
      }
    }

    dom.bo3SlotMenu.replaceChildren(...items);
    dom.bo3SlotMenu.hidden = false;
    dom.bo3TabButtons.forEach((b, i) => b.setAttribute('aria-expanded', String(i === idx)));
  };

  dom.bo3SlotMenu.addEventListener('keydown', (e) => {
    const enabledOpts = [...dom.bo3SlotMenu.querySelectorAll('.bo3-slot-option:not(:disabled)')];
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      const idxToFocus = openBo3SlotIdx ?? state.activeBo3Index;
      closeBo3SlotMenu();
      dom.bo3TabButtons[idxToFocus]?.focus();
      return;
    }
    if (!enabledOpts.length) return;
    const curIdx = enabledOpts.indexOf(document.activeElement);
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      enabledOpts[(curIdx + 1) % enabledOpts.length].focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      enabledOpts[(curIdx - 1 + enabledOpts.length) % enabledOpts.length].focus();
    } else if (e.key === 'Home') {
      e.preventDefault();
      enabledOpts[0].focus();
    } else if (e.key === 'End') {
      e.preventDefault();
      enabledOpts[enabledOpts.length - 1].focus();
    }
  });

  dom.bo3TabButtons.forEach((tabBtn) => {
    tabBtn.addEventListener('keydown', (e) => {
      const idx = Number(tabBtn.dataset.deckIdx);
      if (isSharedMode()) return;
      if (!state.deckCollapsed && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
        e.preventDefault();
        state.activeBo3Index = idx;
        renderAll();
        openBo3SlotMenu(idx);
        const firstOpt =
          dom.bo3SlotMenu.querySelector('.bo3-slot-option.is-selected:not(:disabled)') ||
          dom.bo3SlotMenu.querySelector('.bo3-slot-option:not(:disabled)');
        firstOpt?.focus();
      } else if (e.key === 'Escape' && !dom.bo3SlotMenu.hidden) {
        e.preventDefault();
        closeBo3SlotMenu();
      }
    });
  });

  dom.btnColDiscord.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(formatDiscordText('collection'));
      const prev = dom.btnColDiscord.textContent;
      dom.btnColDiscord.textContent = t('fbCopied');
      setTimeout(() => { dom.btnColDiscord.textContent = prev; }, 1600);
    } catch {
      // Clipboard write may be denied in restricted contexts.
    }
  });

  dom.bo3TabButtons.forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const idx = Number(btn.dataset.deckIdx);
      if (state.deckCollapsed && !dom.filtersDrawer?.classList.contains('is-open')) {
        state.activeBo3Index = idx;
        closeBo3SlotMenu();
        renderAll();
        return;
      }
      if (isSharedMode()) {
        state.activeBo3Index = idx;
        closeBo3SlotMenu();
        renderAll();
        return;
      }
      const wasActive = state.activeBo3Index === idx;
      const wasOpenSame = openBo3SlotIdx === idx && !dom.bo3SlotMenu.hidden;
      if (!wasActive) {
        state.activeBo3Index = idx;
        closeBo3SlotMenu();
        renderAll();
        return;
      }
      if (wasOpenSame) closeBo3SlotMenu();
      else openBo3SlotMenu(idx);
    });
  });

  document.addEventListener('click', (e) => {
    if (!e.target.closest('#bo3-tabs')) {
      closeBo3SlotMenu();
    }
  });

  let deckTitleBeforeEdit = '';

  const finishDeckTitleEdit = (save) => {
    if (!dom.deckNameInput || dom.deckNameInput.dataset.editing !== 'true') return;
    dom.deckNameInput.dataset.editing = 'false';
    dom.deckNameInput.readOnly = true;
    dom.deckNameInput.tabIndex = -1;
    const starterActive = Boolean(getActiveStarterPreview());
    if (dom.btnEditBo3Name && !isSharedMode() && state.format !== 'collection' && !starterActive) {
      dom.btnEditBo3Name.hidden = false;
    }
    if (state.format === 'bo3') {
      const nextVal = save ? dom.deckNameInput.value.trim().slice(0, 40) : deckTitleBeforeEdit;
      const finalName = nextVal || deckTitleBeforeEdit || `Deck ${state.activeBo3Index + 1}`;
      state.deckNames.bo3[state.activeBo3Index] = finalName;
      dom.deckNameInput.value = finalName;
      const activeTabBtn = dom.bo3TabButtons[state.activeBo3Index];
      const nameSpan = activeTabBtn?.querySelector('.bo3-tab-name');
      if (nameSpan) nameSpan.textContent = finalName;
      if (dom.btnEditBo3Name) {
        const renameLbl = t('renameItemAria', finalName);
        dom.btnEditBo3Name.setAttribute('aria-label', renameLbl);
        dom.btnEditBo3Name.title = renameLbl;
      }
      if (save) saveState();
    } else if (state.format === 'standard' && !starterActive) {
      const active = getActiveLibraryDeck();
      const nextVal = save ? dom.deckNameInput.value.trim().slice(0, 40) : deckTitleBeforeEdit;
      const finalName = nextVal || deckTitleBeforeEdit || t('defaultDeckName');
      active.name = finalName;
      dom.deckNameInput.value = finalName;
      const { mainCount } = getDeckCounts(active.cards);
      if (dom.deckSelectorLabel) dom.deckSelectorLabel.textContent = `${finalName} (${mainCount}/16)`;
      if (dom.btnEditBo3Name) {
        const renameLbl = t('renameItemAria', finalName);
        dom.btnEditBo3Name.setAttribute('aria-label', renameLbl);
        dom.btnEditBo3Name.title = renameLbl;
      }
      if (save) saveState();
    }
  };

  dom.btnEditBo3Name?.addEventListener('click', () => {
    if (isSharedMode() || state.format === 'collection' || getActiveStarterPreview() || !dom.deckNameInput) return;
    deckTitleBeforeEdit = state.format === 'bo3'
      ? (state.deckNames.bo3[state.activeBo3Index] || `Deck ${state.activeBo3Index + 1}`)
      : (getActiveLibraryDeck().name || t('defaultDeckName'));
    dom.deckNameInput.value = deckTitleBeforeEdit;
    dom.deckNameInput.dataset.editing = 'true';
    dom.deckNameInput.readOnly = false;
    dom.deckNameInput.tabIndex = 0;
    dom.btnEditBo3Name.hidden = true;
    dom.deckNameInput.focus();
    dom.deckNameInput.select();
  });

  dom.deckNameInput.addEventListener('keydown', (e) => {
    if (dom.deckNameInput.dataset.editing !== 'true') return;
    if (e.key === 'Enter') {
      e.preventDefault();
      e.stopPropagation();
      finishDeckTitleEdit(true);
      dom.deckNameInput.blur();
      dom.btnEditBo3Name?.focus();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      finishDeckTitleEdit(false);
      dom.deckNameInput.blur();
      dom.btnEditBo3Name?.focus();
    }
  });

  dom.deckNameInput.addEventListener('blur', () => {
    if (dom.deckNameInput.dataset.editing === 'true') {
      finishDeckTitleEdit(true);
    }
  });

  dom.deckNameInput.addEventListener('input', (e) => {
    if (dom.deckNameInput.readOnly) return;
    const val = e.target.value;
    if (state.format === 'collection') {
      if (!state.activeCollectionView.startsWith('__')) {
        const colObj = getActiveCollectionObj();
        colObj.name = val;
        const opt = dom.deckSelector.querySelector(`option[value="${colObj.id}"]`);
        if (opt) {
          const count = Object.values(colObj.cards).filter((q) => q > 0).length;
          opt.textContent = `${val || 'Collection'} (${count})`;
        }
      }
    } else if (state.format === 'standard') {
      const active = getActiveLibraryDeck();
      active.name = val;
      const opt = dom.deckSelector.querySelector(`option[value="${active.id}"]`);
      if (opt) {
        const { mainCount } = getDeckCounts(active.cards);
        opt.textContent = `${val || t('defaultDeckName')} (${mainCount}/16)`;
      }
    } else {
      state.deckNames.bo3[state.activeBo3Index] = val;
      const activeTabBtn = dom.bo3TabButtons[state.activeBo3Index];
      const nameSpan = activeTabBtn?.querySelector('.bo3-tab-name');
      if (nameSpan) nameSpan.textContent = val || `Deck ${state.activeBo3Index + 1}`;
    }
    saveState();
  });

  dom.btnClearDeck.addEventListener('click', () => {
    if (isStarterPreviewActive()) return;
    const active = getActiveDeckMap();
    const isCol = state.format === 'collection';
    const hasDiy = isCol
      ? Object.keys((state.activeCollectionView.startsWith('__') ? getMainCollection() : getActiveCollectionObj()).diyCollection || {}).length > 0
      : false;
    if (Object.keys(active).length === 0 && !hasDiy) return;
    pendingConfirmAction = 'clear';
    dom.confirmClearTitle.textContent = isCol ? t('confirmClearTitleCol') : t('confirmClearTitle');
    dom.confirmClearDesc.textContent = isCol ? t('confirmClearDescCol') : t('confirmClearDesc');
    dom.confirmClearDialog.returnValue = '';
    dom.confirmClearDialog.showModal();
  });

  dom.confirmClearDialog.addEventListener('close', () => {
    const choice = dom.confirmClearDialog.returnValue;
    dom.confirmClearDialog.returnValue = '';
    if (choice !== 'confirm') return;
    if (pendingConfirmAction === 'clear-diy-plan') {
      state.diyPlan = clearDiyPlan();
      state.diyPlanUi.feedbackMessage = '';
      saveState();
      renderAll();
      return;
    }
    if (pendingConfirmAction === 'delete-col') {
      deleteActiveCollection();
      return;
    }
    if (pendingConfirmAction === 'delete-bo3') {
      deleteActiveBo3Series();
      return;
    }
    if (pendingConfirmAction === 'delete-deck') {
      deleteActiveDeck();
      return;
    }
    if (state.format === 'collection') {
      const targetCol = state.activeCollectionView.startsWith('__')
        ? getMainCollection()
        : getActiveCollectionObj();
      targetCol.cards = {};
      targetCol.diyCollection = {};
    } else if (state.format === 'standard') {
      getActiveLibraryDeck().cards = {};
    } else {
      state.decks.bo3[state.activeBo3Index] = {};
      const series = getActiveBo3Series();
      if (series.sourceIds) series.sourceIds[state.activeBo3Index] = null;
    }
    saveState();
    renderAll();
  });

  const closeHeaderMenu = () => {
    dom.headerMenuPanel.classList.remove('is-open');
    dom.btnHeaderMenu.setAttribute('aria-expanded', 'false');
  };

  const getHeaderMenuFocusables = () => [
    ...dom.headerMenuPanel.querySelectorAll('button:not(:disabled), input:not(:disabled)'),
  ];

  dom.btnHeaderMenu.addEventListener('click', (e) => {
    e.stopPropagation();
    const open = dom.headerMenuPanel.classList.toggle('is-open');
    dom.btnHeaderMenu.setAttribute('aria-expanded', String(open));
  });

  dom.btnHeaderMenu.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      dom.headerMenuPanel.classList.add('is-open');
      dom.btnHeaderMenu.setAttribute('aria-expanded', 'true');
      const items = getHeaderMenuFocusables();
      (e.key === 'ArrowUp' ? items[items.length - 1] : items[0])?.focus();
    } else if (e.key === 'Escape' && dom.headerMenuPanel.classList.contains('is-open')) {
      e.preventDefault();
      closeHeaderMenu();
    }
  });

  dom.headerMenuPanel.addEventListener('keydown', (e) => {
    if (!dom.headerMenuPanel.classList.contains('is-open')) return;
    const items = getHeaderMenuFocusables();
    if (!items.length) return;
    const curIdx = items.indexOf(document.activeElement);
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      closeHeaderMenu();
      dom.btnHeaderMenu.focus();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      items[(curIdx + 1) % items.length].focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      items[(curIdx - 1 + items.length) % items.length].focus();
    } else if (e.key === 'Home') {
      e.preventDefault();
      items[0].focus();
    } else if (e.key === 'End') {
      e.preventDefault();
      items[items.length - 1].focus();
    }
  });

  dom.headerMenuPanel.addEventListener('click', (e) => {
    if (e.target.closest('button')) {
      closeHeaderMenu();
    }
  });

  document.addEventListener('click', (e) => {
    if (!e.target.closest('.header-menu-wrap')) {
      closeHeaderMenu();
    }
  });

  dom.btnShare?.addEventListener('click', () => {
    closeHeaderMenu();
    setMobileOverlay(null);
    openShareModal();
  });

  dom.btnDeckShare?.addEventListener('click', () => {
    setMobileOverlay(null);
    openShareModal();
  });

  dom.btnExitShare?.addEventListener('click', () => {
    setMobileOverlay(null);
    exitSharedSession();
  });

  dom.btnRules?.addEventListener('click', () => {
    const searchEl = dom.rulesDialogBody?.querySelector('#glossary-search');
    syncGlossaryFilter(
      dom.rulesDialogBody,
      state.filters.keyword,
      searchEl ? searchEl.value : state.rulesSearchQuery,
      t
    );
    if (!('commandForElement' in HTMLButtonElement.prototype) && !dom.rulesDialog?.open) {
      dom.rulesDialog?.showModal();
    }
  });

  dom.btnOnboarding?.addEventListener('click', () => {
    closeHeaderMenu();
    setMobileOverlay(null);
    onboardingCtrl?.start({
      force: true,
      triggerEl: isMobileViewport() ? dom.btnMobileMenu : dom.btnHeaderMenu,
    });
  });

  dom.btnBo3Triptych?.addEventListener('click', () => {
    renderBo3TriptychView();
    if (!dom.bo3TriptychDialog?.open) {
      dom.bo3TriptychDialog?.showModal();
    }
  });

  dom.btnDiyPlan?.addEventListener('click', () => {
    closeHeaderMenu();
    setMobileOverlay(null);
    openDiyPlanModal();
  });

  dom.btnDeckDiyPlan?.addEventListener('click', () => {
    setMobileOverlay(null);
    openDiyPlanModal();
  });

  const dismissSharedPayload = () => {
    state.pendingSharedPayload = null;
    clearShareHash();
    if (dom.shareImportDialog?.open) dom.shareImportDialog.close();
  };

  dom.btnCloseShareImport?.addEventListener('click', dismissSharedPayload);
  dom.btnDismissShare?.addEventListener('click', dismissSharedPayload);
  dom.shareImportDialog?.addEventListener('close', () => {
    if (state.pendingSharedPayload) {
      state.pendingSharedPayload = null;
      clearShareHash();
    }
  });

  dom.btnAcceptShare?.addEventListener('click', () => {
    const payload = state.pendingSharedPayload;
    if (!payload) return;
    if (payload.format === 'bo3') {
      const newId = `bo3_${Date.now()}`;
      state.bo3Library.push({
        id: newId,
        name: sanitizeName(payload.seriesName, `${t('newBo3Base')} ${state.bo3Library.length + 1}`),
        decks: payload.decks.map((dm) => sanitizeCardMap(dm, 99)),
        deckNames: payload.deckNames.map((n, i) => sanitizeName(n, `Deck ${i + 1}`)),
        sourceIds: [null, null, null],
      });
      state.activeBo3LibraryId = newId;
      state.activeBo3Index = 0;
      state.deckFormat = 'bo3';
      state.format = 'bo3';
    } else {
      const newId = `deck_${Date.now()}`;
      state.library.push({
        id: newId,
        name: sanitizeName(payload.name, `${t('newDeckBase')} ${state.library.length + 1}`),
        cards: sanitizeCardMap(payload.cards, 99),
      });
      state.activeLibraryId = newId;
      state.deckFormat = 'standard';
      state.format = 'standard';
    }
    state.pendingSharedPayload = null;
    clearShareHash();
    saveState();
    renderAll();
    if (dom.shareImportDialog?.open) dom.shareImportDialog.close();
  });

  window.addEventListener('hashchange', async () => {
    if (location.hash.startsWith('#share=') || location.hash.startsWith('#deck=')) {
      const bundle = await parseShareUrlHashAsync(location.hash, {
        cardsById: state.cardsById,
        maxBytes: MAX_IMPORT_BYTES,
        rdNum,
      });
      if (bundle) {
        enterSharedSession(bundle);
      }
    } else if (isSharedMode()) {
      exitSharedSession();
    }
  });

  dom.modalBtnAdd.addEventListener('click', () => {
    if (state.modalCardId != null) addCard(state.modalCardId);
  });
  dom.modalBtnRemove.addEventListener('click', () => {
    if (state.modalCardId != null) removeCard(state.modalCardId);
  });
  dom.modalDiyAdd?.addEventListener('click', () => {
    if (state.modalCardId != null) adjustCardDiyStock(state.modalCardId, 1);
  });
  dom.modalDiyRemove?.addEventListener('click', () => {
    if (state.modalCardId != null) adjustCardDiyStock(state.modalCardId, -1);
  });
  dom.modalBtnPrev.addEventListener('click', () => navigateModal(-1));
  dom.modalBtnNext.addEventListener('click', () => navigateModal(1));

  document.addEventListener('keydown', (e) => {
    if (dom.cardDialog.open) {
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        navigateModal(-1);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        navigateModal(1);
      }
      return;
    }
    if (e.key === 'Escape') {
      if (document.body.classList.contains('is-mobile-menu-open')) {
        e.preventDefault();
        setMobileOverlay(null);
        dom.btnMobileMenu?.focus();
      } else if (document.body.classList.contains('is-mobile-deck-open')) {
        e.preventDefault();
        setMobileOverlay(null);
        dom.btnMobileDeck?.focus();
      } else if (dom.filtersDrawer.classList.contains('is-open')) {
        e.preventDefault();
        dom.filtersDrawer.classList.remove('is-open');
        dom.workspace.classList.remove('is-filters-open');
        dom.btnToggleFilters.setAttribute('aria-expanded', 'false');
        dom.btnToggleFilters?.focus();
      }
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
    safeStorageSet(COMPACT_CARDS_KEY, String(state.compactCards));
    renderCatalog();
  });
  dom.toggleStarterDecks?.addEventListener('change', (e) => {
    state.showStarterDecks = e.target.checked;
    if (!state.showStarterDecks) state.activeStarterId = null;
    safeStorageSet(SHOW_STARTERS_KEY, String(state.showStarterDecks));
    renderAll();
  });
  dom.toggleDiyFeatures?.addEventListener('change', (e) => {
    state.showDiyFeatures = e.target.checked;
    if (!state.showDiyFeatures && dom.diyPlanDialog?.open) {
      dom.diyPlanDialog.close();
    }
    safeStorageSet(SHOW_DIY_KEY, String(state.showDiyFeatures));
    renderAll();
  });
  dom.btnToggleDeck.addEventListener('click', () => {
    state.deckCollapsed = !state.deckCollapsed;
    safeStorageSet(DECK_COLLAPSED_KEY, String(state.deckCollapsed));
    document.body.classList.remove('is-controls-compact');
    document.documentElement.style.removeProperty('--toolbar-hold');
    renderDeckPanel();
  });

  window.addEventListener('resize', () => {
    syncMobileMenuOffset();
  }, { passive: true });

  dom.btnToggleFilters.addEventListener('click', () => {
    const open = dom.filtersDrawer.classList.toggle('is-open');
    dom.workspace.classList.toggle('is-filters-open', open);
    dom.btnToggleFilters.setAttribute('aria-expanded', String(open));
  });

  const syncMobileMenuOffset = () => {
    if (document.body.classList.contains('is-mobile-menu-open')) {
      dom.toolbar.style.paddingTop = `${dom.headerControls.offsetHeight + 12}px`;
    } else {
      dom.toolbar.style.paddingTop = '';
    }
  };

  const setMobileOverlay = (which) => {
    const menuOpen = which === 'menu' && !document.body.classList.contains('is-mobile-menu-open');
    const deckOpen = which === 'deck' && !document.body.classList.contains('is-mobile-deck-open');
    document.body.classList.toggle('is-mobile-menu-open', menuOpen);
    document.body.classList.toggle('is-mobile-deck-open', deckOpen);
    dom.btnMobileMenu.setAttribute('aria-expanded', String(menuOpen));
    dom.btnMobileDeck.setAttribute('aria-expanded', String(deckOpen));
    syncMobileMenuOffset();
  };

  dom.btnMobileMenu.addEventListener('click', () => setMobileOverlay('menu'));
  dom.btnMobileDeck.addEventListener('click', () => setMobileOverlay('deck'));
  dom.btnMobileCloseMenu.addEventListener('click', () => setMobileOverlay(null));
  dom.btnMobileCloseDeck.addEventListener('click', () => setMobileOverlay(null));

  const setMobileSnap = (snap) => {
    state.mobileSnap = snap;
    safeStorageSet(MOBILE_SNAP_KEY, String(state.mobileSnap));
    document.body.classList.toggle('is-mobile-snap', state.mobileSnap);
    dom.toggleMobileSnap.checked = state.mobileSnap;
    dom.btnMobileGrid.classList.toggle('is-active-view', !state.mobileSnap);
    dom.btnMobileGrid.setAttribute('aria-pressed', String(!state.mobileSnap));
  };

  dom.toggleMobileSnap.addEventListener('change', (e) => setMobileSnap(e.target.checked));
  dom.btnMobileGrid.addEventListener('click', () => setMobileSnap(!state.mobileSnap));

  const triggerProfileBackupDownload = () => {
    syncLibraryToStandard();
    syncBo3LibraryToActive();
    syncCollectionsToMain();
    const fullSel = {
      collectionId: 'main',
      official: true,
      diyStock: true,
      diyPlan: true,
      standardIds: state.library.map((d) => d.id),
      bo3Ids: state.bo3Library.map((b) => b.id),
    };
    const jsonText = buildIoExportJson(fullSel);
    const blob = new Blob([jsonText], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `stcg-ragnarok-full-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    recordJsonExportTimestamp();
  };

  dom.btnQuickBackup?.addEventListener('click', triggerProfileBackupDownload);

  dom.btnIo.addEventListener('click', () => {
    closeHeaderMenu();
    setMobileOverlay(null);
    openIoModal();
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

function initOnboarding() {
  if (!dom.onboardingOverlay) return;
  const isVisibleTarget = (el) => {
    if (!el || el.hidden) return false;
    const rect = el.getBoundingClientRect?.();
    return Boolean(rect && rect.width > 0 && rect.height > 0);
  };
  const firstVisible = (...candidates) => candidates.find((el) => isVisibleTarget(el)) || null;

  onboardingCtrl = createOnboardingController({
    overlayEl: dom.onboardingOverlay,
    t,
    getLang: () => state.lang,
    onLangChange: (nextLang) => {
      if (nextLang !== 'en' && nextLang !== 'fr') return;
      state.lang = nextLang;
      safeStorageSet(LANG_KEY, state.lang);
      applyLanguage();
    },
    storageGet: safeStorageGet,
    storageSet: safeStorageSet,
    storageKey: ONBOARDING_DONE_KEY,
    getRestoreFocusEl: () => (isMobileViewport() ? dom.btnMobileMenu : dom.btnHeaderMenu),
    getSteps: () => [
      {
        key: 'workspace',
        resolveTarget: () =>
          firstVisible(document.querySelector('.space-switch'), document.querySelector('.app-header')),
      },
      {
        key: 'filters',
        resolveTarget: () =>
          firstVisible(
            document.querySelector('.toolbar .search-bar-row'),
            document.getElementById('toolbar') || dom.toolbar,
            dom.btnMobileMenu
          ),
      },
      {
        key: 'catalog',
        resolveTarget: () =>
          firstVisible(document.querySelector('#cards-grid .card-tile'), dom.grid),
      },
      {
        key: 'starters',
        resolveTarget: () =>
          isMobileViewport()
            ? firstVisible(dom.btnMobileDeck, dom.deckPanel)
            : firstVisible(dom.multiDeckBar, dom.deckSelector),
      },
      {
        key: 'bo3',
        resolveTarget: () =>
          firstVisible(dom.deckSubmodeBar, dom.btnHeaderMenu, dom.btnMobileDeck),
      },
    ],
    onStepChange: (step) => {
      if (step?.key === 'starters' && !isMobileViewport()) {
        if (state.format !== 'standard' || state.deckCollapsed) {
          if (!state.onboardingRestoreState) {
            state.onboardingRestoreState = {
              format: state.format,
              deckFormat: state.deckFormat,
              deckCollapsed: state.deckCollapsed,
            };
          }
          state.format = 'standard';
          state.deckFormat = 'standard';
          state.deckCollapsed = false;
          renderDeckPanel();
        }
      }
    },
    onClose: () => {
      if (state.onboardingRestoreState) {
        const prev = state.onboardingRestoreState;
        state.onboardingRestoreState = null;
        state.format = prev.format;
        state.deckFormat = prev.deckFormat;
        state.deckCollapsed = prev.deckCollapsed;
        renderDeckPanel();
      }
    },
  });
}

async function init() {
  loadState();
  initOnboarding();
  bindEvents();
  applyLanguage();
  renderCatalog();
  try {
    const res = await fetch(CARDS_URL);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    state.cards = await res.json();
    state.cardsById = new Map(state.cards.map((c) => [String(c.id), c]));
    state.cardsLoaded = true;
    purgeUnknownCardIdsInState();

    const initialSharedBundle =
      location.hash.startsWith('#share=') || location.hash.startsWith('#deck=')
        ? await parseShareUrlHashAsync(location.hash, {
            cardsById: state.cardsById,
            maxBytes: MAX_IMPORT_BYTES,
            rdNum,
          })
        : null;
    if (initialSharedBundle) {
      enterSharedSession(initialSharedBundle);
    } else {
      renderAll();
    }

    // Load starters without blocking initial catalog rendering
    loadStarters(STARTERS_URL, state.cardsById)
      .then((starters) => {
        state.starters = starters;
        if (!isSharedMode()) {
          renderDeckPanel();
          if (dom.bo3TriptychDialog?.open) renderBo3TriptychView();
        }
      })
      .catch(() => {
        state.starters = [];
      });

    if (!initialSharedBundle && onboardingCtrl?.shouldAutoStart()) {
      onboardingCtrl.start();
    }
  } catch (err) {
    dom.resultsCount.textContent = 'Error loading cards.json';
    const errP = document.createElement('p');
    const codeEl = document.createElement('code');
    codeEl.textContent = CARDS_URL;
    errP.append(
      document.createTextNode('Unable to load '),
      codeEl,
      document.createTextNode(` (${err instanceof Error ? err.message : String(err)}).`)
    );
    dom.grid.replaceChildren(errP);
  }
}

init();
