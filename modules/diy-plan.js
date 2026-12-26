import {
  DIY_MAX_SLOTS,
  DIY_MAX_NOTE_LENGTH,
  formatSlotNumber,
  formatNfcHex,
} from './diy-helpers.js?v=0.4.0';

const CARD_ID_RE = /^\d{3}(?:\.\d)?$/;
const UNSAFE_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const MAX_RAW_PLAN_ITEMS = 240;
const MAX_DIY_QTY = 999;

const FALLBACK_I18N = {
  closeAria: 'Close',
  fbCopied: 'Copied to clipboard.',
  diyPlanTitle: 'DIY NFC Allocation Plan',
  diyPlanSlotsUsed: (used, max) => `${used} / ${max} slots`,
  diyPlanEmpty: 'No DIY slots planned yet. Generate from a deck or add a card manually.',
  diyGenTitle: '1-Click Generation',
  diyGenStandard: 'Standard Deck',
  diyGenBo3: 'BO3 Series',
  diyGenMissing: 'Missing Cards',
  diyGenIgnoreOwned: 'Ignore already owned copies (official + DIY)',
  diyGenFeedback: (added, skippedOwned, skippedOverflow) => {
    const parts = [`Added ${added} slot(s)`];
    if (skippedOwned > 0) parts.push(`${skippedOwned} already owned`);
    if (skippedOverflow > 0) parts.push(`${skippedOverflow} skipped (slot limit)`);
    return parts.join(' \u2022 ');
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
  diyPrintEmptyMsg: 'Your DIY plan is empty. Add at least one slot before printing.',
};

function makeTranslator(t) {
  return (key, ...args) => {
    if (typeof t === 'function') {
      const val = t(key, ...args);
      if (typeof val === 'string' && val.length > 0) return val;
    }
    const fb = FALLBACK_I18N[key];
    return typeof fb === 'function' ? fb(...args) : (fb ?? key);
  };
}

function isPlainObject(obj) {
  return Boolean(obj) && typeof obj === 'object' && !Array.isArray(obj);
}

function defaultRdNum(id) {
  return parseFloat(String(id)) || 0;
}

function defaultIsLegend(card) {
  return Boolean(card && card.rarity === 'legend');
}

function lookupCard(cardsById, id) {
  if (!cardsById || id === undefined || id === null) return null;
  const key = String(id);
  if (UNSAFE_KEYS.has(key)) return null;
  if (typeof cardsById.get === 'function') {
    return cardsById.get(key) || null;
  }
  if (typeof cardsById === 'object' && Object.hasOwn(cardsById, key)) {
    return cardsById[key] || null;
  }
  return null;
}

function hasKnownCard(cardsById, cardId) {
  if (!cardsById) return true;
  if (typeof cardsById.has === 'function') {
    if ((cardsById.size ?? 0) > 0) return cardsById.has(cardId);
    return true;
  }
  if (typeof cardsById === 'object') {
    const keys = Object.keys(cardsById);
    if (keys.length > 0) return Object.hasOwn(cardsById, cardId);
  }
  return true;
}

function isValidCardId(cardId, cardsById) {
  if (typeof cardId !== 'string' || UNSAFE_KEYS.has(cardId)) return false;
  if (!CARD_ID_RE.test(cardId)) return false;
  return hasKnownCard(cardsById, cardId);
}

function resolveMaxSlots(maxSlots) {
  return Number.isInteger(maxSlots) && maxSlots >= 1 ? maxSlots : DIY_MAX_SLOTS;
}

function clonePlanEntries(plan) {
  if (!Array.isArray(plan)) return [];
  return plan
    .filter((entry) => isPlainObject(entry))
    .map((entry) => ({
      slot: entry.slot,
      cardId: entry.cardId,
      status: entry.status === 'written' ? 'written' : 'planned',
      note: sanitizeNote(entry.note),
    }));
}

function cloneCollectionMap(rawMap) {
  const out = {};
  if (!isPlainObject(rawMap)) return out;
  for (const [k, v] of Object.entries(rawMap)) {
    if (UNSAFE_KEYS.has(k) || !CARD_ID_RE.test(k)) continue;
    const qty = Math.trunc(Number(v) || 0);
    if (qty > 0) out[k] = Math.min(MAX_DIY_QTY, qty);
  }
  return out;
}

function createIcon(doc, name, extraClass = '') {
  const span = doc.createElement('span');
  span.className = extraClass
    ? `material-symbols-outlined ${extraClass}`
    : 'material-symbols-outlined';
  span.setAttribute('aria-hidden', 'true');
  span.textContent = name;
  return span;
}

async function copyTextWithFallback(text, doc = document) {
  if (!text) return false;
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall back to execCommand below
  }
  try {
    if (doc && typeof doc.execCommand === 'function' && doc.body) {
      const prevFocus = doc.activeElement;
      const ta = doc.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.top = '0';
      ta.style.left = '0';
      ta.style.opacity = '0';
      doc.body.appendChild(ta);
      ta.select();
      let copied = false;
      try {
        copied = doc.execCommand('copy');
      } finally {
        ta.remove();
        prevFocus?.focus?.({ preventScroll: true });
      }
      return copied;
    }
  } catch {
    return false;
  }
  return false;
}

export function sanitizeNote(rawNote) {
  if (typeof rawNote !== 'string') return '';
  return rawNote
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .trim()
    .slice(0, DIY_MAX_NOTE_LENGTH);
}

