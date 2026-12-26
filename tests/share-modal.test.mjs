import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  sanitizeShareName,
  sanitizeShareCardMap,
  toBase64UrlUtf8,
  createCurrentViewShareSelection,
  normalizeShareSelection,
  selectAllShareItems,
  clearAllShareItems,
  countSelectedShareItems,
  encodeShareBundle,
  encodeShareBundleAsync,
  parseShareUrlHash,
  parseShareUrlHashAsync,
  buildSharedInstanceCollections,
  buildShareDiscordText,
  renderShareModal,
} from '../modules/share-modal.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CARDS_PATH = path.resolve(__dirname, '../data/cards.json');
const cards = JSON.parse(fs.readFileSync(CARDS_PATH, 'utf8'));
const cardsById = new Map(cards.map((c) => [c.id, c]));

const rdNum = (id) => parseFloat(String(id)) || 0;
const isSummon = (card) => card.type.includes('summon');
const isLegend = (card) => card.rarity === 'legend';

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

describe('Share selection presets & normalization', () => {
  const collections = [
    { id: 'main', name: 'My Collection' },
    { id: 'col_2', name: 'Trade Binder' },
  ];
  const library = [
    { id: 'deck_1', name: 'Odin Control', cards: { '001': 1, '016': 2 } },
    { id: 'deck_2', name: 'Thor Rush', cards: { '003': 1, '018': 2 } },
  ];
  const bo3Library = [
    {
      id: 'bo3_1',
      name: 'Tournament Lineup A',
      deckNames: ['Slot A1', 'Slot A2', 'Slot A3'],
      decks: [{ '001': 1 }, { '002': 1 }, { '003': 1 }],
    },
    {
      id: 'bo3_2',
      name: 'Tournament Lineup B',
      deckNames: ['Slot B1', 'Slot B2', 'Slot B3'],
      decks: [{ '004': 1 }, { '005': 1 }, { '006': 1 }],
    },
  ];

  it('pre-selects the active view accurately across Standard, BO3, Owned, Missing, and Surplus', () => {
    const stdSel = createCurrentViewShareSelection({
      format: 'standard',
      activeLibraryId: 'deck_2',
      collections,
      library,
      bo3Library,
    });
    assert.deepEqual(stdSel.standardIds, ['deck_2']);
    assert.equal(countSelectedShareItems(stdSel), 1);

    const bo3Sel = createCurrentViewShareSelection({
      format: 'bo3',
      activeBo3LibraryId: 'bo3_2',
      collections,
      library,
      bo3Library,
    });
    assert.deepEqual(bo3Sel.bo3Ids, ['bo3_2']);
    assert.equal(countSelectedShareItems(bo3Sel), 1);

    const missingSel = createCurrentViewShareSelection({
      format: 'collection',
      activeCollectionView: '__missing__',
      collections,
      library,
      bo3Library,
    });
    assert.equal(missingSel.missing, true);
    assert.equal(missingSel.owned, false);
    assert.equal(missingSel.surplus, false);

    const surplusSel = createCurrentViewShareSelection({
      format: 'collection',
      activeCollectionView: '__surplus__',
      collections,
      library,
      bo3Library,
    });
    assert.equal(surplusSel.surplus, true);

    const customColSel = createCurrentViewShareSelection({
      format: 'collection',
      activeCollectionView: 'col_2',
      collections,
      library,
      bo3Library,
    });
    assert.equal(customColSel.collectionId, 'col_2');
    assert.equal(customColSel.owned, true);
  });

  it('supports selectAll, clearAll, and filters unknown deck/series IDs safely', () => {
    const all = selectAllShareItems('col_2', { collections, library, bo3Library });
    assert.equal(all.collectionId, 'col_2');
    assert.equal(all.owned, true);
    assert.equal(all.missing, true);
    assert.equal(all.surplus, true);
    assert.deepEqual(all.standardIds, ['deck_1', 'deck_2']);
    assert.deepEqual(all.bo3Ids, ['bo3_1', 'bo3_2']);
    assert.equal(countSelectedShareItems(all), 7);

    const none = clearAllShareItems('col_2', { collections, library, bo3Library });
    assert.equal(countSelectedShareItems(none), 0);

    const cleaned = normalizeShareSelection(
      {
        collectionId: 'nonexistent',
        owned: 1,
        standardIds: ['deck_2', 'ghost_deck', 'deck_2'],
        bo3Ids: ['ghost_bo3', 'bo3_1'],
      },
      { collections, library, bo3Library }
    );
    assert.equal(cleaned.collectionId, 'main');
    assert.equal(cleaned.owned, true);
    assert.deepEqual(cleaned.standardIds, ['deck_2']);
    assert.deepEqual(cleaned.bo3Ids, ['bo3_1']);
  });
});

