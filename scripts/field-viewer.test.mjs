import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const root = new URL('../public/field/', import.meta.url);
const html = readFileSync(new URL('biobuzz.html', root), 'utf8');
const version = html.match(/field\.js\?v=([\w.]+)/)?.[1];
const url = new URL('https://preview.invalid/field/field.js?v=' + version);
const early = new URL('seasons-early.js', root);
const later = process.env.ARES_FIELD_LATER_MODULE
  ? new URL(process.env.ARES_FIELD_LATER_MODULE, 'file:')
  : new URL('seasons-later.js', root);

function mockElement(extra = {}) {
  const callbacks = new Map();
  return Object.assign({
    dataset: {},
    hidden: false,
    disabled: false,
    classList: { add() {}, contains() { return false; }, remove() {} },
    setAttribute() {},
    addEventListener(name, callback) { callbacks.set(name, callback); },
    fire(name, data) { callbacks.get(name)?.(data || {}); },
  }, extra);
}

async function moduleFromFile(ref) {
  // These browser scene modules have no relatives, so import as explicit ESM
  // without changing the app's package-wide .js mode.
  return import('data:text/javascript;base64,' + readFileSync(ref).toString('base64'));
}

function preparedViewer(choose, year = 2019, canDraw = true, embedded = false) {
  const elements = Object.fromEntries([
    'field-state', 'guide-link', 'cad-link', 'scene-title', 'scene-subtitle', 'season-select',
    'viewer-status', 'retry-field', 'reload-field', 'view-tag', 'reset',
  ].map(id => ['#' + id, mockElement()]));
  elements['#guide-link'].href = 'https://ftc-resources.firstinspires.org/ftc/archive';
  elements['#season-select'].closest = () => mockElement();
  const mark = mockElement();
  let projected = [];
  const capture = (x, y) => {
    assert(Number.isFinite(x) && Number.isFinite(y));
    projected.push([x,y]);
  };
  const canvas = mockElement({
    parentElement: mark,
    clientWidth: 400, clientHeight: 268,
    getContext: () => canDraw ? {
      beginPath() {}, closePath() {}, fill() {}, stroke() {}, setTransform() {},
      clearRect() { projected = []; },
      lineTo: capture, moveTo: capture, arc: capture,
      createRadialGradient() { return {addColorStop() {}}; },
    } : null,
  });
  elements['#field'] = canvas;
  const views = ['perspective', 'overview'].map(view => mockElement({ dataset: { view } }));
  const zoom = ['in', 'out'].map(zoom => mockElement({ dataset: { zoom } }));
  const requested = new URL('https://preview.invalid/field/biobuzz?year=' + year + (embedded ? '&embed=1' : ''));
  const loadLog = [];
  const consoleErrors = [];
  const standaloneWindow = {};
  standaloneWindow.parent = embedded ? {postMessage(){}} : standaloneWindow;
  const sandbox = {
    window: standaloneWindow,
    URL, URLSearchParams, setTimeout, clearTimeout, devicePixelRatio: 1,
    ResizeObserver: class { observe() {} },
    matchMedia: () => ({ matches: false }),
    requestAnimationFrame(fn) { setImmediate(fn); return 1; },
    document: {
      documentElement: mockElement(),
      querySelector(id) { return elements[id]; },
      querySelectorAll(sel) { return sel === '[data-view]' ? views : zoom; },
    },
    location: { href: requested.href, search: requested.search, origin:requested.origin },
    history: { replaceState(_, __, next) { sandbox.location.href = next.href; } },
    console: { error(...args) { consoleErrors.push(args); } },
    importMock(href) {
      const request = new URL(href);
      loadLog.push(request);
      return choose(request);
    },
  };
  const source = readFileSync(new URL('field.js', root), 'utf8')
    .replaceAll('import.meta.url', JSON.stringify(url.href))
    .replace('import(src.href)', 'importMock(src.href)');
  vm.runInNewContext(source, sandbox, { filename: 'field.js' });
  return { canvas, elements, sandbox, loadLog, consoleErrors, points: () => projected, zoom };
}

test('embedded canvas captures modified wheel and Safari pinch, not scroll', async () => {
  const {canvas,points}=preparedViewer(()=>moduleFromFile(early),2019,true,true);
  await until(()=>points().length>700);
  const before=JSON.stringify(points());
  let prevented=0;
  const fire=(name,extra={}) => canvas.fire(name,{cancelable:true,deltaY:18,preventDefault(){prevented++;},...extra});
  fire('wheel');
  assert.equal(prevented,0);
  fire('wheel',{ctrlKey:true});
  assert.equal(prevented,1);
  await until(()=>JSON.stringify(points())!==before);
  const wheelZoom=JSON.stringify(points());
  fire('gesturestart',{scale:1});
  fire('gesturechange',{scale:1.3});
  fire('gestureend',{scale:1.3});
  assert.equal(prevented,4);
  await until(()=>JSON.stringify(points())!==wheelZoom);
  assert.notEqual(JSON.stringify(points()),wheelZoom);
  fire('wheel',{metaKey:true,cancelable:false});
  assert.equal(prevented,4);
});

