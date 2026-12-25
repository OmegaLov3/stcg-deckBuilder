const TAB_IDS = ['board', 'anatomy', 'deckbuilding', 'glossary'];

const DEFAULT_GLOSSARY_ENTRIES = [
  {
    id: 'buff',
    keywordKey: 'buff',
    icon: 'arrow_upward',
    title: 'Buff (+X) / Boost',
    desc: 'Increases the power of targeted allied or affected units.',
  },
  {
    id: 'debuff',
    keywordKey: 'debuff',
    icon: 'arrow_downward',
    title: 'Debuff (-X) / Damage',
    desc: 'Reduces the power of targeted cards. Any unit reduced to 0 power is destroyed.',
  },
  {
    id: 'shield',
    keywordKey: 'shield',
    icon: 'shield',
    title: 'Shield (X)',
    desc: 'Grants a protective shield that absorbs up to X points of damage or debuff.',
  },
  {
    id: 'eliminate',
    keywordKey: 'eliminate',
    icon: 'dangerous',
    title: 'Eliminate',
    desc: 'Immediately destroys enemy or target units in the affected slots regardless of power.',
  },
  {
    id: 'destroy',
    keywordKey: 'destroy',
    icon: 'delete_forever',
    title: 'Destroy / When destroyed',
    desc: 'Triggers when a unit is destroyed or destroys specified cards in the effect zone.',
  },
  {
    id: 'bless',
    keywordKey: 'bless',
    icon: 'diamond',
    title: 'Bless',
    desc: 'Blesses affected cards via Dragon Crystals or blessing spells to enable Dragonform awakenings.',
  },
  {
    id: 'dragonform',
    keywordKey: 'dragonform',
    icon: 'auto_awesome',
    title: 'Dragonform',
    desc: 'Allows a blessed Awakened human to summon its Dragonform from the Summon Deck.',
  },
  {
    id: 'replace',
    keywordKey: 'replace',
    icon: 'autorenew',
    title: 'Replace',
    desc: 'Plays onto an existing allied card regardless of slot rank, triggering destruction effects and/or transferring its score.',
  },
  {
    id: 'ranks',
    keywordKey: 'ranks',
    icon: 'trending_up',
    title: 'Increase Position Ranks',
    desc: 'Raises the rank of targeted card slots (up to Rank 3) to enable higher-rank plays.',
  },
  {
    id: 'lifesteal',
    keywordKey: 'lifesteal',
    icon: 'water_drop',
    title: 'Lifesteal / Drain',
    desc: 'Deals damage or siphons life from affected units and adds that amount to this card’s power.',
  },
  {
    id: 'return',
    keywordKey: 'return',
    icon: 'replay',
    title: 'Return Damage',
    desc: 'Deals back damage to an attacking card equal to the incoming attack value.',
  },
  {
    id: 'scaling',
    keywordKey: 'scaling',
    icon: 'show_chart',
    title: 'Scaling',
    desc: 'Grows power dynamically based on enhanced/weakened units on the board or power thresholds.',
  },
  {
    id: 'summon-add',
    keywordKey: 'summon-add',
    icon: 'add_circle',
    title: 'Add / Spawn / Draw',
    desc: 'Adds a specific Summon card to your hand, spawns tokens on empty slots, or draws extra cards.',
  },
  {
    id: 'while',
    keywordKey: 'while',
    icon: 'schedule',
    title: 'While in play',
    desc: 'Continuous aura effect that remains active as long as the card stays on the board.',
  },
  {
    id: 'no-ability',
    keywordKey: 'no-ability',
    icon: 'block',
    title: 'No Abilities',
    desc: 'Vanilla unit with high base power and no triggered or continuous skill text.',
  },
  {
    id: 'triggers',
    keywordKey: null,
    icon: 'bolt',
    title: 'Triggers (When played / First destroyed)',
    desc: 'When played resolves immediately on placement; When first destroyed triggers only the first time the card is slain.',
  },
  {
    id: 'graveyard',
    keywordKey: null,
    icon: 'history',
    title: 'Graveyard',
    desc: 'Face-up discard pile of destroyed cards; select legends can revive slain allies back into battle.',
  },
  {
    id: 'score-bonus',
    keywordKey: null,
    icon: 'emoji_events',
    title: 'Score Bonus',
    desc: 'Grants bonus battlefront points at scoring if you win the card’s lane.',
  },
];

