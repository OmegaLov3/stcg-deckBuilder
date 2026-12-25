const ROWS_DY = [2, 1, 0, -1, -2];
const COLS_DX = [-2, -1, 0, 1, 2];

const LEGEND_ITEMS = [
  { cls: 'is-origin', icon: 'radio_button_checked', key: 'zoneOriginLabel', fallback: 'Origin' },
  { cls: 'is-capture', icon: 'flag', key: 'zoneCaptureLabel', fallback: 'Capture' },
  { cls: 'is-buff', icon: 'arrow_upward', key: 'zoneBuffLabel', fallback: 'Buff' },
  { cls: 'is-debuff', icon: 'arrow_downward', key: 'zoneDebuffLabel', fallback: 'Debuff' },
  { cls: 'is-crystal', icon: 'diamond', key: 'zoneCrystalLabel', fallback: 'Blessing' },
];

const DEFAULT_STRINGS = {
  noZone: 'No target slots (card without relative zone).',
  zoneOriginLabel: 'Origin',
  zoneCaptureLabel: 'Capture',
  zoneBuffLabel: 'Buff',
  zoneDebuffLabel: 'Debuff',
  zoneCrystalLabel: 'Blessing',
  zoneSrOrigin: 'Origin (0, 0)',
  zoneSrSummary: (count, details) => `Effect zone (${count}): ${details}`,
  zoneSrCell: (dx, dy, roles) => `(${dx}, ${dy}): ${roles}`,
};

function translate(t, key, ...args) {
  if (typeof t === 'function') {
    try {
      const value = t(key, ...args);
      if (typeof value === 'string' && value.trim().length > 0 && (args.length === 0 || value !== key)) {
        return value;
      }
    } catch {
      // Fall back to default English string below
    }
  }
  const fallback = DEFAULT_STRINGS[key];
  return typeof fallback === 'function' ? fallback(...args) : (fallback ?? key);
}

function makeIcon(name) {
  const span = document.createElement('span');
  span.className = 'material-symbols-outlined';
  span.setAttribute('aria-hidden', 'true');
  span.textContent = name;
  return span;
}

function formatCoord(n) {
  return n > 0 ? `+${n}` : `${n}`;
}

function isActiveCell(cell) {
  return Boolean(
    cell &&
      typeof cell === 'object' &&
      (cell.capture || cell.crystal || cell.effect === 'buff' || cell.effect === 'debuff')
  );
}

function buildCellMap(zone) {
  const map = new Map();
  if (!Array.isArray(zone)) return map;
  for (const cell of zone) {
    if (!cell || typeof cell !== 'object') continue;
    const dx = Number(cell.dx);
    const dy = Number(cell.dy);
    if (!Number.isInteger(dx) || !Number.isInteger(dy)) continue;
    if (dx === 0 && dy === 0) continue;
    if (dx < -2 || dx > 2 || dy < -2 || dy > 2) continue;
    if (!isActiveCell(cell)) continue;
    map.set(`${dx},${dy}`, {
      dx,
      dy,
      capture: Boolean(cell.capture),
      crystal: Boolean(cell.crystal),
      effect: cell.effect === 'buff' || cell.effect === 'debuff' ? cell.effect : null,
    });
  }
  return map;
}

export function buildZoneMatrixSummary(zone, t) {
  const cellMap = buildCellMap(zone);
  if (cellMap.size === 0) {
    return translate(t, 'noZone');
  }

  const captureLabel = translate(t, 'zoneCaptureLabel');
  const buffLabel = translate(t, 'zoneBuffLabel');
  const debuffLabel = translate(t, 'zoneDebuffLabel');
  const crystalLabel = translate(t, 'zoneCrystalLabel');

  const cellSummaries = [];
  for (const dy of ROWS_DY) {
    for (const dx of COLS_DX) {
      if (dx === 0 && dy === 0) continue;
      const cell = cellMap.get(`${dx},${dy}`);
      if (!cell) continue;
      const roles = [];
      if (cell.capture) roles.push(captureLabel);
      if (cell.effect === 'buff') roles.push(buffLabel);
      else if (cell.effect === 'debuff') roles.push(debuffLabel);
      if (cell.crystal) roles.push(crystalLabel);
      if (roles.length === 0) continue;
      cellSummaries.push(
        translate(t, 'zoneSrCell', formatCoord(dx), formatCoord(dy), roles.join(' + '))
      );
    }
  }

  if (cellSummaries.length === 0) {
    return translate(t, 'noZone');
  }

  const originText = translate(t, 'zoneSrOrigin');
  const summaryText = translate(
    t,
    'zoneSrSummary',
    cellSummaries.length,
    cellSummaries.join('; ')
  );
  return `${originText}. ${summaryText}`;
}

export function renderZoneMatrix(containerEl, zone, t, srSummaryEl) {
  if (srSummaryEl) {
    srSummaryEl.textContent = buildZoneMatrixSummary(zone, t);
  }
  if (!containerEl) return;

  const cellMap = buildCellMap(zone);
  const gridEl = document.createElement('div');
  gridEl.className = 'zone-matrix-grid';
  gridEl.setAttribute('aria-hidden', 'true');

  for (const dy of ROWS_DY) {
    for (const dx of COLS_DX) {
      const cellEl = document.createElement('div');
      cellEl.dataset.dx = String(dx);
      cellEl.dataset.dy = String(dy);

      if (dx === 0 && dy === 0) {
        cellEl.className = 'zm-cell is-origin';
        cellEl.appendChild(makeIcon('radio_button_checked'));
      } else {
        const cell = cellMap.get(`${dx},${dy}`);
        if (!cell) {
          cellEl.className = 'zm-cell is-empty';
        } else {
          cellEl.className = 'zm-cell';
          if (cell.capture) cellEl.classList.add('is-capture');
          if (cell.crystal) cellEl.classList.add('is-crystal');
          if (cell.effect === 'buff') cellEl.classList.add('is-buff');
          else if (cell.effect === 'debuff') cellEl.classList.add('is-debuff');

          const iconName = cell.crystal
            ? 'diamond'
            : cell.effect === 'buff'
              ? 'arrow_upward'
              : cell.effect === 'debuff'
                ? 'arrow_downward'
                : 'flag';
          cellEl.appendChild(makeIcon(iconName));
        }
      }

      gridEl.appendChild(cellEl);
    }
  }

  const legendEl = document.createElement('div');
  legendEl.className = 'zone-matrix-legend';
  legendEl.setAttribute('aria-hidden', 'true');

  for (const item of LEGEND_ITEMS) {
    const itemEl = document.createElement('span');
    itemEl.className = 'zm-legend-item';

    const swatchEl = document.createElement('span');
    swatchEl.className = `zm-legend-swatch ${item.cls}`;
    swatchEl.appendChild(makeIcon(item.icon));

    const labelEl = document.createElement('span');
    labelEl.className = 'zm-legend-label';
    labelEl.textContent = translate(t, item.key) || item.fallback;

    itemEl.append(swatchEl, labelEl);
    legendEl.appendChild(itemEl);
  }

  containerEl.replaceChildren(gridEl, legendEl);
}
