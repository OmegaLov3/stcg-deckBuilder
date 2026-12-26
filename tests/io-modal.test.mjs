import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  createCurrentViewExportSelection,
  normalizeExportSelection,
  selectAllExportItems,
  clearAllExportItems,
  countSelectedIoItems,
  isFullProfileExportSelection,
  buildSelectedExportPayload,
  parseImportCandidate,
  createDefaultImportSelection,
  normalizeImportSelection,
  renderIoModal,
} from '../modules/io-modal.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CARDS_PATH = path.resolve(__dirname, '../data/cards.json');
const cards = JSON.parse(fs.readFileSync(CARDS_PATH, 'utf8'));
const cardsById = new Map(cards.map((c) => [c.id, c]));

const isSummon = (card) => card.type.includes('summon');
function getDeckCounts(deckMap) {
  let mainCount = 0;
  let summonCount = 0;
  let totalPower = 0;
  for (const [id, qty] of Object.entries(deckMap || {})) {
    const card = cardsById.get(String(id));
    if (!card || qty <= 0) continue;
    totalPower += (card.power || 0) * qty;
    if (isSummon(card)) summonCount += qty;
    else mainCount += qty;
  }
  return { mainCount, summonCount, totalPower };
}

describe('Export selection presets & normalization', () => {
  const collections = [
    { id: 'main', name: 'My Collection', cards: { '001': 1 }, diyCollection: { '002': 1 } },
    { id: 'col_2', name: 'Trade Binder', cards: { '016': 3 }, diyCollection: {} },
  ];
  const library = [
    { id: 'd1', name: 'Odin Control', cards: { '001': 1, '016': 2 } },
    { id: 'd2', name: 'Thor Rush', cards: { '003': 1, '018': 2 } },
  ];
  const bo3Library = [
    { id: 'b1', name: 'Lineup A', deckNames: ['A1', 'A2', 'A3'], decks: [{ '001': 1 }, {}, {}] },
  ];
  const diyPlan = [{ slot: 1, cardId: '004', status: 'planned', note: 'Test' }];

  it('pre-selects the active view accurately', () => {
    const std = createCurrentViewExportSelection({
      format: 'standard',
      activeLibraryId: 'd2',
      collections,
      library,
      bo3Library,
      diyPlan,
    });
    assert.deepEqual(std.standardIds, ['d2']);
    assert.equal(std.official, false);

    const bo3 = createCurrentViewExportSelection({
      format: 'bo3',
      activeBo3LibraryId: 'b1',
      collections,
      library,
      bo3Library,
      diyPlan,
    });
    assert.deepEqual(bo3.bo3Ids, ['b1']);

    const col = createCurrentViewExportSelection({
      format: 'collection',
      activeCollectionView: 'col_2',
      collections,
      library,
      bo3Library,
      diyPlan,
    });
    assert.equal(col.collectionId, 'col_2');
    assert.equal(col.official, true);
    assert.equal(col.diyStock, true);
    assert.equal(col.diyPlan, true);
  });

  it('selectAll / clearAll / normalize handle unknown IDs and detect full profile', () => {
    const all = selectAllExportItems('main', { collections, library, bo3Library });
    assert.equal(countSelectedIoItems(all), 8);
    assert.equal(isFullProfileExportSelection(all, { library, bo3Library }), true);

    const none = clearAllExportItems('main', { collections, library, bo3Library });
    assert.equal(countSelectedIoItems(none), 0);
    assert.equal(isFullProfileExportSelection(none, { library, bo3Library }), false);

    const clean = normalizeExportSelection(
      { collectionId: 'missing', official: 1, standardIds: ['d2', 'ghost'], bo3Ids: ['ghost'] },
      { collections, library, bo3Library }
    );
    assert.equal(clean.collectionId, 'main');
    assert.equal(clean.official, true);
    assert.deepEqual(clean.standardIds, ['d2']);
    assert.deepEqual(clean.bo3Ids, []);
  });
});

