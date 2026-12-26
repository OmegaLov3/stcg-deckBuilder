const UNSAFE_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const CARD_ID_RE = /^\d{3}(?:\.\d+)?$/;
const STARTER_ID_RE = /^starter_[a-z0-9_]+$/;
const MAX_DIY_SLOT = 120;
const MAX_NOTE_LEN = 40;

function isPlainObject(obj) {
  return Boolean(obj) && typeof obj === 'object' && !Array.isArray(obj);
}

function sanitizeText(raw, fallback = 'Item', maxLen = 40) {
  if (typeof raw !== 'string') return fallback;
  const cleaned = raw.replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, maxLen);
  return cleaned || fallback;
}

function sanitizeId(raw, prefix, idx) {
  if (typeof raw === 'string') {
    const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40);
    if (cleaned && !UNSAFE_KEYS.has(cleaned)) return cleaned;
  }
  return `${prefix}_${Date.now()}_${idx}`;
}

function sanitizeCardMapLocal(rawMap, cardsById, maxQty = 999) {
  const clean = {};
  if (!isPlainObject(rawMap)) return clean;
  for (const [k, v] of Object.entries(rawMap)) {
    if (typeof k !== 'string' || UNSAFE_KEYS.has(k) || !CARD_ID_RE.test(k)) continue;
    if (cardsById && cardsById.size > 0 && !cardsById.has(k)) continue;
    const num = Number(v);
    if (!Number.isFinite(num)) continue;
    const qty = Math.min(maxQty, Math.max(0, Math.trunc(num)));
    if (qty > 0) clean[k] = qty;
  }
  return clean;
}

function sanitizeDiyPlanLocal(rawPlan, cardsById) {
  if (!Array.isArray(rawPlan)) return [];
  const out = [];
  const seenSlots = new Set();
  for (let i = 0; i < Math.min(rawPlan.length, MAX_DIY_SLOT * 2); i += 1) {
    const item = rawPlan[i];
    if (!isPlainObject(item)) continue;
    const slot = Number(item.slot);
    if (!Number.isInteger(slot) || slot < 1 || slot > MAX_DIY_SLOT || seenSlots.has(slot)) continue;
    const cardId = typeof item.cardId === 'string' ? item.cardId.trim() : '';
    if (!cardId || UNSAFE_KEYS.has(cardId) || !CARD_ID_RE.test(cardId)) continue;
    if (cardsById && cardsById.size > 0 && !cardsById.has(cardId)) continue;
    seenSlots.add(slot);
    out.push({
      slot,
      cardId,
      status: item.status === 'written' ? 'written' : 'planned',
      note: sanitizeText(item.note, '', MAX_NOTE_LEN),
    });
  }
  return out.sort((a, b) => a.slot - b.slot);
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

export function createCurrentViewExportSelection({
  format = 'standard',
  activeLibraryId = '',
  activeBo3LibraryId = '',
  activeCollectionView = 'main',
  collections = [],
  library = [],
  bo3Library = [],
  diyPlan = [],
} = {}) {
  const validColIds = new Set(collections.map((c) => c.id));
  const resolvedColId = validColIds.has(activeCollectionView) ? activeCollectionView : (collections[0]?.id || 'main');

  const sel = {
    collectionId: resolvedColId,
    official: false,
    missing: false,
    surplus: false,
    diyStock: false,
    diyPlan: false,
    standardIds: [],
    bo3Ids: [],
  };

  if (format === 'collection') {
    if (activeCollectionView === '__missing__') {
      sel.missing = true;
    } else if (activeCollectionView === '__surplus__') {
      sel.surplus = true;
    } else {
      sel.official = true;
      sel.diyStock = true;
      sel.diyPlan = Array.isArray(diyPlan) && diyPlan.length > 0;
    }
  } else if (format === 'bo3') {
    const targetBo3 = bo3Library.find((b) => b.id === activeBo3LibraryId) || bo3Library[0];
    if (targetBo3) sel.bo3Ids = [targetBo3.id];
  } else {
    const targetStd = library.find((d) => d.id === activeLibraryId) || library[0];
    if (targetStd) sel.standardIds = [targetStd.id];
  }

  return sel;
}

export function normalizeExportSelection(
  rawSel,
  { collections = [], library = [], bo3Library = [] } = {}
) {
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
    official: Boolean(isPlainObject(rawSel) && rawSel.official),
    missing: Boolean(isPlainObject(rawSel) && rawSel.missing),
    surplus: Boolean(isPlainObject(rawSel) && rawSel.surplus),
    diyStock: Boolean(isPlainObject(rawSel) && rawSel.diyStock),
    diyPlan: Boolean(isPlainObject(rawSel) && rawSel.diyPlan),
    standardIds: library.filter((d) => stdSet.has(d.id)).map((d) => d.id),
    bo3Ids: bo3Library.filter((b) => bo3Set.has(b.id)).map((b) => b.id),
  };
}

export function selectAllExportItems(
  collectionId,
  { collections = [], library = [], bo3Library = [] } = {}
) {
  return normalizeExportSelection(
    {
      collectionId,
      official: true,
      missing: true,
      surplus: true,
      diyStock: true,
      diyPlan: true,
      standardIds: library.map((d) => d.id),
      bo3Ids: bo3Library.map((b) => b.id),
    },
    { collections, library, bo3Library }
  );
}

export function clearAllExportItems(
  collectionId,
  { collections = [], library = [], bo3Library = [] } = {}
) {
  return normalizeExportSelection(
    {
      collectionId,
      official: false,
      missing: false,
      surplus: false,
      diyStock: false,
      diyPlan: false,
      standardIds: [],
      bo3Ids: [],
    },
    { collections, library, bo3Library }
  );
}

export function countSelectedIoItems(selection) {
  if (!isPlainObject(selection)) return 0;
  return (
    (selection.official ? 1 : 0) +
    (selection.missing ? 1 : 0) +
    (selection.surplus ? 1 : 0) +
    (selection.diyStock ? 1 : 0) +
    (selection.diyPlan ? 1 : 0) +
    (Array.isArray(selection.standardIds) ? selection.standardIds.length : 0) +
    (Array.isArray(selection.bo3Ids) ? selection.bo3Ids.length : 0)
  );
}

export function isFullProfileExportSelection(selection, { library = [], bo3Library = [] } = {}) {
  if (!isPlainObject(selection)) return false;
  return Boolean(
    selection.official &&
      selection.diyStock &&
      selection.diyPlan &&
      selection.standardIds?.length === library.length &&
      selection.bo3Ids?.length === bo3Library.length
  );
}