export function sanitizeDiyPlan(rawPlan, cardsById) {
  if (!Array.isArray(rawPlan)) return [];
  const out = [];
  const seenSlots = new Set();
  const limit = Math.min(rawPlan.length, MAX_RAW_PLAN_ITEMS);

  for (let i = 0; i < limit; i += 1) {
    const item = rawPlan[i];
    if (!isPlainObject(item)) continue;
    const slot = item.slot;
    if (!Number.isInteger(slot) || slot < 1 || slot > DIY_MAX_SLOTS) continue;
    if (seenSlots.has(slot)) continue;
    if (!isValidCardId(item.cardId, cardsById)) continue;

    seenSlots.add(slot);
    out.push({
      slot,
      cardId: item.cardId,
      status: item.status === 'written' ? 'written' : 'planned',
      note: sanitizeNote(item.note),
    });
  }

  return out.sort((a, b) => a.slot - b.slot);
}

export function findFirstFreeSlot(plan, maxSlots = DIY_MAX_SLOTS) {
  const limit = resolveMaxSlots(maxSlots);
  const occupied = new Set();
  if (Array.isArray(plan)) {
    for (const entry of plan) {
      if (isPlainObject(entry) && Number.isInteger(entry.slot)) {
        occupied.add(entry.slot);
      }
    }
  }
  for (let s = 1; s <= limit; s += 1) {
    if (!occupied.has(s)) return s;
  }
  return null;
}

function accumulateDeckDemands(deckMap, cardsById, targetDemands) {
  if (!isPlainObject(deckMap)) return;
  const missingLinked = new Set();

  for (const [cardId, rawQty] of Object.entries(deckMap)) {
    if (!isValidCardId(cardId, cardsById)) continue;
    const qty = Math.trunc(Number(rawQty) || 0);
    if (qty <= 0) continue;

    targetDemands[cardId] = (targetDemands[cardId] || 0) + qty;

    const card = lookupCard(cardsById, cardId);
    if (card && Array.isArray(card.linked_summons)) {
      for (const rawSumId of card.linked_summons) {
        const sumId = String(rawSumId);
        if (!isValidCardId(sumId, cardsById)) continue;
        const alreadyInDeck = Math.trunc(Number(deckMap[sumId]) || 0) > 0;
        if (!alreadyInDeck) {
          missingLinked.add(sumId);
        }
      }
    }
  }

  for (const sumId of missingLinked) {
    targetDemands[sumId] = (targetDemands[sumId] || 0) + 1;
  }
}

export function collectSourceCardDemands({
  source,
  standardDeckMap,
  bo3Decks,
  cards,
  cardsById,
  collectionFilter = 'all',
  deckCopyLimit,
  bo3GlobalLimit,
  isLegend,
} = {}) {
  const demands = {};
  const isLegendFn = typeof isLegend === 'function' ? isLegend : defaultIsLegend;
  const deckLimitFn = typeof deckCopyLimit === 'function'
    ? deckCopyLimit
    : (c) => (isLegendFn(c) ? 1 : 2);
  const bo3LimitFn = typeof bo3GlobalLimit === 'function'
    ? bo3GlobalLimit
    : (c) => (isLegendFn(c) ? 2 : 4);

  if (source === 'standard') {
    accumulateDeckDemands(standardDeckMap, cardsById, demands);
    return demands;
  }

  if (source === 'bo3') {
    if (Array.isArray(bo3Decks)) {
      for (const deckMap of bo3Decks) {
        accumulateDeckDemands(deckMap, cardsById, demands);
      }
    }
    return demands;
  }

  if (source === 'missing') {
    let cardList = [];
    if (Array.isArray(cards) && cards.length > 0) {
      cardList = cards;
    } else if (cardsById && typeof cardsById.values === 'function') {
      cardList = [...cardsById.values()];
    } else if (isPlainObject(cardsById)) {
      cardList = Object.values(cardsById);
    }

    for (const card of cardList) {
      if (!isPlainObject(card) || !isValidCardId(card.id, cardsById)) continue;
      let target = 1;
      if (collectionFilter === 'std-ready') {
        target = Math.max(1, Math.trunc(Number(deckLimitFn(card)) || 1));
      } else if (collectionFilter === 'bo3-ready') {
        target = Math.max(1, Math.trunc(Number(bo3LimitFn(card)) || 1));
      } else if (collectionFilter === 'both-ready') {
        target = isLegendFn(card) ? 3 : 6;
      }
      demands[card.id] = target;
    }
    return demands;
  }

  return demands;
}

