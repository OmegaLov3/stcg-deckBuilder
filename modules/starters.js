const UNSAFE_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const STARTER_ID_RE = /^[a-zA-Z0-9_-]{1,64}$/;

function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function hasOwn(obj, key) {
  return Object.prototype.hasOwnProperty.call(obj, key);
}

function cleanText(raw, maxLen = 80) {
  if (typeof raw !== 'string') return '';
  return raw.replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, maxLen);
}

function hasCard(cardsById, cardId) {
  if (!cardsById || typeof cardId !== 'string' || UNSAFE_KEYS.has(cardId)) return false;
  if (typeof cardsById.has === 'function') {
    return cardsById.has(cardId);
  }
  if (isPlainObject(cardsById)) {
    return hasOwn(cardsById, cardId);
  }
  return false;
}

function sanitizeStarterNameMap(rawName, fallbackId) {
  if (typeof rawName === 'string') {
    const cleaned = cleanText(rawName) || fallbackId;
    return { en: cleaned, fr: cleaned };
  }
  if (isPlainObject(rawName)) {
    const en = cleanText(rawName.en);
    const fr = cleanText(rawName.fr);
    return {
      en: en || fr || fallbackId,
      fr: fr || en || fallbackId,
    };
  }
  return { en: fallbackId, fr: fallbackId };
}

function sanitizeStarterCardMap(rawMap, cardsById) {
  const clean = {};
  if (!isPlainObject(rawMap)) return clean;
  for (const [cardId, rawQty] of Object.entries(rawMap)) {
    if (typeof cardId !== 'string' || UNSAFE_KEYS.has(cardId)) continue;
    if (!hasCard(cardsById, cardId)) continue;
    if (
      typeof rawQty !== 'number' ||
      !Number.isFinite(rawQty) ||
      !Number.isInteger(rawQty) ||
      rawQty <= 0
    ) {
      continue;
    }
    clean[cardId] = rawQty;
  }
  return clean;
}

function makeIcon(name, extraClass = '') {
  const span = document.createElement('span');
  span.className = extraClass ? `material-symbols-outlined ${extraClass}` : 'material-symbols-outlined';
  span.setAttribute('aria-hidden', 'true');
  span.textContent = name;
  return span;
}

function translate(t, key, fallback) {
  if (typeof t === 'function') {
    const value = t(key);
    if (typeof value === 'string' && value.length > 0) return value;
  }
  return fallback;
}

/**
 * Fetches and validates starter decks from JSON without throwing on network/HTTP/parse errors.
 * @param {string} url
 * @param {Map<string, object>|Record<string, object>} cardsById
 * @returns {Promise<Array<{id: string, name: {en: string, fr: string}, main: Record<string, number>, summons: Record<string, number>}>>}
 */
export async function loadStarters(url, cardsById) {
  if (typeof url !== 'string' || !url.trim() || typeof fetch !== 'function') {
    return [];
  }

  let data;
  try {
    const response = await fetch(url);
    if (!response || !response.ok) return [];
    data = await response.json();
  } catch {
    return [];
  }

  if (!Array.isArray(data)) return [];

  const starters = [];
  const seenIds = new Set();

  for (const entry of data) {
    if (!isPlainObject(entry)) continue;
    const id = typeof entry.id === 'string' ? entry.id.trim() : '';
    if (!id || UNSAFE_KEYS.has(id) || !STARTER_ID_RE.test(id) || seenIds.has(id)) {
      continue;
    }
    if (!isPlainObject(entry.main)) continue;
    if (entry.summons !== undefined && !isPlainObject(entry.summons)) continue;

    seenIds.add(id);
    starters.push({
      id,
      name: sanitizeStarterNameMap(entry.name, id),
      main: sanitizeStarterCardMap(entry.main, cardsById),
      summons: entry.summons ? sanitizeStarterCardMap(entry.summons, cardsById) : {},
    });
  }

  return starters;
}

/**
 * Returns the localized name of a starter deck with EN/FR fallback.
 * @param {object} starter
 * @param {string} lang
 * @returns {string}
 */
export function getStarterName(starter, lang) {
  if (!starter || typeof starter !== 'object') return '';
  if (typeof starter.name === 'string') {
    return cleanText(starter.name) || (typeof starter.id === 'string' ? starter.id : '');
  }
  if (isPlainObject(starter.name)) {
    if (typeof lang === 'string' && !UNSAFE_KEYS.has(lang) && hasOwn(starter.name, lang)) {
      const exact = cleanText(starter.name[lang]);
      if (exact) return exact;
    }
    const en = cleanText(starter.name.en);
    if (en) return en;
    const fr = cleanText(starter.name.fr);
    if (fr) return fr;
  }
  return typeof starter.id === 'string' ? cleanText(starter.id) : '';
}

