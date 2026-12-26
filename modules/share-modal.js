const UNSAFE_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const CARD_ID_RE = /^\d{3}(?:\.\d+)?$/;
const DEFAULT_MAX_BYTES = 512 * 1024;
const V4_VERSION_BYTE = 0x04;
const V4_FLAG_OWNED = 1 << 0;
const V4_FLAG_MISSING = 1 << 1;
const V4_FLAG_SURPLUS = 1 << 2;
const V4_FLAG_STD = 1 << 3;
const V4_FLAG_BO3 = 1 << 4;

function buildCardIndexTables(cardsById, rdNum = (id) => parseFloat(id) || 0) {
  if (!cardsById || cardsById.size === 0) return null;
  const ids = [...cardsById.keys()]
    .filter((id) => typeof id === 'string' && !UNSAFE_KEYS.has(id) && CARD_ID_RE.test(id))
    .sort((a, b) => rdNum(a) - rdNum(b));
  if (ids.length === 0 || ids.length > 128) return null;
  const idToIdx = new Map();
  for (let i = 0; i < ids.length; i += 1) idToIdx.set(ids[i], i);
  return { ids, idToIdx };
}

function bytesToBase64Url(bytes) {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 1) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(b64) {
  const norm = String(b64).replace(/-/g, '+').replace(/_/g, '/');
  const padded = norm + '='.repeat((4 - (norm.length % 4)) % 4);
  const bin = atob(padded);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

class BinaryWriter {
  constructor() {
    this.buf = [];
  }
  writeByte(b) {
    this.buf.push(b & 0xff);
  }
  writeVarint(n) {
    let val = Math.max(0, Math.trunc(Number(n) || 0));
    while (val >= 0x80) {
      this.buf.push((val & 0x7f) | 0x80);
      val = Math.floor(val / 128);
    }
    this.buf.push(val);
  }
  writeString(str) {
    const encoded = new TextEncoder().encode(sanitizeShareName(str, ''));
    const len = Math.min(255, encoded.length);
    this.writeVarint(len);
    for (let i = 0; i < len; i += 1) this.buf.push(encoded[i]);
  }
  writeCardMap(cardMap, idToIdx, maxQty = 999) {
    const entries = [];
    if (isPlainObject(cardMap)) {
      for (const [id, rawQty] of Object.entries(cardMap)) {
        const idx = idToIdx.get(id);
        if (idx === undefined) continue;
        const num = Number(rawQty);
        if (!Number.isFinite(num)) continue;
        const qty = Math.min(maxQty, Math.max(0, Math.trunc(num)));
        if (qty > 0) entries.push([idx, qty]);
      }
    }
    entries.sort((a, b) => a[0] - b[0]);
    this.writeVarint(entries.length);
    for (const [idx, qty] of entries) {
      if (qty === 1) {
        this.writeByte(idx & 0x7f);
      } else {
        this.writeByte(0x80 | (idx & 0x7f));
        this.writeVarint(qty);
      }
    }
  }
  toUint8Array() {
    return new Uint8Array(this.buf);
  }
}

class BinaryReader {
  constructor(bytes) {
    this.bytes = bytes;
    this.pos = 0;
  }
  readByte() {
    if (this.pos >= this.bytes.length) throw new Error('Unexpected EOF');
    return this.bytes[this.pos++];
  }
  readVarint() {
    let result = 0;
    let shift = 0;
    for (let i = 0; i < 5; i += 1) {
      const b = this.readByte();
      result += (b & 0x7f) * (2 ** shift);
      if ((b & 0x80) === 0) return result;
      shift += 7;
    }
    throw new Error('Varint overflow');
  }
  readString() {
    const len = this.readVarint();
    if (len > 255 || this.pos + len > this.bytes.length) throw new Error('Invalid string length');
    const slice = this.bytes.subarray(this.pos, this.pos + len);
    this.pos += len;
    return new TextDecoder().decode(slice);
  }
  readCardMap(ids, maxQty = 999) {
    const count = this.readVarint();
    if (count > 200) throw new Error('Too many cards');
    const out = {};
    for (let i = 0; i < count; i += 1) {
      const head = this.readByte();
      const idx = head & 0x7f;
      const qty = (head & 0x80) === 0 ? 1 : this.readVarint();
      if (idx >= ids.length) continue;
      const clamped = Math.min(maxQty, Math.max(0, Math.trunc(qty)));
      if (clamped > 0) out[ids[idx]] = clamped;
    }
    return out;
  }
}

function encodeV4Bytes({
  norm,
  collectionName,
  ownedMap,
  missingMap,
  surplusMap,
  library,
  bo3Library,
  cardsById,
  rdNum,
}) {
  const tables = buildCardIndexTables(cardsById, rdNum);
  if (!tables) return null;

  let flags = 0;
  if (norm.owned) flags |= V4_FLAG_OWNED;
  if (norm.missing) flags |= V4_FLAG_MISSING;
  if (norm.surplus) flags |= V4_FLAG_SURPLUS;
  if (norm.standardIds.length > 0) flags |= V4_FLAG_STD;
  if (norm.bo3Ids.length > 0) flags |= V4_FLAG_BO3;
  if (flags === 0) return null;

  const w = new BinaryWriter();
  w.writeByte(V4_VERSION_BYTE);
  w.writeByte(flags);

  if (flags & (V4_FLAG_OWNED | V4_FLAG_MISSING | V4_FLAG_SURPLUS)) {
    w.writeString(sanitizeShareName(collectionName, 'Collection'));
    if (flags & V4_FLAG_OWNED) w.writeCardMap(ownedMap, tables.idToIdx, 999);
    if (flags & V4_FLAG_MISSING) w.writeCardMap(missingMap, tables.idToIdx, 999);
    if (flags & V4_FLAG_SURPLUS) w.writeCardMap(surplusMap, tables.idToIdx, 999);
  }

  if (flags & V4_FLAG_STD) {
    const stdSet = new Set(norm.standardIds);
    const chosen = library.filter((d) => stdSet.has(d.id));
    w.writeVarint(chosen.length);
    chosen.forEach((d, idx) => {
      w.writeString(sanitizeShareName(d.name, `Deck ${idx + 1}`));
      w.writeCardMap(d.cards, tables.idToIdx, 99);
    });
  }

  if (flags & V4_FLAG_BO3) {
    const bo3Set = new Set(norm.bo3Ids);
    const chosen = bo3Library.filter((b) => bo3Set.has(b.id));
    w.writeVarint(chosen.length);
    chosen.forEach((b, idx) => {
      w.writeString(sanitizeShareName(b.name, `BO3 Series ${idx + 1}`));
      const rawNames = Array.isArray(b.deckNames) ? b.deckNames : [];
      const rawDecks = Array.isArray(b.decks) ? b.decks : [{}, {}, {}];
      for (let i = 0; i < 3; i += 1) {
        w.writeString(sanitizeShareName(rawNames[i], `Deck ${i + 1}`));
        w.writeCardMap(rawDecks[i] || {}, tables.idToIdx, 99);
      }
    });
  }

  return w.toUint8Array();
}

function decodeV4Bytes(bytes, cardsById, rdNum = (id) => parseFloat(id) || 0) {
  const tables = buildCardIndexTables(cardsById, rdNum);
  if (!tables || !(bytes instanceof Uint8Array) || bytes.length < 2) return null;

  const r = new BinaryReader(bytes);
  const version = r.readByte();
  if (version !== V4_VERSION_BYTE) return null;
  const flags = r.readByte();

  let collectionName = 'Collection';
  let hasOwned = false;
  let hasMissing = false;
  let hasSurplus = false;
  let ownedCards = {};
  let missingCards = {};
  let surplusCards = {};

  if (flags & (V4_FLAG_OWNED | V4_FLAG_MISSING | V4_FLAG_SURPLUS)) {
    collectionName = sanitizeShareName(r.readString(), 'Collection');
    if (flags & V4_FLAG_OWNED) {
      hasOwned = true;
      ownedCards = r.readCardMap(tables.ids, 999);
    }
    if (flags & V4_FLAG_MISSING) {
      hasMissing = true;
      missingCards = r.readCardMap(tables.ids, 999);
    }
    if (flags & V4_FLAG_SURPLUS) {
      hasSurplus = true;
      surplusCards = r.readCardMap(tables.ids, 999);
    }
  }

  const standardDecks = [];
  if (flags & V4_FLAG_STD) {
    const count = r.readVarint();
    if (count > 200) return null;
    for (let i = 0; i < count; i += 1) {
      standardDecks.push({
        id: `shared_std_${i + 1}`,
        name: sanitizeShareName(r.readString(), `Shared Deck ${i + 1}`),
        cards: r.readCardMap(tables.ids, 99),
      });
    }
  }

  const bo3Series = [];
  if (flags & V4_FLAG_BO3) {
    const count = r.readVarint();
    if (count > 100) return null;
    for (let i = 0; i < count; i += 1) {
      const seriesName = sanitizeShareName(r.readString(), `Shared BO3 ${i + 1}`);
      const deckNames = [];
      const decks = [];
      for (let s = 0; s < 3; s += 1) {
        deckNames.push(sanitizeShareName(r.readString(), `Deck ${s + 1}`));
        decks.push(r.readCardMap(tables.ids, 99));
      }
      bo3Series.push({
        id: `shared_bo3_${i + 1}`,
        name: seriesName,
        deckNames,
        decks,
        sourceIds: [null, null, null],
      });
    }
  }

  return finalizeSharedBundle({
    collectionName,
    hasOwned,
    hasMissing,
    hasSurplus,
    ownedCards,
    missingCards,
    surplusCards,
    standardDecks,
    bo3Series,
  });
}

async function compressDeflateRaw(bytes) {
  if (typeof CompressionStream !== 'function') return null;
  try {
    const cs = new CompressionStream('deflate-raw');
    const writer = cs.writable.getWriter();
    writer.write(bytes);
    writer.close();
    const out = await new Response(cs.readable).arrayBuffer();
    return new Uint8Array(out);
  } catch {
    return null;
  }
}

async function decompressDeflateRaw(bytes, maxBytes = DEFAULT_MAX_BYTES) {
  if (typeof DecompressionStream !== 'function') return null;
  try {
    const ds = new DecompressionStream('deflate-raw');
    const writer = ds.writable.getWriter();
    writer.write(bytes);
    writer.close();
    const reader = ds.readable.getReader();
    const chunks = [];
    let total = 0;
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
    const merged = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) {
      merged.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return merged;
  } catch {
    return null;
  }
}

function isPlainObject(obj) {
  return Boolean(obj) && typeof obj === 'object' && !Array.isArray(obj);
}

export function sanitizeShareName(raw, fallback = 'Shared') {
  if (typeof raw !== 'string') return fallback;
  const cleaned = raw.replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, 40);
  return cleaned || fallback;
}