const DEFAULT_BOARD_SETUP_ITEMS = [
  'Main Deck: exactly 16 cards placed face down (excluding Summon cards).',
  'Summon Deck & Graveyard: both are kept face up beside the board; Summon cards have no hand limit.',
  'Opening Hand & Mulligan: determine turn order by coin toss, draw 6 cards, then replace any unwanted cards and shuffle them back.',
  'Turn 1 Restriction: only Rank 1 cards can be played on the first turn (initial slots are Rank 1).',
];

const DEFAULT_BOARD_TURN_ITEMS = [
  'Draw Phase: starting from Turn 2, draw 1 card from your Main Deck each turn (even if you PASS).',
  'Play or PASS: play 1 card onto an owned slot where Card Rank <= Slot Rank (or play a Replace card onto an ally), or press PASS.',
  'Summons: draw eligible Summon cards from your Summon Deck whenever their conditions are met.',
  'Slot Control: capture neutral or opponent slots overlapped by gray capture tiles in your card’s 5x5 zone.',
];

const DEFAULT_BOARD_SCORE_ITEMS = [
  'Game End: the match ends immediately when both players PASS consecutively.',
  'Independent Fronts: each of the 3 horizontal battlefronts is scored separately.',
  'Lane Winner Takes Points: only the higher-scoring player on each front adds that front’s points to their grand total.',
  'Victory: after all 3 fronts are totaled, the player with the highest grand total wins.',
];

const DEFAULT_ANATOMY_ITEMS = [
  'Rank (top-left): 1 to 3 spheres (Rank 1–3), circular arrows for Replace, or a gold star/pentagram for Summon.',
  'Base Power & Rarity (top-right): initial power value; Silver font = Common (max 2/deck), Gold font = Legend (max 1/deck).',
  'Current Score (bottom-left): live board power after buffs/debuffs; if reduced to 0 (--), the unit is destroyed and removed.',
];

const DEFAULT_SPECIAL_TYPES_ITEMS = [
  'Replace: plays over an existing allied unit regardless of slot rank, triggering its destruction effects and/or transferring its score.',
  'Summon: kept in the separate Summon Deck (not counted toward the 16 Main Deck cards) and added to hand when triggered.',
  'Crystal: 5 elemental crystals (Water, Fire, Lightning, Dark, Ice) that bless nearby Awakened humans.',
  'Dragonknight: 10 Awakened humans can transform into their Dragonform once blessed by a Dragon Crystal.',
  'Item & Spell: base power 0 cards that apply buffs or attacks and are discarded after resolution.',
];

const DEFAULT_DECK_STD_ITEMS = [
  'Main Deck: exactly 16 cards (Summon cards are excluded and placed in the separate Summon Deck).',
  'Summon Deck: unlimited size and no hand-size limit; linked Summons are added automatically in the builder.',
  'Copy Limits: Common max 2 copies per character; Legend max 1 copy per character.',
  'Turn 1 Check: include enough Rank 1 cards so you always have a legal play on Turn 1.',
];

const DEFAULT_DECK_BO3_ITEMS = [
  '3 Distinct Decks: prepare 3 pre-constructed 16-card Main Decks (duplicate Main Decks are forbidden).',
  'Global BO3 Limits: across all 3 decks combined, Common max 4 copies and Legend max 2 copies.',
  'Starter Decks & Stock Cap: load official 16+4 Starter Decks anytime and toggle "Cap to stock" to build strictly from your Collection.',
];

