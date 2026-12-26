import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import http from 'node:http';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

function readText(relPath) {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

function extractI18nFromApp(appSource) {
  const marker = 'const I18N = {';
  const start = appSource.indexOf(marker);
  assert.ok(start !== -1, 'Could not find `const I18N = {` in app.js');
  const objStart = start + 'const I18N = '.length;

  let depth = 0;
  let inSingle = false;
  let inDouble = false;
  let inTemplate = false;
  let inLineComment = false;
  let inBlockComment = false;
  let escaped = false;
  let objEnd = -1;

  for (let i = objStart; i < appSource.length; i += 1) {
    const ch = appSource[i];
    const next = appSource[i + 1];

    if (inLineComment) {
      if (ch === '\n') inLineComment = false;
      continue;
    }
    if (inBlockComment) {
      if (ch === '*' && next === '/') {
        inBlockComment = false;
        i += 1;
      }
      continue;
    }
    if (escaped) {
      escaped = false;
      continue;
    }
    if (inSingle) {
      if (ch === '\\') escaped = true;
      else if (ch === "'") inSingle = false;
      continue;
    }
    if (inDouble) {
      if (ch === '\\') escaped = true;
      else if (ch === '"') inDouble = false;
      continue;
    }
    if (inTemplate) {
      if (ch === '\\') escaped = true;
      else if (ch === '`') inTemplate = false;
      continue;
    }

    if (ch === '/' && next === '/') {
      inLineComment = true;
      i += 1;
      continue;
    }
    if (ch === '/' && next === '*') {
      inBlockComment = true;
      i += 1;
      continue;
    }
    if (ch === "'") {
      inSingle = true;
      continue;
    }
    if (ch === '"') {
      inDouble = true;
      continue;
    }
    if (ch === '`') {
      inTemplate = true;
      continue;
    }

    if (ch === '{') depth += 1;
    else if (ch === '}') {
      depth -= 1;
      if (depth === 0) {
        objEnd = i + 1;
        break;
      }
    }
  }

  assert.ok(objEnd > objStart, 'Could not match closing brace for I18N object');
  const literal = appSource.slice(objStart, objEnd);
  return vm.runInNewContext(`(${literal})`, vm.createContext({}));
}

function isInsideTryBlock(source, index) {
  // Check whether `index` is preceded by a `try {` whose matching `}` has not closed yet.
  const prefix = source.slice(0, index);
  const tryRegex = /\btry\s*\{/g;
  let match;
  while ((match = tryRegex.exec(prefix)) !== null) {
    const braceStart = prefix.indexOf('{', match.index);
    let depth = 0;
    let closedBeforeIndex = false;
    for (let i = braceStart; i < prefix.length; i += 1) {
      const ch = prefix[i];
      if (ch === '{') depth += 1;
      else if (ch === '}') {
        depth -= 1;
        if (depth === 0) {
          closedBeforeIndex = true;
          break;
        }
      }
    }
    if (!closedBeforeIndex) return true;
  }
  return false;
}

const SPEC_REQUIRED_I18N_KEYS = [
  'btnDiyPlan',
  'toggleIncludeDiy',
  'diyStockTooltip',
  'modalDiyStockLabel',
  'modalDiyAddAria',
  'modalDiyRemAria',
  'feasibilityOkDiy',
  'confirmClearDescCol',
  'diyPlanTitle',
  'diyPlanSlotsUsed',
  'diyPlanEmpty',
  'diyGenTitle',
  'diyGenStandard',
  'diyGenBo3',
  'diyGenMissing',
  'diyGenIgnoreOwned',
  'diyGenFeedback',
  'diyFilterAll',
  'diyFilterPlanned',
  'diyFilterWritten',
  'diySearchPlaceholder',
  'diySearchAria',
  'diyManualLabel',
  'diyManualAddBtn',
  'diyManualFullMsg',
  'diyStatusPlanned',
  'diyStatusWritten',
  'diyToggleStatusAria',
  'diyCopyHexAria',
  'diyNotePlaceholder',
  'diyNoteAria',
  'diyReleaseSlotAria',
  'diyExportCsv',
  'diyPrintTech',
  'diyPrintProxies',
  'diyProxySizeLabel',
  'diyProxySize63',
  'diyProxySize60',
  'diyProxyStyleLabel',
  'diyProxyStylePure',
  'diyProxyStyleMarker',
  'diyClearPlan',
  'confirmClearDiyTitle',
  'confirmClearDiyDesc',
  'diyPrintEmptyMsg',
];

describe('Static Audit — I18N Parity', () => {
  it('I18N.en and I18N.fr have 100% key parity, matching value types, and all SPEC §5 keys', () => {
    const appSource = readText('app.js');
    const I18N = extractI18nFromApp(appSource);

    assert.ok(I18N && typeof I18N === 'object');
    assert.ok(I18N.en && typeof I18N.en === 'object');
    assert.ok(I18N.fr && typeof I18N.fr === 'object');

    const enKeys = new Set(Object.keys(I18N.en));
    const frKeys = new Set(Object.keys(I18N.fr));

    const missingInFr = [...enKeys].filter((k) => !frKeys.has(k));
    const missingInEn = [...frKeys].filter((k) => !enKeys.has(k));

    assert.deepEqual(missingInFr, [], `Keys missing in I18N.fr: ${missingInFr.join(', ')}`);
    assert.deepEqual(missingInEn, [], `Keys missing in I18N.en: ${missingInEn.join(', ')}`);

    for (const key of enKeys) {
      assert.equal(
        typeof I18N.en[key],
        typeof I18N.fr[key],
        `Type mismatch for I18N key "${key}": en=${typeof I18N.en[key]}, fr=${typeof I18N.fr[key]}`
      );
    }

    for (const reqKey of SPEC_REQUIRED_I18N_KEYS) {
      assert.ok(enKeys.has(reqKey), `Missing SPEC §5 key in I18N.en: ${reqKey}`);
      assert.ok(frKeys.has(reqKey), `Missing SPEC §5 key in I18N.fr: ${reqKey}`);
    }

    assert.match(I18N.en.confirmClearDescCol, /diy/i);
    assert.match(I18N.fr.confirmClearDescCol, /diy/i);
  });
});

describe('Static Audit — Security, CSP & Cache-Busting', () => {
  it('contains zero unsafe DOM HTML sinks and zero external CDN resource URLs', () => {
    const filesToScan = [
      'index.html',
      'app.js',
      'modules/diy-helpers.js',
      'modules/diy-plan.js',
      'modules/diy-print.js',
      'modules/share-modal.js',
      'modules/io-modal.js',
    ];

    for (const rel of filesToScan) {
      const content = readText(rel);
      assert.equal(
        /\.(innerHTML|outerHTML|insertAdjacentHTML)\b|document\.write\s*\(/i.test(content),
        false,
        `Unsafe HTML sink found in ${rel}`
      );
    }

    // No external CDN assets in <script>, <link>, @import, import(), fetch(), or CSS url()
    const html = readText('index.html');
    assert.equal(/<(script|link)\b[^>]*(?:src|href)\s*=\s*["']https?:\/\//i.test(html), false);

    const css = readText('styles.css');
    assert.equal(/@import\s+["']?https?:\/\/|url\(\s*["']?https?:\/\//i.test(css), false);

    for (const jsRel of ['app.js', 'modules/diy-helpers.js', 'modules/diy-plan.js', 'modules/diy-print.js', 'modules/share-modal.js', 'modules/io-modal.js']) {
      const js = readText(jsRel);
      assert.equal(/\b(?:import|fetch)\s*\(\s*["'`]https?:\/\//i.test(js), false, `External URL in ${jsRel}`);
      assert.equal(/from\s+["']https?:\/\//i.test(js), false, `External module import in ${jsRel}`);
    }
  });

  it('enforces ?v=0.4.0 cache-busting on styles.css, app.js, data JSON, and module imports', () => {
    const html = readText('index.html');
    assert.match(html, /href=["']\.\/styles\.css\?v=0\.4\.0["']/);
    assert.match(html, /src=["']\.\/app\.js\?v=0\.4\.0["']/);

    const appJs = readText('app.js');
    assert.equal(appJs.includes('?v=0.3.0'), false, 'Stale ?v=0.3.0 reference still present in app.js');
    assert.match(appJs, /['"]\.\/data\/cards\.json\?v=0\.4\.0['"]/);
    assert.match(appJs, /['"]\.\/data\/starters\.json\?v=0\.4\.0['"]/);
    assert.match(appJs, /['"]\.\/modules\/diy-helpers\.js\?v=0\.4\.0['"]/);
    assert.match(appJs, /['"]\.\/modules\/diy-plan\.js\?v=0\.4\.0['"]/);
    assert.match(appJs, /['"]\.\/modules\/diy-print\.js\?v=0\.4\.0['"]/);
    assert.match(appJs, /['"]\.\/modules\/share-modal\.js\?v=0\.4\.0['"]/);
    assert.match(appJs, /['"]\.\/modules\/io-modal\.js\?v=0\.4\.0['"]/);

    for (const modRel of ['modules/diy-plan.js', 'modules/diy-print.js']) {
      const modSrc = readText(modRel);
      const relImports = [...modSrc.matchAll(/from\s+['"](\.\/[^'"]+)['"]/g)].map((m) => m[1]);
      assert.ok(relImports.length > 0, `${modRel} should import local helper module(s)`);
      for (const imp of relImports) {
        assert.ok(imp.endsWith('?v=0.4.0'), `Import "${imp}" in ${modRel} must carry ?v=0.4.0`);
      }
    }
  });

  it('wraps localStorage and DIY navigator.clipboard accesses in try/catch', () => {
    const appJs = readText('app.js');
    for (const match of appJs.matchAll(/\blocalStorage\b/g)) {
      assert.ok(isInsideTryBlock(appJs, match.index), `Unguarded localStorage in app.js at index ${match.index}`);
    }

    for (const modRel of ['modules/diy-helpers.js', 'modules/diy-plan.js', 'modules/diy-print.js', 'modules/share-modal.js', 'modules/io-modal.js']) {
      const modSrc = readText(modRel);
      assert.equal(/\blocalStorage\b/.test(modSrc), false, `${modRel} should not touch localStorage directly`);
      for (const match of modSrc.matchAll(/\bnavigator\.clipboard\b/g)) {
        assert.ok(isInsideTryBlock(modSrc, match.index), `Unguarded navigator.clipboard in ${modRel}`);
      }
    }
  });

  it('preserves v0.2/v0.3 storage key, backward-compatible profile loading, double-confirm clear, and guards against v0.4.1 scope creep', () => {
    const appJs = readText('app.js');
    assert.match(appJs, /STORAGE_KEY\s*=\s*['"]stcg_ragnarok_data_v2['"]/);

    // Backward-compatible state/storage/import/export hooks
    assert.match(appJs, /diyCollection:\s*sanitizeCardMap\(item\.diyCollection,\s*999\)/);
    assert.match(appJs, /state\.diyPlan\s*=\s*sanitizeDiyPlan\(parsed\.diyPlan,\s*state\.cardsById\)/);
    assert.match(appJs, /state\.includeDiyInFeasibility\s*=\s*Boolean\(parsed\.includeDiyInFeasibility\)/);
    assert.match(appJs, /pendingConfirmAction\s*=\s*['"]clear-diy-plan['"]/);
    assert.match(appJs, /computeOfficialTradeSurplus/);

    const forbiddenV041 = ['diy-studio', 'diy-schema', 'NDEFReader'];
    const files = [
      'index.html',
      'styles.css',
      'app.js',
      'modules/diy-helpers.js',
      'modules/diy-plan.js',
      'modules/diy-print.js',
    ];
    for (const rel of files) {
      const content = readText(rel);
      for (const term of forbiddenV041) {
        assert.equal(content.includes(term), false, `Excluded v0.4.1 symbol "${term}" found in ${rel}`);
      }
    }
    assert.equal(fs.existsSync(path.join(ROOT, 'modules/diy-studio.js')), false);
    assert.equal(fs.existsSync(path.join(ROOT, 'modules/diy-schema.js')), false);
  });
});

describe('Static Audit — Iconography, RGAA & Print CSS', () => {
  it('validates RGAA dialog markup, required v0.4.0 hooks, and zero emojis', () => {
    const html = readText('index.html');

    // <dialog id="diy-plan-dialog"> has aria-labelledby and no redundant role="dialog" / aria-modal
    const diyDialogMatch = html.match(/<dialog\b[^>]*id=["']diy-plan-dialog["'][^>]*>/i);
    assert.ok(diyDialogMatch, 'Missing <dialog id="diy-plan-dialog"> in index.html');
    const diyDialogTag = diyDialogMatch[0];
    assert.match(diyDialogTag, /aria-labelledby=["']diy-plan-title["']/);
    assert.equal(/\brole=["']dialog["']|\baria-modal=/i.test(diyDialogTag), false);

    // No redundant role="dialog" or aria-modal on ANY <dialog>
    for (const m of html.matchAll(/<dialog\b[^>]*>/gi)) {
      assert.equal(/\brole=["']dialog["']|\baria-modal=/i.test(m[0]), false, `Redundant dialog ARIA on ${m[0]}`);
    }

    // Required v0.4.0 elements in index.html
    assert.match(html, /<section\b[^>]*id=["']print-sheet["']/i);
    assert.match(html, /id=["']btn-diy-plan["']/);
    assert.match(html, /id=["']btn-deck-diy-plan["']/);
    assert.match(html, /id=["']diy-feasibility-control["']/);
    assert.match(html, /id=["']toggle-include-diy["']/);
    assert.match(html, /id=["']modal-diy-box["']/);
    assert.match(html, /id=["']modal-diy-remove["']/);
    assert.match(html, /id=["']modal-diy-qty["']/);
    assert.match(html, /id=["']modal-diy-add["']/);

    // Zero emojis in index.html, modules/diy-*.js, or modules/share-modal.js
    for (const rel of ['index.html', 'modules/diy-helpers.js', 'modules/diy-plan.js', 'modules/diy-print.js', 'modules/share-modal.js', 'modules/io-modal.js']) {
      const content = readText(rel);
      const emojis = content.match(/\p{Extended_Pictographic}/gu);
      assert.equal(emojis, null, `Emoji characters found in ${rel}: ${emojis?.join(' ')}`);
    }
  });

  it('validates @page, @media print real mm card sizes, and prefers-reduced-motion in styles.css', () => {
    const css = readText('styles.css');
    assert.match(css, /@page\b/);
    assert.match(css, /@media\s+print\b/);
    assert.match(css, /63mm/);
    assert.match(css, /88mm/);
    assert.match(css, /60mm/);
    assert.match(css, /86mm/);
    assert.match(css, /@media\s*\(\s*prefers-reduced-motion:\s*reduce\s*\)/);
  });
});

describe('Static Audit — HTTP 200 Serving Check', () => {
  it('serves all v0.4.0 HTML, CSS, ES modules, and cards.json with HTTP 200', async () => {
    const mimeTypes = {
      '.html': 'text/html; charset=utf-8',
      '.css': 'text/css; charset=utf-8',
      '.js': 'application/javascript; charset=utf-8',
      '.mjs': 'application/javascript; charset=utf-8',
      '.json': 'application/json; charset=utf-8',
    };

    const server = http.createServer((req, res) => {
      const urlPath = new URL(req.url, 'http://127.0.0.1').pathname;
      const rel = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
      const fullPath = path.resolve(ROOT, rel);
      if (!fullPath.startsWith(ROOT) || !fs.existsSync(fullPath) || fs.statSync(fullPath).isDirectory()) {
        res.writeHead(404);
        res.end('Not Found');
        return;
      }
      const ext = path.extname(fullPath);
      res.writeHead(200, { 'Content-Type': mimeTypes[ext] || 'application/octet-stream' });
      fs.createReadStream(fullPath).pipe(res);
    });

    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    try {
      const { port } = server.address();
      const base = `http://127.0.0.1:${port}`;
      const paths = [
        '/',
        '/styles.css?v=0.4.0',
        '/app.js?v=0.4.0',
        '/modules/diy-helpers.js?v=0.4.0',
        '/modules/diy-plan.js?v=0.4.0',
        '/modules/diy-print.js?v=0.4.0',
        '/modules/share-modal.js?v=0.4.0',
        '/modules/io-modal.js?v=0.4.0',
        '/data/cards.json?v=0.4.0',
      ];

      for (const p of paths) {
        const res = await fetch(`${base}${p}`);
        assert.equal(res.status, 200, `Expected HTTP 200 for ${p}, got ${res.status}`);
        const body = await res.text();
        assert.ok(body.length > 0, `Empty response for ${p}`);
        if (p.startsWith('/data/cards.json')) {
          const parsed = JSON.parse(body);
          assert.equal(Array.isArray(parsed), true);
          assert.equal(parsed.length, 120);
        }
      }
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });
});
