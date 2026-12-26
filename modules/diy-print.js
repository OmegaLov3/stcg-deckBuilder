import { formatSlotNumber, formatNfcHex } from './diy-helpers.js?v=0.4.0';

export const TECH_LABELS_PER_PAGE = 24;
export const PROXIES_PER_PAGE = 9;
const DEFAULT_PRINT_IMAGE_TIMEOUT_MS = 1500;

const CARD_ID_RE = /^\d{3}(?:\.\d)?$/;
const SAFE_CARD_IMG_RE = /^(?:\.\/)?assets\/cards\/[0-9a-zA-Z_-]+(?:\.[0-9a-zA-Z_-]+)*\.webp$/;
const UNSAFE_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const VALID_PROXY_SIZES = new Set(['63x88', '60x86']);
const VALID_PROXY_STYLES = new Set(['pure', 'marker']);
const CONTROL_CHARS_RE = /[\u0000-\u001F\u007F]/g;

function lookupCard(cardsById, cardId) {
  if (!cardsById || cardId == null) return null;
  const key = String(cardId);
  if (UNSAFE_KEYS.has(key)) return null;
  if (typeof cardsById.get === 'function') {
    return cardsById.get(key) || null;
  }
  if (Object.prototype.hasOwnProperty.call(cardsById, key)) {
    return cardsById[key] || null;
  }
  return null;
}

export function sanitizeCardImageUrl(card, cardId) {
  const rawImg = typeof card?.img === 'string' ? card.img.trim() : '';
  if (rawImg && !rawImg.includes('..') && SAFE_CARD_IMG_RE.test(rawImg)) {
    return rawImg.startsWith('./') ? rawImg : `./${rawImg}`;
  }
  const safeId = typeof cardId === 'string' ? cardId.trim() : String(cardId ?? '').trim();
  if (!UNSAFE_KEYS.has(safeId) && CARD_ID_RE.test(safeId)) {
    return `./assets/cards/${safeId}.webp`;
  }
  return '';
}

function sanitizeDisplayNote(rawNote) {
  if (typeof rawNote !== 'string') return '';
  return rawNote.replace(CONTROL_CHARS_RE, '').trim().slice(0, 40);
}

function sortPlanBySlot(plan) {
  if (!Array.isArray(plan)) return [];
  return plan
    .filter((entry) => entry && typeof entry === 'object')
    .slice()
    .sort((a, b) => (Number(a.slot) || 0) - (Number(b.slot) || 0));
}

function resolveDoc(candidateDoc, fallbackDoc) {
  if (candidateDoc && typeof candidateDoc.createElement === 'function' && typeof candidateDoc.createDocumentFragment === 'function') {
    return candidateDoc;
  }
  if (fallbackDoc && typeof fallbackDoc.createElement === 'function' && typeof fallbackDoc.createDocumentFragment === 'function') {
    return fallbackDoc;
  }
  if (typeof document !== 'undefined') {
    return document;
  }
  throw new Error('A DOM Document instance is required to build print fragments.');
}

export function paginateCards(entries, perPage = PROXIES_PER_PAGE) {
  if (!Number.isInteger(perPage) || perPage <= 0) {
    throw new RangeError('perPage must be a positive integer.');
  }
  if (!Array.isArray(entries) || entries.length === 0) {
    return [];
  }
  const pages = [];
  for (let i = 0; i < entries.length; i += perPage) {
    pages.push(entries.slice(i, i + perPage));
  }
  return pages;
}