describe('Share URL encoding, decoding & backward compatibility', () => {
  const library = [
    { id: 'deck_1', name: 'Odin Control', cards: { '001': 1, '009.1': 1, '016': 2 } },
    { id: 'deck_2', name: 'Thor Rush', cards: { '003': 1, '018': 2 } },
  ];
  const bo3Library = [
    {
      id: 'bo3_1',
      name: 'Worlds BO3',
      deckNames: ['Aggro', 'Mid', 'Control'],
      decks: [{ '001': 1 }, { '002': 1, '066': 1 }, { '003': 1 }],
    },
  ];

  it('round-trips arbitrary granular selections (Owned + Surplus + 1 Standard + 1 BO3) via #share=v3...', () => {
    const encoded = encodeShareBundle({
      selection: {
        collectionId: 'main',
        owned: true,
        missing: false,
        surplus: true,
        standardIds: ['deck_1'],
        bo3Ids: ['bo3_1'],
      },
      collectionName: 'Michel Main',
      ownedMap: { '001': 2, '016': 5 },
      missingMap: { '004': 1 },
      surplusMap: { '016': 1 },
      library,
      bo3Library,
      cardsById,
      rdNum,
    });

    assert.ok(encoded.startsWith('v3.'));

    const parsed = parseShareUrlHash(`#share=${encoded}`, { cardsById });
    assert.ok(parsed);
    assert.equal(parsed.collectionName, 'Michel Main');
    assert.equal(parsed.hasCollection, true);
    assert.equal(parsed.hasOwned, true);
    assert.equal(parsed.hasMissing, false);
    assert.equal(parsed.hasSurplus, true);
    assert.deepEqual(parsed.ownedCards, { '001': 2, '016': 5 });
    assert.deepEqual(parsed.missingCards, {});
    assert.deepEqual(parsed.surplusCards, { '016': 1 });

    assert.equal(parsed.hasDecks, true);
    assert.equal(parsed.hasStandard, true);
    assert.equal(parsed.hasBo3, true);
    assert.equal(parsed.standardDecks.length, 1);
    assert.equal(parsed.standardDecks[0].name, 'Odin Control');
    assert.deepEqual(parsed.standardDecks[0].cards, { '001': 1, '009.1': 1, '016': 2 });

    assert.equal(parsed.bo3Series.length, 1);
    assert.equal(parsed.bo3Series[0].name, 'Worlds BO3');
    assert.deepEqual(parsed.bo3Series[0].deckNames, ['Aggro', 'Mid', 'Control']);
    assert.deepEqual(parsed.bo3Series[0].decks[1], { '002': 1, '066': 1 });

    const sharedCols = buildSharedInstanceCollections(parsed, (k, name) => `${k}:${name}`);
    assert.equal(sharedCols.length, 2);
    assert.equal(sharedCols[0].id, 'shared_owned');
    assert.equal(sharedCols[1].id, 'shared_surplus');
  });

  it('preserves backward compatibility with v2 (#deck=v2...) and legacy (#deck=<b64>) links', () => {
    const v2Std = `v2.${toBase64UrlUtf8(JSON.stringify({ v: 2, f: 'std', n: 'Old Link Deck', c: '001:1,016:2' }))}`;
    const parsedV2Std = parseShareUrlHash(`#deck=${v2Std}`, { cardsById });
    assert.ok(parsedV2Std);
    assert.equal(parsedV2Std.hasCollection, false);
    assert.equal(parsedV2Std.hasStandard, true);
    assert.equal(parsedV2Std.hasBo3, false);
    assert.equal(parsedV2Std.standardDecks[0].name, 'Old Link Deck');
    assert.deepEqual(parsedV2Std.standardDecks[0].cards, { '001': 1, '016': 2 });

    const v2Bo3 = `v2.${toBase64UrlUtf8(
      JSON.stringify({ v: 2, f: 'bo3', sn: 'Old BO3', dn: ['D1', 'D2', 'D3'], d: ['001:1', '002:1', '003:1'] })
    )}`;
    const parsedV2Bo3 = parseShareUrlHash(`#deck=${v2Bo3}`, { cardsById });
    assert.ok(parsedV2Bo3);
    assert.equal(parsedV2Bo3.hasBo3, true);
    assert.equal(parsedV2Bo3.bo3Series[0].name, 'Old BO3');

    const legacy = toBase64UrlUtf8(
      JSON.stringify({ format: 'standard', decks: { standard: { '001': 1, __proto__: 9 } }, deckNames: { standard: 'V1' } })
    );
    const parsedLegacy = parseShareUrlHash(`#deck=${legacy}`, { cardsById });
    assert.ok(parsedLegacy);
    assert.equal(parsedLegacy.standardDecks[0].name, 'V1');
    assert.deepEqual(parsedLegacy.standardDecks[0].cards, { '001': 1 });
  });

  it('sanitizes malicious keys, unknown cards, control chars, and rejects empty or oversized payloads', () => {
    assert.equal(sanitizeShareName('  Evil\x00\x1FName' + 'X'.repeat(50)), ('EvilName' + 'X'.repeat(50)).slice(0, 40));
    assert.deepEqual(
      sanitizeShareCardMap({ '001': 1500, '999': 2, constructor: 3, prototype: 4, '016': -2 }, cardsById, 999),
      { '001': 999 }
    );

    assert.equal(encodeShareBundle({ selection: { owned: false, missing: false, surplus: false, standardIds: [], bo3Ids: [] } }), '');
    assert.equal(parseShareUrlHash('#other=123', { cardsById }), null);
    assert.equal(parseShareUrlHash('#share=v3.not-valid-base64!!!', { cardsById }), null);

    const emptyBundle = `v3.${toBase64UrlUtf8(JSON.stringify({ v: 3 }))}`;
    assert.equal(parseShareUrlHash(`#share=${emptyBundle}`, { cardsById }), null);
    assert.equal(parseShareUrlHash(`#share=${'a'.repeat(200)}`, { cardsById, maxBytes: 50 }), null);
  });

  it('produces significantly shorter v4/z4 links and round-trips full collections and mixed bundles', async () => {
    // 1. Standard 16-card deck
    const stdDeck = [
      {
        id: 'deck_1',
        name: 'Odin Control',
        cards: { '001': 1, '003': 1, '004': 1, '009': 1, '016': 2, '018': 2, '019': 2, '020': 2, '026': 2, '028': 2 },
      },
    ];
    const stdSel = { collectionId: 'main', owned: false, missing: false, surplus: false, standardIds: ['deck_1'], bo3Ids: [] };
    const v3Std = encodeShareBundle({ selection: stdSel, library: stdDeck, cardsById, rdNum });
    const v4Std = await encodeShareBundleAsync({ selection: stdSel, library: stdDeck, cardsById, rdNum });

    assert.ok(v4Std.startsWith('v4.') || v4Std.startsWith('z4.'));
    assert.ok(v4Std.length < v3Std.length * 0.5, `Expected v4/z4 (${v4Std.length}) < 50% of v3 (${v3Std.length})`);
    const parsedStd = await parseShareUrlHashAsync(`#share=${v4Std}`, { cardsById, rdNum });
    assert.ok(parsedStd);
    assert.equal(parsedStd.standardDecks[0].name, 'Odin Control');
    assert.deepEqual(parsedStd.standardDecks[0].cards, stdDeck[0].cards);

    // 2. Full 120-card collection + BO3 + Standard
    const ownedMap = {};
    cards.forEach((c, i) => { ownedMap[c.id] = (i % 4) + 1; });
    const fullSel = { collectionId: 'main', owned: true, missing: true, surplus: true, standardIds: ['deck_1'], bo3Ids: ['bo3_1'] };
    const v3Full = encodeShareBundle({
      selection: fullSel,
      collectionName: 'My Collection',
      ownedMap,
      missingMap: { '002': 1 },
      surplusMap: { '016': 2, '018': 1 },
      library: stdDeck,
      bo3Library,
      cardsById,
      rdNum,
    });
    const v4Full = await encodeShareBundleAsync({
      selection: fullSel,
      collectionName: 'My Collection',
      ownedMap,
      missingMap: { '002': 1 },
      surplusMap: { '016': 2, '018': 1 },
      library: stdDeck,
      bo3Library,
      cardsById,
      rdNum,
    });

    assert.ok(v4Full.startsWith('v4.') || v4Full.startsWith('z4.'));
    assert.ok(v4Full.length < v3Full.length * 0.5, `Expected v4/z4 (${v4Full.length}) < 50% of v3 (${v3Full.length})`);
    const parsedFull = await parseShareUrlHashAsync(`#share=${v4Full}`, { cardsById, rdNum });
    assert.ok(parsedFull);
    assert.deepEqual(parsedFull.ownedCards, ownedMap);
    assert.deepEqual(parsedFull.missingCards, { '002': 1 });
    assert.deepEqual(parsedFull.surplusCards, { '016': 2, '018': 1 });
    assert.equal(parsedFull.standardDecks[0].name, 'Odin Control');
    assert.equal(parsedFull.bo3Series[0].name, 'Worlds BO3');
  });
});

