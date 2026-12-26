import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  DIY_MAX_SLOTS,
  DIY_MAX_NOTE_LENGTH,
  formatSlotNumber,
  formatNfcHex,
  formatDiyStockBadge,
  getCombinedStock,
  computeDeckFeasibility,
  computeOfficialTradeSurplus,
} from '../modules/diy-helpers.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CARDS_PATH = path.resolve(__dirname, '../data/cards.json');
const cards = JSON.parse(fs.readFileSync(CARDS_PATH, 'utf8'));
const cardsById = new Map(cards.map((c) => [c.id, c]));

const rdNum = (id) => parseFloat(String(id)) || 0;
const isLegend = (card) => card.rarity === 'legend';
const deckCopyLimit = (card) => (isLegend(card) ? 1 : 2);
const bo3GlobalLimit = (card) => (isLegend(card) ? 2 : 4);

describe('diy-helpers constants & formatters', () => {
  it('exports expected DIY limits', () => {
    assert.equal(DIY_MAX_SLOTS, 120);
    assert.equal(DIY_MAX_NOTE_LENGTH, 40);
  });

  it('formatSlotNumber formats valid slots 1..120 and handles invalid values safely', () => {
    assert.equal(formatSlotNumber(1), '#001');
    assert.equal(formatSlotNumber(9), '#009');
    assert.equal(formatSlotNumber(10), '#010');
    assert.equal(formatSlotNumber(42), '#042');
    assert.equal(formatSlotNumber(120), '#120');

    for (const bad of [0, -1, 121, NaN, null, undefined, 'abc']) {
      const res = formatSlotNumber(bad);
      assert.ok(res === '' || res === '#000', `Unexpected result for ${String(bad)}: ${res}`);
    }
  });

  it('formatNfcHex normalizes uppercase hex and falls back to ---- when empty', () => {
    assert.equal(formatNfcHex('1a27'), '1A27');
    assert.equal(formatNfcHex(' 6b27 '), '6B27');
    assert.equal(formatNfcHex('ABCD'), 'ABCD');
    assert.equal(formatNfcHex(''), '----');
    assert.equal(formatNfcHex('   '), '----');
    assert.equal(formatNfcHex(null), '----');
    assert.equal(formatNfcHex(undefined), '----');
  });

  it('formatDiyStockBadge follows strict official/DIY display rules', () => {
    assert.equal(formatDiyStockBadge(0, 0), '');
    assert.equal(formatDiyStockBadge(3, 0), '');
    assert.equal(formatDiyStockBadge(2, -1), '');
    assert.equal(formatDiyStockBadge(0, 2), '2 DIY');
    assert.equal(formatDiyStockBadge(-1, 2), '2 DIY');
    assert.equal(formatDiyStockBadge(3, 2), '3 + 2 DIY');
    assert.equal(formatDiyStockBadge(1, 1), '1 + 1 DIY');
  });
});

describe('getCombinedStock', () => {
  it('combines official and DIY stock only when includeDiy is true', () => {
    const official = { '001': 1, '016': 2 };
    const diy = { '001': 1, '018': 3 };

    assert.equal(getCombinedStock(official, diy, '001'), 2);
    assert.equal(getCombinedStock(official, diy, '001', true), 2);
    assert.equal(getCombinedStock(official, diy, '001', false), 1);

    assert.equal(getCombinedStock(official, diy, '018', true), 3);
    assert.equal(getCombinedStock(official, diy, '018', false), 0);

    assert.equal(getCombinedStock(official, diy, '016', true), 2);
    assert.equal(getCombinedStock(official, diy, '999', true), 0);
    assert.equal(getCombinedStock(null, undefined, '001', true), 0);
    assert.equal(getCombinedStock({ '001': -3 }, { '001': -2 }, '001', true), 0);
  });
});