export function buildTechnicalSheetFragment(plan, cardsById, doc = null, options = {}) {
  const opts = doc && typeof doc.createElement !== 'function' && typeof doc === 'object' ? doc : (options || {});
  const targetDoc = resolveDoc(doc, opts.doc);
  const perPage = Number.isInteger(opts.perPage) && opts.perPage > 0 ? opts.perPage : TECH_LABELS_PER_PAGE;

  const sorted = sortPlanBySlot(plan);
  const pages = paginateCards(sorted, perPage);
  const fragment = targetDoc.createDocumentFragment();

  for (const pageEntries of pages) {
    const pageEl = targetDoc.createElement('div');
    pageEl.className = 'print-tech-page';

    const gridEl = targetDoc.createElement('div');
    gridEl.className = 'print-tech-grid';

    for (const entry of pageEntries) {
      const card = lookupCard(cardsById, entry.cardId);
      const labelEl = targetDoc.createElement('div');
      labelEl.className = 'print-tech-label';

      const headEl = targetDoc.createElement('div');
      headEl.className = 'print-tech-head';

      const slotEl = targetDoc.createElement('span');
      slotEl.className = 'print-tech-slot';
      slotEl.textContent = formatSlotNumber(entry.slot);

      const hexEl = targetDoc.createElement('span');
      hexEl.className = 'print-tech-hex';
      hexEl.textContent = formatNfcHex(card?.nfc_hex);

      headEl.appendChild(slotEl);
      headEl.appendChild(hexEl);
      labelEl.appendChild(headEl);

      const nameEl = targetDoc.createElement('div');
      nameEl.className = 'print-tech-name';
      nameEl.textContent = typeof card?.name === 'string' && card.name ? card.name : String(entry.cardId || '');
      labelEl.appendChild(nameEl);

      const metaEl = targetDoc.createElement('div');
      metaEl.className = 'print-tech-meta';

      const rdEl = targetDoc.createElement('span');
      rdEl.className = 'print-tech-rd';
      rdEl.textContent = typeof card?.rd_code === 'string' ? card.rd_code : '';

      const numEl = targetDoc.createElement('span');
      numEl.className = 'print-tech-numid';
      numEl.textContent = card?.numeric_id != null ? String(card.numeric_id) : '';

      metaEl.appendChild(rdEl);
      if (rdEl.textContent && numEl.textContent) {
        const sepEl = targetDoc.createElement('span');
        sepEl.className = 'print-tech-sep';
        sepEl.setAttribute('aria-hidden', 'true');
        sepEl.textContent = ' · ';
        metaEl.appendChild(sepEl);
      }
      metaEl.appendChild(numEl);
      labelEl.appendChild(metaEl);

      const noteText = sanitizeDisplayNote(entry.note);
      if (noteText) {
        const noteEl = targetDoc.createElement('div');
        noteEl.className = 'print-tech-note';
        noteEl.textContent = noteText;
        labelEl.appendChild(noteEl);
      }

      gridEl.appendChild(labelEl);
    }

    pageEl.appendChild(gridEl);
    fragment.appendChild(pageEl);
  }

  return fragment;
}

export function buildProxySheetFragment(plan, cardsById, options = {}) {
  const { size = '63x88', style = 'pure', doc = null } = options || {};
  const validSize = VALID_PROXY_SIZES.has(size) ? size : '63x88';
  const validStyle = VALID_PROXY_STYLES.has(style) ? style : 'pure';
  const targetDoc = resolveDoc(doc);

  const sorted = sortPlanBySlot(plan);
  const pages = paginateCards(sorted, PROXIES_PER_PAGE);
  const fragment = targetDoc.createDocumentFragment();

  for (const pageEntries of pages) {
    const pageEl = targetDoc.createElement('div');
    pageEl.className = 'print-proxy-page';

    const gridEl = targetDoc.createElement('div');
    gridEl.className = `print-proxy-grid size-${validSize} style-${validStyle}`;

    for (const entry of pageEntries) {
      const card = lookupCard(cardsById, entry.cardId);
      const cardEl = targetDoc.createElement('div');
      cardEl.className = 'print-proxy-card';

      for (const corner of ['tl', 'tr', 'bl', 'br']) {
        const cropEl = targetDoc.createElement('span');
        cropEl.className = `crop-mark ${corner}`;
        cropEl.setAttribute('aria-hidden', 'true');
        cardEl.appendChild(cropEl);
      }

      const imgEl = targetDoc.createElement('img');
      const cardName = typeof card?.name === 'string' && card.name ? card.name : String(entry.cardId || '');
      imgEl.alt = cardName;
      imgEl.loading = 'eager';
      imgEl.decoding = 'sync';
      const safeSrc = sanitizeCardImageUrl(card, entry.cardId);
      if (safeSrc) {
        imgEl.setAttribute('src', safeSrc);
      }
      cardEl.appendChild(imgEl);

      if (validStyle === 'marker') {
        const markerEl = targetDoc.createElement('div');
        markerEl.className = 'print-proxy-marker';
        const markerParts = [
          formatSlotNumber(entry.slot),
          typeof card?.rd_code === 'string' ? card.rd_code : '',
          card?.numeric_id != null ? String(card.numeric_id) : '',
          formatNfcHex(card?.nfc_hex),
        ].filter(Boolean);
        markerEl.textContent = markerParts.join(' · ');
        cardEl.appendChild(markerEl);
      }

      gridEl.appendChild(cardEl);
    }

    pageEl.appendChild(gridEl);
    fragment.appendChild(pageEl);
  }

  return fragment;
}