const DEFAULT_ICON_BY_ID = new Map(DEFAULT_GLOSSARY_ENTRIES.map((e) => [e.id, e.icon]));

const modalStateByContainer = new WeakMap();

function tr(t, key, fallback, ...args) {
  if (typeof t === 'function') {
    const val = t(key, ...args);
    if (typeof val === 'string' && val.length > 0) return val;
  }
  return typeof fallback === 'function' ? fallback(...args) : fallback;
}

function trList(t, key, fallbackList) {
  if (typeof t === 'function') {
    const val = t(key);
    if (Array.isArray(val) && val.length > 0) return val;
  }
  return fallbackList;
}

function makeIcon(name, extraClass = '') {
  const span = document.createElement('span');
  span.className = extraClass ? `material-symbols-outlined ${extraClass}` : 'material-symbols-outlined';
  span.setAttribute('aria-hidden', 'true');
  span.textContent = name;
  return span;
}

function buildSectionList(title, items) {
  const section = document.createElement('section');
  section.className = 'rules-section';

  const h2 = document.createElement('h2');
  h2.className = 'rules-subhead';
  h2.textContent = title;

  const ul = document.createElement('ul');
  ul.className = 'rules-bullets';
  for (const text of items) {
    const li = document.createElement('li');
    li.textContent = String(text);
    ul.appendChild(li);
  }

  section.append(h2, ul);
  return section;
}

function buildBoardDiagram(t) {
  const wrap = document.createElement('div');
  wrap.className = 'rules-board-wrap';

  const grid = document.createElement('div');
  grid.className = 'rules-board-diagram';
  grid.setAttribute('aria-hidden', 'true');

  for (let row = 0; row < 3; row += 1) {
    const lane = document.createElement('div');
    lane.className = 'rules-board-lane';
    for (let col = 0; col < 5; col += 1) {
      const cell = document.createElement('div');
      cell.className = 'rules-board-cell';
      if (col === 0) {
        cell.classList.add('is-ally');
        cell.appendChild(makeIcon('shield'));
      } else if (col === 4) {
        cell.classList.add('is-opponent');
        cell.appendChild(makeIcon('flag'));
      } else {
        cell.classList.add('is-contested');
        cell.appendChild(makeIcon('swords'));
      }
      lane.appendChild(cell);
    }
    grid.appendChild(lane);
  }

  const legend = document.createElement('div');
  legend.className = 'rules-board-legend';

  const legendSpecs = [
    { cls: 'is-ally', icon: 'shield', label: tr(t, 'rulesBoardAlly', 'Ally Initial (R1)') },
    { cls: 'is-contested', icon: 'swords', label: tr(t, 'rulesBoardContested', 'Contested Center (3x3)') },
    { cls: 'is-opponent', icon: 'flag', label: tr(t, 'rulesBoardOpponent', 'Opponent Initial (R1)') },
  ];

  for (const item of legendSpecs) {
    const pill = document.createElement('span');
    pill.className = `rules-board-legend-item ${item.cls}`;
    pill.append(makeIcon(item.icon), document.createTextNode(item.label));
    legend.appendChild(pill);
  }

  wrap.append(grid, legend);
  return wrap;
}

