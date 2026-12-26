import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  sanitizeNote,
  sanitizeDiyPlan,
  findFirstFreeSlot,
  collectSourceCardDemands,
  generateDiyPlanEntries,
  addManualDiySlot,
  toggleDiySlotStatus,
  releaseDiySlot,
  updateDiySlotNote,
  clearDiyPlan,
  filterDiyPlan,
  escapeCsvCell,
  buildDiyPlanCsv,
  renderDiyPlanModal,
} from '../modules/diy-plan.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CARDS_PATH = path.resolve(__dirname, '../data/cards.json');
const cards = JSON.parse(fs.readFileSync(CARDS_PATH, 'utf8'));
const cardsById = new Map(cards.map((c) => [c.id, c]));

describe('sanitizeNote & sanitizeDiyPlan', () => {
  it('sanitizeNote strips ASCII control chars, trims, and enforces 40-char cap', () => {
    assert.equal(sanitizeNote(null), '');
    assert.equal(sanitizeNote(123), '');
    assert.equal(sanitizeNote('  hello\x00\x1F\x7F world  '), 'hello world');
    assert.equal(sanitizeNote('a'.repeat(55)), 'a'.repeat(40));
    assert.equal(sanitizeNote('  ' + 'x'.repeat(45) + '  '), 'x'.repeat(40));
  });

  it('sanitizeDiyPlan validates bounds, dedups first-wins, rejects unsafe/unknown cards, defaults status, and sorts ascending', () => {
    assert.deepEqual(sanitizeDiyPlan(undefined, cardsById), []);
    assert.deepEqual(sanitizeDiyPlan(null, cardsById), []);
    assert.deepEqual(sanitizeDiyPlan({}, cardsById), []);

    const raw = [
      { slot: 10, cardId: '002', status: 'invalid_status', note: '  Deck\x07 A  ' },
      { slot: 0, cardId: '001', status: 'planned', note: 'out of range low' },
      { slot: 121, cardId: '001', status: 'planned', note: 'out of range high' },
      { slot: 1.5, cardId: '001', status: 'planned', note: 'non integer' },
      { slot: 3, cardId: '__proto__', status: 'planned', note: 'unsafe' },
      { slot: 4, cardId: 'constructor', status: 'planned', note: 'unsafe' },
      { slot: 5, cardId: 'prototype', status: 'planned', note: 'unsafe' },
      { slot: 6, cardId: '999', status: 'planned', note: 'unknown card' },
      { slot: 2, cardId: '001', status: 'written', note: 'First wins' },
      { slot: 2, cardId: '003', status: 'planned', note: 'Duplicate slot ignored' },
      'not-an-object',
      null,
    ];

    const clean = sanitizeDiyPlan(raw, cardsById);
    assert.deepEqual(clean, [
      { slot: 2, cardId: '001', status: 'written', note: 'First wins' },
      { slot: 10, cardId: '002', status: 'planned', note: 'Deck A' },
    ]);
  });
});

describe('findFirstFreeSlot', () => {
  it('returns lowest unoccupied slot 1..120 or null when full', () => {
    assert.equal(findFirstFreeSlot([]), 1);
    assert.equal(
      findFirstFreeSlot([
        { slot: 1, cardId: '001', status: 'planned', note: '' },
        { slot: 2, cardId: '002', status: 'written', note: '' },
        { slot: 4, cardId: '003', status: 'planned', note: '' },
      ]),
      3
    );

    const fullPlan = Array.from({ length: 120 }, (_, i) => ({
      slot: i + 1,
      cardId: '001',
      status: 'planned',
      note: '',
    }));
    assert.equal(findFirstFreeSlot(fullPlan), null);
  });
});