export function renderPrintSheet(containerEl, plan, cardsById, options = {}) {
  if (!containerEl || typeof containerEl.replaceChildren !== 'function') {
    return { ok: false, reason: 'invalid_container' };
  }
  const sorted = sortPlanBySlot(plan);
  if (sorted.length === 0) {
    containerEl.replaceChildren();
    return { ok: false, reason: 'empty' };
  }

  const opts = options || {};
  const targetDoc = resolveDoc(opts.doc, containerEl.ownerDocument);
  const isProxies = opts.level === 'proxies' || opts.level === 2 || opts.level === '2';

  const fragment = isProxies
    ? buildProxySheetFragment(sorted, cardsById, { size: opts.size, style: opts.style, doc: targetDoc })
    : buildTechnicalSheetFragment(sorted, cardsById, targetDoc, opts);

  const perPage = isProxies
    ? PROXIES_PER_PAGE
    : (Number.isInteger(opts.perPage) && opts.perPage > 0 ? opts.perPage : TECH_LABELS_PER_PAGE);
  const pages = Math.ceil(sorted.length / perPage);

  containerEl.replaceChildren(fragment);
  return { ok: true, count: sorted.length, pages };
}

async function waitForContainerImages(containerEl, timeoutMs = DEFAULT_PRINT_IMAGE_TIMEOUT_MS) {
  if (!containerEl || typeof containerEl.querySelectorAll !== 'function') return;
  const imgs = Array.from(containerEl.querySelectorAll('img'));
  if (imgs.length === 0) return;

  const waitPromises = imgs.map((img) => {
    const waitLoad = img.complete
      ? Promise.resolve()
      : new Promise((resolve) => {
          const done = () => resolve();
          if (typeof img.addEventListener === 'function') {
            img.addEventListener('load', done, { once: true });
            img.addEventListener('error', done, { once: true });
          } else {
            resolve();
          }
        });

    return waitLoad.then(() => {
      if (typeof img.decode === 'function') {
        return img.decode().catch(() => {});
      }
      return undefined;
    });
  });

  const safeTimeout = Number.isFinite(timeoutMs) && timeoutMs > 0 ? timeoutMs : DEFAULT_PRINT_IMAGE_TIMEOUT_MS;
  let timerId;
  const timeoutPromise = new Promise((resolve) => {
    timerId = setTimeout(resolve, safeTimeout);
  });

  try {
    await Promise.race([Promise.all(waitPromises), timeoutPromise]);
  } finally {
    if (timerId !== undefined) {
      clearTimeout(timerId);
    }
  }
}

export async function triggerPrintSheet(containerEl, plan, cardsById, options = {}) {
  const sorted = sortPlanBySlot(plan);
  if (sorted.length === 0) {
    if (containerEl && typeof containerEl.replaceChildren === 'function') {
      containerEl.replaceChildren();
    }
    return { ok: false, reason: 'empty' };
  }

  const renderResult = renderPrintSheet(containerEl, sorted, cardsById, options);
  if (!renderResult.ok) {
    return renderResult;
  }

  const opts = options || {};
  await waitForContainerImages(containerEl, opts.timeoutMs);

  const printFn = typeof opts.printFn === 'function'
    ? opts.printFn
    : (typeof window !== 'undefined' && typeof window.print === 'function' ? () => window.print() : null);

  if (!printFn) {
    return { ok: false, reason: 'print_unavailable', count: renderResult.count, pages: renderResult.pages };
  }

  try {
    printFn();
    return renderResult;
  } catch {
    return { ok: false, reason: 'print_failed', count: renderResult.count, pages: renderResult.pages };
  }
}