describe('buildSelectedExportPayload & parseImportCandidate', () => {
  const collections = [
    { id: 'main', name: 'Main Col', cards: { '001': 2 }, diyCollection: { '002': 1 } },
  ];
  const library = [
    { id: 'd1', name: 'Deck 1', cards: { '001': 1, '016': 2 } },
    { id: 'd2', name: 'Deck 2', cards: { '003': 1 } },
  ];
  const bo3Library = [
    { id: 'b1', name: 'Series 1', deckNames: ['S1', 'S2', 'S3'], decks: [{ '001': 1 }, { '002': 1 }, { '003': 1 }] },
  ];
  const diyPlan = [{ slot: 1, cardId: '004', status: 'written', note: 'Proxy' }];

  it('exports full profile, single deck, collection-only, and custom granular bundles cleanly', () => {
    const empty = buildSelectedExportPayload({
      selection: clearAllExportItems('main', { collections, library, bo3Library }),
      collections,
      library,
      bo3Library,
      diyPlan,
    });
    assert.equal(empty, null);

    const full = buildSelectedExportPayload({
      selection: selectAllExportItems('main', { collections, library, bo3Library }),
      collections,
      library,
      bo3Library,
      diyPlan,
      activeLibraryId: 'd1',
      activeBo3LibraryId: 'b1',
      includeDiyInFeasibility: true,
    });
    assert.equal(full.schemaVersion, 2);
    assert.equal(full.library.length, 2);
    assert.equal(full.bo3Library.length, 1);
    assert.deepEqual(full.collection, { '001': 2 });
    assert.deepEqual(full.diyCollection, { '002': 1 });
    assert.equal(full.diyPlan.length, 1);

    const singleDeck = buildSelectedExportPayload({
      selection: { collectionId: 'main', official: false, diyStock: false, diyPlan: false, standardIds: ['d2'], bo3Ids: [] },
      collections,
      library,
      bo3Library,
      diyPlan,
    });
    assert.equal(singleDeck.type, 'deck');
    assert.equal(singleDeck.name, 'Deck 2');

    const colOnly = buildSelectedExportPayload({
      selection: { collectionId: 'main', official: true, diyStock: true, diyPlan: false, standardIds: [], bo3Ids: [] },
      collections,
      library,
      bo3Library,
      diyPlan,
    });
    assert.equal(colOnly.type, 'collection');
    assert.deepEqual(colOnly.collection, { '001': 2 });
    assert.deepEqual(colOnly.diyCollection, { '002': 1 });

    const bundle = buildSelectedExportPayload({
      selection: { collectionId: 'main', official: false, diyStock: true, diyPlan: true, standardIds: ['d1'], bo3Ids: ['b1'] },
      collections,
      library,
      bo3Library,
      diyPlan,
    });
    assert.equal(bundle.type, 'bundle');
    assert.equal(bundle.collection, undefined);
    assert.deepEqual(bundle.diyCollection, { '002': 1 });
    assert.equal(bundle.diyPlan.length, 1);
    assert.equal(bundle.library.length, 1);
    assert.equal(bundle.bo3Library.length, 1);
  });

  it('parses and sanitizes v2 full, bundle, single deck, and legacy payloads', () => {
    const candidate = parseImportCandidate(
      {
        schemaVersion: 2,
        collection: { '001': 5, '999': 9, __proto__: 3 },
        diyCollection: { '002': 2, constructor: 4 },
        diyPlan: [
          { slot: 1, cardId: '004', status: 'written', note: 'OK\x00note' },
          { slot: 121, cardId: '001', status: 'planned', note: 'Out of bounds' },
        ],
        library: [{ id: 'd1', name: 'Safe Deck', cards: { '001': 1, '016': 2 } }],
        bo3Library: [{ id: 'b1', name: 'Safe BO3', deckNames: ['A', 'B', 'C'], decks: [{ '001': 1 }, {}, {}] }],
      },
      cardsById
    );
    assert.ok(candidate);
    assert.deepEqual(candidate.officialCards, { '001': 5 });
    assert.deepEqual(candidate.diyStockCards, { '002': 2 });
    assert.equal(candidate.diyPlan.length, 1);
    assert.equal(candidate.diyPlan[0].note, 'OKnote');
    assert.equal(candidate.standardDecks.length, 1);
    assert.equal(candidate.bo3Series.length, 1);

    const defSel = createDefaultImportSelection(candidate);
    assert.equal(defSel.official, true);
    assert.equal(defSel.diyStock, true);
    assert.equal(defSel.diyPlan, true);
    assert.deepEqual(defSel.standardIds, ['d1']);
    assert.deepEqual(defSel.bo3Ids, ['b1']);

    const norm = normalizeImportSelection({ official: true, standardIds: ['d1', 'nope'] }, candidate);
    assert.equal(norm.official, true);
    assert.equal(norm.diyStock, false);
    assert.deepEqual(norm.standardIds, ['d1']);

    const single = parseImportCandidate({ type: 'deck', name: 'Solo', cards: { '003': 1 } }, cardsById);
    assert.ok(single);
    assert.equal(single.standardDecks.length, 1);
    assert.equal(single.hasOfficial, false);

    assert.equal(parseImportCandidate({ foo: 'bar' }, cardsById), null);
  });
});

