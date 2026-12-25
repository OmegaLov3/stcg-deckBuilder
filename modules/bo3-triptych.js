const FALLBACK_I18N = {
  triptychTitle: (name) => `${name || 'BO3'} — BO3 Triptych`,
  triptychSlotLabel: (num) => `#${num}`,
  triptychEmptySlot: 'Empty slot — click a BO3 tab to assign a deck.',
  triptychMainLabel: 'Main Deck',
  triptychSummonLabel: 'Summon Deck',
  triptychValid: 'Valid',
  triptychIncomplete: 'Incomplete',
  triptychDupWarning: 'Duplicate deck in this BO3 series.',
  triptychCopyDiscord: 'Copy for Discord',
  starterBadge: 'Starter',
  lblTotalPower: 'Total Power',
  legendLabel: 'Legend',
  closeAria: 'Close',
  fbCopied: 'Copied!',
  valBo3Ok: 'BO3 valid: 3 distinct 16/16 decks.',
  valBo3Dup: 'BO3: Duplicate decks are not allowed.',
  valBo3Inc: (n) => `BO3: ${n} of 3 decks are not at 16/16.`,
  feasibilityOk: 'Collection: 100% buildable',
  feasibilityMissing: (n, list) => `Missing ${n} card(s) in collection: ${list}`,
  inspectAria: (name) => `Inspect ${name}`,
  initPowerTip: (p) => `Initial power: ${p}`,
};

function makeTranslator(t) {
  return (key, ...args) => {
    if (typeof t === 'function') {
      const res = t(key, ...args);
      if (res !== undefined && res !== null && res !== '') return res;
    }
    const fb = FALLBACK_I18N[key];
    if (typeof fb === 'function') return fb(...args);
    return fb ?? key;
  };
}

function makeIcon(name, extraClass = '') {
  const span = document.createElement('span');
  span.className = extraClass
    ? `material-symbols-outlined ${extraClass}`
    : 'material-symbols-outlined';
  span.setAttribute('aria-hidden', 'true');
  span.textContent = name;
  return span;
}

function lookupCard(cardsById, id) {
  if (!cardsById) return null;
  const key = String(id);
  if (typeof cardsById.get === 'function') {
    return cardsById.get(key) || null;
  }
  if (Object.prototype.hasOwnProperty.call(cardsById, key)) {
    return cardsById[key] || null;
  }
  return null;
}

function defaultRdNum(id) {
  return parseFloat(String(id)) || 0;
}

function defaultIsSummon(card) {
  return Boolean(card && typeof card.type === 'string' && card.type.includes('summon'));
}

function defaultIsLegend(card) {
  return Boolean(card && card.rarity === 'legend');
}

function defaultGetDeckCounts(deckMap, cardsById, isSummon) {
  let mainCount = 0;
  let summonCount = 0;
  let totalPower = 0;
  const curve = { r1: 0, r2: 0, r3: 0, rep: 0, sum: 0 };
  if (!deckMap || typeof deckMap !== 'object') {
    return { mainCount, summonCount, totalPower, curve };
  }
  for (const [idStr, rawQty] of Object.entries(deckMap)) {
    const qty = Number(rawQty) || 0;
    if (qty <= 0) continue;
    const card = lookupCard(cardsById, idStr);
    if (!card) continue;
    totalPower += (Number(card.power) || 0) * qty;
    if (isSummon(card)) {
      summonCount += qty;
      curve.sum += qty;
    } else {
      mainCount += qty;
      if (card.type === '1') curve.r1 += qty;
      else if (card.type === '2') curve.r2 += qty;
      else if (card.type === '3') curve.r3 += qty;
      else curve.rep += qty;
    }
  }
  return { mainCount, summonCount, totalPower, curve };
}

function defaultMainDeckFingerprint(deckMap, cardsById, isSummon, rdNum) {
  if (!deckMap || typeof deckMap !== 'object') return '';
  return Object.entries(deckMap)
    .filter(([idStr, rawQty]) => {
      const qty = Number(rawQty) || 0;
      const card = lookupCard(cardsById, idStr);
      return Boolean(card && !isSummon(card) && qty > 0);
    })
    .sort(([a], [b]) => rdNum(a) - rdNum(b))
    .map(([id, qty]) => `${id}:${Math.trunc(Number(qty))}`)
    .join('|');
}

function resolveStarterDisplayName(starter, lang) {
  if (!starter) return '';
  if (typeof starter.name === 'string') return starter.name;
  if (starter.name && typeof starter.name === 'object') {
    return starter.name[lang] || starter.name.en || starter.name.fr || '';
  }
  return '';
}