function buildMatrixGuide(t) {
  const section = document.createElement('section');
  section.className = 'rules-section';

  const h2 = document.createElement('h2');
  h2.className = 'rules-subhead';
  h2.textContent = tr(t, 'rulesMatrixGuideTitle', '5x5 Effect Zone Guide');

  const grid = document.createElement('div');
  grid.className = 'rules-matrix-guide';

  const items = [
    { cls: 'is-origin', icon: 'radio_button_checked', label: tr(t, 'zoneOriginLabel', 'Origin (0, 0) — Played card') },
    { cls: 'is-capture', icon: 'flag', label: tr(t, 'zoneCaptureLabel', 'Gray tile — Capture slot') },
    { cls: 'is-buff', icon: 'arrow_upward', label: tr(t, 'zoneBuffLabel', 'Blue border — Buff / Enhance') },
    { cls: 'is-debuff', icon: 'arrow_downward', label: tr(t, 'zoneDebuffLabel', 'Red border — Debuff / Damage') },
    { cls: 'is-crystal', icon: 'diamond', label: tr(t, 'zoneCrystalLabel', 'Teal tile — Dragon Crystal blessing') },
  ];

  for (const item of items) {
    const card = document.createElement('div');
    card.className = `rules-matrix-guide-item ${item.cls}`;

    const swatch = document.createElement('span');
    swatch.className = `rules-matrix-swatch ${item.cls}`;
    swatch.setAttribute('aria-hidden', 'true');
    swatch.appendChild(makeIcon(item.icon));

    const text = document.createElement('span');
    text.textContent = item.label;

    card.append(swatch, text);
    grid.appendChild(card);
  }

  section.append(h2, grid);
  return section;
}

function buildGlossaryPanel(containerEl, entries, { keywordFilter, searchQuery, t, onSelectKeyword }) {
  const panel = document.createElement('section');
  panel.id = 'rules-panel-glossary';
  panel.className = 'rules-tabpanel';
  panel.setAttribute('role', 'tabpanel');
  panel.setAttribute('aria-labelledby', 'rules-tab-glossary');
  panel.tabIndex = 0;

  const controls = document.createElement('div');
  controls.className = 'glossary-controls';

  const searchWrap = document.createElement('div');
  searchWrap.className = 'glossary-search-wrap';

  const searchIcon = makeIcon('search', 'glossary-search-icon');
  const searchInput = document.createElement('input');
  searchInput.id = 'glossary-search';
  searchInput.type = 'search';
  searchInput.className = 'glossary-search-input';
  searchInput.autocomplete = 'off';
  const placeholder = tr(t, 'rulesGlossarySearchPlaceholder', 'Filter glossary keywords...');
  searchInput.placeholder = placeholder;
  searchInput.setAttribute('aria-label', placeholder);
  searchInput.value = typeof searchQuery === 'string' ? searchQuery : '';

  searchInput.addEventListener('input', () => {
    const state = modalStateByContainer.get(containerEl);
    const activeKw = containerEl.dataset.keywordFilter || state?.keywordFilter || 'all';
    syncGlossaryFilter(containerEl, activeKw, searchInput.value, state?.t || t);
  });

  searchWrap.append(searchIcon, searchInput);

  const countEl = document.createElement('span');
  countEl.id = 'glossary-count';
  countEl.className = 'glossary-count';
  countEl.setAttribute('aria-live', 'polite');

  controls.append(searchWrap, countEl);

  const activeFilterBar = document.createElement('div');
  activeFilterBar.id = 'glossary-active-filter';
  activeFilterBar.className = 'glossary-active-filter';
  activeFilterBar.hidden = !keywordFilter || keywordFilter === 'all';

  const activeFilterText = document.createElement('span');
  activeFilterText.id = 'glossary-active-filter-text';
  activeFilterText.className = 'glossary-active-filter-text';

  const clearBtn = document.createElement('button');
  clearBtn.id = 'btn-glossary-clear-filter';
  clearBtn.type = 'button';
  clearBtn.className = 'btn-ghost glossary-clear-btn';
  clearBtn.append(
    makeIcon('close'),
    document.createTextNode(tr(t, 'rulesGlossaryClearFilter', 'Clear filter'))
  );
  clearBtn.addEventListener('click', () => {
    const state = modalStateByContainer.get(containerEl);
    const currentT = state?.t || t;
    syncGlossaryFilter(containerEl, 'all', searchInput.value, currentT);
    const cb = state?.onSelectKeyword || onSelectKeyword;
    if (typeof cb === 'function') {
      cb('all', { closeDialog: false });
    }
  });

  activeFilterBar.append(activeFilterText, clearBtn);

  const list = document.createElement('div');
  list.className = 'glossary-list';

  const filterCatalogLabel = tr(t, 'rulesGlossaryFilterCatalog', 'Filter catalog');

  for (const entry of entries) {
    const item = document.createElement('article');
    item.className = 'glossary-item';
    item.dataset.glossaryId = entry.id;
    item.dataset.keyword = entry.keywordKey ?? '';

    const head = document.createElement('div');
    head.className = 'glossary-item-head';

    const titleWrap = document.createElement('div');
    titleWrap.className = 'glossary-item-title-wrap';
    titleWrap.appendChild(makeIcon(entry.icon || 'menu_book', 'glossary-item-icon'));

    const titleEl = document.createElement('h3');
    titleEl.className = 'glossary-item-title';
    titleEl.textContent = entry.title;
    titleWrap.appendChild(titleEl);

    head.appendChild(titleWrap);

    if (entry.keywordKey) {
      const filterBtn = document.createElement('button');
      filterBtn.type = 'button';
      filterBtn.className = 'btn-secondary btn-glossary-filter';
      filterBtn.dataset.keywordKey = entry.keywordKey;
      filterBtn.append(
        makeIcon('filter_list'),
        document.createTextNode(filterCatalogLabel)
      );
      filterBtn.addEventListener('click', () => {
        const state = modalStateByContainer.get(containerEl);
        const cb = state?.onSelectKeyword || onSelectKeyword;
        if (typeof cb === 'function') {
          cb(entry.keywordKey, { closeDialog: true });
        }
      });
      head.appendChild(filterBtn);
    }

    const descEl = document.createElement('p');
    descEl.className = 'glossary-item-desc';
    descEl.textContent = entry.desc;

    item.append(head, descEl);
    list.appendChild(item);
  }

  const emptyEl = document.createElement('div');
  emptyEl.id = 'glossary-empty';
  emptyEl.className = 'glossary-empty';
  emptyEl.hidden = true;
  emptyEl.append(
    makeIcon('search_off'),
    document.createTextNode(tr(t, 'rulesGlossaryEmpty', 'No matching glossary entries found.'))
  );

  panel.append(controls, activeFilterBar, list, emptyEl);
  return panel;
}