describe('Discord text formatter (buildShareDiscordText)', () => {
  it('formats any selected combination of Owned, Missing, Surplus, individual Standard decks, and BO3 series', () => {
    const text = buildShareDiscordText({
      selection: {
        collectionId: 'main',
        owned: false,
        missing: true,
        surplus: true,
        standardIds: ['d2'],
        bo3Ids: ['b1'],
      },
      collectionName: 'Main',
      ownedMap: { '001': 1 },
      missingMap: { '003': 1 },
      surplusMap: { '016': 2 },
      library: [
        { id: 'd1', name: 'Ignored Deck', cards: { '001': 1 } },
        { id: 'd2', name: 'Chosen Deck', cards: { '002': 1, '066': 1 } },
      ],
      bo3Library: [
        {
          id: 'b1',
          name: 'Cup Lineup',
          deckNames: ['Alpha', 'Beta', 'Gamma'],
          decks: [{ '001': 1 }, {}, {}],
        },
      ],
      cardsById,
      rdNum,
      isSummon,
      isLegend,
      getDeckCounts,
      t: (k, arg) => {
        if (k === 'shareDiscordMissingTitle') return `${arg} - Missing`;
        if (k === 'shareDiscordSurplusTitle') return `${arg} - Surplus`;
        if (k === 'shareDiscordEmpty') return 'Empty';
        if (k === 'legendLabel') return 'Legend';
        if (k === 'commonLabel') return 'Common';
        return k;
      },
    });

    assert.equal(text.includes('Ignored Deck'), false);
    assert.match(text, /\*\*STCG: Ragnarok — Main - Missing\*\*/);
    assert.match(text, /\[RD: 003\] THOR/);
    assert.match(text, /\*\*STCG: Ragnarok — Main - Surplus\*\*/);
    assert.match(text, /\+2× \[RD: 016\]/);
    assert.match(text, /\*\*Chosen Deck\*\*/);
    assert.match(text, /\*Summon:\*/);
    assert.match(text, /\*\*STCG: Ragnarok — BO3: Cup Lineup\*\*/);
    assert.match(text, /\*\*Alpha\*\*/);
  });
});