async function until(predicate) {
  for (let i = 0; i < 80; i++) {
    if (predicate()) return;
    await new Promise(resolve => setTimeout(resolve, 2));
  }
  assert.fail('viewer state did not settle');
}

test('static markup matches asset releases and still offers guide/reload if the script fails', () => {
  assert(version);
  assert.match(html, new RegExp('field\\.css\\?v=' + version.replaceAll('.', '\\.')));
  assert.match(html, /id="reload-field" href=""/);
  assert.match(html, /id="guide-link" href="https:\/\/ftc-resources\.firstinspires\.org\/ftc\/archive"/);
  assert.equal((html.match(/<option value="20(?:19|2[0-6])">/g) || []).length, 8);
  assert.doesNotMatch(html,/Perspective|Overhead|data-view=/);
  const stage=html.slice(html.indexOf('<div class="stage">'),html.indexOf('<div class="details">'));
  assert.match(stage,/data-zoom="in"/);
  assert.match(stage,/data-zoom="out"/);
});

test('in-stage zoom buttons work and reset restores the exact initial camera', async () => {
  const { elements, points, zoom }=preparedViewer(()=>moduleFromFile(early),2019,true,true);
  await until(()=>points().length>700);
  const initial=JSON.stringify(points());
  zoom.find(button=>button.dataset.zoom==='in').fire('click');
  await until(()=>JSON.stringify(points())!==initial);
  const closer=JSON.stringify(points());
  zoom.find(button=>button.dataset.zoom==='out').fire('click');
  await until(()=>JSON.stringify(points())!==closer);
  elements['#reset'].fire('click');
  await until(()=>JSON.stringify(points())===initial);
});

test('renders all eight distinct fields and uses the HTML release for both lazy chunks', async () => {
  const choose = async request => moduleFromFile(request.pathname.endsWith('seasons-early.js') ? early : later);
  const { canvas, elements, points, loadLog, consoleErrors } = preparedViewer(choose);
  const found = new Set();
  for (let year = 2019; year <= 2026; year++) {
    if (year !== 2019) {
      elements['#season-select'].value = String(year);
      elements['#season-select'].fire('change');
    }
    await until(() => canvas.dataset.season === String(year) && points().length > 700);
    assert.equal(elements['#field-state'].hidden, true);
    assert.match(elements['#guide-link'].href, /^https:/);
    found.add(JSON.stringify(points()));
  }
  assert.equal(found.size, 8);
  assert.equal(consoleErrors.length, 0);
  assert.deepEqual([...new Set(loadLog.map(u => u.pathname))],
    ['/field/seasons-early.js', '/field/seasons-later.js']);
  assert(loadLog.every(u => u.searchParams.get('v') === version && !u.searchParams.has('retry')));
});

test('shows honest failure and a fresh retry URL rather than serving an old season', async () => {
  const earlyScenes = await moduleFromFile(early);
  const { canvas, elements, points, loadLog, consoleErrors, sandbox } = preparedViewer(
    req => req.searchParams.has('retry') ? Promise.resolve(earlyScenes) : Promise.reject(new TypeError('404')),
    2026,
  );
  await until(() => !elements['#retry-field'].hidden);
  assert.equal(canvas.dataset.season, undefined);
  assert.match(elements['#viewer-status'].textContent, /Could not load/);
  assert.equal(elements['#reload-field'].hidden, false);
  assert.match(elements['#guide-link'].href, /^https:/);
  assert.equal(elements['#reset'].disabled, true);
  elements['#season-select'].value = '2019';
  elements['#season-select'].fire('change');
  await until(() => !elements['#retry-field'].hidden);
  assert.equal(new URL(sandbox.location.href).searchParams.get('year'), '2019');
  elements['#retry-field'].fire('click');
  await until(() => canvas.dataset.season === '2019' && points().length > 700);
  assert.equal(elements['#field-state'].hidden, true);
  assert.equal(elements['#reset'].disabled, false);
  const latest = loadLog.at(-1);
  assert.equal(latest.pathname, '/field/seasons-early.js');
  assert.equal(latest.searchParams.get('v'), version);
  assert.equal(latest.searchParams.get('retry'), '1');
  assert.equal(consoleErrors.length, 2);
});