export function getGlossaryEntries(t) {
  const custom = typeof t === 'function' ? t('glossaryEntries') : null;
  if (Array.isArray(custom) && custom.length > 0) {
    return custom
      .filter((entry) => entry && typeof entry === 'object')
      .map((entry, idx) => {
        const id = typeof entry.id === 'string' && entry.id ? entry.id : `entry_${idx}`;
        const keywordKey = typeof entry.keywordKey === 'string' && entry.keywordKey ? entry.keywordKey : null;
        return {
          id,
          keywordKey,
          title: typeof entry.title === 'string' ? entry.title : id,
          desc: typeof entry.desc === 'string' ? entry.desc : '',
          icon:
            typeof entry.icon === 'string' && entry.icon
              ? entry.icon
              : DEFAULT_ICON_BY_ID.get(id) || 'menu_book',
        };
      });
  }
  return DEFAULT_GLOSSARY_ENTRIES.map((entry) => ({ ...entry }));
}

export function activateRulesTab(containerEl, tabId) {
  if (!containerEl) return;
  const resolvedTab = TAB_IDS.includes(tabId) ? tabId : TAB_IDS[0];
  containerEl.dataset.activeTab = resolvedTab;

  const tabs = [...containerEl.querySelectorAll('[role="tab"]')];
  const panels = [...containerEl.querySelectorAll('[role="tabpanel"]')];

  for (const tab of tabs) {
    const isActive = tab.dataset.tab === resolvedTab || tab.id === `rules-tab-${resolvedTab}`;
    tab.classList.toggle('is-active', isActive);
    tab.setAttribute('aria-selected', String(isActive));
    tab.tabIndex = isActive ? 0 : -1;
    tab.setAttribute('tabindex', isActive ? '0' : '-1');
  }

  const targetPanelId = `rules-panel-${resolvedTab}`;
  for (const panel of panels) {
    const isMatch = panel.id === targetPanelId;
    panel.hidden = !isMatch;
  }
}

