const CARDS_URL = './data/cards.json';
const STORAGE_KEY = 'stcg_ragnarok_decks_v4';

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
  buff: (s) => /\bbuff:/i.test(s) || /\bboost\b/i.test(s),
  debuff: (s) => /\bdebuff\b|buff:\s*-|damage/i.test(s),
  shield: (s) => /\bshield\b/i.test(s),
  bless: (s) => /\bbless/i.test(s) || /\bdragonform\b/i.test(s),
  eliminate: (s) => /\beliminate\b|\bdestroy\b/i.test(s),
  replace: (s) => /\breplace\b/i.test(s),
  ranks: (s) => /position ranks/i.test(s),
  drain: (s) => /\bsiphon|\bdrain\b/i.test(s),
  return: (s) => /return damage/i.test(s),
  while: (s) => /while in play/i.test(s),
};

const isSummon = (card) => card.type.includes('summon');
const isLegend = (card) => card.rarity === 'legend';
const deckCopyLimit = (card) => (isLegend(card) ? 1 : 2);
const bo3GlobalLimit = (card) => (isLegend(card) ? 2 : 4);
const rdNum = (id) => parseFloat(String(id)) || 0;

const state = {
  cards: [],
  cardsById: new Map(),
  format: 'standard', // 'standard' | 'bo3'
  activeBo3Index: 0,
  deckNames: {
    standard: 'Mon Deck Ragnarok',
    bo3: ['Deck 1 — Aggro', 'Deck 2 — Contrôle', 'Deck 3 — Combo'],
  },
  decks: {
    standard: {}, // { [cardId]: count }
    bo3: [{}, {}, {}],
  },
  filters: {
    search: '',
    type: 'all',
    rarity: 'all',
    power: 'all',
    keyword: 'all',
    hideSummon: true,
    sort: 'id-asc',
  },
  modalCardId: null,
};

const dom = {
  grid: document.getElementById('cards-grid'),
  resultsCount: document.getElementById('results-count'),
  searchInput: document.getElementById('search-input'),
  filterType: document.getElementById('filter-type'),
  filterRarity: document.getElementById('filter-rarity'),
  filterPower: document.getElementById('filter-power'),
  filterKeyword: document.getElementById('filter-keyword'),
  toggleHideSummon: document.getElementById('toggle-hide-summon'),
  sortBy: document.getElementById('sort-by'),
  btnResetFilters: document.getElementById('btn-reset-filters'),
  fmtButtons: document.querySelectorAll('.fmt-btn'),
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
  btnClearDeck: document.getElementById('btn-clear-deck'),
  btnShare: document.getElementById('btn-share'),
  cardDialog: document.getElementById('card-dialog'),
  modalImg: document.getElementById('modal-card-img'),
  modalTitle: document.getElementById('modal-card-title'),
  modalBadges: document.getElementById('modal-card-badges'),
  modalSkill: document.getElementById('modal-card-skill'),
  modalZone: document.getElementById('modal-card-zone'),
  modalRuleNote: document.getElementById('modal-card-rule-note'),
  modalBtnAdd: document.getElementById('modal-btn-add'),
  modalBtnRemove: document.getElementById('modal-btn-remove'),
  ioDialog: document.getElementById('io-dialog'),
  btnIo: document.getElementById('btn-io'),
  ioTextarea: document.getElementById('io-textarea'),
  ioFeedback: document.getElementById('io-feedback'),
  btnCopyDiscord: document.getElementById('btn-copy-discord'),
  btnCopyJson: document.getElementById('btn-copy-json'),
  btnImportJson: document.getElementById('btn-import-json'),
};

function loadState() {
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
  return state.format === 'standard'
    ? state.decks.standard
    : state.decks.bo3[state.activeBo3Index];
}

function getBo3TotalCount(cardId) {
  return state.decks.bo3.reduce((sum, d) => sum + (d[cardId] || 0), 0);
}