describe('collectSourceCardDemands', () => {
  it('collects standard deck demands including missing linked_summons without duplicating already-present summons', () => {
    // '002' LOKI -> linked_summons: ['066']
    // '009' SKADI -> linked_summons: ['009.1']
    const standardDeckMap = {
      '002': 1,
      '009': 1,
      '066': 1, // already present in deck -> should remain 1
      '016': 2,
    };

    const demands = collectSourceCardDemands({
      source: 'standard',
      standardDeckMap,
      cards,
      cardsById,
    });

    assert.equal(demands['002'], 1);
    assert.equal(demands['009'], 1);
    assert.equal(demands['016'], 2);
    assert.equal(demands['066'], 1);
    assert.equal(demands['009.1'], 1); // auto-added missing linked summon
  });

  it('collects bo3 demands across 3 decks with per-deck linked_summons and deduplicated A+B+C sum', () => {
    const bo3Decks = [
      { '002': 1, '016': 2 }, // '002' triggers missing '066' (+1)
      { '002': 1, '016': 2, '066': 1 }, // '066' already in deck B -> stays 1
      { '018': 2, '009': 1 }, // '009' triggers missing '009.1' (+1)
    ];

    const demands = collectSourceCardDemands({
      source: 'bo3',
      bo3Decks,
      cards,
      cardsById,
    });

    assert.equal(demands['002'], 2);
    assert.equal(demands['016'], 4);
    assert.equal(demands['018'], 2);
    assert.equal(demands['009'], 1);
    assert.equal(demands['066'], 2);
    assert.equal(demands['009.1'], 1);
  });

  it('collects gross targets for missing source without double subtraction when passed to generateDiyPlanEntries', () => {
    const demandsAll = collectSourceCardDemands({
      source: 'missing',
      cards,
      cardsById,
      collectionFilter: 'all',
    });
    assert.equal(demandsAll['001'], 1);
    assert.equal(demandsAll['016'], 1);

    const demandsStd = collectSourceCardDemands({
      source: 'missing',
      cards,
      cardsById,
      collectionFilter: 'std-ready',
    });
    assert.equal(demandsStd['001'], 1); // Legend -> 1
    assert.equal(demandsStd['016'], 2); // Common -> 2

    const demandsBo3 = collectSourceCardDemands({
      source: 'missing',
      cards,
      cardsById,
      collectionFilter: 'bo3-ready',
    });
    assert.equal(demandsBo3['001'], 2); // Legend -> 2
    assert.equal(demandsBo3['016'], 4); // Common -> 4

    const demandsBoth = collectSourceCardDemands({
      source: 'missing',
      cards,
      cardsById,
      collectionFilter: 'both-ready',
    });
    assert.equal(demandsBoth['001'], 3); // Legend -> 3
    assert.equal(demandsBoth['016'], 6); // Common -> 6

    // Verify NO double subtraction when paired with generateDiyPlanEntries(ignoreOwned: true)
    // Suppose only 2 cards exist in a mini demands slice:
    // '016' (Common, std-ready target = 2) and player owns 1 official + 0 diy -> should add exactly 1!
    const miniDemands = { '016': demandsStd['016'] };
    const { nextPlan, addedCount, skippedOwnedCount } = generateDiyPlanEntries({
      plan: [],
      demands: miniDemands,
      officialMap: { '016': 1 },
      diyMap: {},
      ignoreOwned: true,
    });
    assert.equal(addedCount, 1);
    assert.equal(skippedOwnedCount, 1);
    assert.equal(nextPlan.length, 1);
    assert.equal(nextPlan[0].cardId, '016');
  });
});