describe('computeDeckFeasibility', () => {
  it('computes Standard 16-card feasibility with includeDiy false vs true and sorts missing by rdNum', () => {
    // 16-card Standard deck: 6 commons x2 (12) + 4 legends x1 (4) = 16
    const stdDeck = {
      '016': 2,
      '018': 2,
      '019': 2,
      '020': 2,
      '026': 2,
      '028': 2,
      '001': 1,
      '003': 1,
      '004': 1,
      '009': 1,
    };

    const officialMap = {
      '016': 2,
      '018': 2,
      '019': 2,
      '020': 1, // missing 1 official
      '026': 2,
      '028': 2,
      '001': 1,
      '003': 0, // missing 1 official
      '004': 1,
      '009': 0, // missing 1 official
    }; // total official covered = 13, missing 3 ('003', '009', '020')

    const diyMap = {
      '003': 1,
      '020': 1,
    }; // covers 2 of 3 missing -> still missing '009'

    const offOnly = computeDeckFeasibility([stdDeck], cardsById, officialMap, diyMap, {
      includeDiy: false,
      rdNum,
    });
    assert.equal(offOnly.totalRequired, 16);
    assert.equal(offOnly.officialCovered, 13);
    assert.equal(offOnly.diyCovered, 0);
    assert.equal(offOnly.totalMissing, 3);
    assert.equal(offOnly.isBuildable, false);
    assert.deepEqual(
      offOnly.missing.map((m) => m.card.id),
      ['003', '009', '020']
    );
    assert.deepEqual(offOnly.missing[0], {
      card: cardsById.get('003'),
      required: 1,
      official: 0,
      diy: 1,
      missing: 1,
    });

    const withDiy = computeDeckFeasibility([stdDeck], cardsById, officialMap, diyMap, {
      includeDiy: true,
      rdNum,
    });
    assert.equal(withDiy.totalRequired, 16);
    assert.equal(withDiy.officialCovered, 13);
    assert.equal(withDiy.diyCovered, 2);
    assert.equal(withDiy.totalMissing, 1);
    assert.equal(withDiy.isBuildable, false);
    assert.deepEqual(
      withDiy.missing.map((m) => m.card.id),
      ['009']
    );

    // Adding '009' in DIY makes it 100% buildable
    const fullDiy = { ...diyMap, '009': 1 };
    const buildable = computeDeckFeasibility([stdDeck], cardsById, officialMap, fullDiy, {
      includeDiy: true,
      rdNum,
    });
    assert.equal(buildable.totalRequired, 16);
    assert.equal(buildable.officialCovered, 13);
    assert.equal(buildable.diyCovered, 3);
    assert.equal(buildable.totalMissing, 0);
    assert.equal(buildable.isBuildable, true);
    assert.deepEqual(buildable.missing, []);
  });

  it('computes BO3 48-card feasibility across 3 decks and respects decimal rdNum sorting', () => {
    const deckA = {
      '016': 2, '018': 2, '019': 2, '020': 2, '026': 2, '028': 2,
      '001': 1, '003': 1, '004': 1, '005': 1,
    }; // 16
    const deckB = {
      '016': 2, '018': 2, '029': 2, '030': 2, '031': 2, '032': 2,
      '006': 1, '007': 1, '008': 1, '009': 1,
    }; // 16
    const deckC = {
      '033': 2, '034': 2, '035': 2, '036': 2, '037': 2, '019': 2,
      '001': 1, '003': 1, '010': 1, '009.1': 1,
    }; // 16 (total 48; '016', '018', '019', '001', '003' appear across multiple decks)

    // Official owns 2 of everything except missing '009', '009.1', '010' and only 2 of '016' (needs 4)
    const officialMap = {
      '016': 2, '018': 4, '019': 4, '020': 2, '026': 2, '028': 2,
      '029': 2, '030': 2, '031': 2, '032': 2, '033': 2, '034': 2,
      '035': 2, '036': 2, '037': 2,
      '001': 2, '003': 2, '004': 1, '005': 1, '006': 1, '007': 1, '008': 1,
    }; // official covers 43 out of 48 (missing: '009' x1, '009.1' x1, '010' x1, '016' x2)

    const diyMap = {
      '016': 2,
      '009': 1,
      '009.1': 1,
      '010': 1,
    };

    const offOnly = computeDeckFeasibility([deckA, deckB, deckC], cardsById, officialMap, diyMap, {
      includeDiy: false,
      rdNum,
    });
    assert.equal(offOnly.totalRequired, 48);
    assert.equal(offOnly.officialCovered, 43);
    assert.equal(offOnly.diyCovered, 0);
    assert.equal(offOnly.totalMissing, 5);
    assert.equal(offOnly.isBuildable, false);
    assert.deepEqual(
      offOnly.missing.map((m) => m.card.id),
      ['009', '009.1', '010', '016']
    );

    const withDiy = computeDeckFeasibility([deckA, deckB, deckC], cardsById, officialMap, diyMap, {
      includeDiy: true,
      rdNum,
    });
    assert.equal(withDiy.totalRequired, 48);
    assert.equal(withDiy.officialCovered, 43);
    assert.equal(withDiy.diyCovered, 5);
    assert.equal(withDiy.totalMissing, 0);
    assert.equal(withDiy.isBuildable, true);
    assert.deepEqual(withDiy.missing, []);
  });

  it('handles empty deck maps and unknown card IDs safely', () => {
    const res = computeDeckFeasibility([{}, { unknown_999: 3 }], cardsById, {}, {}, {
      includeDiy: true,
      rdNum,
    });
    assert.equal(res.totalRequired, 0);
    assert.equal(res.officialCovered, 0);
    assert.equal(res.diyCovered, 0);
    assert.equal(res.totalMissing, 0);
    assert.equal(res.isBuildable, true);
    assert.deepEqual(res.missing, []);
  });
});

describe('computeOfficialTradeSurplus', () => {
  it('computes trade surplus strictly from official stock, ignoring any huge DIY stock', () => {
    const officialMap = {
      '001': 3, // Legend: limit 1 (std) -> +2; limit 2 (bo3) -> +1
      '002': 1, // Legend: limit 1 -> 0
      '016': 6, // Common: limit 2 (std) -> +4; limit 4 (bo3) -> +2
      '018': 2, // Common: limit 2 -> 0
    };
    // Huge DIY stock held separately should never enter surplus calculation
    const diyMap = { '001': 500, '016': 999, '018': 250 };
    assert.ok(diyMap['016'] === 999);

    const stdSurplus = computeOfficialTradeSurplus(officialMap, cards, deckCopyLimit);
    assert.equal(stdSurplus.totalSurplus, 6);
    assert.equal(stdSurplus.byCardId['001'], 2);
    assert.equal(stdSurplus.byCardId['016'], 4);
    assert.equal(stdSurplus.byCardId['002'] || 0, 0);
    assert.equal(stdSurplus.byCardId['018'] || 0, 0);

    const bo3Surplus = computeOfficialTradeSurplus(officialMap, cards, bo3GlobalLimit);
    assert.equal(bo3Surplus.totalSurplus, 3);
    assert.equal(bo3Surplus.byCardId['001'], 1);
    assert.equal(bo3Surplus.byCardId['016'], 2);
  });
});