describe('renderIoModal DOM integration', () => {
  function createMockContainer() {
    class MockEl {
      constructor(tag) {
        this.nodeType = 1;
        this.tagName = String(tag).toUpperCase();
        this.childNodes = [];
        this.attrs = new Map();
        this.listeners = new Map();
        this._classes = new Set();
        this.hidden = false;
        this.checked = false;
        this.indeterminate = false;
        this.disabled = false;
        this.readOnly = false;
        this.value = '';
        this.classList = {
          add: (...xs) => xs.forEach((x) => x && this._classes.add(x)),
          remove: (...xs) => xs.forEach((x) => this._classes.delete(x)),
          contains: (x) => this._classes.has(x),
          toggle: (x, f) => {
            const next = f === undefined ? !this._classes.has(x) : Boolean(f);
            if (next) this._classes.add(x);
            else this._classes.delete(x);
            return next;
          },
        };
      }
      set className(v) {
        this._classes = new Set(String(v || '').split(/\s+/).filter(Boolean));
      }
      get className() {
        return [...this._classes].join(' ');
      }
      set id(v) {
        this.attrs.set('id', String(v));
      }
      get id() {
        return this.attrs.get('id') || '';
      }
      get children() {
        return this.childNodes.filter((n) => n.nodeType === 1);
      }
      set textContent(v) {
        this.childNodes = v ? [{ nodeType: 3, textContent: String(v) }] : [];
      }
      get textContent() {
        return this.childNodes.map((n) => n.textContent).join('');
      }
      setAttribute(k, v) {
        this.attrs.set(k, String(v));
      }
      getAttribute(k) {
        return this.attrs.get(k) ?? null;
      }
      removeAttribute(k) {
        this.attrs.delete(k);
      }
      appendChild(n) {
        this.childNodes.push(n);
        return n;
      }
      append(...ns) {
        ns.forEach((n) => this.appendChild(n));
      }
      replaceChildren(...ns) {
        this.childNodes = [];
        this.append(...ns);
      }
      addEventListener(ev, fn) {
        if (!this.listeners.has(ev)) this.listeners.set(ev, []);
        this.listeners.get(ev).push(fn);
      }
      dispatch(ev) {
        for (const fn of this.listeners.get(ev) || []) fn({ target: this });
      }
      findById(id) {
        if (this.id === id) return this;
        for (const c of this.children) {
          const hit = c.findById(id);
          if (hit) return hit;
        }
        return null;
      }
    }

    const doc = {
      createElement: (tag) => new MockEl(tag),
      createTextNode: (txt) => ({ nodeType: 3, textContent: String(txt ?? '') }),
    };
    const root = new MockEl('div');
    root.ownerDocument = doc;
    return root;
  }

  it('renders Export tab checkboxes and switches cleanly to Import tab with candidate preview', () => {
    const container = createMockContainer();
    const collections = [{ id: 'main', name: 'My Collection', cards: { '001': 1 }, diyCollection: {} }];
    const library = [{ id: 'd1', name: 'Deck One', cards: { '001': 1 } }];
    const bo3Library = [{ id: 'b1', name: 'Series One', deckNames: ['A', 'B', 'C'], decks: [{}, {}, {}] }];

    let switchedTab = '';
    renderIoModal(container, {
      activeTab: 'export',
      exportSelection: { collectionId: 'main', official: true, diyStock: false, diyPlan: false, standardIds: ['d1'], bo3Ids: [] },
      collections,
      library,
      bo3Library,
      diyPlan: [],
      getDeckCounts,
      onTabChange: (tab) => { switchedTab = tab; },
    });

    assert.equal(container.findById('io-exp-col-all').indeterminate, true);
    assert.ok(container.findById('io-exp-missing'));
    assert.ok(container.findById('io-exp-surplus'));
    assert.ok(container.findById('io-exp-diy-all'));
    assert.equal(container.findById('btn-download-json').disabled, false);
    assert.equal(container.findById('btn-copy-io').disabled, false);
    container.findById('io-tab-import').dispatch('click');
    assert.equal(switchedTab, 'import');

    const candidate = parseImportCandidate(
      {
        schemaVersion: 2,
        collection: { '001': 2 },
        library: [{ id: 'd1', name: 'Imported Deck', cards: { '003': 1 } }],
      },
      cardsById
    );
    let appliedCount = 0;
    renderIoModal(container, {
      activeTab: 'import',
      importCandidate: candidate,
      importSelection: createDefaultImportSelection(candidate),
      onApplyImport: (_cand, sel) => { appliedCount = countSelectedIoItems(sel); },
    });

    const btnImp = container.findById('btn-import-json');
    assert.equal(btnImp.disabled, false);
    btnImp.dispatch('click');
    assert.equal(appliedCount, 2);
  });
});