describe('generateDiyPlanEntries', () => {
  it('respects ignoreOwned true vs false and already planned slots', () => {
    const existingPlan = [
      { slot: 1, cardId: '016', status: 'planned', note: 'keep' },
      { slot: 2, cardId: '018', status: 'written', note: 'done' },
    ];
    const demands = { '016': 4, '018': 2, '001': 1 };
    const officialMap = { '016': 1, '018': 0, '001': 1 };
    const diyMap = { '016': 1, '018': 1, '001': 0 };

    // ignoreOwned = true:
    // - '001': needed 1 - (1+0) - 0 planned = 0 (skip 1 owned)
    // - '016': needed 4 - (1+1) - 1 planned = 1 (skip 2 owned, add 1)
    // - '018': needed 2 - (0+1) - 0 planned = 1 (skip 1 owned, add 1)
    const resIgnore = generateDiyPlanEntries({
      plan: existingPlan,
      demands,
      officialMap,
      diyMap,
      ignoreOwned: true,
    });
    assert.equal(resIgnore.addedCount, 2);
    assert.equal(resIgnore.skippedOwnedCount, 4);
    assert.equal(resIgnore.skippedOverflowCount, 0);
    assert.deepEqual(
      resIgnore.nextPlan.filter((e) => e.slot > 2).map((e) => ({ slot: e.slot, cardId: e.cardId })),
      [
        { slot: 3, cardId: '016' },
        { slot: 4, cardId: '018' },
      ]
    );

    // ignoreOwned = false:
    // - '001': needed 1 - 0 inPlan = 1
    // - '016': needed 4 - 1 inPlan = 3
    // - '018': needed 2 - 1 inPlan = 1
    const resAll = generateDiyPlanEntries({
      plan: existingPlan,
      demands,
      officialMap,
      diyMap,
      ignoreOwned: false,
    });
    assert.equal(resAll.addedCount, 5);
    assert.equal(resAll.skippedOwnedCount, 0);
    assert.equal(resAll.nextPlan.length, 7);
  });

  it('caps at 120 slots and reports overflow accurately', () => {
    const nearlyFull = Array.from({ length: 118 }, (_, i) => ({
      slot: i + 1,
      cardId: '016',
      status: 'planned',
      note: '',
    }));

    const res = generateDiyPlanEntries({
      plan: nearlyFull,
      demands: { '001': 2, '002': 3 },
      officialMap: {},
      diyMap: {},
      ignoreOwned: true,
      maxSlots: 120,
    });

    assert.equal(res.addedCount, 2);
    assert.equal(res.skippedOverflowCount, 3);
    assert.equal(res.nextPlan.length, 120);
    assert.equal(res.nextPlan[118].slot, 119);
    assert.equal(res.nextPlan[119].slot, 120);
  });
});