export function buildSelectedExportPayload({
  selection,
  collections = [],
  missingMap = {},
  surplusMap = {},
  library = [],
  bo3Library = [],
  activeLibraryId = '',
  activeBo3LibraryId = '',
  activeCollectionView = 'main',
  diyPlan = [],
  includeDiyInFeasibility = false,
  deckNames = null,
} = {}) {
  const norm = normalizeExportSelection(selection, { collections, library, bo3Library });
  if (countSelectedIoItems(norm) === 0) return null;

  const isFull = isFullProfileExportSelection(norm, { library, bo3Library });
  const targetCol = collections.find((c) => c.id === norm.collectionId) || collections[0] || {
    id: 'main',
    name: 'My Collection',
    cards: {},
    diyCollection: {},
  };

  const selectedStd = library.filter((d) => norm.standardIds.includes(d.id));
  const selectedBo3 = bo3Library.filter((b) => norm.bo3Ids.includes(b.id));

  // Full profile matches the exact v2 backup schema
  if (isFull) {
    const mainCol = collections.find((c) => c.id === 'main') || targetCol;
    const activeBo3 = selectedBo3.find((b) => b.id === activeBo3LibraryId) || selectedBo3[0];
    const fullPayload = {
      schemaVersion: 2,
      exportedAt: new Date().toISOString(),
      activeLibraryId: selectedStd.some((d) => d.id === activeLibraryId)
        ? activeLibraryId
        : (selectedStd[0]?.id || activeLibraryId),
      library: selectedStd,
      activeBo3LibraryId: activeBo3?.id || activeBo3LibraryId,
      bo3Library: selectedBo3,
      activeCollectionView,
      collections,
      bo3: activeBo3 ? activeBo3.decks : [{}, {}, {}],
      collection: mainCol.cards || {},
      diyCollection: mainCol.diyCollection || {},
      diyPlan: Array.isArray(diyPlan) ? diyPlan : [],
      includeDiyInFeasibility: Boolean(includeDiyInFeasibility),
      deckNames: deckNames || {
        standard: selectedStd[0]?.name || 'My Ragnarok Deck',
        bo3: activeBo3?.deckNames || ['Deck 1', 'Deck 2', 'Deck 3'],
        collection: mainCol.name || 'My Collection',
      },
    };
    if (norm.missing) fullPayload.missingCards = missingMap || {};
    if (norm.surplus) fullPayload.surplusCards = surplusMap || {};
    return fullPayload;
  }

  // Single Standard deck -> compact type: 'deck'
  if (
    !norm.official &&
    !norm.missing &&
    !norm.surplus &&
    !norm.diyStock &&
    !norm.diyPlan &&
    selectedStd.length === 1 &&
    selectedBo3.length === 0
  ) {
    return {
      schemaVersion: 2,
      type: 'deck',
      exportedAt: new Date().toISOString(),
      name: selectedStd[0].name,
      cards: selectedStd[0].cards || {},
    };
  }

  // Collection only (official / missing / surplus / DIY stock, no decks, no plan) -> type: 'collection'
  if (
    (norm.official || norm.missing || norm.surplus || norm.diyStock) &&
    !norm.diyPlan &&
    selectedStd.length === 0 &&
    selectedBo3.length === 0
  ) {
    const out = {
      schemaVersion: 2,
      type: 'collection',
      exportedAt: new Date().toISOString(),
      name: targetCol.name || 'My Collection',
    };
    if (norm.official) out.collection = targetCol.cards || {};
    if (norm.missing) out.missingCards = missingMap || {};
    if (norm.surplus) out.surplusCards = surplusMap || {};
    if (norm.diyStock) out.diyCollection = targetCol.diyCollection || {};
    return out;
  }

  // General granular bundle (compatible with v2 parsers and import preview)
  const payload = {
    schemaVersion: 2,
    type: 'bundle',
    exportedAt: new Date().toISOString(),
  };

  if (norm.official || norm.missing || norm.surplus || norm.diyStock) {
    payload.collectionName = targetCol.name || 'My Collection';
    if (norm.official) payload.collection = targetCol.cards || {};
    if (norm.missing) payload.missingCards = missingMap || {};
    if (norm.surplus) payload.surplusCards = surplusMap || {};
    if (norm.diyStock) payload.diyCollection = targetCol.diyCollection || {};
    if (norm.official && norm.diyStock && collections.length > 1) {
      payload.collections = collections;
    }
  }

  if (norm.diyPlan) {
    payload.diyPlan = Array.isArray(diyPlan) ? diyPlan : [];
    payload.includeDiyInFeasibility = Boolean(includeDiyInFeasibility);
  }

  if (selectedStd.length > 0) {
    payload.library = selectedStd;
    payload.activeLibraryId = selectedStd.some((d) => d.id === activeLibraryId)
      ? activeLibraryId
      : selectedStd[0].id;
  }

  if (selectedBo3.length > 0) {
    payload.bo3Library = selectedBo3;
    const activeBo3 = selectedBo3.find((b) => b.id === activeBo3LibraryId) || selectedBo3[0];
    payload.activeBo3LibraryId = activeBo3.id;
    payload.bo3 = activeBo3.decks;
  }

  return payload;
}