export function syncGlossaryFilter(containerEl, keywordFilter = 'all', searchQuery, t) {
  if (!containerEl) return;
  const storedState = modalStateByContainer.get(containerEl);
  const resolvedT = typeof t === 'function' ? t : storedState?.t;
  const normKw = typeof keywordFilter === 'string' && keywordFilter ? keywordFilter : 'all';
  containerEl.dataset.keywordFilter = normKw;
  if (storedState) {
    storedState.keywordFilter = normKw;
    if (typeof t === 'function') storedState.t = t;
  }

  const searchInput = containerEl.querySelector('#glossary-search');
  let rawQuery;
  if (typeof searchQuery === 'string') {
    rawQuery = searchQuery;
    if (searchInput && searchInput.value !== searchQuery) {
      searchInput.value = searchQuery;
    }
  } else {
    rawQuery = searchInput?.value || '';
  }
  const query = rawQuery.trim().toLowerCase();

  const items = [...containerEl.querySelectorAll('.glossary-item')];
  let shown = 0;
  let activeLabel = normKw;

  for (const item of items) {
    const itemKw = item.dataset.keyword || null;
    if (normKw !== 'all' && itemKw === normKw) {
      const titleText = item.querySelector('.glossary-item-title')?.textContent;
      if (titleText) activeLabel = titleText;
    }

    const matchesKw = normKw === 'all' || itemKw === normKw;
    let matchesText = true;
    if (query) {
      const title = (item.querySelector('.glossary-item-title')?.textContent || '').toLowerCase();
      const desc = (item.querySelector('.glossary-item-desc')?.textContent || '').toLowerCase();
      const kwText = (itemKw || '').toLowerCase();
      const idText = (item.dataset.glossaryId || '').toLowerCase();
      matchesText =
        title.includes(query) ||
        desc.includes(query) ||
        kwText.includes(query) ||
        idText.includes(query);
    }

    const visible = matchesKw && matchesText;
    item.hidden = !visible;
    if (visible) shown += 1;
  }

  const activeFilterBar = containerEl.querySelector('#glossary-active-filter');
  const activeFilterText = containerEl.querySelector('#glossary-active-filter-text');
  if (activeFilterBar) {
    activeFilterBar.hidden = normKw === 'all';
    if (normKw !== 'all' && activeFilterText) {
      activeFilterText.textContent = tr(
        resolvedT,
        'rulesGlossaryActiveFilter',
        (lbl) => `Catalog filter: ${lbl}`,
        activeLabel
      );
    }
  }

  const countEl = containerEl.querySelector('#glossary-count');
  if (countEl) {
    countEl.textContent = tr(
      resolvedT,
      'rulesGlossaryCount',
      (s, total) => `${s} / ${total}`,
      shown,
      items.length
    );
  }

  const emptyEl = containerEl.querySelector('#glossary-empty');
  if (emptyEl) {
    emptyEl.hidden = shown > 0;
  }
}