/**
 * Merges a starter's main and summon card maps by summing positive integer counts safely.
 * @param {object} starter
 * @returns {Record<string, number>}
 */
export function getStarterMergedCards(starter) {
  const merged = {};
  if (!isPlainObject(starter)) return merged;

  const sources = [starter.main, starter.summons];
  for (const map of sources) {
    if (!isPlainObject(map)) continue;
    for (const [cardId, rawQty] of Object.entries(map)) {
      if (typeof cardId !== 'string' || UNSAFE_KEYS.has(cardId)) continue;
      if (
        typeof rawQty !== 'number' ||
        !Number.isFinite(rawQty) ||
        !Number.isInteger(rawQty) ||
        rawQty <= 0
      ) {
        continue;
      }
      merged[cardId] = (merged[cardId] || 0) + rawQty;
    }
  }

  return merged;
}

/**
 * Renders the starter decks quick-bar into containerEl, or hides/empties it when disabled.
 * @param {HTMLElement} containerEl
 * @param {Array<object>} starters
 * @param {{lang?: string, activeStarterId?: string|null, show?: boolean, t?: Function, onSelectStarter?: Function, onCreateOwn?: Function}} [options]
 */
export function renderStarterBar(containerEl, starters, options = {}) {
  if (!containerEl) return;

  const {
    lang = 'en',
    activeStarterId = null,
    show = true,
    t,
    onSelectStarter,
    onCreateOwn,
  } = isPlainObject(options) ? options : {};

  if (!show || !Array.isArray(starters) || starters.length === 0) {
    containerEl.hidden = true;
    containerEl.replaceChildren();
    return;
  }

  const validStarters = starters.filter(
    (s) => isPlainObject(s) && typeof s.id === 'string' && !UNSAFE_KEYS.has(s.id) && STARTER_ID_RE.test(s.id)
  );
  if (validStarters.length === 0) {
    containerEl.hidden = true;
    containerEl.replaceChildren();
    return;
  }

  const sectionLabel = translate(t, 'startersSectionLabel', 'Starter Decks');
  containerEl.hidden = false;
  containerEl.setAttribute('role', 'group');
  containerEl.setAttribute('aria-label', sectionLabel);

  const labelEl = document.createElement('span');
  labelEl.className = 'starter-bar-label';
  const labelText = document.createElement('span');
  labelText.textContent = sectionLabel;
  labelEl.append(makeIcon('auto_awesome', 'starter-bar-icon'), labelText);

  const listEl = document.createElement('div');
  listEl.className = 'starter-bar-list';

  for (const starter of validStarters) {
    const isActive = typeof activeStarterId === 'string' && starter.id === activeStarterId;
    const displayName = getStarterName(starter, lang);

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `btn-secondary starter-deck-btn${isActive ? ' is-active' : ''}`;
    btn.dataset.starterId = starter.id;
    btn.setAttribute('aria-pressed', String(isActive));
    btn.title = displayName;

    const nameEl = document.createElement('span');
    nameEl.className = 'starter-deck-name';
    nameEl.textContent = displayName;
    btn.append(makeIcon('style', 'starter-deck-icon'), nameEl);

    btn.addEventListener('click', () => {
      if (typeof onSelectStarter === 'function') {
        onSelectStarter(starter);
      }
    });

    listEl.appendChild(btn);
  }

  const createLabel = translate(t, 'starterCreateOwn', 'New custom deck');
  const createBtn = document.createElement('button');
  createBtn.type = 'button';
  createBtn.id = 'btn-starter-create-own';
  createBtn.className = 'btn-ghost starter-create-btn';
  createBtn.title = createLabel;

  const createSpan = document.createElement('span');
  createSpan.className = 'starter-create-label';
  createSpan.textContent = createLabel;
  createBtn.append(makeIcon('add', 'starter-create-icon'), createSpan);

  createBtn.addEventListener('click', () => {
    if (typeof onCreateOwn === 'function') {
      onCreateOwn();
    }
  });

  listEl.appendChild(createBtn);
  containerEl.replaceChildren(labelEl, listEl);
}