export function parseImportCandidate(parsed, cardsById = null) {
  if (!isPlainObject(parsed)) return null;

  let hasOfficial = false;
  let officialCards = {};
  let hasDiyStock = false;
  let diyStockCards = {};
  let collectionName = 'Collection';
  let hasDiyPlan = false;
  let diyPlan = [];
  let includeDiyInFeasibility = undefined;
  const standardDecks = [];
  const bo3Series = [];

  if (typeof parsed.includeDiyInFeasibility === 'boolean') {
    includeDiyInFeasibility = parsed.includeDiyInFeasibility;
  }

  // Case 1: single deck export
  if (parsed.type === 'deck' && isPlainObject(parsed.cards)) {
    standardDecks.push({
      id: 'imp_std_1',
      name: sanitizeText(parsed.name, 'Imported Deck'),
      cards: sanitizeCardMapLocal(parsed.cards, cardsById, 99),
    });
  } else {
    // Collection (top-level or inside collections[] or legacy decks.collection)
    if (isPlainObject(parsed.collection)) {
      hasOfficial = true;
      officialCards = sanitizeCardMapLocal(parsed.collection, cardsById, 999);
      collectionName = sanitizeText(parsed.collectionName || parsed.name || parsed.deckNames?.collection, 'Collection');
    } else if (Array.isArray(parsed.collections) && parsed.collections.length > 0) {
      const mainCol = parsed.collections.find((c) => isPlainObject(c) && c.id === 'main') || parsed.collections.find(isPlainObject);
      if (mainCol && isPlainObject(mainCol.cards)) {
        hasOfficial = true;
        officialCards = sanitizeCardMapLocal(mainCol.cards, cardsById, 999);
        collectionName = sanitizeText(mainCol.name, 'Collection');
      }
      if (mainCol && isPlainObject(mainCol.diyCollection)) {
        hasDiyStock = true;
        diyStockCards = sanitizeCardMapLocal(mainCol.diyCollection, cardsById, 999);
      }
    } else if (isPlainObject(parsed.decks) && isPlainObject(parsed.decks.collection)) {
      hasOfficial = true;
      officialCards = sanitizeCardMapLocal(parsed.decks.collection, cardsById, 999);
      collectionName = sanitizeText(parsed.deckNames?.collection, 'Collection');
    }

    if (isPlainObject(parsed.diyCollection)) {
      hasDiyStock = true;
      diyStockCards = sanitizeCardMapLocal(parsed.diyCollection, cardsById, 999);
      if (!hasOfficial) {
        collectionName = sanitizeText(parsed.collectionName || parsed.name || parsed.deckNames?.collection, 'Collection');
      }
    }

    if (Array.isArray(parsed.diyPlan)) {
      hasDiyPlan = true;
      diyPlan = sanitizeDiyPlanLocal(parsed.diyPlan, cardsById);
    }

    // Standard library
    if (Array.isArray(parsed.library)) {
      const seen = new Set();
      for (let i = 0; i < Math.min(parsed.library.length, 200); i += 1) {
        const item = parsed.library[i];
        if (!isPlainObject(item) || !isPlainObject(item.cards)) continue;
        let id = sanitizeId(item.id, 'imp_std', i + 1);
        if (seen.has(id)) id = `${id}_${i + 1}`;
        seen.add(id);
        const entry = {
          id,
          name: sanitizeText(item.name, `Deck ${i + 1}`),
          cards: sanitizeCardMapLocal(item.cards, cardsById, 99),
        };
        if (typeof item.starterId === 'string' && !UNSAFE_KEYS.has(item.starterId) && STARTER_ID_RE.test(item.starterId)) {
          entry.starterId = item.starterId;
        }
        standardDecks.push(entry);
      }
    } else {
      const decksObj = isPlainObject(parsed.decks) ? parsed.decks : parsed;
      if (isPlainObject(decksObj.standard)) {
        standardDecks.push({
          id: 'imp_std_1',
          name: sanitizeText(parsed.deckNames?.standard, 'Imported Deck'),
          cards: sanitizeCardMapLocal(decksObj.standard, cardsById, 99),
        });
      }
    }

    // BO3 library
    if (Array.isArray(parsed.bo3Library)) {
      const seen = new Set();
      for (let i = 0; i < Math.min(parsed.bo3Library.length, 100); i += 1) {
        const item = parsed.bo3Library[i];
        if (!isPlainObject(item) || !Array.isArray(item.decks) || item.decks.length !== 3) continue;
        let id = sanitizeId(item.id, 'imp_bo3', i + 1);
        if (seen.has(id)) id = `${id}_${i + 1}`;
        seen.add(id);
        const rawNames = Array.isArray(item.deckNames) ? item.deckNames : [];
        const rawSources = Array.isArray(item.sourceIds) ? item.sourceIds : [];
        bo3Series.push({
          id,
          name: sanitizeText(item.name, `BO3 Series ${i + 1}`),
          decks: [0, 1, 2].map((idx) => sanitizeCardMapLocal(item.decks[idx], cardsById, 99)),
          deckNames: [0, 1, 2].map((idx) => sanitizeText(rawNames[idx], `Deck ${idx + 1}`)),
          sourceIds: [0, 1, 2].map((idx) =>
            typeof rawSources[idx] === 'string' && !UNSAFE_KEYS.has(rawSources[idx])
              ? rawSources[idx].slice(0, 40)
              : null
          ),
        });
      }
    } else {
      const decksObj = isPlainObject(parsed.decks) ? parsed.decks : parsed;
      if (Array.isArray(decksObj.bo3) && decksObj.bo3.length === 3) {
        const rawNames = Array.isArray(parsed.deckNames?.bo3) ? parsed.deckNames.bo3 : [];
        bo3Series.push({
          id: 'imp_bo3_1',
          name: sanitizeText(parsed.bo3Name, 'Imported BO3'),
          decks: [0, 1, 2].map((idx) => sanitizeCardMapLocal(decksObj.bo3[idx], cardsById, 99)),
          deckNames: [0, 1, 2].map((idx) => sanitizeText(rawNames[idx], `Deck ${idx + 1}`)),
          sourceIds: [null, null, null],
        });
      }
    }
  }

  const hasAny =
    hasOfficial ||
    hasDiyStock ||
    hasDiyPlan ||
    standardDecks.length > 0 ||
    bo3Series.length > 0;

  if (!hasAny) return null;

  return {
    collectionName,
    hasOfficial,
    officialCards,
    hasDiyStock,
    diyStockCards,
    hasDiyPlan,
    diyPlan,
    includeDiyInFeasibility,
    standardDecks,
    bo3Series,
  };
}

export function createDefaultImportSelection(candidate) {
  if (!candidate) {
    return { official: false, diyStock: false, diyPlan: false, standardIds: [], bo3Ids: [] };
  }
  return {
    official: Boolean(candidate.hasOfficial),
    diyStock: Boolean(candidate.hasDiyStock),
    diyPlan: Boolean(candidate.hasDiyPlan),
    standardIds: candidate.standardDecks.map((d) => d.id),
    bo3Ids: candidate.bo3Series.map((b) => b.id),
  };
}