function defaultGetDeckName(series, idx, starters, lang) {
  const sourceId = Array.isArray(series?.sourceIds) ? series.sourceIds[idx] : null;
  if (typeof sourceId === 'string' && sourceId.startsWith('starter_') && Array.isArray(starters)) {
    const starter = starters.find((s) => s && s.id === sourceId);
    const starterTitle = resolveStarterDisplayName(starter, lang);
    if (starterTitle) return starterTitle;
  }
  const rawName = Array.isArray(series?.deckNames) ? series.deckNames[idx] : '';
  return rawName || `Deck ${idx + 1}`;
}

function buildCardRowButton(card, qty, { isLegend, tr, onInspectCard }) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = `triptych-card-row${isLegend(card) ? ' is-legend' : ''}`;
  btn.setAttribute('aria-label', `${qty}\u00d7 ${card.name} — ${tr('inspectAria', card.name)}`);
  btn.title = `${card.rd_code ? `${card.rd_code} — ` : ''}${card.name}${card.skill ? ` — ${card.skill}` : ''}`;

  const safeId = /^[a-zA-Z0-9._-]+$/.test(String(card.id)) ? String(card.id) : '';
  const thumb = document.createElement('img');
  thumb.className = 'triptych-card-thumb';
  thumb.src = safeId ? `assets/cards/${safeId}.webp` : (card.img || '');
  thumb.alt = '';
  thumb.width = 28;
  thumb.height = 40;
  thumb.loading = 'lazy';
  thumb.decoding = 'async';

  const qtyEl = document.createElement('span');
  qtyEl.className = 'triptych-card-qty';
  qtyEl.textContent = `${qty}\u00d7`;

  const nameEl = document.createElement('span');
  nameEl.className = 'triptych-card-name';
  nameEl.textContent = card.name || String(card.id);

  const metaEl = document.createElement('span');
  metaEl.className = 'triptych-card-meta';

  if (isLegend(card)) {
    const legBadge = document.createElement('span');
    legBadge.className = 'triptych-legend-badge';
    legBadge.title = tr('legendLabel');
    legBadge.appendChild(makeIcon('workspace_premium'));
    metaEl.appendChild(legBadge);
  }

  const pwrEl = document.createElement('span');
  pwrEl.className = 'triptych-card-power';
  pwrEl.title = tr('initPowerTip', card.power ?? 0);
  pwrEl.append(makeIcon('bolt'), document.createTextNode(String(card.power ?? 0)));
  metaEl.appendChild(pwrEl);

  btn.append(thumb, qtyEl, nameEl, metaEl);
  btn.addEventListener('click', () => {
    if (typeof onInspectCard === 'function') {
      onInspectCard(card.id);
    }
  });
  return btn;
}

function buildSection(headingText, entries, helpers) {
  const section = document.createElement('section');
  section.className = 'triptych-section';

  const heading = document.createElement('h3');
  heading.className = 'triptych-section-title';
  heading.textContent = headingText;

  const list = document.createElement('ul');
  list.className = 'triptych-card-list';

  for (const { card, qty } of entries) {
    const li = document.createElement('li');
    li.className = 'triptych-card-item';
    li.appendChild(buildCardRowButton(card, qty, helpers));
    list.appendChild(li);
  }

  section.append(heading, list);
  return section;
}

