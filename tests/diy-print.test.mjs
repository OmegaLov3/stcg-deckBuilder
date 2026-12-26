import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  paginateCards,
  buildTechnicalSheetFragment,
  buildProxySheetFragment,
  renderPrintSheet,
  triggerPrintSheet,
} from '../modules/diy-print.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CARDS_PATH = path.resolve(__dirname, '../data/cards.json');
const cards = JSON.parse(fs.readFileSync(CARDS_PATH, 'utf8'));
const cardsById = new Map(cards.map((c) => [c.id, c]));

// Lightweight minimal DOM mock (zero external dependencies)
function createMockDocument() {
  class MockTextNode {
    constructor(text) {
      this.nodeType = 3;
      this.textContent = String(text ?? '');
    }
  }

  class MockClassList {
    constructor(el) {
      this._el = el;
      this._set = new Set();
    }
    _syncFromString(str) {
      this._set = new Set(String(str || '').split(/\s+/).filter(Boolean));
    }
    add(...tokens) {
      for (const tok of tokens) {
        if (tok) this._set.add(String(tok));
      }
      this._el._className = [...this._set].join(' ');
    }
    remove(...tokens) {
      for (const tok of tokens) this._set.delete(String(tok));
      this._el._className = [...this._set].join(' ');
    }
    contains(tok) {
      return this._set.has(String(tok));
    }
    toggle(tok, force) {
      const has = this.contains(tok);
      const next = force === undefined ? !has : Boolean(force);
      if (next) this.add(tok);
      else this.remove(tok);
      return next;
    }
  }

  function matchesCompoundSelector(el, sel) {
    if (!el || el.nodeType !== 1) return false;
    let rest = sel.trim();
    const idMatch = rest.match(/#([a-zA-Z0-9_-]+)/);
    if (idMatch) {
      if (el.getAttribute('id') !== idMatch[1]) return false;
      rest = rest.replace(idMatch[0], '');
    }
    const parts = rest.split(/(?=\.)/);
    for (const part of parts) {
      if (!part) continue;
      if (part.startsWith('.')) {
        if (!el.classList.contains(part.slice(1))) return false;
      } else if (el.tagName.toLowerCase() !== part.toLowerCase()) {
        return false;
      }
    }
    return true;
  }

  function matchesDescendantSelector(ancestors, el, tokens) {
    if (!matchesCompoundSelector(el, tokens[tokens.length - 1])) return false;
    let ancIdx = ancestors.length - 1;
    for (let t = tokens.length - 2; t >= 0; t -= 1) {
      const tok = tokens[t];
      while (ancIdx >= 0 && !matchesCompoundSelector(ancestors[ancIdx], tok)) {
        ancIdx -= 1;
      }
      if (ancIdx < 0) return false;
      ancIdx -= 1;
    }
    return true;
  }

  class MockNodeContainer {
    constructor(nodeType, tagName = '') {
      this.nodeType = nodeType;
      this.tagName = tagName;
      this.childNodes = [];
      this._className = '';
      this.classList = new MockClassList(this);
      this.attributes = new Map();
      this.dataset = {};
      this.complete = true;
      this.naturalWidth = 100;
    }
    get className() {
      return this._className;
    }
    set className(val) {
      this._className = String(val || '');
      this.classList._syncFromString(this._className);
    }
    get children() {
      return this.childNodes.filter((n) => n.nodeType === 1);
    }
    get textContent() {
      return this.childNodes.map((n) => n.textContent).join('');
    }
    set textContent(val) {
      const str = String(val ?? '');
      this.childNodes = str ? [new MockTextNode(str)] : [];
    }
    setAttribute(name, val) {
      const s = String(val);
      this.attributes.set(name, s);
      if (name === 'class') this.className = s;
      if (name === 'src') this._src = s;
      if (name === 'alt') this._alt = s;
    }
    getAttribute(name) {
      if (name === 'class') return this.className;
      if (name === 'src' && this._src !== undefined) return this._src;
      if (name === 'alt' && this._alt !== undefined) return this._alt;
      return this.attributes.has(name) ? this.attributes.get(name) : null;
    }
    get src() {
      return this._src ?? this.attributes.get('src') ?? '';
    }
    set src(val) {
      this._src = String(val);
      this.attributes.set('src', this._src);
    }
    get alt() {
      return this._alt ?? this.attributes.get('alt') ?? '';
    }
    set alt(val) {
      this._alt = String(val);
      this.attributes.set('alt', this._alt);
    }
    appendChild(node) {
      if (!node) return node;
      if (node.nodeType === 11) {
        for (const ch of [...node.childNodes]) this.childNodes.push(ch);
        node.childNodes = [];
      } else {
        this.childNodes.push(node);
      }
      return node;
    }
    append(...nodes) {
      for (const n of nodes) {
        if (typeof n === 'string') this.appendChild(new MockTextNode(n));
        else this.appendChild(n);
      }
    }
    replaceChildren(...nodes) {
      this.childNodes = [];
      this.append(...nodes);
    }
    addEventListener(ev, cb) {
      if (ev === 'load' && typeof cb === 'function') queueMicrotask(cb);
    }
    removeEventListener() {}
    decode() {
      return Promise.resolve();
    }
    querySelectorAll(selector) {
      const tokens = String(selector).trim().split(/\s+/).filter(Boolean);
      if (tokens.length === 0) return [];
      const results = [];
      const walk = (node, ancestors) => {
        for (const child of node.children) {
          if (matchesDescendantSelector(ancestors, child, tokens)) results.push(child);
          walk(child, [...ancestors, child]);
        }
      };
      walk(this, this.nodeType === 1 ? [this] : []);
      return results;
    }
    querySelector(selector) {
      return this.querySelectorAll(selector)[0] || null;
    }
  }

  return {
    createElement(tag) {
      return new MockNodeContainer(1, String(tag).toUpperCase());
    },
    createTextNode(text) {
      return new MockTextNode(text);
    },
    createDocumentFragment() {
      return new MockNodeContainer(11, '#fragment');
    },
  };
}

describe('paginateCards', () => {
  it('chunks entries accurately for empty, 9/page, and 24/page sizes', () => {
    assert.deepEqual(paginateCards([], 9), []);

    const items9 = Array.from({ length: 9 }, (_, i) => i + 1);
    assert.deepEqual(paginateCards(items9, 9), [items9]);

    const items10 = Array.from({ length: 10 }, (_, i) => i + 1);
    const pages9 = paginateCards(items10, 9);
    assert.equal(pages9.length, 2);
    assert.equal(pages9[0].length, 9);
    assert.equal(pages9[1].length, 1);

    const items25 = Array.from({ length: 25 }, (_, i) => i + 1);
    const pages24 = paginateCards(items25, 24);
    assert.equal(pages24.length, 2);
    assert.equal(pages24[0].length, 24);
    assert.equal(pages24[1].length, 1);
  });
});

describe('buildTechnicalSheetFragment', () => {
  it('paginates at 24 labels per .print-tech-page, sorts by slot ascending, and renders all fields', () => {
    const doc = createMockDocument();
    const plan = Array.from({ length: 25 }, (_, idx) => {
      const slot = 25 - idx; // intentionally reversed input order
      return {
        slot,
        cardId: slot === 1 ? '001' : '002',
        status: 'planned',
        note: slot === 1 ? 'Leader note' : '',
      };
    });

    const frag = buildTechnicalSheetFragment(plan, cardsById, doc);
    const pages = frag.querySelectorAll('.print-tech-page');
    assert.equal(pages.length, 2);
    assert.equal(pages[0].querySelectorAll('.print-tech-label').length, 24);
    assert.equal(pages[1].querySelectorAll('.print-tech-label').length, 1);

    const firstLabel = pages[0].querySelectorAll('.print-tech-label')[0];
    const text = firstLabel.textContent;
    assert.match(text, /#001/);
    assert.match(text, /ODIN/);
    assert.match(text, /RD:\s*001/);
    assert.match(text, /10010/);
    assert.match(text, /1A27/);
    assert.match(text, /Leader note/);

    const lastLabel = pages[1].querySelectorAll('.print-tech-label')[0];
    assert.match(lastLabel.textContent, /#025/);
    assert.match(lastLabel.textContent, /LOKI/);
  });
});

describe('buildProxySheetFragment', () => {
  it('paginates 9 cards per .print-proxy-page, respects 63x88 vs 60x86 and pure vs marker, crop marks, and safe webp src', () => {
    const doc = createMockDocument();
    const plan = Array.from({ length: 10 }, (_, idx) => ({
      slot: idx + 1,
      cardId: idx === 0 ? '001' : '009.1',
      status: 'planned',
      note: '',
    }));

    // 63x88 + pure
    const pureFrag = buildProxySheetFragment(plan, cardsById, {
      size: '63x88',
      style: 'pure',
      doc,
    });
    const purePages = pureFrag.querySelectorAll('.print-proxy-page');
    assert.equal(purePages.length, 2);
    assert.equal(purePages[0].querySelectorAll('.print-proxy-card').length, 9);
    assert.equal(purePages[1].querySelectorAll('.print-proxy-card').length, 1);

    const pureGrid = purePages[0].querySelector('.print-proxy-grid');
    assert.ok(pureGrid);
    assert.ok(pureGrid.classList.contains('size-63x88'));
    assert.ok(pureGrid.classList.contains('style-pure'));
    assert.equal(purePages[0].querySelectorAll('.print-proxy-marker').length, 0);

    const firstCard = purePages[0].querySelector('.print-proxy-card');
    assert.ok(firstCard.querySelector('.crop-mark.tl'));
    assert.ok(firstCard.querySelector('.crop-mark.tr'));
    assert.ok(firstCard.querySelector('.crop-mark.bl'));
    assert.ok(firstCard.querySelector('.crop-mark.br'));
    const img = firstCard.querySelector('img');
    assert.ok(img);
    assert.equal(img.src, './assets/cards/001.webp');

    // 60x86 + marker
    const markerFrag = buildProxySheetFragment(plan, cardsById, {
      size: '60x86',
      style: 'marker',
      doc,
    });
    const markerPages = markerFrag.querySelectorAll('.print-proxy-page');
    const markerGrid = markerPages[0].querySelector('.print-proxy-grid');
    assert.ok(markerGrid.classList.contains('size-60x86'));
    assert.ok(markerGrid.classList.contains('style-marker'));

    const markers = markerPages[0].querySelectorAll('.print-proxy-marker');
    assert.equal(markers.length, 9);
    assert.match(markers[0].textContent, /#001/);
    assert.match(markers[0].textContent, /RD:\s*001/);
    assert.match(markers[0].textContent, /10010/);
    assert.match(markers[0].textContent, /1A27/);

    const decimalImg = markerPages[0].querySelectorAll('.print-proxy-card img')[1];
    assert.equal(decimalImg.src, './assets/cards/009.1.webp');
  });
});

describe('renderPrintSheet & triggerPrintSheet', () => {
  it('returns { ok: false, reason: "empty" } and never calls window.print on empty plan', async () => {
    const doc = createMockDocument();
    const container = doc.createElement('section');
    let printCalls = 0;
    const prevWindow = globalThis.window;
    globalThis.window = { print: () => { printCalls += 1; } };

    try {
      const renderEmpty = renderPrintSheet(container, [], cardsById, { doc });
      assert.equal(renderEmpty.ok, false);
      assert.equal(renderEmpty.reason, 'empty');

      const triggerEmpty = await triggerPrintSheet(container, [], cardsById, { doc });
      assert.equal(triggerEmpty.ok, false);
      assert.equal(triggerEmpty.reason, 'empty');
      assert.equal(printCalls, 0);
    } finally {
      if (prevWindow === undefined) delete globalThis.window;
      else globalThis.window = prevWindow;
    }
  });

  it('renders print sheet into container and invokes window.print once for non-empty plan', async () => {
    const doc = createMockDocument();
    const container = doc.createElement('section');
    const plan = [{ slot: 1, cardId: '001', status: 'planned', note: 'Print me' }];
    let printCalls = 0;
    const prevWindow = globalThis.window;
    globalThis.window = { print: () => { printCalls += 1; } };

    try {
      const res = await triggerPrintSheet(container, plan, cardsById, { doc });
      assert.equal(res.ok, true);
      assert.ok(container.children.length > 0);
      assert.equal(printCalls, 1);
    } finally {
      if (prevWindow === undefined) delete globalThis.window;
      else globalThis.window = prevWindow;
    }
  });
});