export function normalizeImportSelection(rawSel, candidate) {
  if (!candidate) {
    return { official: false, diyStock: false, diyPlan: false, standardIds: [], bo3Ids: [] };
  }
  const validStd = new Set(candidate.standardDecks.map((d) => d.id));
  const validBo3 = new Set(candidate.bo3Series.map((b) => b.id));
  const stdSet = new Set(
    isPlainObject(rawSel) && Array.isArray(rawSel.standardIds)
      ? rawSel.standardIds.filter((id) => validStd.has(id))
      : []
  );
  const bo3Set = new Set(
    isPlainObject(rawSel) && Array.isArray(rawSel.bo3Ids)
      ? rawSel.bo3Ids.filter((id) => validBo3.has(id))
      : []
  );
  return {
    official: Boolean(candidate.hasOfficial && isPlainObject(rawSel) && rawSel.official),
    diyStock: Boolean(candidate.hasDiyStock && isPlainObject(rawSel) && rawSel.diyStock),
    diyPlan: Boolean(candidate.hasDiyPlan && isPlainObject(rawSel) && rawSel.diyPlan),
    standardIds: candidate.standardDecks.filter((d) => stdSet.has(d.id)).map((d) => d.id),
    bo3Ids: candidate.bo3Series.filter((b) => bo3Set.has(b.id)).map((b) => b.id),
  };
}

function makeIcon(doc, name, extraClass = '') {
  const span = doc.createElement('span');
  span.className = extraClass ? `material-symbols-outlined ${extraClass}` : 'material-symbols-outlined';
  span.setAttribute('aria-hidden', 'true');
  span.textContent = name;
  return span;
}

let lastIoAnnounced = '';