describe('manual add, status toggle, release, note edit, and clear', () => {
  it('addManualDiySlot places on first free slot and rejects full / invalid_card', () => {
    const base = [{ slot: 1, cardId: '001', status: 'planned', note: '' }];
    const ok = addManualDiySlot(base, '002', cardsById, { note: '  Loki proxy  ' });
    assert.equal(ok.error, null);
    assert.deepEqual(ok.entry, { slot: 2, cardId: '002', status: 'planned', note: 'Loki proxy' });
    assert.equal(ok.nextPlan.length, 2);

    const invalid = addManualDiySlot(base, '999', cardsById);
    assert.equal(invalid.error, 'invalid_card');
    assert.equal(invalid.nextPlan.length, 1);

    const unsafe = addManualDiySlot(base, '__proto__', cardsById);
    assert.equal(unsafe.error, 'invalid_card');

    const fullPlan = Array.from({ length: 120 }, (_, i) => ({
      slot: i + 1,
      cardId: '001',
      status: 'planned',
      note: '',
    }));
    const full = addManualDiySlot(fullPlan, '002', cardsById);
    assert.equal(full.error, 'full');
    assert.equal(full.nextPlan.length, 120);
  });

  it('toggleDiySlotStatus and releaseDiySlot sync diyCollection and delete key at 0 without mutating inputs', () => {
    const plan = [
      { slot: 1, cardId: '001', status: 'planned', note: '' },
      { slot: 2, cardId: '002', status: 'written', note: '' },
    ];
    const diyCollection = { '002': 1 };

    // planned -> written: increments diyCollection['001']
    const t1 = toggleDiySlotStatus(plan, diyCollection, 1);
    assert.equal(t1.entry.status, 'written');
    assert.equal(t1.nextDiyCollection['001'], 1);
    assert.equal(t1.nextDiyCollection['002'], 1);
    // Input objects unchanged
    assert.equal(plan[0].status, 'planned');
    assert.equal(diyCollection['001'], undefined);

    // written -> planned: decrements and deletes key when reaching 0
    const t2 = toggleDiySlotStatus(t1.nextPlan, t1.nextDiyCollection, 1);
    assert.equal(t2.entry.status, 'planned');
    assert.equal('001' in t2.nextDiyCollection, false);

    // release written slot: removes slot and deletes key when reaching 0
    const rWritten = releaseDiySlot(plan, diyCollection, 2);
    assert.equal(rWritten.removed.slot, 2);
    assert.equal('002' in rWritten.nextDiyCollection, false);
    assert.equal(rWritten.nextPlan.length, 1);

    // release planned slot: removes slot without touching diyCollection
    const rPlanned = releaseDiySlot(plan, diyCollection, 1);
    assert.equal(rPlanned.removed.slot, 1);
    assert.equal(rPlanned.nextDiyCollection['002'], 1);
    assert.equal(rPlanned.nextPlan.length, 1);
  });

  it('updateDiySlotNote updates note safely and clearDiyPlan returns empty array', () => {
    const plan = [{ slot: 5, cardId: '001', status: 'planned', note: '' }];
    const updated = updateDiySlotNote(plan, 5, '  Test\nNote ' + 'x'.repeat(50));
    assert.equal(updated[0].note.length, 40);
    assert.equal(updated[0].note.includes('\n'), false);
    assert.equal(plan[0].note, '');
    assert.deepEqual(clearDiyPlan(), []);
  });
});

describe('filterDiyPlan & CSV export', () => {
  it('filters by status and search across name, RD, id, numeric_id, nfc_hex, #slot, and note', () => {
    const plan = [
      { slot: 1, cardId: '001', status: 'planned', note: 'Main aggro' }, // ODIN, 10010, 1A27
      { slot: 12, cardId: '002', status: 'written', note: 'Sideboard' }, // LOKI, 10020, 2427
    ];

    assert.equal(filterDiyPlan(plan, cardsById, { status: 'all', search: '' }).length, 2);
    assert.equal(filterDiyPlan(plan, cardsById, { status: 'planned', search: '' }).length, 1);
    assert.equal(filterDiyPlan(plan, cardsById, { status: 'written', search: '' }).length, 1);

    assert.equal(filterDiyPlan(plan, cardsById, { search: 'odin' })[0].slot, 1);
    assert.equal(filterDiyPlan(plan, cardsById, { search: 'RD: 002' })[0].slot, 12);
    assert.equal(filterDiyPlan(plan, cardsById, { search: '001' })[0].slot, 1);
    assert.equal(filterDiyPlan(plan, cardsById, { search: '10020' })[0].slot, 12);
    assert.equal(filterDiyPlan(plan, cardsById, { search: '1a27' })[0].slot, 1);
    assert.equal(filterDiyPlan(plan, cardsById, { search: '#012' })[0].slot, 12);
    assert.equal(filterDiyPlan(plan, cardsById, { search: 'aggro' })[0].slot, 1);
  });

  it('neutralizes CSV formula injection and formats RFC4180 CSV with expected header', () => {
    assert.equal(escapeCsvCell('=CMD()'), `"'=CMD()"`);
    assert.equal(escapeCsvCell('+1+1'), `"'+1+1"`);
    assert.equal(escapeCsvCell('-2+3'), `"'-2+3"`);
    assert.equal(escapeCsvCell('@SUM(A1)'), `"'@SUM(A1)"`);
    assert.equal(escapeCsvCell('\tbad'), `"'\tbad"`);
    assert.equal(escapeCsvCell('\rbad'), `"'\rbad"`);
    assert.equal(escapeCsvCell('a, "b"'), `"a, ""b"""`);

    const plan = [
      { slot: 1, cardId: '001', status: 'planned', note: '=HYPERLINK("http://evil")' },
      { slot: 2, cardId: '002', status: 'written', note: 'Deck A, "top"' },
    ];
    const csv = buildDiyPlanCsv(plan, cardsById);
    const lines = csv.trimEnd().split(/\r?\n/);

    assert.equal(lines[0], 'slot,status,rd_code,name,numeric_id,nfc_hex,note');
    assert.equal(lines[1], `#001,planned,RD: 001,ODIN,10010,1A27,"'=HYPERLINK(""http://evil"")"`);
    assert.equal(lines[2], `#002,written,RD: 002,LOKI,10020,2427,"Deck A, ""top"""`);
  });
});