function isValidShareCardKey(key, cardsById) {
  if (typeof key !== 'string' || UNSAFE_KEYS.has(key)) return false;
  if (!CARD_ID_RE.test(key)) return false;
  if (cardsById && cardsById.size > 0) return cardsById.has(key);
  return true;
}

export function sanitizeShareCardMap(rawMap, cardsById, maxQty = 999) {
  const clean = {};
  if (!isPlainObject(rawMap)) return clean;
  for (const [k, v] of Object.entries(rawMap)) {
    if (!isValidShareCardKey(k, cardsById)) continue;
    const num = Number(v);
    if (!Number.isFinite(num)) continue;
    const qty = Math.min(maxQty, Math.max(0, Math.trunc(num)));
    if (qty > 0) clean[k] = qty;
  }
  return clean;
}

export function toBase64UrlUtf8(str) {
  const bytes = new TextEncoder().encode(String(str));
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function fromBase64UrlUtf8(b64) {
  const norm = String(b64).replace(/-/g, '+').replace(/_/g, '/');
  const padded = norm + '='.repeat((4 - (norm.length % 4)) % 4);
  const bin = atob(padded);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

export function serializeCompactPairs(cardMap, cardsById, maxQty = 999, rdNum = (id) => parseFloat(id) || 0) {
  if (!isPlainObject(cardMap)) return '';
  return Object.entries(cardMap)
    .filter(([id, q]) => isValidShareCardKey(id, cardsById) && Number(q) > 0)
    .sort(([a], [b]) => rdNum(a) - rdNum(b))
    .map(([id, q]) => `${id}:${Math.min(maxQty, Math.max(1, Math.trunc(Number(q))))}`)
    .join(',');
}

export function parseCompactPairs(rawStr, cardsById, maxQty = 999) {
  const out = {};
  if (typeof rawStr !== 'string' || !rawStr.trim()) return out;
  for (const part of rawStr.split(',')) {
    const [idRaw, qtyRaw] = part.split(':');
    const id = (idRaw || '').trim();
    if (!isValidShareCardKey(id, cardsById)) continue;
    const qty = Math.min(maxQty, Math.max(0, Math.trunc(Number(qtyRaw) || 0)));
    if (qty > 0) out[id] = qty;
  }
  return out;
}

export function createCurrentViewShareSelection({
  format = 'standard',
  activeLibraryId = '',
  activeBo3LibraryId = '',
  activeCollectionView = 'main',
  collections = [],
  library = [],
  bo3Library = [],
} = {}) {
  const validColIds = new Set(collections.map((c) => c.id));
  const resolvedColId = validColIds.has(activeCollectionView) ? activeCollectionView : 'main';

  const sel = {
    collectionId: validColIds.has(resolvedColId) ? resolvedColId : (collections[0]?.id || 'main'),
    owned: false,
    missing: false,
    surplus: false,
    standardIds: [],
    bo3Ids: [],
  };

  if (format === 'collection') {
    if (activeCollectionView === '__missing__') sel.missing = true;
    else if (activeCollectionView === '__surplus__') sel.surplus = true;
    else sel.owned = true;
  } else if (format === 'bo3') {
    const targetBo3 = bo3Library.find((b) => b.id === activeBo3LibraryId) || bo3Library[0];
    if (targetBo3) sel.bo3Ids = [targetBo3.id];
  } else {
    const targetStd = library.find((d) => d.id === activeLibraryId) || library[0];
    if (targetStd) sel.standardIds = [targetStd.id];
  }

  return sel;
}

export function normalizeShareSelection(rawSel, { collections = [], library = [], bo3Library = [] } = {}) {
  const validColIds = new Set(collections.map((c) => c.id));
  const validStdIds = new Set(library.map((d) => d.id));
  const validBo3Ids = new Set(bo3Library.map((b) => b.id));

  const fallbackColId = validColIds.has('main') ? 'main' : (collections[0]?.id || 'main');
  const rawColId = isPlainObject(rawSel) && typeof rawSel.collectionId === 'string' ? rawSel.collectionId : fallbackColId;

  const stdSet = new Set();
  if (isPlainObject(rawSel) && Array.isArray(rawSel.standardIds)) {
    for (const id of rawSel.standardIds) {
      if (typeof id === 'string' && validStdIds.has(id)) stdSet.add(id);
    }
  }

  const bo3Set = new Set();
  if (isPlainObject(rawSel) && Array.isArray(rawSel.bo3Ids)) {
    for (const id of rawSel.bo3Ids) {
      if (typeof id === 'string' && validBo3Ids.has(id)) bo3Set.add(id);
    }
  }

  return {
    collectionId: validColIds.has(rawColId) ? rawColId : fallbackColId,
    owned: Boolean(isPlainObject(rawSel) && rawSel.owned),
    missing: Boolean(isPlainObject(rawSel) && rawSel.missing),
    surplus: Boolean(isPlainObject(rawSel) && rawSel.surplus),
    standardIds: library.filter((d) => stdSet.has(d.id)).map((d) => d.id),
    bo3Ids: bo3Library.filter((b) => bo3Set.has(b.id)).map((b) => b.id),
  };
}

export function selectAllShareItems(currentCollectionId, { collections = [], library = [], bo3Library = [] } = {}) {
  return normalizeShareSelection(
    {
      collectionId: currentCollectionId,
      owned: true,
      missing: true,
      surplus: true,
      standardIds: library.map((d) => d.id),
      bo3Ids: bo3Library.map((b) => b.id),
    },
    { collections, library, bo3Library }
  );
}

export function clearAllShareItems(currentCollectionId, { collections = [], library = [], bo3Library = [] } = {}) {
  return normalizeShareSelection(
    {
      collectionId: currentCollectionId,
      owned: false,
      missing: false,
      surplus: false,
      standardIds: [],
      bo3Ids: [],
    },
    { collections, library, bo3Library }
  );
}

export function countSelectedShareItems(selection) {
  if (!isPlainObject(selection)) return 0;
  const colCount =
    (selection.owned ? 1 : 0) +
    (selection.missing ? 1 : 0) +
    (selection.surplus ? 1 : 0);
  const stdCount = Array.isArray(selection.standardIds) ? selection.standardIds.length : 0;
  const bo3Count = Array.isArray(selection.bo3Ids) ? selection.bo3Ids.length : 0;
  return colCount + stdCount + bo3Count;
}

export function encodeShareBundle({
  selection,
  collectionName = 'My Collection',
  ownedMap = {},
  missingMap = {},
  surplusMap = {},
  library = [],
  bo3Library = [],
  cardsById = null,
  rdNum = (id) => parseFloat(id) || 0,
} = {}) {
  const norm = normalizeShareSelection(selection, {
    collections: [{ id: selection?.collectionId || 'main' }],
    library,
    bo3Library,
  });

  if (countSelectedShareItems(norm) === 0) return '';

  const payload = { v: 3 };

  if (norm.owned || norm.missing || norm.surplus) {
    payload.cn = sanitizeShareName(collectionName, 'Collection');
    if (norm.owned) payload.co = serializeCompactPairs(ownedMap, cardsById, 999, rdNum);
    if (norm.missing) payload.cm = serializeCompactPairs(missingMap, cardsById, 999, rdNum);
    if (norm.surplus) payload.cs = serializeCompactPairs(surplusMap, cardsById, 999, rdNum);
  }

  if (norm.standardIds.length > 0) {
    const stdSet = new Set(norm.standardIds);
    payload.s = library
      .filter((d) => stdSet.has(d.id))
      .map((d, idx) => ({
        n: sanitizeShareName(d.name, `Deck ${idx + 1}`),
        c: serializeCompactPairs(d.cards, cardsById, 99, rdNum),
      }));
  }

  if (norm.bo3Ids.length > 0) {
    const bo3Set = new Set(norm.bo3Ids);
    payload.b = bo3Library
      .filter((b) => bo3Set.has(b.id))
      .map((b, idx) => {
        const rawNames = Array.isArray(b.deckNames) ? b.deckNames : [];
        const rawDecks = Array.isArray(b.decks) ? b.decks : [{}, {}, {}];
        return {
          n: sanitizeShareName(b.name, `BO3 Series ${idx + 1}`),
          dn: [0, 1, 2].map((i) => sanitizeShareName(rawNames[i], `Deck ${i + 1}`)),
          d: [0, 1, 2].map((i) => serializeCompactPairs(rawDecks[i] || {}, cardsById, 99, rdNum)),
        };
      });
  }

  return `v3.${toBase64UrlUtf8(JSON.stringify(payload))}`;
}

export async function encodeShareBundleAsync(options = {}) {
  const {
    selection,
    collectionName = 'My Collection',
    ownedMap = {},
    missingMap = {},
    surplusMap = {},
    library = [],
    bo3Library = [],
    cardsById = null,
    rdNum = (id) => parseFloat(id) || 0,
  } = options;

  const norm = normalizeShareSelection(selection, {
    collections: [{ id: selection?.collectionId || 'main' }],
    library,
    bo3Library,
  });
  if (countSelectedShareItems(norm) === 0) return '';

  const rawBytes = encodeV4Bytes({
    norm,
    collectionName,
    ownedMap,
    missingMap,
    surplusMap,
    library,
    bo3Library,
    cardsById,
    rdNum,
  });

  if (rawBytes) {
    const v4Str = `v4.${bytesToBase64Url(rawBytes)}`;
    const compressed = await compressDeflateRaw(rawBytes);
    if (compressed && compressed.length < rawBytes.length) {
      const z4Str = `z4.${bytesToBase64Url(compressed)}`;
      if (z4Str.length < v4Str.length) return z4Str;
    }
    return v4Str;
  }

  return encodeShareBundle(options);
}

export async function parseShareUrlHashAsync(
  hashStr,
  { cardsById = null, maxBytes = DEFAULT_MAX_BYTES, rdNum = (id) => parseFloat(id) || 0 } = {}
) {
  if (typeof hashStr !== 'string') return null;
  const isSharePrefix = hashStr.startsWith('#share=');
  const isLegacyDeckPrefix = hashStr.startsWith('#deck=');
  if (!isSharePrefix && !isLegacyDeckPrefix) return null;

  const encoded = (isSharePrefix ? hashStr.slice(7) : hashStr.slice(6)).trim();
  if (!encoded || encoded.length > maxBytes) return null;

  try {
    if (encoded.startsWith('z4.')) {
      const compressed = base64UrlToBytes(encoded.slice(3));
      const decompressed = await decompressDeflateRaw(compressed, maxBytes);
      if (!decompressed) return null;
      return decodeV4Bytes(decompressed, cardsById, rdNum);
    }
    if (encoded.startsWith('v4.')) {
      const bytes = base64UrlToBytes(encoded.slice(3));
      return decodeV4Bytes(bytes, cardsById, rdNum);
    }
  } catch {
    return null;
  }

  return parseShareUrlHash(hashStr, { cardsById, maxBytes });
}

function finalizeSharedBundle({
  collectionName = 'Collection',
  hasOwned = false,
  hasMissing = false,
  hasSurplus = false,
  ownedCards = {},
  missingCards = {},
  surplusCards = {},
  standardDecks = [],
  bo3Series = [],
}) {
  const hasCollection = Boolean(hasOwned || hasMissing || hasSurplus);
  const hasStandard = standardDecks.length > 0;
  const hasBo3 = bo3Series.length > 0;
  const hasDecks = hasStandard || hasBo3;
  if (!hasCollection && !hasDecks) return null;

  return {
    version: 3,
    collectionName: sanitizeShareName(collectionName, 'Collection'),
    hasCollection,
    hasOwned: Boolean(hasOwned),
    hasMissing: Boolean(hasMissing),
    hasSurplus: Boolean(hasSurplus),
    ownedCards,
    missingCards,
    surplusCards,
    standardDecks,
    bo3Series,
    hasStandard,
    hasBo3,
    hasDecks,
  };
}

export function parseShareUrlHash(hashStr, { cardsById = null, maxBytes = DEFAULT_MAX_BYTES } = {}) {
  if (typeof hashStr !== 'string') return null;

  const isSharePrefix = hashStr.startsWith('#share=');
  const isLegacyDeckPrefix = hashStr.startsWith('#deck=');
  if (!isSharePrefix && !isLegacyDeckPrefix) return null;

  const encoded = (isSharePrefix ? hashStr.slice(7) : hashStr.slice(6)).trim();
  if (!encoded || encoded.length > maxBytes) return null;

  try {
    // v4 binary compact format (#share=v4.<b64>)
    if (encoded.startsWith('v4.')) {
      const bytes = base64UrlToBytes(encoded.slice(3));
      return decodeV4Bytes(bytes, cardsById);
    }

    // New v3 multi-item share bundle (#share=v3.<b64> or #deck=v3.<b64>)
    if (encoded.startsWith('v3.')) {
      const jsonStr = fromBase64UrlUtf8(encoded.slice(3));
      if (jsonStr.length > maxBytes) return null;
      const parsed = JSON.parse(jsonStr);
      if (!isPlainObject(parsed) || parsed.v !== 3) return null;

      const hasOwned = typeof parsed.co === 'string';
      const hasMissing = typeof parsed.cm === 'string';
      const hasSurplus = typeof parsed.cs === 'string';

      const ownedCards = hasOwned ? parseCompactPairs(parsed.co, cardsById, 999) : {};
      const missingCards = hasMissing ? parseCompactPairs(parsed.cm, cardsById, 999) : {};
      const surplusCards = hasSurplus ? parseCompactPairs(parsed.cs, cardsById, 999) : {};

      const standardDecks = [];
      if (Array.isArray(parsed.s)) {
        for (let i = 0; i < Math.min(parsed.s.length, 200); i += 1) {
          const item = parsed.s[i];
          if (!isPlainObject(item) || typeof item.c !== 'string') continue;
          standardDecks.push({
            id: `shared_std_${i + 1}`,
            name: sanitizeShareName(item.n, `Shared Deck ${i + 1}`),
            cards: parseCompactPairs(item.c, cardsById, 99),
          });
        }
      }

      const bo3Series = [];
      if (Array.isArray(parsed.b)) {
        for (let i = 0; i < Math.min(parsed.b.length, 100); i += 1) {
          const item = parsed.b[i];
          if (!isPlainObject(item) || !Array.isArray(item.d) || item.d.length !== 3) continue;
          const rawNames = Array.isArray(item.dn) ? item.dn : [];
          bo3Series.push({
            id: `shared_bo3_${i + 1}`,
            name: sanitizeShareName(item.n, `Shared BO3 ${i + 1}`),
            deckNames: [0, 1, 2].map((idx) => sanitizeShareName(rawNames[idx], `Deck ${idx + 1}`)),
            decks: [0, 1, 2].map((idx) =>
              typeof item.d[idx] === 'string' ? parseCompactPairs(item.d[idx], cardsById, 99) : {}
            ),
            sourceIds: [null, null, null],
          });
        }
      }

      return finalizeSharedBundle({
        collectionName: parsed.cn,
        hasOwned,
        hasMissing,
        hasSurplus,
        ownedCards,
        missingCards,
        surplusCards,
        standardDecks,
        bo3Series,
      });
    }

    // Backward compatibility: v2 (#deck=v2.<b64>)
    if (encoded.startsWith('v2.')) {
      const jsonStr = fromBase64UrlUtf8(encoded.slice(3));
      if (jsonStr.length > maxBytes) return null;
      const parsed = JSON.parse(jsonStr);
      if (!isPlainObject(parsed)) return null;

      if (parsed.f === 'bo3' && Array.isArray(parsed.d) && parsed.d.length === 3) {
        const rawNames = Array.isArray(parsed.dn) ? parsed.dn : [];
        return finalizeSharedBundle({
          bo3Series: [
            {
              id: 'shared_bo3_1',
              name: sanitizeShareName(parsed.sn, 'Shared BO3'),
              deckNames: [0, 1, 2].map((i) => sanitizeShareName(rawNames[i], `Deck ${i + 1}`)),
              decks: [0, 1, 2].map((i) =>
                typeof parsed.d[i] === 'string' ? parseCompactPairs(parsed.d[i], cardsById, 99) : {}
              ),
              sourceIds: [null, null, null],
            },
          ],
        });
      }

      if (parsed.f === 'std' && typeof parsed.c === 'string') {
        return finalizeSharedBundle({
          standardDecks: [
            {
              id: 'shared_std_1',
              name: sanitizeShareName(parsed.n, 'Shared Deck'),
              cards: parseCompactPairs(parsed.c, cardsById, 99),
            },
          ],
        });
      }
      return null;
    }

    // Legacy v0.1 / v0.2 (#deck=<b64>)
    const jsonStr = fromBase64UrlUtf8(encoded);
    if (jsonStr.length > maxBytes) return null;
    const decoded = JSON.parse(jsonStr);
    if (!isPlainObject(decoded) || !isPlainObject(decoded.decks)) return null;

    if (decoded.format === 'bo3' && Array.isArray(decoded.decks.bo3) && decoded.decks.bo3.length === 3) {
      const rawNames = Array.isArray(decoded.deckNames?.bo3) ? decoded.deckNames.bo3 : [];
      return finalizeSharedBundle({
        bo3Series: [
          {
            id: 'shared_bo3_1',
            name: 'Shared BO3',
            deckNames: [0, 1, 2].map((i) => sanitizeShareName(rawNames[i], `Deck ${i + 1}`)),
            decks: [0, 1, 2].map((i) => sanitizeShareCardMap(decoded.decks.bo3[i], cardsById, 99)),
            sourceIds: [null, null, null],
          },
        ],
      });
    }

    if (isPlainObject(decoded.decks.standard)) {
      return finalizeSharedBundle({
        standardDecks: [
          {
            id: 'shared_std_1',
            name: sanitizeShareName(decoded.deckNames?.standard, 'Shared Deck'),
            cards: sanitizeShareCardMap(decoded.decks.standard, cardsById, 99),
          },
        ],
      });
    }
  } catch {
    return null;
  }

  return null;
}

export function buildSharedInstanceCollections(bundle, t) {
  if (!bundle || !bundle.hasCollection) {
    return [{ id: 'main', name: 'Shared', cards: {}, diyCollection: {} }];
  }
  const cols = [];
  if (bundle.hasOwned) {
    cols.push({
      id: 'shared_owned',
      sliceKind: 'owned',
      name: t('shareSliceOwned', bundle.collectionName),
      cards: { ...bundle.ownedCards },
      diyCollection: {},
    });
  }
  if (bundle.hasMissing) {
    cols.push({
      id: 'shared_missing',
      sliceKind: 'missing',
      name: t('shareSliceMissing', bundle.collectionName),
      cards: { ...bundle.missingCards },
      diyCollection: {},
    });
  }
  if (bundle.hasSurplus) {
    cols.push({
      id: 'shared_surplus',
      sliceKind: 'surplus',
      name: t('shareSliceSurplus', bundle.collectionName),
      cards: { ...bundle.surplusCards },
      diyCollection: {},
    });
  }
  return cols.length > 0 ? cols : [{ id: 'main', name: 'Shared', cards: {}, diyCollection: {} }];
}

function summarizeCardMap(cardMap) {
  let unique = 0;
  let copies = 0;
  if (isPlainObject(cardMap)) {
    for (const qty of Object.values(cardMap)) {
      const n = Math.trunc(Number(qty) || 0);
      if (n > 0) {
        unique += 1;
        copies += n;
      }
    }
  }
  return { unique, copies };
}

export function buildShareDiscordText({
  selection,
  collectionName = 'My Collection',
  ownedMap = {},
  missingMap = {},
  surplusMap = {},
  library = [],
  bo3Library = [],
  cardsById = new Map(),
  rdNum = (id) => parseFloat(id) || 0,
  isSummon = () => false,
  isLegend = () => false,
  getDeckCounts = () => ({ mainCount: 0, summonCount: 0, totalPower: 0 }),
  t = (k) => k,
} = {}) {
  const norm = normalizeShareSelection(selection, {
    collections: [{ id: selection?.collectionId || 'main' }],
    library,
    bo3Library,
  });

  const blocks = [];
  const emptyText = `_${t('shareDiscordEmpty')}_`;

  const formatColSection = (heading, map, prefix = '') => {
    const entries = Object.entries(map || {})
      .map(([id, qty]) => ({ card: cardsById.get(String(id)), qty: Math.trunc(Number(qty) || 0) }))
      .filter((e) => e.card && e.qty > 0)
      .sort((a, b) => rdNum(a.card.id) - rdNum(b.card.id));
    const totalCopies = entries.reduce((sum, e) => sum + e.qty, 0);
    const lines = entries.map((e) => `- ${prefix}${e.qty}× [${e.card.rd_code || e.card.id}] ${e.card.name}`);
    return `**STCG: Ragnarok — ${heading}** (${entries.length} · ${prefix}${totalCopies}×)\n${lines.join('\n') || emptyText}`;
  };

  const formatDeckSection = (title, deckMap) => {
    const { mainCount, summonCount, totalPower } = getDeckCounts(deckMap || {});
    const entries = Object.entries(deckMap || {})
      .map(([id, qty]) => ({ card: cardsById.get(String(id)), qty: Math.trunc(Number(qty) || 0) }))
      .filter((e) => e.card && e.qty > 0)
      .sort((a, b) => rdNum(a.card.id) - rdNum(b.card.id));
    const mains = entries
      .filter((e) => !isSummon(e.card))
      .map(
        (e) =>
          `- ${e.qty}x [${e.card.rd_code || e.card.id}] ${e.card.name} (Pwr ${e.card.power}, ${
            isLegend(e.card) ? t('legendLabel') : t('commonLabel')
          })`
      );
    const summons = entries
      .filter((e) => isSummon(e.card))
      .map((e) => `- ${e.qty}x [${e.card.rd_code || e.card.id}] ${e.card.name} (Pwr ${e.card.power})`);
    return `**${title}** (Main ${mainCount}/16 | Summon ${summonCount} | Power ${totalPower})\n${
      mains.join('\n') || emptyText
    }${summons.length ? `\n*Summon:*\n${summons.join('\n')}` : ''}`;
  };

  const cleanColName = sanitizeShareName(collectionName, 'Collection');
  if (norm.owned) {
    blocks.push(formatColSection(t('shareDiscordOwnedTitle', cleanColName), ownedMap));
  }
  if (norm.missing) {
    blocks.push(formatColSection(t('shareDiscordMissingTitle', cleanColName), missingMap));
  }
  if (norm.surplus) {
    blocks.push(formatColSection(t('shareDiscordSurplusTitle', cleanColName), surplusMap, '+'));
  }

  if (norm.standardIds.length > 0) {
    const stdSet = new Set(norm.standardIds);
    for (const deck of library) {
      if (!stdSet.has(deck.id)) continue;
      blocks.push(
        `**STCG: Ragnarok — Standard**\n${formatDeckSection(sanitizeShareName(deck.name, 'Deck'), deck.cards)}`
      );
    }
  }

  if (norm.bo3Ids.length > 0) {
    const bo3Set = new Set(norm.bo3Ids);
    for (const series of bo3Library) {
      if (!bo3Set.has(series.id)) continue;
      const rawNames = Array.isArray(series.deckNames) ? series.deckNames : [];
      const rawDecks = Array.isArray(series.decks) ? series.decks : [{}, {}, {}];
      const slotBlocks = [0, 1, 2]
        .map((idx) =>
          formatDeckSection(
            `${sanitizeShareName(rawNames[idx], `Deck ${idx + 1}`)}`,
            rawDecks[idx] || {}
          )
        )
        .join('\n\n');
      blocks.push(
        `**STCG: Ragnarok — BO3: ${sanitizeShareName(series.name, 'BO3 Series')}**\n\n${slotBlocks}`
      );
    }
  }

  return blocks.join('\n\n');
}

function makeIcon(doc, name, extraClass = '') {
  const span = doc.createElement('span');
  span.className = extraClass ? `material-symbols-outlined ${extraClass}` : 'material-symbols-outlined';
  span.setAttribute('aria-hidden', 'true');
  span.textContent = name;
  return span;
}

let lastAnnouncedMessage = '';

export function renderShareModal(
  containerEl,
  {
    selection,
    collections = [],
    getCollectionSlices = () => ({ collectionName: 'My Collection', ownedMap: {}, missingMap: {}, surplusMap: {} }),
    library = [],
    bo3Library = [],
    getDeckCounts = () => ({ mainCount: 0, summonCount: 0, totalPower: 0 }),
    t = (k) => k,
    onSelectionChange = () => {},
    onSelectCurrentView = () => {},
    onCopyLink = async () => ({ ok: false, text: '' }),
    onCopyDiscord = async () => ({ ok: false, text: '' }),
  } = {}
) {
  if (!containerEl) return;
  const doc = containerEl.ownerDocument || document;
  const norm = normalizeShareSelection(selection, { collections, library, bo3Library });
  const slices = getCollectionSlices(norm.collectionId);

  // Header
  const header = doc.createElement('div');
  header.className = 'io-header share-modal-header';

  const titleEl = doc.createElement('h1');
  titleEl.id = 'share-dialog-title';
  titleEl.className = 'share-modal-title';
  titleEl.append(makeIcon(doc, 'share', 'share-title-icon'), doc.createTextNode(t('shareModalTitle')));

  const closeBtn = doc.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'dialog-close';
  closeBtn.setAttribute('command', 'close');
  closeBtn.setAttribute('commandfor', 'share-dialog');
  closeBtn.setAttribute('aria-label', t('closeAria'));
  closeBtn.appendChild(makeIcon(doc, 'close'));
  closeBtn.addEventListener('click', () => {
    const dlg = containerEl.closest?.('dialog');
    if (dlg && dlg.open && !('commandForElement' in (globalThis.HTMLButtonElement?.prototype || {}))) {
      dlg.close();
    }
  });

  header.append(titleEl, closeBtn);

  const subtitle = doc.createElement('p');
  subtitle.className = 'modal-note share-modal-subtitle';
  subtitle.textContent = t('shareModalSubtitle');

  // Preset toolbar
  const presetBar = doc.createElement('div');
  presetBar.className = 'share-preset-bar';

  const btnPresetCurrent = doc.createElement('button');
  btnPresetCurrent.type = 'button';
  btnPresetCurrent.id = 'btn-share-preset-current';
  btnPresetCurrent.className = 'btn-secondary share-preset-btn';
  btnPresetCurrent.append(makeIcon(doc, 'center_focus_strong', 'btn-icon'), doc.createTextNode(t('sharePresetCurrent')));
  btnPresetCurrent.addEventListener('click', () => {
    onSelectCurrentView();
  });

  const btnPresetAll = doc.createElement('button');
  btnPresetAll.type = 'button';
  btnPresetAll.id = 'btn-share-preset-all';
  btnPresetAll.className = 'btn-secondary share-preset-btn';
  btnPresetAll.append(makeIcon(doc, 'done_all', 'btn-icon'), doc.createTextNode(t('sharePresetAll')));
  btnPresetAll.addEventListener('click', () => {
    onSelectionChange(selectAllShareItems(norm.collectionId, { collections, library, bo3Library }));
  });

  const btnPresetNone = doc.createElement('button');
  btnPresetNone.type = 'button';
  btnPresetNone.id = 'btn-share-preset-none';
  btnPresetNone.className = 'btn-ghost share-preset-btn';
  btnPresetNone.append(makeIcon(doc, 'deselect', 'btn-icon'), doc.createTextNode(t('sharePresetNone')));
  btnPresetNone.addEventListener('click', () => {
    onSelectionChange(clearAllShareItems(norm.collectionId, { collections, library, bo3Library }));
  });

  presetBar.append(btnPresetCurrent, btnPresetAll, btnPresetNone);

  // Sections scroll container
  const sectionsGrid = doc.createElement('div');
  sectionsGrid.className = 'share-sections';

  const makeCheckRow = ({ id, checked, indeterminate = false, labelText, metaText, subText = '', isMaster = false, onChange }) => {
    const label = doc.createElement('label');
    label.className = `share-check-row${isMaster ? ' is-master' : ''}${checked ? ' is-checked' : ''}`;

    const input = doc.createElement('input');
    input.type = 'checkbox';
    if (id) input.id = id;
    input.checked = Boolean(checked);
    input.indeterminate = Boolean(indeterminate);
    input.addEventListener('change', () => {
      onChange(Boolean(input.checked));
    });

    const textCol = doc.createElement('span');
    textCol.className = 'share-check-text';

    const titleSpan = doc.createElement('span');
    titleSpan.className = 'share-check-label';
    titleSpan.textContent = labelText;
    textCol.appendChild(titleSpan);

    if (subText) {
      const subSpan = doc.createElement('span');
      subSpan.className = 'share-check-sub';
      subSpan.textContent = subText;
      textCol.appendChild(subSpan);
    }

    label.append(input, textCol);

    if (metaText) {
      const metaSpan = doc.createElement('span');
      metaSpan.className = 'share-check-meta';
      metaSpan.textContent = metaText;
      label.appendChild(metaSpan);
    }

    return label;
  };

  // 1. Collection Section
  const colSection = doc.createElement('fieldset');
  colSection.className = 'share-section';

  const colLegend = doc.createElement('legend');
  colLegend.className = 'share-section-legend';
  colLegend.append(makeIcon(doc, 'inventory_2', 'share-sec-icon'), doc.createTextNode(t('shareSecCollection')));
  colSection.appendChild(colLegend);

  if (collections.length > 1) {
    const colPickerWrap = doc.createElement('div');
    colPickerWrap.className = 'share-col-picker-wrap';
    const colPickerLbl = doc.createElement('label');
    colPickerLbl.className = 'share-col-picker-label';
    colPickerLbl.setAttribute('for', 'share-collection-select');
    colPickerLbl.textContent = t('shareSourceCollectionLabel');

    const colSelect = doc.createElement('select');
    colSelect.id = 'share-collection-select';
    colSelect.className = 'share-col-select';
    for (const c of collections) {
      const opt = doc.createElement('option');
      opt.value = c.id;
      opt.textContent = c.name;
      if (c.id === norm.collectionId) opt.selected = true;
      colSelect.appendChild(opt);
    }
    colSelect.addEventListener('change', () => {
      onSelectionChange({ ...norm, collectionId: colSelect.value });
    });
    colPickerWrap.append(colPickerLbl, colSelect);
    colSection.appendChild(colPickerWrap);
  }

  const colCheckedCount = (norm.owned ? 1 : 0) + (norm.missing ? 1 : 0) + (norm.surplus ? 1 : 0);
  colSection.appendChild(
    makeCheckRow({
      id: 'share-col-all',
      checked: colCheckedCount === 3,
      indeterminate: colCheckedCount > 0 && colCheckedCount < 3,
      labelText: t('shareColAll'),
      metaText: `${colCheckedCount}/3`,
      isMaster: true,
      onChange: (next) => {
        onSelectionChange({ ...norm, owned: next, missing: next, surplus: next });
      },
    })
  );

  const ownedStats = summarizeCardMap(slices.ownedMap);
  const missingStats = summarizeCardMap(slices.missingMap);
  const surplusStats = summarizeCardMap(slices.surplusMap);

  const colList = doc.createElement('div');
  colList.className = 'share-check-list';
  colList.append(
    makeCheckRow({
      id: 'share-col-owned',
      checked: norm.owned,
      labelText: t('shareOptOwned'),
      metaText: t('shareCardCountMeta', ownedStats.unique, ownedStats.copies),
      onChange: (next) => onSelectionChange({ ...norm, owned: next }),
    }),
    makeCheckRow({
      id: 'share-col-missing',
      checked: norm.missing,
      labelText: t('shareOptMissing'),
      metaText: t('shareCardCountMeta', missingStats.unique, missingStats.copies),
      onChange: (next) => onSelectionChange({ ...norm, missing: next }),
    }),
    makeCheckRow({
      id: 'share-col-surplus',
      checked: norm.surplus,
      labelText: t('shareOptSurplus'),
      metaText: t('shareSurplusCountMeta', surplusStats.unique, surplusStats.copies),
      onChange: (next) => onSelectionChange({ ...norm, surplus: next }),
    })
  );
  colSection.appendChild(colList);

  // 2. Standard Decks Section
  const stdSection = doc.createElement('fieldset');
  stdSection.className = 'share-section';

  const stdLegend = doc.createElement('legend');
  stdLegend.className = 'share-section-legend';
  stdLegend.append(makeIcon(doc, 'style', 'share-sec-icon'), doc.createTextNode(t('shareSecStandard')));
  stdSection.appendChild(stdLegend);

  const stdSelectedSet = new Set(norm.standardIds);
  if (library.length > 0) {
    stdSection.appendChild(
      makeCheckRow({
        id: 'share-std-all',
        checked: stdSelectedSet.size === library.length,
        indeterminate: stdSelectedSet.size > 0 && stdSelectedSet.size < library.length,
        labelText: t('shareStdAll'),
        metaText: `${stdSelectedSet.size}/${library.length}`,
        isMaster: true,
        onChange: (next) => {
          onSelectionChange({
            ...norm,
            standardIds: next ? library.map((d) => d.id) : [],
          });
        },
      })
    );

    const stdList = doc.createElement('div');
    stdList.className = 'share-check-list';
    for (const deck of library) {
      const { mainCount, summonCount } = getDeckCounts(deck.cards || {});
      const meta = summonCount > 0 ? `${mainCount}/16 · +${summonCount} Sum` : `${mainCount}/16`;
      stdList.appendChild(
        makeCheckRow({
          id: `share-std-${deck.id}`,
          checked: stdSelectedSet.has(deck.id),
          labelText: deck.name,
          metaText: meta,
          onChange: (next) => {
            const nextSet = new Set(stdSelectedSet);
            if (next) nextSet.add(deck.id);
            else nextSet.delete(deck.id);
            onSelectionChange({
              ...norm,
              standardIds: library.filter((d) => nextSet.has(d.id)).map((d) => d.id),
            });
          },
        })
      );
    }
    stdSection.appendChild(stdList);
  }

  // 3. BO3 Series Section
  const bo3Section = doc.createElement('fieldset');
  bo3Section.className = 'share-section';

  const bo3Legend = doc.createElement('legend');
  bo3Legend.className = 'share-section-legend';
  bo3Legend.append(makeIcon(doc, 'view_column', 'share-sec-icon'), doc.createTextNode(t('shareSecBo3')));
  bo3Section.appendChild(bo3Legend);

  const bo3SelectedSet = new Set(norm.bo3Ids);
  if (bo3Library.length > 0) {
    bo3Section.appendChild(
      makeCheckRow({
        id: 'share-bo3-all',
        checked: bo3SelectedSet.size === bo3Library.length,
        indeterminate: bo3SelectedSet.size > 0 && bo3SelectedSet.size < bo3Library.length,
        labelText: t('shareBo3All'),
        metaText: `${bo3SelectedSet.size}/${bo3Library.length}`,
        isMaster: true,
        onChange: (next) => {
          onSelectionChange({
            ...norm,
            bo3Ids: next ? bo3Library.map((b) => b.id) : [],
          });
        },
      })
    );

    const bo3List = doc.createElement('div');
    bo3List.className = 'share-check-list';
    for (const series of bo3Library) {
      const decks = Array.isArray(series.decks) ? series.decks : [{}, {}, {}];
      const ready = decks.filter((d) => getDeckCounts(d).mainCount === 16).length;
      const slotNames = Array.isArray(series.deckNames) ? series.deckNames.join(' · ') : '';
      bo3List.appendChild(
        makeCheckRow({
          id: `share-bo3-${series.id}`,
          checked: bo3SelectedSet.has(series.id),
          labelText: series.name,
          subText: slotNames,
          metaText: `${ready}/3`,
          onChange: (next) => {
            const nextSet = new Set(bo3SelectedSet);
            if (next) nextSet.add(series.id);
            else nextSet.delete(series.id);
            onSelectionChange({
              ...norm,
              bo3Ids: bo3Library.filter((b) => nextSet.has(b.id)).map((b) => b.id),
            });
          },
        })
      );
    }
    bo3Section.appendChild(bo3List);
  }

  sectionsGrid.append(colSection, stdSection, bo3Section);

  // Footer: summary + 2 side-by-side share buttons + live status + fallback copy field
  const totalSelected = countSelectedShareItems(norm);

  const footer = doc.createElement('div');
  footer.className = 'share-modal-footer';

  const summaryRow = doc.createElement('div');
  summaryRow.className = 'share-summary-row';

  const summaryText = doc.createElement('span');
  summaryText.id = 'share-selection-summary';
  summaryText.className = `share-selection-summary${totalSelected === 0 ? ' is-empty' : ''}`;
  summaryText.textContent =
    totalSelected === 0 ? t('shareSummaryEmpty') : t('shareSummaryCount', totalSelected);

  const statusLive = doc.createElement('p');
  statusLive.id = 'share-feedback';
  statusLive.className = 'share-feedback';
  statusLive.setAttribute('role', 'status');
  statusLive.setAttribute('aria-live', 'polite');

  summaryRow.append(summaryText, statusLive);

  const fallbackBox = doc.createElement('textarea');
  fallbackBox.id = 'share-fallback-textarea';
  fallbackBox.className = 'share-fallback-textarea';
  fallbackBox.rows = 4;
  fallbackBox.readOnly = true;
  fallbackBox.hidden = true;
  fallbackBox.setAttribute('aria-label', t('shareFallbackAria'));

  const actionsRow = doc.createElement('div');
  actionsRow.className = 'share-actions-row';

  const btnCopyLink = doc.createElement('button');
  btnCopyLink.type = 'button';
  btnCopyLink.id = 'btn-share-copy-link';
  btnCopyLink.className = 'btn-primary share-action-btn';
  btnCopyLink.disabled = totalSelected === 0;
  const linkIcon = makeIcon(doc, 'link', 'btn-icon');
  const linkLabel = doc.createElement('span');
  linkLabel.textContent = t('shareBtnCopyLink');
  btnCopyLink.append(linkIcon, linkLabel);

  const btnCopyDiscord = doc.createElement('button');
  btnCopyDiscord.type = 'button';
  btnCopyDiscord.id = 'btn-share-copy-discord';
  btnCopyDiscord.className = 'btn-secondary share-action-btn share-discord-btn';
  btnCopyDiscord.disabled = totalSelected === 0;
  const discordIcon = makeIcon(doc, 'forum', 'btn-icon');
  const discordLabel = doc.createElement('span');
  discordLabel.textContent = t('shareBtnCopyDiscord');
  btnCopyDiscord.append(discordIcon, discordLabel);

  let feedbackTimer = null;

  const announceFeedback = (msg, isError, buttonEl, iconEl, defaultIconName, fallbackText = '') => {
    if (feedbackTimer) clearTimeout(feedbackTimer);
    let nextMsg = msg;
    if (nextMsg === lastAnnouncedMessage) nextMsg += '\u00A0';
    lastAnnouncedMessage = nextMsg;

    statusLive.classList.toggle('is-error', Boolean(isError));
    statusLive.textContent = nextMsg;

    if (!isError) {
      fallbackBox.hidden = true;
      fallbackBox.value = '';
      iconEl.textContent = 'check';
      buttonEl.setAttribute('data-copied', '');
      feedbackTimer = setTimeout(() => {
        iconEl.textContent = defaultIconName;
        buttonEl.removeAttribute('data-copied');
        statusLive.textContent = '';
      }, 2200);
    } else if (fallbackText) {
      fallbackBox.value = fallbackText;
      fallbackBox.hidden = false;
      fallbackBox.focus?.();
      fallbackBox.select?.();
    }
  };

  btnCopyLink.addEventListener('click', async () => {
    if (totalSelected === 0) return;
    const res = await onCopyLink(norm);
    if (res && res.ok) {
      announceFeedback(t('shareFbLinkCopied'), false, btnCopyLink, linkIcon, 'link');
    } else {
      announceFeedback(t('shareFbCopyFallback'), true, btnCopyLink, linkIcon, 'link', res?.text || '');
    }
  });

  btnCopyDiscord.addEventListener('click', async () => {
    if (totalSelected === 0) return;
    const res = await onCopyDiscord(norm);
    if (res && res.ok) {
      announceFeedback(t('shareFbDiscordCopied'), false, btnCopyDiscord, discordIcon, 'forum');
    } else {
      announceFeedback(t('shareFbCopyFallback'), true, btnCopyDiscord, discordIcon, 'forum', res?.text || '');
    }
  });

  actionsRow.append(btnCopyLink, btnCopyDiscord);

  const hintNote = doc.createElement('p');
  hintNote.className = 'modal-note share-instance-hint';
  hintNote.textContent = t('shareLinkInstanceHint');

  footer.append(summaryRow, actionsRow, fallbackBox, hintNote);

  containerEl.replaceChildren(header, subtitle, presetBar, sectionsGrid, footer);
}