export function generateDiyPlanEntries({
  plan,
  demands,
  officialMap,
  diyMap,
  ignoreOwned = true,
  maxSlots = DIY_MAX_SLOTS,
  cardsById,
  rdNum,
} = {}) {
  const limit = resolveMaxSlots(maxSlots);
  const rdNumFn = typeof rdNum === 'function' ? rdNum : defaultRdNum;
  const nextPlan = [];
  const occupied = new Set();
  const plannedCounts = new Map();
  const allCounts = new Map();

  if (Array.isArray(plan)) {
    for (const entry of plan) {
      if (!isPlainObject(entry)) continue;
      const slot = entry.slot;
      if (!Number.isInteger(slot) || slot < 1 || slot > limit || occupied.has(slot)) continue;
      if (!isValidCardId(entry.cardId, cardsById)) continue;
      const status = entry.status === 'written' ? 'written' : 'planned';
      occupied.add(slot);
      nextPlan.push({
        slot,
        cardId: entry.cardId,
        status,
        note: sanitizeNote(entry.note),
      });
      allCounts.set(entry.cardId, (allCounts.get(entry.cardId) || 0) + 1);
      if (status === 'planned') {
        plannedCounts.set(entry.cardId, (plannedCounts.get(entry.cardId) || 0) + 1);
      }
    }
  }

  let addedCount = 0;
  let skippedOwnedCount = 0;
  let skippedOverflowCount = 0;

  if (!isPlainObject(demands)) {
    nextPlan.sort((a, b) => a.slot - b.slot);
    return { nextPlan, addedCount, skippedOwnedCount, skippedOverflowCount };
  }

  const demandEntries = Object.entries(demands)
    .filter(([cardId, rawQty]) => {
      if (!isValidCardId(cardId, cardsById)) return false;
      return Math.trunc(Number(rawQty) || 0) > 0;
    })
    .map(([cardId, rawQty]) => [cardId, Math.trunc(Number(rawQty) || 0)])
    .sort(([a], [b]) => rdNumFn(a) - rdNumFn(b));

  let freeCursor = 1;
  const popNextFreeSlot = () => {
    while (freeCursor <= limit && occupied.has(freeCursor)) {
      freeCursor += 1;
    }
    if (freeCursor > limit) return null;
    const slot = freeCursor;
    occupied.add(slot);
    freeCursor += 1;
    return slot;
  };

  for (const [cardId, needed] of demandEntries) {
    const plannedInPlan = plannedCounts.get(cardId) || 0;
    const allInPlan = allCounts.get(cardId) || 0;
    let toAdd = 0;

    if (ignoreOwned) {
      const offQty = isPlainObject(officialMap) ? Math.max(0, Math.trunc(Number(officialMap[cardId]) || 0)) : 0;
      const diyQty = isPlainObject(diyMap) ? Math.max(0, Math.trunc(Number(diyMap[cardId]) || 0)) : 0;
      const ownedTotal = offQty + diyQty;
      skippedOwnedCount += Math.min(needed, ownedTotal);
      toAdd = Math.max(0, needed - ownedTotal - plannedInPlan);
    } else {
      toAdd = Math.max(0, needed - allInPlan);
    }

    for (let i = 0; i < toAdd; i += 1) {
      const slot = popNextFreeSlot();
      if (slot === null) {
        skippedOverflowCount += toAdd - i;
        break;
      }
      nextPlan.push({
        slot,
        cardId,
        status: 'planned',
        note: '',
      });
      addedCount += 1;
    }
  }

  nextPlan.sort((a, b) => a.slot - b.slot);
  return { nextPlan, addedCount, skippedOwnedCount, skippedOverflowCount };
}

export function addManualDiySlot(plan, cardId, cardsById, { note = '', maxSlots = DIY_MAX_SLOTS } = {}) {
  const basePlan = clonePlanEntries(plan);
  if (!isValidCardId(cardId, cardsById)) {
    return { nextPlan: basePlan, entry: null, error: 'invalid_card' };
  }
  const slot = findFirstFreeSlot(basePlan, maxSlots);
  if (slot === null) {
    return { nextPlan: basePlan, entry: null, error: 'full' };
  }
  const entry = {
    slot,
    cardId,
    status: 'planned',
    note: sanitizeNote(note),
  };
  const nextPlan = [...basePlan, entry].sort((a, b) => a.slot - b.slot);
  return { nextPlan, entry, error: null };
}

export function toggleDiySlotStatus(plan, diyCollection, slot) {
  const nextPlan = clonePlanEntries(plan);
  const nextDiyCollection = cloneCollectionMap(diyCollection);
  const idx = nextPlan.findIndex((e) => e.slot === slot);
  if (idx < 0) {
    return { nextPlan, nextDiyCollection, entry: null };
  }

  const current = nextPlan[idx];
  const nextStatus = current.status === 'planned' ? 'written' : 'planned';
  const updatedEntry = { ...current, status: nextStatus };
  nextPlan[idx] = updatedEntry;

  const prevQty = nextDiyCollection[current.cardId] || 0;
  if (nextStatus === 'written') {
    nextDiyCollection[current.cardId] = Math.min(MAX_DIY_QTY, prevQty + 1);
  } else {
    const decremented = prevQty - 1;
    if (decremented <= 0) delete nextDiyCollection[current.cardId];
    else nextDiyCollection[current.cardId] = decremented;
  }

  return { nextPlan, nextDiyCollection, entry: updatedEntry };
}

export function releaseDiySlot(plan, diyCollection, slot) {
  const basePlan = clonePlanEntries(plan);
  const nextDiyCollection = cloneCollectionMap(diyCollection);
  const idx = basePlan.findIndex((e) => e.slot === slot);
  if (idx < 0) {
    return { nextPlan: basePlan, nextDiyCollection, removed: null };
  }

  const removed = basePlan[idx];
  const nextPlan = basePlan.filter((_, i) => i !== idx);

  if (removed.status === 'written') {
    const prevQty = nextDiyCollection[removed.cardId] || 0;
    const decremented = prevQty - 1;
    if (decremented <= 0) delete nextDiyCollection[removed.cardId];
    else nextDiyCollection[removed.cardId] = decremented;
  }

  return { nextPlan, nextDiyCollection, removed };
}