describe('renderDiyPlanModal DOM integration', () => {
  function createModalMockContainer() {
    class MockEl {
      constructor(tag) {
        this.nodeType = 1;
        this.tagName = String(tag).toUpperCase();
        this.childNodes = [];
        this.attrs = new Map();
        this.dataset = {};
        this.listeners = new Map();
        this._classes = new Set();
        this.hidden = false;
        this.checked = false;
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
        if (k === 'class') this.className = v;
      }
      getAttribute(k) {
        return this.attrs.get(k) ?? null;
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
      findAllByClass(cls, out = []) {
        if (this.classList.contains(cls)) out.push(this);
        for (const c of this.children) c.findAllByClass(cls, out);
        return out;
      }
    }

    const doc = {
      createElement: (tag) => new MockEl(tag),
      createTextNode: (txt) => ({ nodeType: 3, textContent: String(txt ?? '') }),
    };
    const container = new MockEl('div');
    container.ownerDocument = doc;
    return container;
  }

  it('renders dialog controls, defaults ignoreOwned=true, filters rows, and wires clear/export/print callbacks', () => {
    const container = createModalMockContainer();
    let cleared = false;
    let exportedCsv = '';

    renderDiyPlanModal(container, {
      plan: [
        { slot: 1, cardId: '001', status: 'planned', note: 'Aggro' },
        { slot: 2, cardId: '002', status: 'written', note: 'Tech' },
      ],
      cards,
      cardsById,
      t: (k, ...args) => {
        if (k === 'diyPlanSlotsUsed') return `${args[0]} / ${args[1]} slots`;
        return k;
      },
      onRequestClear: () => { cleared = true; },
      onExportCsv: (csv) => { exportedCsv = csv; },
    });

    assert.ok(container.findById('diy-plan-title'));
    assert.equal(container.findById('diy-plan-slots-used').textContent, '2 / 120 slots');
    assert.equal(container.findById('diy-gen-ignore-owned').checked, true);
    assert.ok(container.findById('diy-manual-card-select').children.length === cards.length);

    const rows = container.findAllByClass('diy-plan-row');
    assert.equal(rows.length, 2);
    assert.equal(rows[0].hidden, false);
    assert.equal(rows[1].hidden, false);

    // Search filters rows live
    const search = container.findById('diy-plan-search');
    search.value = '1A27';
    search.dispatch('input');
    assert.equal(rows[0].hidden, false);
    assert.equal(rows[1].hidden, true);

    // Note input enforces maxLength 40
    const noteInputs = container.findAllByClass('diy-note-input');
    assert.equal(noteInputs[0].maxLength, 40);

    // Footer buttons wired
    container.findById('btn-diy-export-csv').dispatch('click');
    assert.match(exportedCsv, /^slot,status,rd_code,name,numeric_id,nfc_hex,note/);
    container.findById('btn-diy-clear-plan').dispatch('click');
    assert.equal(cleared, true);
    assert.ok(container.findById('btn-diy-print-tech'));
    assert.ok(container.findById('btn-diy-print-proxies'));
  });
});