export function renderBo3Triptych(
  containerEl,
  {
    series,
    starters = [],
    cardsById,
    lang,
    getDeckCounts,
    getDeckName,
    validateSeries,
    isSummon = defaultIsSummon,
    isLegend = defaultIsLegend,
    rdNum = defaultRdNum,
    mainDeckFingerprint,
    getMissingCards,
    t,
    onInspectCard,
    onCopyDiscord,
  } = {}
) {
  if (!containerEl) return;

  const tr = makeTranslator(t);
  const resolvedLang =
    lang ||
    (typeof document !== 'undefined' && document.documentElement?.lang) ||
    'en';

  const resolveCounts = (deckMap) =>
    typeof getDeckCounts === 'function'
      ? getDeckCounts(deckMap)
      : defaultGetDeckCounts(deckMap, cardsById, isSummon);

  const resolveFingerprint = (deckMap) =>
    typeof mainDeckFingerprint === 'function'
      ? mainDeckFingerprint(deckMap)
      : defaultMainDeckFingerprint(deckMap, cardsById, isSummon, rdNum);

  const resolveDeckName = (idx) =>
    typeof getDeckName === 'function'
      ? getDeckName(series, idx, starters, resolvedLang)
      : defaultGetDeckName(series, idx, starters, resolvedLang);

  const decks = [0, 1, 2].map((idx) =>
    series?.decks?.[idx] && typeof series.decks[idx] === 'object'
      ? series.decks[idx]
      : {}
  );
  const sourceIds = [0, 1, 2].map((idx) =>
    Array.isArray(series?.sourceIds) ? series.sourceIds[idx] ?? null : null
  );
  const slotCounts = decks.map((dm) => resolveCounts(dm));
  const fps = decks.map((dm) => resolveFingerprint(dm));

  const dupFlags = [0, 1, 2].map((idx) => {
    const fp = fps[idx];
    if (!fp) return false;
    return [0, 1, 2].some((other) => other !== idx && fps[other] === fp);
  });
  const hasDuplicates = dupFlags.some(Boolean);
  const incompleteCount = slotCounts.filter((c) => c.mainCount !== 16).length;

  let isSeriesValid = !hasDuplicates && incompleteCount === 0;
  if (typeof validateSeries === 'function') {
    const vRes = validateSeries(series);
    if (typeof vRes === 'boolean') {
      isSeriesValid = vRes;
    } else if (vRes && typeof vRes === 'object') {
      if (typeof vRes.isValid === 'boolean') isSeriesValid = vRes.isValid;
      else if (typeof vRes.valid === 'boolean') isSeriesValid = vRes.valid;
    }
  }

  // Header
  const header = document.createElement('div');
  header.className = 'bo3-triptych-header';

  const headerTop = document.createElement('div');
  headerTop.className = 'io-header bo3-triptych-title-row';

  const titleEl = document.createElement('h1');
  titleEl.id = 'bo3-triptych-title';
  titleEl.textContent = tr('triptychTitle', series?.name || 'BO3 Series');

  const actionsWrap = document.createElement('div');
  actionsWrap.className = 'triptych-header-actions';

  const discordBtn = document.createElement('button');
  discordBtn.type = 'button';
  discordBtn.id = 'btn-triptych-discord';
  discordBtn.className = 'btn-secondary triptych-discord-btn';
  const discordIcon = makeIcon('content_copy', 'btn-icon');
  const discordLabel = document.createElement('span');
  discordLabel.className = 'btn-label';
  discordLabel.textContent = tr('triptychCopyDiscord');
  discordBtn.append(discordIcon, discordLabel);

  let copyFeedbackTimer = null;
  discordBtn.addEventListener('click', async () => {
    try {
      if (typeof onCopyDiscord === 'function') {
        await onCopyDiscord();
      } else if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        const text = decks
          .map((dm, idx) => `${resolveDeckName(idx)} (${slotCounts[idx].mainCount}/16)`)
          .join('\n');
        await navigator.clipboard.writeText(text);
      } else {
        return;
      }
      if (copyFeedbackTimer) clearTimeout(copyFeedbackTimer);
      discordIcon.textContent = 'check';
      discordLabel.textContent = tr('fbCopied');
      discordBtn.classList.add('is-copied');
      copyFeedbackTimer = setTimeout(() => {
        discordIcon.textContent = 'content_copy';
        discordLabel.textContent = tr('triptychCopyDiscord');
        discordBtn.classList.remove('is-copied');
        copyFeedbackTimer = null;
      }, 1600);
    } catch {
      // Clipboard write may be denied in restricted contexts; keep UI responsive.
    }
  });

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'dialog-close';
  closeBtn.setAttribute('command', 'close');
  closeBtn.setAttribute('commandfor', 'bo3-triptych-dialog');
  closeBtn.setAttribute('aria-label', tr('closeAria'));
  closeBtn.appendChild(makeIcon('close'));
  closeBtn.addEventListener('click', () => {
    const canInvoker =
      typeof HTMLButtonElement !== 'undefined' &&
      'commandForElement' in HTMLButtonElement.prototype;
    if (!canInvoker) {
      containerEl.closest?.('dialog')?.close?.();
    }
  });

  actionsWrap.append(discordBtn, closeBtn);
  headerTop.append(titleEl, actionsWrap);

  // Summary badges
  const summaryRow = document.createElement('div');
  summaryRow.className = 'bo3-triptych-summary';

  const validityBadge = document.createElement('span');
  validityBadge.className = `triptych-summary-badge ${isSeriesValid ? 'is-valid' : 'is-invalid'}`;
  validityBadge.appendChild(makeIcon(isSeriesValid ? 'check_circle' : 'warning'));
  const validityText = document.createElement('span');
  if (isSeriesValid) {
    validityText.textContent = tr('valBo3Ok');
  } else if (hasDuplicates) {
    validityText.textContent = tr('valBo3Dup');
  } else {
    validityText.textContent = tr('valBo3Inc', incompleteCount);
  }
  validityBadge.appendChild(validityText);
  summaryRow.appendChild(validityBadge);

  if (typeof getMissingCards === 'function') {
    const missing = getMissingCards(decks) || [];
    const feasBadge = document.createElement('span');
    feasBadge.className = `triptych-summary-badge ${missing.length === 0 ? 'is-feasible' : 'is-missing'}`;
    feasBadge.appendChild(makeIcon(missing.length === 0 ? 'inventory_2' : 'warning'));
    const feasText = document.createElement('span');
    if (missing.length === 0) {
      feasText.textContent = tr('feasibilityOk');
    } else {
      const listStr =
        missing
          .slice(0, 4)
          .map((m) => `${m.missing}\u00d7 ${m.card?.name || m.card?.id || ''}`)
          .join(', ') + (missing.length > 4 ? ` (+${missing.length - 4})` : '');
      const totalMissing = missing.reduce((sum, m) => sum + (Number(m.missing) || 0), 0);
      feasText.textContent = tr('feasibilityMissing', totalMissing, listStr);
    }
    feasBadge.appendChild(feasText);
    summaryRow.appendChild(feasBadge);
  }

  header.append(headerTop, summaryRow);

  // 3-Column Triptych Grid
  const grid = document.createElement('div');
  grid.className = 'bo3-triptych-grid';

  for (let idx = 0; idx < 3; idx += 1) {
    const col = document.createElement('section');
    col.className = `triptych-col${dupFlags[idx] ? ' is-duplicate' : ''}`;
    col.dataset.slotIdx = String(idx);

    const { mainCount, summonCount, totalPower } = slotCounts[idx];
    const sourceId = sourceIds[idx];
    const isStarter = typeof sourceId === 'string' && sourceId.startsWith('starter_');
    const deckTitle = resolveDeckName(idx);

    const colHeader = document.createElement('header');
    colHeader.className = 'triptych-col-header';

    const colTop = document.createElement('div');
    colTop.className = 'triptych-col-top';

    const slotBadge = document.createElement('span');
    slotBadge.className = 'triptych-slot-badge';
    slotBadge.textContent = tr('triptychSlotLabel', idx + 1);
    colTop.appendChild(slotBadge);

    if (isStarter) {
      const starterBadge = document.createElement('span');
      starterBadge.className = 'triptych-starter-badge';
      starterBadge.append(makeIcon('auto_awesome'), document.createTextNode(tr('starterBadge')));
      colTop.appendChild(starterBadge);
    }

    const statusPill = document.createElement('span');
    const statusClass =
      mainCount === 16 ? 'is-valid' : mainCount > 16 ? 'is-over' : 'is-incomplete';
    statusPill.className = `triptych-status-pill ${statusClass}`;
    statusPill.textContent = `${mainCount}/16 \u00b7 ${mainCount === 16 ? tr('triptychValid') : tr('triptychIncomplete')}`;
    colTop.appendChild(statusPill);

    const titleH2 = document.createElement('h2');
    titleH2.className = 'triptych-col-title';
    titleH2.textContent = deckTitle;
    titleH2.title = deckTitle;

    const statsRow = document.createElement('div');
    statsRow.className = 'triptych-col-stats';

    const sumStat = document.createElement('span');
    sumStat.className = 'triptych-stat-chip';
    sumStat.append(
      makeIcon('star'),
      document.createTextNode(`${tr('triptychSummonLabel')}: ${summonCount}`)
    );

    const pwrStat = document.createElement('span');
    pwrStat.className = 'triptych-stat-chip';
    pwrStat.append(
      makeIcon('bolt'),
      document.createTextNode(`${tr('lblTotalPower')}: ${totalPower}`)
    );

    statsRow.append(sumStat, pwrStat);
    colHeader.append(colTop, titleH2, statsRow);

    if (dupFlags[idx]) {
      const dupWarn = document.createElement('p');
      dupWarn.className = 'triptych-dup-warning';
      dupWarn.append(makeIcon('warning'), document.createTextNode(tr('triptychDupWarning')));
      colHeader.appendChild(dupWarn);
    }

    col.appendChild(colHeader);

    const entries = Object.entries(decks[idx])
      .map(([id, rawQty]) => ({
        card: lookupCard(cardsById, id),
        qty: Math.trunc(Number(rawQty) || 0),
      }))
      .filter((e) => e.card && e.qty > 0)
      .sort((a, b) => rdNum(a.card.id) - rdNum(b.card.id));

    if (entries.length === 0) {
      const emptyEl = document.createElement('p');
      emptyEl.className = 'triptych-empty';
      emptyEl.textContent = tr('triptychEmptySlot');
      col.appendChild(emptyEl);
    } else {
      const mainEntries = entries.filter((e) => !isSummon(e.card));
      const summonEntries = entries.filter((e) => isSummon(e.card));
      const cardHelpers = { isLegend, tr, onInspectCard };

      col.appendChild(
        buildSection(`${tr('triptychMainLabel')} (${mainCount})`, mainEntries, cardHelpers)
      );
      col.appendChild(
        buildSection(`${tr('triptychSummonLabel')} (${summonCount})`, summonEntries, cardHelpers)
      );
    }

    grid.appendChild(col);
  }

  containerEl.replaceChildren(header, grid);
}