export function updateDiySlotNote(plan, slot, rawNote) {
  const cleanNote = sanitizeNote(rawNote);
  return clonePlanEntries(plan).map((entry) =>
    entry.slot === slot ? { ...entry, note: cleanNote } : entry
  );
}

export function clearDiyPlan() {
  return [];
}

export function filterDiyPlan(plan, cardsById, { status = 'all', search = '' } = {}) {
  if (!Array.isArray(plan)) return [];
  const normStatus = status === 'planned' || status === 'written' ? status : 'all';
  const q = typeof search === 'string' ? search.trim().toLowerCase() : '';

  return plan.filter((entry) => {
    if (!isPlainObject(entry)) return false;
    if (normStatus !== 'all' && entry.status !== normStatus) return false;
    if (!q) return true;

    const slotLabel = formatSlotNumber(entry.slot).toLowerCase();
    if (slotLabel.includes(q) || String(entry.slot).includes(q)) return true;
    if (typeof entry.note === 'string' && entry.note.toLowerCase().includes(q)) return true;
    if (typeof entry.cardId === 'string' && entry.cardId.toLowerCase().includes(q)) return true;

    const card = lookupCard(cardsById, entry.cardId);
    if (!card) return false;
    if (typeof card.name === 'string' && card.name.toLowerCase().includes(q)) return true;
    if (typeof card.rd_code === 'string' && card.rd_code.toLowerCase().includes(q)) return true;
    if (card.numeric_id !== undefined && String(card.numeric_id).toLowerCase().includes(q)) return true;
    if (typeof card.nfc_hex === 'string' && card.nfc_hex.toLowerCase().includes(q)) return true;
    return false;
  });
}