function canAddCard(card) {
  const deck = getActiveDeckMap();
  const currentInDeck = deck[card.id] || 0;
  const perDeckMax = deckCopyLimit(card);

  if (currentInDeck >= perDeckMax) {
    return {
      ok: false,
      reason: `Limite par deck atteinte (${perDeckMax} max pour ${isLegend(card) ? 'Légendaire' : 'Commune'})`,
    };
  }

  if (!isSummon(card)) {
    const mainTotal = getDeckCounts(deck).mainCount;
    if (mainTotal >= 16) {
      return { ok: false, reason: 'Main Deck complet (16/16)' };
    }
  }

  if (state.format === 'bo3') {
    const globalCount = getBo3TotalCount(card.id);
    const globalMax = bo3GlobalLimit(card);
    if (globalCount >= globalMax) {
      return {
        ok: false,
        reason: `Limite BO3 globale atteinte (${globalMax} max sur les 3 decks)`,
      };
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

  // Ajout automatique des cartes Summon liées
  if (Array.isArray(card.linked_summons)) {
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
    // Retrait automatique des cartes Summon liées si la carte de base n'est plus dans le deck
    const card = state.cardsById.get(key);
    if (card && Array.isArray(card.linked_summons)) {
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
  const filtered = state.cards.filter((c) => {
    if (state.filters.hideSummon && isSummon(c)) {
      return false;
    }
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
    return true;
  });

  filtered.sort((a, b) => {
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
  if (type === '1') return '● Rang 1';
  if (type === '2') return '●● Rang 2';
  if (type === '3') return '●●● Rang 3';
  if (type === 'replace') return '↻ Replace';
  return type.replace('replace', '↻ Replace').replace('summon', '★ Summon');
}

function formatZoneCoords(zone) {
  if (!zone || !zone.length) return 'Aucune case ciblée (carte sans zone relative).';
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
  dom.resultsCount.textContent = `${list.length} / ${state.cards.length} cartes affichées`;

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
    thumbBtn.setAttribute('aria-label', `Inspecter ${card.name}`);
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

    const body = document.createElement('div');
    body.className = 'card-body';

    const titleRow = document.createElement('div');
    titleRow.className = 'card-title-row';

    const title = document.createElement('h3');
    title.className = 'card-title';
    title.textContent = card.name;

    const powerPill = document.createElement('span');
    powerPill.className = 'power-pill';
    powerPill.title = `Puissance initiale : ${card.power}`;
    powerPill.textContent = `⚡${card.power}`;

    titleRow.append(title, powerPill);

    const badges = document.createElement('div');
    badges.className = 'card-badges';

    const typeBadge = document.createElement('span');
    typeBadge.className = `badge${isSummon(card) ? ' badge-summon' : ''}`;
    typeBadge.textContent = formatTypeLabel(card.type);

    const rarBadge = document.createElement('span');
    rarBadge.className = `badge ${legend ? 'badge-legend' : 'badge-common'}`;
    rarBadge.textContent = legend ? 'Légendaire' : 'Commune';

    badges.append(typeBadge, rarBadge);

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
    btnRem.setAttribute('aria-label', `Retirer ${card.name}`);
    btnRem.addEventListener('click', () => removeCard(card.id));

    const readout = document.createElement('span');
    readout.className = 'qty-readout';
    readout.textContent = state.format === 'bo3'
      ? `${inDeck}/${perDeckMax} (BO3: ${getBo3TotalCount(card.id)}/${bo3GlobalLimit(card)})`
      : `${inDeck} / ${perDeckMax}`;

    const btnAdd = document.createElement('button');
    btnAdd.type = 'button';
    btnAdd.className = 'qty-btn add';
    btnAdd.textContent = '+';
    btnAdd.disabled = !check.ok;
    if (!check.ok) btnAdd.title = check.reason;
    btnAdd.setAttribute('aria-label', `Ajouter ${card.name}`);
    btnAdd.addEventListener('click', () => addCard(card.id));

    actions.append(btnRem, readout, btnAdd);
    body.append(titleRow, badges, skillP, actions);
    tile.append(thumbBtn, body);
    fragment.appendChild(tile);
  }

  dom.grid.replaceChildren(fragment);
}

function renderDeckPanel() {
  const isBo3 = state.format === 'bo3';
  dom.bo3Tabs.hidden = !isBo3;

  dom.fmtButtons.forEach((b) => b.classList.toggle('is-active', b.dataset.format === state.format));

  if (isBo3) {
    dom.deckNameInput.value = state.deckNames.bo3[state.activeBo3Index] || `Deck ${state.activeBo3Index + 1}`;
    dom.deckFormatDesc.textContent = '3 decks distincts (16 cartes chacun) • Max 4 Communes / 2 Légendaires au total';
    dom.bo3TabButtons.forEach((btn, idx) => {
      btn.classList.toggle('is-active', idx === state.activeBo3Index);
      const { mainCount } = getDeckCounts(state.decks.bo3[idx]);
      const span = btn.querySelector('.tab-count');
      span.textContent = `${mainCount}/16`;
      span.classList.toggle('is-valid', mainCount === 16);
    });
  } else {
    dom.deckNameInput.value = state.deckNames.standard || 'Mon Deck Ragnarok';
    dom.deckFormatDesc.textContent = 'Main Deck : 16 cartes exactes + Summon Deck illimité';
  }

  const activeDeck = getActiveDeckMap();
  const { mainCount, summonCount, totalPower, curve } = getDeckCounts(activeDeck);

  dom.mainCount.textContent = `${mainCount} / 16`;
  dom.summonCount.textContent = `${summonCount}`;
  dom.totalPower.textContent = `${totalPower}`;
  dom.mainSectionCount.textContent = `(${mainCount})`;
  dom.summonSectionCount.textContent = `(${summonCount})`;

  const pct = Math.min(100, Math.round((mainCount / 16) * 100));
  dom.mainProgressBar.style.width = `${pct}%`;
  dom.mainProgressBar.classList.toggle('is-complete', mainCount === 16);
  dom.mainProgressBar.classList.toggle('is-over', mainCount > 16);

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

  if (mainCount < 16) {
    allValid = false;
    messages.push({ type: 'warn', text: `Il manque ${16 - mainCount} carte(s) dans ce Main Deck.` });
  } else if (mainCount > 16) {
    allValid = false;
    messages.push({ type: 'error', text: `Main Deck trop grand (${mainCount}/16).` });
  } else {
    messages.push({ type: 'ok', text: 'Main Deck complet (16/16).' });
  }

  if (mainCount > 0 && curve.r1 === 0) {
    messages.push({ type: 'warn', text: 'Aucune carte Rang 1 : impossible de jouer au Tour 1.' });
  }

  if (isBo3) {
    const fps = state.decks.bo3.map((d) => mainDeckFingerprint(d));
    const nonEmptyFps = fps.filter((fp) => fp.length > 0);
    const hasDuplicates = new Set(nonEmptyFps).size !== nonEmptyFps.length;
    if (hasDuplicates) {
      allValid = false;
      messages.push({ type: 'error', text: 'BO3 : Les decks en double sont interdits.' });
    }
    const incompleteCount = state.decks.bo3.filter((d) => getDeckCounts(d).mainCount !== 16).length;
    if (incompleteCount > 0) {
      allValid = false;
      messages.push({ type: 'warn', text: `BO3 : ${incompleteCount} deck(s) sur 3 ne sont pas à 16/16.` });
    } else if (!hasDuplicates) {
      messages.push({ type: 'ok', text: 'BO3 valide : 3 decks distincts à 16/16.' });
    }
  }

  dom.deckStatusBadge.textContent = allValid ? 'Valide' : 'Incomplet';
  dom.deckStatusBadge.className = `status-badge ${allValid ? 'is-valid' : 'is-invalid'}`;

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
    const mains = entries.filter((e) => !isSummon(e.card)).map((e) => `- ${e.qty}× [${e.card.rd_code}] ${e.card.name} (⚡${e.card.power}, ${isLegend(e.card) ? 'Légendaire' : 'Commune'})`);
    const summons = entries.filter((e) => isSummon(e.card)).map((e) => `- ${e.qty}× [${e.card.rd_code}] ${e.card.name} (⚡${e.card.power})`);
    return `**${title}** (Main ${mainCount}/16 | Summon ${summonCount} | Puissance ${totalPower})\n${mains.join('\n') || '_Vide_'}${summons.length ? `\n*Summon:*\n${summons.join('\n')}` : ''}`;
  };

  if (state.format === 'standard') {
    return `**STCG: Ragnarok — Format Standard**\n${formatDeckBlock(state.deckNames.standard, state.decks.standard)}`;
  }
  return `**STCG: Ragnarok — Compétition BO3**\n\n` + state.decks.bo3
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
    <span class="badge">Puissance : ⚡${card.power}</span>
    <span class="badge ${legend ? 'badge-legend' : 'badge-common'}">${legend ? 'Légendaire' : 'Commune'}</span>
    <span class="badge">${isSummon(card) ? 'Summon Deck' : 'Main Deck'}</span>
  `;
  dom.modalSkill.textContent = card.skill;
  dom.modalZone.textContent = formatZoneCoords(card.zone);
  const linkedNames = (card.linked_summons || [])
    .map((id) => state.cardsById.get(String(id))?.name)
    .filter(Boolean);
  dom.modalRuleNote.textContent =
    `Dans le deck actif : ${inDeck} / ${deckCopyLimit(card)} exemplaire(s).` +
    (linkedNames.length ? ` Summon lié (ajout auto) : ${linkedNames.join(', ')}.` : '') +
    (state.format === 'bo3'
      ? ` Total BO3 : ${getBo3TotalCount(card.id)} / ${bo3GlobalLimit(card)}.`
      : '');

  dom.modalBtnRemove.disabled = inDeck === 0;
  dom.modalBtnAdd.disabled = !check.ok;
}

function renderAll() {
  renderCatalog();
  renderDeckPanel();
  if (dom.cardDialog.open) syncCardModal();
}

function bindEvents() {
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
  dom.sortBy.addEventListener('change', (e) => {
    state.filters.sort = e.target.value;
    renderCatalog();
  });
  dom.btnResetFilters.addEventListener('click', () => {
    state.filters = { search: '', type: 'all', rarity: 'all', power: 'all', keyword: 'all', hideSummon: true, sort: 'id-asc' };
    dom.searchInput.value = '';
    dom.filterType.value = 'all';
    dom.filterRarity.value = 'all';
    dom.filterPower.value = 'all';
    dom.filterKeyword.value = 'all';
    dom.toggleHideSummon.checked = true;
    dom.sortBy.value = 'id-asc';
    renderCatalog();
  });

  dom.fmtButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      state.format = btn.dataset.format;
      renderAll();
    });
  });

  dom.bo3TabButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      state.activeBo3Index = Number(btn.dataset.deckIdx);
      renderAll();
    });
  });

  dom.deckNameInput.addEventListener('input', (e) => {
    const val = e.target.value;
    if (state.format === 'standard') state.deckNames.standard = val;
    else state.deckNames.bo3[state.activeBo3Index] = val;
    saveState();
  });

  dom.btnClearDeck.addEventListener('click', () => {
    if (state.format === 'standard') state.decks.standard = {};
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
    const orig = dom.btnShare.textContent;
    dom.btnShare.textContent = 'Lien copié !';
    setTimeout(() => { dom.btnShare.textContent = orig; }, 1800);
  });

  dom.modalBtnAdd.addEventListener('click', () => {
    if (state.modalCardId != null) addCard(state.modalCardId);
  });
  dom.modalBtnRemove.addEventListener('click', () => {
    if (state.modalCardId != null) removeCard(state.modalCardId);
  });

  dom.btnIo.addEventListener('click', () => {
    dom.ioTextarea.value = JSON.stringify({ decks: state.decks, deckNames: state.deckNames }, null, 2);
    dom.ioFeedback.textContent = '';
    if (!('commandForElement' in HTMLButtonElement.prototype)) {
      dom.ioDialog.showModal();
    }
  });

  dom.btnCopyDiscord.addEventListener('click', async () => {
    await navigator.clipboard.writeText(formatDiscordText());
    dom.ioFeedback.textContent = 'Résumé Discord copié dans le presse-papiers.';
  });

  dom.btnCopyJson.addEventListener('click', async () => {
    await navigator.clipboard.writeText(dom.ioTextarea.value);
    dom.ioFeedback.textContent = 'JSON copié dans le presse-papiers.';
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
        dom.ioFeedback.textContent = 'Decks importés avec succès.';
      } else {
        dom.ioFeedback.textContent = 'Format JSON invalide (clés standard & bo3[3] requises).';
      }
    } catch {
      dom.ioFeedback.textContent = 'JSON invalide : erreur de syntaxe.';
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
  try {
    const res = await fetch(CARDS_URL);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    state.cards = await res.json();
    state.cardsById = new Map(state.cards.map((c) => [String(c.id), c]));
    renderAll();
  } catch (err) {
    dom.resultsCount.textContent = 'Erreur de chargement de cards.json';
    dom.grid.innerHTML = `<p>Impossible de charger <code>${CARDS_URL}</code> (${err.message}).</p>`;
  }
}

init();