export function renderRulesModal(
  containerEl,
  {
    activeTab = 'board',
    keywordFilter = 'all',
    searchQuery = '',
    t,
    onTabChange,
    onSelectKeyword,
  } = {}
) {
  if (!containerEl) return;

  modalStateByContainer.set(containerEl, {
    keywordFilter: keywordFilter || 'all',
    t,
    onTabChange,
    onSelectKeyword,
  });

  const header = document.createElement('div');
  header.className = 'io-header';

  const titleEl = document.createElement('h1');
  titleEl.id = 'rules-dialog-title';
  titleEl.textContent = tr(t, 'rulesTitle', 'Rules & Keywords');

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'dialog-close';
  closeBtn.setAttribute('command', 'close');
  closeBtn.setAttribute('commandfor', 'rules-dialog');
  closeBtn.setAttribute('aria-label', tr(t, 'closeAria', 'Close'));
  closeBtn.appendChild(makeIcon('close'));
  closeBtn.addEventListener('click', () => {
    if (typeof HTMLButtonElement === 'undefined' || !('commandForElement' in HTMLButtonElement.prototype)) {
      closeBtn.closest?.('dialog')?.close?.();
    }
  });

  header.append(titleEl, closeBtn);

  const tablist = document.createElement('div');
  tablist.className = 'rules-tablist';
  tablist.setAttribute('role', 'tablist');
  tablist.setAttribute('aria-label', tr(t, 'rulesTitle', 'Rules & Keywords'));

  const tabSpecs = [
    { id: 'board', icon: 'grid_view', label: tr(t, 'rulesTabBoard', 'Board & Turn') },
    { id: 'anatomy', icon: 'style', label: tr(t, 'rulesTabAnatomy', 'Card Anatomy') },
    { id: 'deckbuilding', icon: 'layers', label: tr(t, 'rulesTabDeckbuilding', 'Deckbuilding & BO3') },
    { id: 'glossary', icon: 'menu_book', label: tr(t, 'rulesTabGlossary', 'Keyword Glossary') },
  ];

  for (const spec of tabSpecs) {
    const tabBtn = document.createElement('button');
    tabBtn.type = 'button';
    tabBtn.id = `rules-tab-${spec.id}`;
    tabBtn.className = 'rules-tab';
    tabBtn.dataset.tab = spec.id;
    tabBtn.setAttribute('role', 'tab');
    tabBtn.setAttribute('aria-controls', `rules-panel-${spec.id}`);
    tabBtn.setAttribute('aria-selected', 'false');
    tabBtn.tabIndex = -1;
    tabBtn.setAttribute('tabindex', '-1');
    tabBtn.append(makeIcon(spec.icon, 'rules-tab-icon'), document.createTextNode(spec.label));

    tabBtn.addEventListener('click', () => {
      const prev = containerEl.dataset.activeTab;
      activateRulesTab(containerEl, spec.id);
      if (prev !== spec.id && typeof onTabChange === 'function') {
        onTabChange(spec.id);
      }
    });

    tablist.appendChild(tabBtn);
  }

  tablist.addEventListener('keydown', (e) => {
    const tabs = [...tablist.querySelectorAll('[role="tab"]')];
    if (!tabs.length) return;
    const currentTab = e.target?.closest?.('[role="tab"]') || document.activeElement;
    let currentIndex = tabs.indexOf(currentTab);
    if (currentIndex < 0) {
      currentIndex = tabs.findIndex((tb) => tb.getAttribute('aria-selected') === 'true');
      if (currentIndex < 0) currentIndex = 0;
    }

    let nextIndex = null;
    if (e.key === 'ArrowRight') {
      nextIndex = (currentIndex + 1) % tabs.length;
    } else if (e.key === 'ArrowLeft') {
      nextIndex = (currentIndex - 1 + tabs.length) % tabs.length;
    } else if (e.key === 'Home') {
      nextIndex = 0;
    } else if (e.key === 'End') {
      nextIndex = tabs.length - 1;
    }

    if (nextIndex === null) return;
    e.preventDefault();
    const targetTab = tabs[nextIndex];
    const targetId = targetTab.dataset.tab;
    const prev = containerEl.dataset.activeTab;
    activateRulesTab(containerEl, targetId);
    targetTab.focus?.();
    if (prev !== targetId && typeof onTabChange === 'function') {
      onTabChange(targetId);
    }
  });

  // Tab 1: Board & Turn
  const boardPanel = document.createElement('section');
  boardPanel.id = 'rules-panel-board';
  boardPanel.className = 'rules-tabpanel';
  boardPanel.setAttribute('role', 'tabpanel');
  boardPanel.setAttribute('aria-labelledby', 'rules-tab-board');
  boardPanel.tabIndex = 0;

  const boardIntro = document.createElement('p');
  boardIntro.className = 'rules-intro';
  boardIntro.textContent = tr(
    t,
    'rulesBoardIntro',
    'STCG: Ragnarok is a 2-player tactical area-control card game played on a 3x5 Smart Board (3 battlefronts of 5 slots each).'
  );

  boardPanel.append(
    boardIntro,
    buildBoardDiagram(t),
    buildSectionList(tr(t, 'rulesBoardSetupTitle', 'Initial Setup'), trList(t, 'rulesBoardSetupItems', DEFAULT_BOARD_SETUP_ITEMS)),
    buildSectionList(tr(t, 'rulesBoardTurnTitle', 'Turn Sequence & Slots'), trList(t, 'rulesBoardTurnItems', DEFAULT_BOARD_TURN_ITEMS)),
    buildSectionList(tr(t, 'rulesBoardScoreTitle', 'End of Game & Scoring'), trList(t, 'rulesBoardScoreItems', DEFAULT_BOARD_SCORE_ITEMS))
  );

  // Tab 2: Card Anatomy
  const anatomyPanel = document.createElement('section');
  anatomyPanel.id = 'rules-panel-anatomy';
  anatomyPanel.className = 'rules-tabpanel';
  anatomyPanel.setAttribute('role', 'tabpanel');
  anatomyPanel.setAttribute('aria-labelledby', 'rules-tab-anatomy');
  anatomyPanel.tabIndex = 0;

  anatomyPanel.append(
    buildSectionList(tr(t, 'rulesAnatomyTitle', 'Card Anatomy'), trList(t, 'rulesAnatomyItems', DEFAULT_ANATOMY_ITEMS)),
    buildMatrixGuide(t),
    buildSectionList(tr(t, 'rulesSpecialTypesTitle', 'Special Card Types & Mechanics'), trList(t, 'rulesSpecialTypesItems', DEFAULT_SPECIAL_TYPES_ITEMS))
  );

  // Tab 3: Deckbuilding & BO3
  const deckbuildingPanel = document.createElement('section');
  deckbuildingPanel.id = 'rules-panel-deckbuilding';
  deckbuildingPanel.className = 'rules-tabpanel';
  deckbuildingPanel.setAttribute('role', 'tabpanel');
  deckbuildingPanel.setAttribute('aria-labelledby', 'rules-tab-deckbuilding');
  deckbuildingPanel.tabIndex = 0;

  deckbuildingPanel.append(
    buildSectionList(tr(t, 'rulesDeckStdTitle', 'Standard Deckbuilding'), trList(t, 'rulesDeckStdItems', DEFAULT_DECK_STD_ITEMS)),
    buildSectionList(tr(t, 'rulesDeckBo3Title', 'Competitive BO3 & Collection'), trList(t, 'rulesDeckBo3Items', DEFAULT_DECK_BO3_ITEMS))
  );

  // Tab 4: Keyword Glossary
  const glossaryEntries = getGlossaryEntries(t);
  const glossaryPanel = buildGlossaryPanel(containerEl, glossaryEntries, {
    keywordFilter,
    searchQuery,
    t,
    onSelectKeyword,
  });

  containerEl.replaceChildren(
    header,
    tablist,
    boardPanel,
    anatomyPanel,
    deckbuildingPanel,
    glossaryPanel
  );

  activateRulesTab(containerEl, activeTab);
  syncGlossaryFilter(containerEl, keywordFilter, searchQuery, t);
}