export function renderIoModal(
  containerEl,
  {
    activeTab = 'export',
    exportSelection,
    importMode = 'merge',
    importRawText = '',
    importCandidate = null,
    importSelection = null,
    feedbackMessage = '',
    feedbackIsError = false,
    collections = [],
    showDiy = true,
    getCollectionSlices = () => ({ collectionName: 'My Collection', ownedMap: {}, missingMap: {}, surplusMap: {} }),
    library = [],
    bo3Library = [],
    diyPlan = [],
    getDeckCounts = () => ({ mainCount: 0, summonCount: 0, totalPower: 0 }),
    getExportJsonText = () => '',
    t = (k) => k,
    onTabChange = () => {},
    onExportSelectionChange = () => {},
    onSelectCurrentView = () => {},
    onDownloadJson = () => {},
    onCopyJson = async () => ({ ok: false, text: '' }),
    onImportModeChange = () => {},
    onImportRawTextChange = () => {},
    onImportFileSelected = () => {},
    onParseImportText = () => {},
    onImportSelectionChange = () => {},
    onApplyImport = () => {},
  } = {}
) {
  if (!containerEl) return;
  const doc = containerEl.ownerDocument || document;
  const isExport = activeTab !== 'import';

  // Header
  const header = doc.createElement('div');
  header.className = 'io-header share-modal-header';

  const titleEl = doc.createElement('h1');
  titleEl.id = 'io-dialog-title';
  titleEl.className = 'share-modal-title';
  titleEl.append(makeIcon(doc, 'swap_horiz', 'share-title-icon'), doc.createTextNode(t('ioTitle')));

  const closeBtn = doc.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'dialog-close';
  closeBtn.setAttribute('command', 'close');
  closeBtn.setAttribute('commandfor', 'io-dialog');
  closeBtn.setAttribute('aria-label', t('closeAria'));
  closeBtn.appendChild(makeIcon(doc, 'close'));
  closeBtn.addEventListener('click', () => {
    const dlg = containerEl.closest?.('dialog');
    if (dlg && dlg.open && !('commandForElement' in (globalThis.HTMLButtonElement?.prototype || {}))) {
      dlg.close();
    }
  });
  header.append(titleEl, closeBtn);

  // Mode Tabs (Export / Import)
  const tabBar = doc.createElement('div');
  tabBar.className = 'io-tab-bar';
  tabBar.setAttribute('role', 'tablist');
  tabBar.setAttribute('aria-label', t('ioTitle'));

  const makeTab = (id, labelText, iconName, selected, tabKey) => {
    const btn = doc.createElement('button');
    btn.type = 'button';
    btn.id = id;
    btn.className = `io-tab-btn${selected ? ' is-active' : ''}`;
    btn.setAttribute('role', 'tab');
    btn.setAttribute('aria-selected', String(selected));
    btn.append(makeIcon(doc, iconName, 'btn-icon'), doc.createTextNode(labelText));
    btn.addEventListener('click', () => onTabChange(tabKey));
    return btn;
  };

  tabBar.append(
    makeTab('io-tab-export', t('ioTabExport'), 'upload', isExport, 'export'),
    makeTab('io-tab-import', t('ioTabImport'), 'download', !isExport, 'import')
  );

  const makeCheckRow = ({ id, checked, indeterminate = false, labelText, metaText, subText = '', isMaster = false, onChange }) => {
    const label = doc.createElement('label');
    label.className = `share-check-row${isMaster ? ' is-master' : ''}${checked ? ' is-checked' : ''}`;

    const input = doc.createElement('input');
    input.type = 'checkbox';
    if (id) input.id = id;
    input.checked = Boolean(checked);
    input.indeterminate = Boolean(indeterminate);
    input.addEventListener('change', () => onChange(Boolean(input.checked)));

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

  const statusLive = doc.createElement('p');
  statusLive.id = 'io-feedback';
  statusLive.className = `share-feedback${feedbackIsError ? ' is-error' : ''}`;
  statusLive.setAttribute('role', 'status');
  statusLive.setAttribute('aria-live', 'polite');
  if (feedbackMessage) statusLive.textContent = feedbackMessage;

  let feedbackTimer = null;
  const setLiveFeedback = (msg, isError, buttonEl, iconEl, defaultIconName) => {
    if (feedbackTimer) clearTimeout(feedbackTimer);
    let nextMsg = msg;
    if (nextMsg === lastIoAnnounced) nextMsg += '\u00A0';
    lastIoAnnounced = nextMsg;
    statusLive.classList.toggle('is-error', Boolean(isError));
    statusLive.textContent = nextMsg;
    if (!isError && buttonEl && iconEl) {
      iconEl.textContent = 'check';
      buttonEl.setAttribute('data-copied', '');
      feedbackTimer = setTimeout(() => {
        iconEl.textContent = defaultIconName;
        buttonEl.removeAttribute('data-copied');
        statusLive.textContent = '';
      }, 2200);
    }
  };

  // ========== EXPORT TAB ==========
  if (isExport) {
    const norm = normalizeExportSelection(exportSelection, { collections, library, bo3Library });
    const targetCol = collections.find((c) => c.id === norm.collectionId) || collections[0] || {
      id: 'main',
      name: 'My Collection',
      cards: {},
      diyCollection: {},
    };

    const subtitle = doc.createElement('p');
    subtitle.className = 'modal-note share-modal-subtitle';
    subtitle.textContent = t('ioExportSubtitle');

    // Preset bar
    const presetBar = doc.createElement('div');
    presetBar.className = 'share-preset-bar';

    const btnCurrent = doc.createElement('button');
    btnCurrent.type = 'button';
    btnCurrent.id = 'btn-io-preset-current';
    btnCurrent.className = 'btn-secondary share-preset-btn';
    btnCurrent.append(makeIcon(doc, 'center_focus_strong', 'btn-icon'), doc.createTextNode(t('sharePresetCurrent')));
    btnCurrent.addEventListener('click', () => onSelectCurrentView());

    const btnAll = doc.createElement('button');
    btnAll.type = 'button';
    btnAll.id = 'btn-io-preset-all';
    btnAll.className = 'btn-secondary share-preset-btn';
    btnAll.append(makeIcon(doc, 'done_all', 'btn-icon'), doc.createTextNode(t('sharePresetAll')));
    btnAll.addEventListener('click', () =>
      onExportSelectionChange(selectAllExportItems(norm.collectionId, { collections, library, bo3Library }))
    );

    const btnNone = doc.createElement('button');
    btnNone.type = 'button';
    btnNone.id = 'btn-io-preset-none';
    btnNone.className = 'btn-ghost share-preset-btn';
    btnNone.append(makeIcon(doc, 'deselect', 'btn-icon'), doc.createTextNode(t('sharePresetNone')));
    btnNone.addEventListener('click', () =>
      onExportSelectionChange(clearAllExportItems(norm.collectionId, { collections, library, bo3Library }))
    );

    presetBar.append(btnCurrent, btnAll, btnNone);

    const sectionsGrid = doc.createElement('div');
    sectionsGrid.className = 'share-sections';

    // 1. Collection section (same list as Share: Owned / Missing / Surplus)
    const colSection = doc.createElement('fieldset');
    colSection.className = 'share-section';
    const colLegend = doc.createElement('legend');
    colLegend.className = 'share-section-legend';
    colLegend.append(makeIcon(doc, 'inventory_2', 'share-sec-icon'), doc.createTextNode(t('shareSecCollection')));
    colSection.appendChild(colLegend);

    if (collections.length > 1) {
      const pickerWrap = doc.createElement('div');
      pickerWrap.className = 'share-col-picker-wrap';
      const pickerLbl = doc.createElement('label');
      pickerLbl.className = 'share-col-picker-label';
      pickerLbl.setAttribute('for', 'io-collection-select');
      pickerLbl.textContent = t('shareSourceCollectionLabel');
      const colSel = doc.createElement('select');
      colSel.id = 'io-collection-select';
      colSel.className = 'share-col-select';
      for (const c of collections) {
        const opt = doc.createElement('option');
        opt.value = c.id;
        opt.textContent = c.name;
        if (c.id === norm.collectionId) opt.selected = true;
        colSel.appendChild(opt);
      }
      colSel.addEventListener('change', () => {
        onExportSelectionChange({ ...norm, collectionId: colSel.value });
      });
      pickerWrap.append(pickerLbl, colSel);
      colSection.appendChild(pickerWrap);
    }

    const slices = getCollectionSlices(norm.collectionId);
    const colCount = (norm.official ? 1 : 0) + (norm.missing ? 1 : 0) + (norm.surplus ? 1 : 0);
    colSection.appendChild(
      makeCheckRow({
        id: 'io-exp-col-all',
        checked: colCount === 3,
        indeterminate: colCount > 0 && colCount < 3,
        labelText: t('shareColAll'),
        metaText: `${colCount}/3`,
        isMaster: true,
        onChange: (next) => onExportSelectionChange({ ...norm, official: next, missing: next, surplus: next }),
      })
    );

    const ownedStats = summarizeCardMap(slices.ownedMap || targetCol.cards);
    const missingStats = summarizeCardMap(slices.missingMap);
    const surplusStats = summarizeCardMap(slices.surplusMap);

    const colList = doc.createElement('div');
    colList.className = 'share-check-list';
    colList.append(
      makeCheckRow({
        id: 'io-exp-official',
        checked: norm.official,
        labelText: t('shareOptOwned'),
        metaText: t('shareCardCountMeta', ownedStats.unique, ownedStats.copies),
        onChange: (next) => onExportSelectionChange({ ...norm, official: next }),
      }),
      makeCheckRow({
        id: 'io-exp-missing',
        checked: norm.missing,
        labelText: t('shareOptMissing'),
        metaText: t('shareCardCountMeta', missingStats.unique, missingStats.copies),
        onChange: (next) => onExportSelectionChange({ ...norm, missing: next }),
      }),
      makeCheckRow({
        id: 'io-exp-surplus',
        checked: norm.surplus,
        labelText: t('shareOptSurplus'),
        metaText: t('shareSurplusCountMeta', surplusStats.unique, surplusStats.copies),
        onChange: (next) => onExportSelectionChange({ ...norm, surplus: next }),
      })
    );
    colSection.appendChild(colList);

    // 1b. DIY Data section
    const diySection = doc.createElement('fieldset');
    diySection.className = 'share-section';
    const diyLegend = doc.createElement('legend');
    diyLegend.className = 'share-section-legend';
    diyLegend.append(makeIcon(doc, 'memory', 'share-sec-icon'), doc.createTextNode(t('ioSecDiyData')));
    diySection.appendChild(diyLegend);

    const diyCount = (norm.diyStock ? 1 : 0) + (norm.diyPlan ? 1 : 0);
    diySection.appendChild(
      makeCheckRow({
        id: 'io-exp-diy-all',
        checked: diyCount === 2,
        indeterminate: diyCount > 0 && diyCount < 2,
        labelText: t('ioDiyAll'),
        metaText: `${diyCount}/2`,
        isMaster: true,
        onChange: (next) => onExportSelectionChange({ ...norm, diyStock: next, diyPlan: next }),
      })
    );

    const diyStats = summarizeCardMap(targetCol.diyCollection);
    const planCount = Array.isArray(diyPlan) ? diyPlan.length : 0;

    const diyList = doc.createElement('div');
    diyList.className = 'share-check-list';
    diyList.append(
      makeCheckRow({
        id: 'io-exp-diy-stock',
        checked: norm.diyStock,
        labelText: t('ioOptDiyStock'),
        metaText: t('shareCardCountMeta', diyStats.unique, diyStats.copies),
        onChange: (next) => onExportSelectionChange({ ...norm, diyStock: next }),
      }),
      makeCheckRow({
        id: 'io-exp-diy-plan',
        checked: norm.diyPlan,
        labelText: t('ioOptDiyPlan'),
        metaText: `${planCount} / 120`,
        onChange: (next) => onExportSelectionChange({ ...norm, diyPlan: next }),
      })
    );
    diySection.appendChild(diyList);

    // 2. Standard Decks section
    const stdSection = doc.createElement('fieldset');
    stdSection.className = 'share-section';
    const stdLegend = doc.createElement('legend');
    stdLegend.className = 'share-section-legend';
    stdLegend.append(makeIcon(doc, 'style', 'share-sec-icon'), doc.createTextNode(t('shareSecStandard')));
    stdSection.appendChild(stdLegend);

    const stdSet = new Set(norm.standardIds);
    if (library.length > 0) {
      stdSection.appendChild(
        makeCheckRow({
          id: 'io-exp-std-all',
          checked: stdSet.size === library.length,
          indeterminate: stdSet.size > 0 && stdSet.size < library.length,
          labelText: t('shareStdAll'),
          metaText: `${stdSet.size}/${library.length}`,
          isMaster: true,
          onChange: (next) =>
            onExportSelectionChange({ ...norm, standardIds: next ? library.map((d) => d.id) : [] }),
        })
      );
      const stdList = doc.createElement('div');
      stdList.className = 'share-check-list';
      for (const deck of library) {
        const { mainCount, summonCount } = getDeckCounts(deck.cards || {});
        const meta = summonCount > 0 ? `${mainCount}/16 · +${summonCount} Sum` : `${mainCount}/16`;
        stdList.appendChild(
          makeCheckRow({
            id: `io-exp-std-${deck.id}`,
            checked: stdSet.has(deck.id),
            labelText: deck.name,
            metaText: meta,
            onChange: (next) => {
              const nextSet = new Set(stdSet);
              if (next) nextSet.add(deck.id);
              else nextSet.delete(deck.id);
              onExportSelectionChange({
                ...norm,
                standardIds: library.filter((d) => nextSet.has(d.id)).map((d) => d.id),
              });
            },
          })
        );
      }
      stdSection.appendChild(stdList);
    }

    // 3. BO3 Series section
    const bo3Section = doc.createElement('fieldset');
    bo3Section.className = 'share-section';
    const bo3Legend = doc.createElement('legend');
    bo3Legend.className = 'share-section-legend';
    bo3Legend.append(makeIcon(doc, 'view_column', 'share-sec-icon'), doc.createTextNode(t('shareSecBo3')));
    bo3Section.appendChild(bo3Legend);

    const bo3Set = new Set(norm.bo3Ids);
    if (bo3Library.length > 0) {
      bo3Section.appendChild(
        makeCheckRow({
          id: 'io-exp-bo3-all',
          checked: bo3Set.size === bo3Library.length,
          indeterminate: bo3Set.size > 0 && bo3Set.size < bo3Library.length,
          labelText: t('shareBo3All'),
          metaText: `${bo3Set.size}/${bo3Library.length}`,
          isMaster: true,
          onChange: (next) =>
            onExportSelectionChange({ ...norm, bo3Ids: next ? bo3Library.map((b) => b.id) : [] }),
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
            id: `io-exp-bo3-${series.id}`,
            checked: bo3Set.has(series.id),
            labelText: series.name,
            subText: slotNames,
            metaText: `${ready}/3`,
            onChange: (next) => {
              const nextSet = new Set(bo3Set);
              if (next) nextSet.add(series.id);
              else nextSet.delete(series.id);
              onExportSelectionChange({
                ...norm,
                bo3Ids: bo3Library.filter((b) => nextSet.has(b.id)).map((b) => b.id),
              });
            },
          })
        );
      }
      bo3Section.appendChild(bo3List);
    }

    sectionsGrid.append(colSection);
    if (showDiy) sectionsGrid.append(diySection);
    sectionsGrid.append(stdSection, bo3Section);

    // Collapsible raw JSON preview
    const previewDetails = doc.createElement('details');
    previewDetails.className = 'io-json-preview-details';
    const previewSummary = doc.createElement('summary');
    previewSummary.textContent = t('ioPreviewJsonSummary');
    const previewArea = doc.createElement('textarea');
    previewArea.id = 'io-export-preview';
    previewArea.className = 'share-fallback-textarea';
    previewArea.rows = 7;
    previewArea.readOnly = true;
    previewArea.setAttribute('aria-label', t('ioTextareaAria'));
    previewDetails.append(previewSummary, previewArea);
    previewDetails.addEventListener('toggle', () => {
      if (previewDetails.open) previewArea.value = getExportJsonText(norm);
    });

    // Footer
    const totalSelected = countSelectedIoItems(norm);
    const footer = doc.createElement('div');
    footer.className = 'share-modal-footer';

    const summaryRow = doc.createElement('div');
    summaryRow.className = 'share-summary-row';
    const summaryText = doc.createElement('span');
    summaryText.id = 'io-selection-summary';
    summaryText.className = `share-selection-summary${totalSelected === 0 ? ' is-empty' : ''}`;
    summaryText.textContent =
      totalSelected === 0 ? t('shareSummaryEmpty') : t('shareSummaryCount', totalSelected);
    summaryRow.append(summaryText, statusLive);

    const actionsRow = doc.createElement('div');
    actionsRow.className = 'share-actions-row';

    const btnDownload = doc.createElement('button');
    btnDownload.type = 'button';
    btnDownload.id = 'btn-download-json';
    btnDownload.className = 'btn-primary share-action-btn';
    btnDownload.disabled = totalSelected === 0;
    btnDownload.append(makeIcon(doc, 'download', 'btn-icon'), doc.createTextNode(t('btnDownloadJson')));
    btnDownload.addEventListener('click', () => {
      if (totalSelected === 0) return;
      onDownloadJson(norm);
    });

    const btnCopy = doc.createElement('button');
    btnCopy.type = 'button';
    btnCopy.id = 'btn-copy-io';
    btnCopy.className = 'btn-secondary share-action-btn';
    btnCopy.disabled = totalSelected === 0;
    const copyIcon = makeIcon(doc, 'content_copy', 'btn-icon');
    const copyLbl = doc.createElement('span');
    copyLbl.textContent = t('ioBtnCopyJson');
    btnCopy.append(copyIcon, copyLbl);
    btnCopy.addEventListener('click', async () => {
      if (totalSelected === 0) return;
      const res = await onCopyJson(norm);
      if (res && res.ok) {
        setLiveFeedback(t('fbCopied'), false, btnCopy, copyIcon, 'content_copy');
      } else {
        previewDetails.open = true;
        previewArea.value = res?.text || getExportJsonText(norm);
        previewArea.focus?.();
        previewArea.select?.();
        setLiveFeedback(t('shareFbCopyFallback'), true);
      }
    });

    actionsRow.append(btnDownload, btnCopy);
    footer.append(summaryRow, actionsRow);

    containerEl.replaceChildren(header, tabBar, subtitle, presetBar, sectionsGrid, previewDetails, footer);
    return;
  }

  // ========== IMPORT TAB ==========
  const subtitle = doc.createElement('p');
  subtitle.className = 'modal-note share-modal-subtitle';
  subtitle.textContent = t('ioImportSubtitle');

  const sourceBox = doc.createElement('div');
  sourceBox.className = 'io-import-source';

  const fileRow = doc.createElement('div');
  fileRow.className = 'io-import-file-row';

  const fileLbl = doc.createElement('label');
  fileLbl.className = 'btn-secondary file-import-lbl io-file-btn';
  fileLbl.append(makeIcon(doc, 'upload_file', 'btn-icon'), doc.createTextNode(t('btnUploadJson')));
  const fileInput = doc.createElement('input');
  fileInput.type = 'file';
  fileInput.id = 'input-import-file';
  fileInput.accept = '.json,application/json';
  fileInput.hidden = true;
  fileInput.addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (file) onImportFileSelected(file);
    e.target.value = '';
  });
  fileLbl.appendChild(fileInput);

  const btnParse = doc.createElement('button');
  btnParse.type = 'button';
  btnParse.id = 'btn-io-parse-text';
  btnParse.className = 'btn-secondary share-preset-btn';
  btnParse.append(makeIcon(doc, 'preview', 'btn-icon'), doc.createTextNode(t('ioBtnPreviewJson')));

  fileRow.append(fileLbl, btnParse);

  const textarea = doc.createElement('textarea');
  textarea.id = 'io-textarea';
  textarea.className = 'io-import-textarea';
  textarea.rows = importCandidate ? 3 : 6;
  textarea.spellcheck = false;
  textarea.placeholder = t('ioPastePlaceholder');
  textarea.setAttribute('aria-label', t('ioTextareaAria'));
  textarea.value = importRawText;
  textarea.addEventListener('input', () => onImportRawTextChange(textarea.value));
  btnParse.addEventListener('click', () => onParseImportText(textarea.value));

  sourceBox.append(fileRow, textarea);

  const children = [header, tabBar, subtitle, sourceBox];

  let totalImportSelected = 0;
  let normImp = null;

  if (importCandidate) {
    normImp = normalizeImportSelection(importSelection, importCandidate);

    const presetBar = doc.createElement('div');
    presetBar.className = 'share-preset-bar io-import-options-bar';

    const btnImpAll = doc.createElement('button');
    btnImpAll.type = 'button';
    btnImpAll.id = 'btn-io-imp-all';
    btnImpAll.className = 'btn-secondary share-preset-btn';
    btnImpAll.append(makeIcon(doc, 'done_all', 'btn-icon'), doc.createTextNode(t('sharePresetAll')));
    btnImpAll.addEventListener('click', () => onImportSelectionChange(createDefaultImportSelection(importCandidate)));

    const btnImpNone = doc.createElement('button');
    btnImpNone.type = 'button';
    btnImpNone.id = 'btn-io-imp-none';
    btnImpNone.className = 'btn-ghost share-preset-btn';
    btnImpNone.append(makeIcon(doc, 'deselect', 'btn-icon'), doc.createTextNode(t('sharePresetNone')));
    btnImpNone.addEventListener('click', () =>
      onImportSelectionChange({ official: false, diyStock: false, diyPlan: false, standardIds: [], bo3Ids: [] })
    );

    const modeWrap = doc.createElement('div');
    modeWrap.className = 'io-import-mode-inline';
    const modeLbl = doc.createElement('label');
    modeLbl.setAttribute('for', 'io-import-mode');
    modeLbl.textContent = t('ioImportModeLabel');
    const modeSel = doc.createElement('select');
    modeSel.id = 'io-import-mode';
    modeSel.className = 'share-col-select';
    const optMerge = doc.createElement('option');
    optMerge.value = 'merge';
    optMerge.textContent = t('ioModeMerge');
    optMerge.selected = importMode === 'merge';
    const optReplace = doc.createElement('option');
    optReplace.value = 'replace';
    optReplace.textContent = t('ioModeReplace');
    optReplace.selected = importMode !== 'merge';
    modeSel.append(optMerge, optReplace);
    modeSel.addEventListener('change', () => onImportModeChange(modeSel.value));
    modeWrap.append(modeLbl, modeSel);

    presetBar.append(btnImpAll, btnImpNone, modeWrap);
    children.push(presetBar);

    const sectionsGrid = doc.createElement('div');
    sectionsGrid.className = 'share-sections';

    // Collection & DIY items present in candidate
    const showImpDiyStock = showDiy && importCandidate.hasDiyStock;
    const showImpDiyPlan = showDiy && importCandidate.hasDiyPlan;
    const colItemsCount =
      (importCandidate.hasOfficial ? 1 : 0) +
      (showImpDiyStock ? 1 : 0) +
      (showImpDiyPlan ? 1 : 0);

    if (colItemsCount > 0) {
      const colSection = doc.createElement('fieldset');
      colSection.className = 'share-section';
      const colLegend = doc.createElement('legend');
      colLegend.className = 'share-section-legend';
      colLegend.append(makeIcon(doc, 'inventory_2', 'share-sec-icon'), doc.createTextNode(t('ioSecCollectionDiy')));
      colSection.appendChild(colLegend);

      const list = doc.createElement('div');
      list.className = 'share-check-list';
      if (importCandidate.hasOfficial) {
        const s = summarizeCardMap(importCandidate.officialCards);
        list.appendChild(
          makeCheckRow({
            id: 'io-imp-official',
            checked: normImp.official,
            labelText: t('ioOptOfficial'),
            metaText: t('shareCardCountMeta', s.unique, s.copies),
            onChange: (next) => onImportSelectionChange({ ...normImp, official: next }),
          })
        );
      }
      if (showImpDiyStock) {
        const s = summarizeCardMap(importCandidate.diyStockCards);
        list.appendChild(
          makeCheckRow({
            id: 'io-imp-diy-stock',
            checked: normImp.diyStock,
            labelText: t('ioOptDiyStock'),
            metaText: t('shareCardCountMeta', s.unique, s.copies),
            onChange: (next) => onImportSelectionChange({ ...normImp, diyStock: next }),
          })
        );
      }
      if (showImpDiyPlan) {
        list.appendChild(
          makeCheckRow({
            id: 'io-imp-diy-plan',
            checked: normImp.diyPlan,
            labelText: t('ioOptDiyPlan'),
            metaText: `${importCandidate.diyPlan.length} / 120`,
            onChange: (next) => onImportSelectionChange({ ...normImp, diyPlan: next }),
          })
        );
      }
      colSection.appendChild(list);
      sectionsGrid.appendChild(colSection);
    }

    // Standard decks present in candidate
    if (importCandidate.standardDecks.length > 0) {
      const stdSection = doc.createElement('fieldset');
      stdSection.className = 'share-section';
      const stdLegend = doc.createElement('legend');
      stdLegend.className = 'share-section-legend';
      stdLegend.append(makeIcon(doc, 'style', 'share-sec-icon'), doc.createTextNode(t('shareSecStandard')));
      stdSection.appendChild(stdLegend);

      const stdSet = new Set(normImp.standardIds);
      stdSection.appendChild(
        makeCheckRow({
          id: 'io-imp-std-all',
          checked: stdSet.size === importCandidate.standardDecks.length,
          indeterminate: stdSet.size > 0 && stdSet.size < importCandidate.standardDecks.length,
          labelText: t('ioStdAllDetected'),
          metaText: `${stdSet.size}/${importCandidate.standardDecks.length}`,
          isMaster: true,
          onChange: (next) =>
            onImportSelectionChange({
              ...normImp,
              standardIds: next ? importCandidate.standardDecks.map((d) => d.id) : [],
            }),
        })
      );
      const list = doc.createElement('div');
      list.className = 'share-check-list';
      for (const deck of importCandidate.standardDecks) {
        const { mainCount, summonCount } = getDeckCounts(deck.cards || {});
        const meta = summonCount > 0 ? `${mainCount}/16 · +${summonCount} Sum` : `${mainCount}/16`;
        list.appendChild(
          makeCheckRow({
            id: `io-imp-std-${deck.id}`,
            checked: stdSet.has(deck.id),
            labelText: deck.name,
            metaText: meta,
            onChange: (next) => {
              const nextSet = new Set(stdSet);
              if (next) nextSet.add(deck.id);
              else nextSet.delete(deck.id);
              onImportSelectionChange({
                ...normImp,
                standardIds: importCandidate.standardDecks.filter((d) => nextSet.has(d.id)).map((d) => d.id),
              });
            },
          })
        );
      }
      stdSection.appendChild(list);
      sectionsGrid.appendChild(stdSection);
    }

    // BO3 series present in candidate
    if (importCandidate.bo3Series.length > 0) {
      const bo3Section = doc.createElement('fieldset');
      bo3Section.className = 'share-section';
      const bo3Legend = doc.createElement('legend');
      bo3Legend.className = 'share-section-legend';
      bo3Legend.append(makeIcon(doc, 'view_column', 'share-sec-icon'), doc.createTextNode(t('shareSecBo3')));
      bo3Section.appendChild(bo3Legend);

      const bo3Set = new Set(normImp.bo3Ids);
      bo3Section.appendChild(
        makeCheckRow({
          id: 'io-imp-bo3-all',
          checked: bo3Set.size === importCandidate.bo3Series.length,
          indeterminate: bo3Set.size > 0 && bo3Set.size < importCandidate.bo3Series.length,
          labelText: t('ioBo3AllDetected'),
          metaText: `${bo3Set.size}/${importCandidate.bo3Series.length}`,
          isMaster: true,
          onChange: (next) =>
            onImportSelectionChange({
              ...normImp,
              bo3Ids: next ? importCandidate.bo3Series.map((b) => b.id) : [],
            }),
        })
      );
      const list = doc.createElement('div');
      list.className = 'share-check-list';
      for (const series of importCandidate.bo3Series) {
        const ready = series.decks.filter((d) => getDeckCounts(d).mainCount === 16).length;
        list.appendChild(
          makeCheckRow({
            id: `io-imp-bo3-${series.id}`,
            checked: bo3Set.has(series.id),
            labelText: series.name,
            subText: series.deckNames.join(' · '),
            metaText: `${ready}/3`,
            onChange: (next) => {
              const nextSet = new Set(bo3Set);
              if (next) nextSet.add(series.id);
              else nextSet.delete(series.id);
              onImportSelectionChange({
                ...normImp,
                bo3Ids: importCandidate.bo3Series.filter((b) => nextSet.has(b.id)).map((b) => b.id),
              });
            },
          })
        );
      }
      bo3Section.appendChild(list);
      sectionsGrid.appendChild(bo3Section);
    }

    children.push(sectionsGrid);
    totalImportSelected = countSelectedIoItems(normImp);
  }

  // Import footer
  const footer = doc.createElement('div');
  footer.className = 'share-modal-footer';

  const summaryRow = doc.createElement('div');
  summaryRow.className = 'share-summary-row';
  const summaryText = doc.createElement('span');
  summaryText.id = 'io-import-summary';
  summaryText.className = `share-selection-summary${totalImportSelected === 0 ? ' is-empty' : ''}`;
  summaryText.textContent = importCandidate
    ? (totalImportSelected === 0 ? t('shareSummaryEmpty') : t('shareSummaryCount', totalImportSelected))
    : '';
  summaryRow.append(summaryText, statusLive);

  const btnApply = doc.createElement('button');
  btnApply.type = 'button';
  btnApply.id = 'btn-import-json';
  btnApply.className = 'btn-primary share-action-btn';
  btnApply.disabled = !importCandidate || totalImportSelected === 0;
  btnApply.append(makeIcon(doc, 'check_circle', 'btn-icon'), doc.createTextNode(t('ioBtnImportSelected')));
  btnApply.addEventListener('click', () => {
    if (!importCandidate || totalImportSelected === 0) return;
    onApplyImport(importCandidate, normImp, importMode);
  });

  footer.append(summaryRow, btnApply);
  children.push(footer);

  containerEl.replaceChildren(...children);
}