export function escapeCsvCell(value) {
  let str = value === undefined || value === null ? '' : String(value);
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[,"\n\r]/.test(str) || str.startsWith("'")) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildDiyPlanCsv(plan, cardsById) {
  const header = 'slot,status,rd_code,name,numeric_id,nfc_hex,note';
  const sorted = clonePlanEntries(plan).sort((a, b) => a.slot - b.slot);
  const lines = [header];

  for (const entry of sorted) {
    const card = lookupCard(cardsById, entry.cardId);
    const row = [
      escapeCsvCell(formatSlotNumber(entry.slot)),
      escapeCsvCell(entry.status === 'written' ? 'written' : 'planned'),
      escapeCsvCell(card?.rd_code || (entry.cardId ? `RD: ${entry.cardId}` : '')),
      escapeCsvCell(card?.name || entry.cardId || ''),
      escapeCsvCell(card?.numeric_id ?? ''),
      escapeCsvCell(formatNfcHex(card?.nfc_hex)),
      escapeCsvCell(sanitizeNote(entry.note)),
    ];
    lines.push(row.join(','));
  }

  return lines.join('\n');
}

export function renderDiyPlanModal(
  containerEl,
  {
    plan = [],
    cards,
    cardsById,
    maxSlots = DIY_MAX_SLOTS,
    ignoreOwned = true,
    statusFilter = 'all',
    searchQuery = '',
    proxySize = '63x88',
    proxyStyle = 'pure',
    feedbackMessage = '',
    rdNum = defaultRdNum,
    t,
    onGenerate,
    onManualAdd,
    onToggleStatus,
    onReleaseSlot,
    onNoteChange,
    onExportCsv,
    onPrintTech,
    onPrintProxies,
    onRequestClear,
    onFilterChange,
    onIgnoreOwnedChange,
    onProxyOptionsChange,
    onInspectCard,
  } = {}
) {
  if (!containerEl) return;

  const doc = containerEl.ownerDocument || document;
  const makeIcon = (name, extraClass = '') => createIcon(doc, name, extraClass);
  const tr = makeTranslator(t);
  const limit = resolveMaxSlots(maxSlots);
  const currentPlan = clonePlanEntries(plan).sort((a, b) => a.slot - b.slot);

  let activeStatus = statusFilter === 'planned' || statusFilter === 'written' ? statusFilter : 'all';
  let activeSearch = typeof searchQuery === 'string' ? searchQuery : '';

  const catalogCards = (() => {
    let list = [];
    if (Array.isArray(cards) && cards.length > 0) {
      list = [...cards];
    } else if (cardsById && typeof cardsById.values === 'function') {
      list = [...cardsById.values()];
    } else if (isPlainObject(cardsById)) {
      list = Object.values(cardsById);
    }
    return list
      .filter((c) => isPlainObject(c) && typeof c.id === 'string')
      .sort((a, b) => rdNum(a.id) - rdNum(b.id));
  })();

  // 1. Header
  const header = doc.createElement('div');
  header.className = 'io-header diy-plan-header';

  const titleEl = doc.createElement('h1');
  titleEl.id = 'diy-plan-title';
  titleEl.className = 'diy-plan-title';
  titleEl.append(makeIcon('memory', 'diy-plan-title-icon'), doc.createTextNode(tr('diyPlanTitle')));

  const closeBtn = doc.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'dialog-close';
  closeBtn.setAttribute('command', 'close');
  closeBtn.setAttribute('commandfor', 'diy-plan-dialog');
  closeBtn.setAttribute('aria-label', tr('closeAria'));
  closeBtn.appendChild(makeIcon('close'));
  closeBtn.addEventListener('click', () => {
    const canInvoker =
      typeof HTMLButtonElement !== 'undefined' &&
      'commandForElement' in HTMLButtonElement.prototype;
    if (!canInvoker) {
      containerEl.closest?.('dialog')?.close?.();
    }
  });

  header.append(titleEl, closeBtn);

  // 2. Capacity progress bar + readout
  const capacityWrap = doc.createElement('div');
  capacityWrap.className = 'diy-plan-capacity';

  const progressEl = doc.createElement('progress');
  progressEl.id = 'diy-plan-progress';
  progressEl.className = 'diy-plan-progress';
  progressEl.max = limit;
  progressEl.value = Math.min(limit, currentPlan.length);

  const slotsReadout = doc.createElement('span');
  slotsReadout.id = 'diy-plan-slots-used';
  slotsReadout.className = 'diy-plan-slots-used';
  slotsReadout.textContent = tr('diyPlanSlotsUsed', currentPlan.length, limit);

  capacityWrap.append(progressEl, slotsReadout);

  // Live feedback region
  const feedbackEl = doc.createElement('p');
  feedbackEl.id = 'diy-plan-feedback';
  feedbackEl.className = 'diy-plan-feedback';
  feedbackEl.setAttribute('aria-live', 'polite');
  feedbackEl.textContent = typeof feedbackMessage === 'string' ? feedbackMessage : '';

  const setFeedback = (msg) => {
    feedbackEl.textContent = msg || '';
  };

  // 3. 1-Click Generators + Ignore Owned checkbox
  const genSection = doc.createElement('section');
  genSection.className = 'diy-plan-generators';

  const genTitle = doc.createElement('h2');
  genTitle.className = 'diy-plan-subhead';
  genTitle.textContent = tr('diyGenTitle');

  const genBtnRow = doc.createElement('div');
  genBtnRow.className = 'diy-gen-buttons';

  const ignoreLabel = doc.createElement('label');
  ignoreLabel.className = 'toggle-chip diy-ignore-owned-wrap';
  ignoreLabel.setAttribute('for', 'diy-gen-ignore-owned');

  const ignoreCheckbox = doc.createElement('input');
  ignoreCheckbox.type = 'checkbox';
  ignoreCheckbox.id = 'diy-gen-ignore-owned';
  ignoreCheckbox.checked = ignoreOwned !== false;
  ignoreCheckbox.addEventListener('change', () => {
    if (typeof onIgnoreOwnedChange === 'function') {
      onIgnoreOwnedChange(ignoreCheckbox.checked);
    }
  });

  const ignoreText = doc.createElement('span');
  ignoreText.textContent = tr('diyGenIgnoreOwned');
  ignoreLabel.append(ignoreCheckbox, ignoreText);

  const genSpecs = [
    { id: 'btn-diy-gen-standard', source: 'standard', icon: 'style', label: tr('diyGenStandard') },
    { id: 'btn-diy-gen-bo3', source: 'bo3', icon: 'view_column', label: tr('diyGenBo3') },
    { id: 'btn-diy-gen-missing', source: 'missing', icon: 'inventory_2', label: tr('diyGenMissing') },
  ];

  for (const spec of genSpecs) {
    const btn = doc.createElement('button');
    btn.type = 'button';
    btn.id = spec.id;
    btn.className = 'btn-secondary diy-gen-btn';
    btn.append(makeIcon(spec.icon, 'btn-icon'), doc.createTextNode(spec.label));
    btn.addEventListener('click', () => {
      if (typeof onGenerate === 'function') {
        const res = onGenerate(spec.source, { ignoreOwned: ignoreCheckbox.checked });
        if (res && typeof res.addedCount === 'number') {
          setFeedback(
            tr(
              'diyGenFeedback',
              res.addedCount,
              res.skippedOwnedCount || 0,
              res.skippedOverflowCount || 0
            )
          );
        }
      }
    });
    genBtnRow.appendChild(btn);
  }

  const clearGenBtn = doc.createElement('button');
  clearGenBtn.type = 'button';
  clearGenBtn.id = 'btn-diy-gen-clear';
  clearGenBtn.className = 'btn-danger-ghost diy-gen-btn';
  clearGenBtn.disabled = plan.length === 0;
  clearGenBtn.append(makeIcon('delete_sweep', 'btn-icon'), doc.createTextNode(tr('diyGenClear')));
  clearGenBtn.addEventListener('click', () => {
    if (typeof onRequestClear === 'function') {
      onRequestClear();
    }
  });
  genBtnRow.appendChild(clearGenBtn);

  genSection.append(genTitle, genBtnRow, ignoreLabel);

  // 4. Filter chips & Search input + Manual add row
  const controlsWrap = doc.createElement('div');
  controlsWrap.className = 'diy-plan-controls';

  const statusGroup = doc.createElement('div');
  statusGroup.className = 'diy-status-filters';
  statusGroup.setAttribute('role', 'group');
  statusGroup.setAttribute('aria-label', tr('diyPlanTitle'));

  const filterSpecs = [
    { value: 'all', label: tr('diyFilterAll') },
    { value: 'planned', label: tr('diyFilterPlanned') },
    { value: 'written', label: tr('diyFilterWritten') },
  ];

  const filterBtns = [];
  for (const spec of filterSpecs) {
    const btn = doc.createElement('button');
    btn.type = 'button';
    btn.className = `diy-filter-chip${activeStatus === spec.value ? ' is-active' : ''}`;
    btn.dataset.diyStatus = spec.value;
    btn.setAttribute('aria-pressed', String(activeStatus === spec.value));
    btn.textContent = spec.label;
    filterBtns.push(btn);
    statusGroup.appendChild(btn);
  }

  const searchWrap = doc.createElement('div');
  searchWrap.className = 'diy-search-wrap';

  const searchLabel = doc.createElement('label');
  searchLabel.setAttribute('for', 'diy-plan-search');
  searchLabel.className = 'sr-only';
  searchLabel.textContent = tr('diySearchAria');

  const searchIcon = makeIcon('search', 'diy-search-icon');
  const searchInput = doc.createElement('input');
  searchInput.id = 'diy-plan-search';
  searchInput.type = 'search';
  searchInput.className = 'diy-plan-search-input';
  searchInput.autocomplete = 'off';
  searchInput.placeholder = tr('diySearchPlaceholder');
  searchInput.value = activeSearch;

  searchWrap.append(searchLabel, searchIcon, searchInput);
  controlsWrap.append(statusGroup, searchWrap);

  // Manual add row
  const manualWrap = doc.createElement('div');
  manualWrap.className = 'diy-plan-manual';

  const manualLabel = doc.createElement('label');
  manualLabel.setAttribute('for', 'diy-manual-card-select');
  manualLabel.className = 'diy-manual-label';
  manualLabel.textContent = tr('diyManualLabel');

  const manualSelect = doc.createElement('select');
  manualSelect.id = 'diy-manual-card-select';
  manualSelect.className = 'diy-manual-select';

  for (const card of catalogCards) {
    const opt = doc.createElement('option');
    opt.value = card.id;
    const hexStr = formatNfcHex(card.nfc_hex);
    opt.textContent = `${card.rd_code || card.id} \u2014 ${card.name} (${hexStr})`;
    manualSelect.appendChild(opt);
  }

  const manualAddBtn = doc.createElement('button');
  manualAddBtn.type = 'button';
  manualAddBtn.id = 'btn-diy-manual-add';
  manualAddBtn.className = 'btn-secondary diy-manual-add-btn';
  manualAddBtn.append(makeIcon('add', 'btn-icon'), doc.createTextNode(tr('diyManualAddBtn')));
  manualAddBtn.disabled = catalogCards.length === 0;
  manualAddBtn.addEventListener('click', () => {
    const chosenId = manualSelect.value;
    if (!chosenId) return;
    if (typeof onManualAdd === 'function') {
      const res = onManualAdd(chosenId);
      if (res?.error === 'full') {
        setFeedback(tr('diyManualFullMsg'));
      }
    } else if (currentPlan.length >= limit) {
      setFeedback(tr('diyManualFullMsg'));
    }
  });

  manualWrap.append(manualLabel, manualSelect, manualAddBtn);

  // 5. Slot list + empty state
  const listWrap = doc.createElement('div');
  listWrap.className = 'diy-plan-list-wrap';

  const listEl = doc.createElement('ul');
  listEl.id = 'diy-plan-list';
  listEl.className = 'diy-plan-list';

  const emptyEl = doc.createElement('p');
  emptyEl.id = 'diy-plan-empty';
  emptyEl.className = 'diy-plan-empty';
  emptyEl.textContent = tr('diyPlanEmpty');

  const rowRefs = [];
  const copyTimers = new WeakMap();

  for (const entry of currentPlan) {
    const card = lookupCard(cardsById, entry.cardId);
    const slotText = formatSlotNumber(entry.slot);
    const hexText = formatNfcHex(card?.nfc_hex);
    const isWritten = entry.status === 'written';

    const li = doc.createElement('li');
    li.className = `diy-plan-row${isWritten ? ' is-written' : ''}`;
    li.dataset.slot = String(entry.slot);

    const slotBadge = doc.createElement('span');
    slotBadge.className = 'diy-slot-badge';
    slotBadge.textContent = slotText;

    const safeId = /^[a-zA-Z0-9._-]+$/.test(String(entry.cardId)) ? String(entry.cardId) : '';
    const thumb = doc.createElement('img');
    thumb.className = 'diy-slot-thumb';
    thumb.src = safeId ? `./assets/cards/${safeId}.webp` : (card?.img || '');
    thumb.alt = card?.name ? card.name : '';
    thumb.width = 32;
    thumb.height = 45;
    thumb.loading = 'lazy';
    thumb.decoding = 'async';

    const infoDiv = doc.createElement('div');
    infoDiv.className = 'diy-slot-info';

    if (typeof onInspectCard === 'function' && card) {
      const nameBtn = doc.createElement('button');
      nameBtn.type = 'button';
      nameBtn.className = 'diy-slot-name-btn';
      nameBtn.textContent = card.name || entry.cardId;
      nameBtn.addEventListener('click', () => onInspectCard(card.id));
      infoDiv.appendChild(nameBtn);
    } else {
      const nameSpan = doc.createElement('span');
      nameSpan.className = 'diy-slot-name';
      nameSpan.textContent = card?.name || entry.cardId;
      infoDiv.appendChild(nameSpan);
    }

    const metaSpan = doc.createElement('span');
    metaSpan.className = 'diy-slot-meta';
    const rdLabel = card?.rd_code || `RD: ${entry.cardId}`;
    const numIdLabel = card?.numeric_id !== undefined ? String(card.numeric_id) : '----';
    metaSpan.textContent = `${rdLabel} \u00b7 ${numIdLabel}`;
    infoDiv.appendChild(metaSpan);

    // NFC hex + copy button
    const hexWrap = doc.createElement('div');
    hexWrap.className = 'diy-slot-hex-wrap';

    const hexCode = doc.createElement('code');
    hexCode.className = 'diy-slot-hex';
    hexCode.textContent = hexText;

    const copyBtn = doc.createElement('button');
    copyBtn.type = 'button';
    copyBtn.className = 'mini-btn diy-copy-hex-btn';
    copyBtn.setAttribute('aria-label', tr('diyCopyHexAria', hexText));
    const copyIcon = makeIcon('content_copy');
    copyBtn.appendChild(copyIcon);
    copyBtn.addEventListener('click', async () => {
      const ok = await copyTextWithFallback(hexText, doc);
      if (!ok) return;
      clearTimeout(copyTimers.get(copyBtn));
      copyIcon.textContent = 'check';
      copyBtn.classList.add('is-copied');
      setFeedback(`${hexText} \u2014 ${tr('fbCopied')}`);
      copyTimers.set(
        copyBtn,
        setTimeout(() => {
          copyIcon.textContent = 'content_copy';
          copyBtn.classList.remove('is-copied');
        }, 1600)
      );
    });

    hexWrap.append(hexCode, copyBtn);

    // Status toggle button
    const nextStatusLabel = isWritten ? tr('diyStatusPlanned') : tr('diyStatusWritten');
    const statusBtn = doc.createElement('button');
    statusBtn.type = 'button';
    statusBtn.className = `diy-status-btn${isWritten ? ' is-written' : ' is-planned'}`;
    statusBtn.setAttribute('aria-pressed', String(isWritten));
    statusBtn.setAttribute('aria-label', tr('diyToggleStatusAria', slotText, nextStatusLabel));
    statusBtn.append(
      makeIcon(isWritten ? 'check_circle' : 'radio_button_unchecked', 'diy-status-icon'),
      doc.createTextNode(isWritten ? tr('diyStatusWritten') : tr('diyStatusPlanned'))
    );
    statusBtn.addEventListener('click', () => {
      if (typeof onToggleStatus === 'function') {
        onToggleStatus(entry.slot);
      }
    });

    // Note input (updates in-place without full re-render so focus stays intact)
    const noteInput = doc.createElement('input');
    noteInput.type = 'text';
    noteInput.className = 'diy-note-input';
    noteInput.maxLength = DIY_MAX_NOTE_LENGTH;
    noteInput.value = entry.note || '';
    noteInput.placeholder = tr('diyNotePlaceholder');
    noteInput.setAttribute('aria-label', tr('diyNoteAria', slotText));
    noteInput.addEventListener('input', () => {
      const stripped = noteInput.value
        .replace(/[\u0000-\u001F\u007F]/g, '')
        .slice(0, DIY_MAX_NOTE_LENGTH);
      if (noteInput.value !== stripped) {
        noteInput.value = stripped;
      }
      const cleanNote = sanitizeNote(stripped);
      entry.note = cleanNote;
      if (typeof onNoteChange === 'function') {
        onNoteChange(entry.slot, cleanNote);
      }
    });
    noteInput.addEventListener('blur', () => {
      const cleanNote = sanitizeNote(noteInput.value);
      noteInput.value = cleanNote;
      entry.note = cleanNote;
    });

    // Release button
    const releaseBtn = doc.createElement('button');
    releaseBtn.type = 'button';
    releaseBtn.className = 'mini-btn diy-release-btn';
    releaseBtn.setAttribute('aria-label', tr('diyReleaseSlotAria', slotText));
    releaseBtn.appendChild(makeIcon('close'));
    releaseBtn.addEventListener('click', () => {
      if (typeof onReleaseSlot === 'function') {
        onReleaseSlot(entry.slot);
      }
    });

    li.append(slotBadge, thumb, infoDiv, hexWrap, statusBtn, noteInput, releaseBtn);
    listEl.appendChild(li);
    rowRefs.push({ entry, li });
  }

  const applyRowFilters = () => {
    const matching = filterDiyPlan(currentPlan, cardsById, {
      status: activeStatus,
      search: activeSearch,
    });
    const visibleSlots = new Set(matching.map((m) => m.slot));
    let shown = 0;
    for (const { entry, li } of rowRefs) {
      const visible = visibleSlots.has(entry.slot);
      li.hidden = !visible;
      if (visible) shown += 1;
    }
    listEl.hidden = shown === 0;
    emptyEl.hidden = shown > 0;
  };

  for (const btn of filterBtns) {
    btn.addEventListener('click', () => {
      activeStatus = btn.dataset.diyStatus || 'all';
      for (const b of filterBtns) {
        const active = b === btn;
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-pressed', String(active));
      }
      applyRowFilters();
      if (typeof onFilterChange === 'function') {
        onFilterChange({ status: activeStatus, search: activeSearch });
      }
    });
  }

  searchInput.addEventListener('input', () => {
    activeSearch = searchInput.value;
    applyRowFilters();
    if (typeof onFilterChange === 'function') {
      onFilterChange({ status: activeStatus, search: activeSearch });
    }
  });

  applyRowFilters();
  listWrap.append(listEl, emptyEl);

  // 6. Footer actions
  const footer = doc.createElement('div');
  footer.className = 'diy-plan-footer';

  const exportCsvBtn = doc.createElement('button');
  exportCsvBtn.type = 'button';
  exportCsvBtn.id = 'btn-diy-export-csv';
  exportCsvBtn.className = 'btn-secondary';
  exportCsvBtn.append(makeIcon('download', 'btn-icon'), doc.createTextNode(tr('diyExportCsv')));
  exportCsvBtn.addEventListener('click', () => {
    const csv = buildDiyPlanCsv(currentPlan, cardsById);
    if (typeof onExportCsv === 'function') {
      onExportCsv(csv);
    }
  });

  const printTechBtn = doc.createElement('button');
  printTechBtn.type = 'button';
  printTechBtn.id = 'btn-diy-print-tech';
  printTechBtn.className = 'btn-secondary';
  printTechBtn.append(makeIcon('print', 'btn-icon'), doc.createTextNode(tr('diyPrintTech')));
  printTechBtn.addEventListener('click', () => {
    if (typeof onPrintTech === 'function') {
      const res = onPrintTech();
      if (res?.ok === false && res?.reason === 'empty') {
        setFeedback(tr('diyPrintEmptyMsg'));
      }
    } else if (currentPlan.length === 0) {
      setFeedback(tr('diyPrintEmptyMsg'));
    }
  });

  // Proxy options + Print Level 2
  const proxyControls = doc.createElement('div');
  proxyControls.className = 'diy-proxy-controls';

  const sizeLabel = doc.createElement('label');
  sizeLabel.setAttribute('for', 'diy-proxy-size');
  sizeLabel.className = 'sr-only';
  sizeLabel.textContent = tr('diyProxySizeLabel');

  const sizeSelect = doc.createElement('select');
  sizeSelect.id = 'diy-proxy-size';
  sizeSelect.className = 'diy-proxy-select';
  sizeSelect.setAttribute('aria-label', tr('diyProxySizeLabel'));

  const sizeOpts = [
    { value: '63x88', label: tr('diyProxySize63') },
    { value: '60x86', label: tr('diyProxySize60') },
  ];
  for (const s of sizeOpts) {
    const opt = doc.createElement('option');
    opt.value = s.value;
    opt.textContent = s.label;
    sizeSelect.appendChild(opt);
  }
  sizeSelect.value = proxySize === '60x86' ? '60x86' : '63x88';

  const styleLabel = doc.createElement('label');
  styleLabel.setAttribute('for', 'diy-proxy-style');
  styleLabel.className = 'sr-only';
  styleLabel.textContent = tr('diyProxyStyleLabel');

  const styleSelect = doc.createElement('select');
  styleSelect.id = 'diy-proxy-style';
  styleSelect.className = 'diy-proxy-select';
  styleSelect.setAttribute('aria-label', tr('diyProxyStyleLabel'));

  const styleOpts = [
    { value: 'pure', label: tr('diyProxyStylePure') },
    { value: 'marker', label: tr('diyProxyStyleMarker') },
  ];
  for (const st of styleOpts) {
    const opt = doc.createElement('option');
    opt.value = st.value;
    opt.textContent = st.label;
    styleSelect.appendChild(opt);
  }
  styleSelect.value = proxyStyle === 'marker' ? 'marker' : 'pure';

  const emitProxyOptions = () => {
    if (typeof onProxyOptionsChange === 'function') {
      onProxyOptionsChange({ size: sizeSelect.value, style: styleSelect.value });
    }
  };
  sizeSelect.addEventListener('change', emitProxyOptions);
  styleSelect.addEventListener('change', emitProxyOptions);

  const printProxiesBtn = doc.createElement('button');
  printProxiesBtn.type = 'button';
  printProxiesBtn.id = 'btn-diy-print-proxies';
  printProxiesBtn.className = 'btn-primary';
  printProxiesBtn.append(makeIcon('grid_view', 'btn-icon'), doc.createTextNode(tr('diyPrintProxies')));
  printProxiesBtn.addEventListener('click', () => {
    if (typeof onPrintProxies === 'function') {
      const res = onPrintProxies({
        size: sizeSelect.value,
        style: styleSelect.value,
      });
      if (res?.ok === false && res?.reason === 'empty') {
        setFeedback(tr('diyPrintEmptyMsg'));
      }
    } else if (currentPlan.length === 0) {
      setFeedback(tr('diyPrintEmptyMsg'));
    }
  });

  proxyControls.append(sizeLabel, sizeSelect, styleLabel, styleSelect, printProxiesBtn);

  const clearBtn = doc.createElement('button');
  clearBtn.type = 'button';
  clearBtn.id = 'btn-diy-clear-plan';
  clearBtn.className = 'btn-danger-ghost';
  clearBtn.append(makeIcon('delete_sweep', 'btn-icon'), doc.createTextNode(tr('diyClearPlan')));
  clearBtn.addEventListener('click', () => {
    if (typeof onRequestClear === 'function') {
      onRequestClear();
    }
  });

  footer.append(exportCsvBtn, printTechBtn, proxyControls, clearBtn);

  containerEl.replaceChildren(
    header,
    capacityWrap,
    genSection,
    feedbackEl,
    controlsWrap,
    manualWrap,
    listWrap,
    footer
  );
}