describe('renderShareModal DOM integration', () => {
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
      async dispatchAsync(ev) {
        for (const fn of this.listeners.get(ev) || []) {
          await fn({ target: this });
        }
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

  it('renders checkboxes, disables share buttons when empty, sets indeterminate states, and handles Link & Discord copy', async () => {
    const container = createMockContainer();
    const collections = [{ id: 'main', name: 'My Collection' }];
    const library = [
      { id: 'd1', name: 'Deck One', cards: { '001': 1 } },
      { id: 'd2', name: 'Deck Two', cards: { '002': 1 } },
    ];
    const bo3Library = [
      { id: 'b1', name: 'Series One', deckNames: ['A', 'B', 'C'], decks: [{}, {}, {}] },
    ];

    // 1. Empty selection -> both action buttons disabled
    renderShareModal(container, {
      selection: { collectionId: 'main', owned: false, missing: false, surplus: false, standardIds: [], bo3Ids: [] },
      collections,
      library,
      bo3Library,
      getDeckCounts,
    });
    assert.equal(container.findById('btn-share-copy-link').disabled, true);
    assert.equal(container.findById('btn-share-copy-discord').disabled, true);

    // 2. Partial selection -> buttons enabled, master checkboxes reflect indeterminate
    let lastLinkSel = null;
    let lastDiscordSel = null;
    renderShareModal(container, {
      selection: {
        collectionId: 'main',
        owned: true,
        missing: false,
        surplus: false,
        standardIds: ['d1'],
        bo3Ids: ['b1'],
      },
      collections,
      library,
      bo3Library,
      getDeckCounts,
      onCopyLink: async (sel) => {
        lastLinkSel = sel;
        return { ok: true, text: 'https://stcg.michel.re/#share=v3.abc' };
      },
      onCopyDiscord: async (sel) => {
        lastDiscordSel = sel;
        return { ok: true, text: '**Discord**' };
      },
    });

    assert.equal(container.findById('share-col-all').indeterminate, true);
    assert.equal(container.findById('share-std-all').indeterminate, true);
    assert.equal(container.findById('share-bo3-all').checked, true);
    assert.equal(container.findById('share-bo3-all').indeterminate, false);

    const btnLink = container.findById('btn-share-copy-link');
    const btnDiscord = container.findById('btn-share-copy-discord');
    assert.equal(btnLink.disabled, false);
    assert.equal(btnDiscord.disabled, false);

    await btnLink.dispatchAsync('click');
    assert.ok(lastLinkSel);
    assert.deepEqual(lastLinkSel.standardIds, ['d1']);
    assert.equal(container.findById('share-feedback').textContent.trim(), 'shareFbLinkCopied');

    await btnDiscord.dispatchAsync('click');
    assert.ok(lastDiscordSel);
    assert.deepEqual(lastDiscordSel.bo3Ids, ['b1']);
    assert.equal(container.findById('share-feedback').textContent.trim(), 'shareFbDiscordCopied');
  });
});
