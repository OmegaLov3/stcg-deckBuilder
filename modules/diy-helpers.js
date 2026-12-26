export const DIY_MAX_SLOTS = 120;
export const DIY_MAX_NOTE_LENGTH = 40;

const UNSAFE_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function toNonNegInt(value) {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.trunc(n);
}

function getMapQty(map, cardId) {
  if (!map || typeof map !== 'object') return 0;
  const key = String(cardId ?? '');
  if (!key || UNSAFE_KEYS.has(key)) return 0;
  const raw =
    typeof map.get === 'function'
      ? map.get(key)
      : Object.prototype.hasOwnProperty.call(map, key)
        ? map[key]
        : 0;
  return toNonNegInt(raw);
}

function lookupCard(cardsById, cardId) {
  if (!cardsById || typeof cardsById !== 'object') return null;
  const key = String(cardId ?? '');
  if (!key || UNSAFE_KEYS.has(key)) return null;
  if (typeof cardsById.get === 'function') {
    return cardsById.get(key) || null;
  }
  if (Object.prototype.hasOwnProperty.call(cardsById, key)) {
    return cardsById[key] || null;
  }
  return null;
}

function defaultCardRdNum(card) {
  if (!card || typeof card !== 'object') return 0;
  if (typeof card.rd_code === 'string') {
    const match = card.rd_code.match(/\d+(?:\.\d+)?/);
    if (match) {
      const parsed = parseFloat(match[0]);
      if (Number.isFinite(parsed)) return parsed;
    }
  }
  if (card.id !== undefined && card.id !== null) {
    const parsed = parseFloat(String(card.id));
    if (Number.isFinite(parsed)) return parsed;
  }
  return 0;
}

export function formatSlotNumber(slot) {
  if (!Number.isInteger(slot) || slot < 1 || slot > DIY_MAX_SLOTS) return '';
  return `#${String(slot).padStart(3, '0')}`;
}

export function formatNfcHex(nfcHex) {
  if (typeof nfcHex !== 'string') return '----';
  const trimmed = nfcHex.trim();
  return trimmed ? trimmed.toUpperCase() : '----';
}

export function formatDiyStockBadge(officialQty, diyQty) {
  const off = toNonNegInt(officialQty);
  const diy = toNonNegInt(diyQty);
  if (diy <= 0) return '';
  if (off <= 0) return `${diy} DIY`;
  return `${off} + ${diy} DIY`;
}

export function getCombinedStock(officialMap, diyMap, cardId, includeDiy = true) {
  const official = getMapQty(officialMap, cardId);
  const diy = includeDiy ? getMapQty(diyMap, cardId) : 0;
  return official + diy;
}

export function computeDeckFeasibility(
  deckMaps,
  cardsById,
  officialMap,
  diyMap,
  { includeDiy = false, rdNum } = {}
) {
  const maps = Array.isArray(deckMaps) ? deckMaps : [];
  const requiredById = new Map();

  for (const deckMap of maps) {
    if (!deckMap || typeof deckMap !== 'object') continue;
    const entries =
      typeof deckMap.entries === 'function' ? deckMap.entries() : Object.entries(deckMap);
    for (const [rawId, rawQty] of entries) {
      const key = String(rawId ?? '');
      if (!key || UNSAFE_KEYS.has(key)) continue;
      const qty = toNonNegInt(rawQty);
      if (qty <= 0) continue;
      requiredById.set(key, (requiredById.get(key) || 0) + qty);
    }
  }

  let totalRequired = 0;
  let officialCovered = 0;
  let diyCovered = 0;
  let totalMissing = 0;
  const missing = [];

  for (const [cardId, required] of requiredById.entries()) {
    const card = lookupCard(cardsById, cardId);
    if (!card) continue;

    const official = getMapQty(officialMap, cardId);
    const diy = getMapQty(diyMap, cardId);
    const offCov = Math.min(required, official);
    const diyCov = includeDiy ? Math.min(required - offCov, diy) : 0;
    const missingQty = required - offCov - diyCov;

    totalRequired += required;
    officialCovered += offCov;
    diyCovered += diyCov;
    totalMissing += missingQty;

    if (missingQty > 0) {
      missing.push({
        card,
        required,
        official,
        diy,
        missing: missingQty,
      });
    }
  }

  const getSortNum =
    typeof rdNum === 'function'
      ? (entry) => rdNum(entry.card.id)
      : (entry) => defaultCardRdNum(entry.card);

  missing.sort((a, b) => getSortNum(a) - getSortNum(b));

  return {
    totalRequired,
    officialCovered,
    diyCovered,
    totalMissing,
    isBuildable: totalMissing === 0,
    missing,
  };
}

export function computeOfficialTradeSurplus(officialMap, cards, limitFn) {
  const byCardId = {};
  let totalSurplus = 0;
  const list =
    Array.isArray(cards) || (cards && typeof cards[Symbol.iterator] === 'function')
      ? cards
      : [];

  for (const card of list) {
    if (!card || typeof card !== 'object') continue;
    const cardId = String(card.id ?? '');
    if (!cardId || UNSAFE_KEYS.has(cardId)) continue;

    const official = getMapQty(officialMap, cardId);
    const limit = typeof limitFn === 'function' ? toNonNegInt(limitFn(card)) : 0;
    const surplus = Math.max(0, official - limit);
    if (surplus > 0) {
      byCardId[cardId] = surplus;
      totalSurplus += surplus;
    }
  }

  return { totalSurplus, byCardId };
}
