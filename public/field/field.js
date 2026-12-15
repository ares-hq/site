'use strict';

// ARES original field schematics. x/z are floor coordinates in inches; +y is height.
// Season assets are rendered locally; only the verified same-origin embed may supply scoring evidence.
const params = new URLSearchParams(location.search);
const release = new URL(import.meta.url).searchParams.get('v') || '20261215.2';
const context = params.get('context');
const matchContext = context === 'match';
const heatContext = context === 'heat';
const inFrame = window.parent !== window;
const embed = inFrame && (params.get('embed') === '1' || matchContext || heatContext);
if (embed) document.documentElement.classList.add('embedded');
if (embed && matchContext) document.documentElement.classList.add('match-embedded');
if (params.get('theme') === 'dark' ||
    (!params.has('theme') && matchMedia('(prefers-color-scheme: dark)').matches)) {
  document.documentElement.classList.add('dark');
}

const canvas = document.querySelector('#field');
const stage = canvas.parentElement;
const ctx = canvas.getContext('2d', { alpha: true });
const dark = document.documentElement.classList.contains('dark');
const faces = [];
const overlayFaces = [];
const setupOrbs = [];
let faceSink = faces;
const palette = {
  floor: dark ? '#52565c' : '#939ba6',
  floorAlt: dark ? '#585d63' : '#9ca4ae',
  floorEdge: dark ? '#373a3f' : '#747d8b',
  seam: dark ? '#343940' : '#646d7a',
  rail: dark ? '#7f8998' : '#64758c',
  railTop: dark ? '#b0bac7' : '#d5dce5',
  clear: dark ? 'rgba(125,148,171,.09)' : 'rgba(184,208,230,.22)',
  metal: dark ? '#aeb7c5' : '#69758a',
  red: ['#be4849', '#e97774', '#8e3438'],
  blue: ['#286cba', '#5c98df', '#234d8a'],
  gold: ['#c6912c', '#f1ca72', '#906520'],
};

function face(points, fill, edge = null, layer = null) {
  // Flat tape/decal faces sit above all floor tiles but below field hardware.
  // Otherwise, a nearby tile's average depth can partly hide a long tape line.
  const marking = points[0][1] > .02 && points[0][1] <= .3 &&
    points.every((point) => point[1] === points[0][1]);
  faceSink.push({ points, fill, edge, layer: layer ?? (marking ? -1 : 0) });
}
function heatFace(points, alphas, color) {
  // Heat sits above tape and tiles, beneath scoring hardware. Its elevation and
  // color encode relative concentration, not robot motion or physical height.
  faceSink.push({points,fill:null,edge:null,layer:-.5,heat:{alphas,color}});
}
function rect(x0, z0, x1, z1, y, fill, edge = null, layer = null) {
  face([[x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]], fill, edge, layer);
}
function box(x, y, z, w, h, d, colors, pose = (p) => p) {
  const r = [
    [x-w/2,y,z-d/2],[x+w/2,y,z-d/2],[x+w/2,y,z+d/2],[x-w/2,y,z+d/2],
    [x-w/2,y+h,z-d/2],[x+w/2,y+h,z-d/2],[x+w/2,y+h,z+d/2],[x-w/2,y+h,z+d/2],
  ].map(pose);
  for (const [indices, color] of [
    [[0,1,5,4],colors[2]], [[1,2,6,5],colors[0]], [[2,3,7,6],colors[0]],
    [[3,0,4,7],colors[2]], [[4,5,6,7],colors[1]], [[0,3,2,1],colors[2]],
  ]) face(indices.map((i) => r[i]), color);
}
function bar(a, b, width, colors) {
  const along = normalize(b.map((v, i) => v - a[i]));
  const side = normalize(cross(along, Math.abs(along[1]) > .9 ? [0,0,1] : [0,1,0]));
  const up = cross(along, side);
  const corners = (v) => [[-1,-1],[1,-1],[1,1],[-1,1]].map(([i,j]) =>
    v.map((n,k) => n + width * .5 * (i * side[k] + j * up[k])));
  const p = [...corners(a), ...corners(b)];
  for (let i = 0; i < 4; i++) {
    const n = (i + 1) % 4;
    face([p[i],p[n],p[n+4],p[i+4]], colors[i % 3]);
  }
  face(p.slice(0,4), colors[2]);
  face(p.slice(4), colors[1]);
}
function cross([a,b,c], [d,e,f]) {
  return [b*f-c*e,c*d-a*f,a*e-b*d];
}
function normalize(v) {
  const length = Math.hypot(...v);
  return v.map((n) => n / length);
}

function ring(x, z, r, y, phi, rotate = (p) => p) {
  return Array.from({length: 6}, (_,i) => {
    const a = phi + i * Math.PI / 3;
    return rotate([x + r * Math.cos(a),y,z + r * Math.sin(a)]);
  });
}

function hollowCup(x, z, y, radius, bottomRadius, height, colors, rotate = (p) => p) {
  const phi = Math.PI / 6;
  const bottom = ring(x,z,bottomRadius,y,phi,rotate);
  const outer = ring(x,z,radius,y+height,phi,rotate);
  const inner = ring(x,z,radius-1.25,y+height+.05,phi,rotate);
  const innerFloor = ring(x,z,bottomRadius*.79,y+1,phi,rotate);
  face([...bottom].reverse(), colors[2]);
  face(innerFloor, colors[2]);
  for (let i = 0; i < 6; i++) {
    const j = (i+1)%6;
    face([bottom[i],bottom[j],outer[j],outer[i]], colors[i%3]);
    face([outer[i],outer[j],inner[j],inner[i]], colors[1]);
    face([innerFloor[i],innerFloor[j],inner[j],inner[i]], colors[2]);
  }
}

function addArena() {
  // Wall band and tiled interior are split into short spans to retain painter ordering.
  for (let i = 0; i < 6; i++) {
    const start = -72 + i * 24;
    const end = start + 24;
    face([[start,0,-72],[end,0,-72],[end,-2,-72],[start,-2,-72]], palette.floorEdge);
    face([[start,0,72],[end,0,72],[end,-2,72],[start,-2,72]], palette.floorEdge);
    face([[-72,0,start],[-72,0,end],[-72,-2,end],[-72,-2,start]], palette.floorEdge);
    face([[72,0,start],[72,0,end],[72,-2,end],[72,-2,start]], palette.floorEdge);
    for (let j = 0; j < 6; j++) {
      const z = -72 + j * 24;
      rect(start,z,end,z+24,0,(i+j)%2 ? palette.floor : palette.floorAlt,palette.seam,-2);
    }
    for (const wall of [-72,72]) {
      face([[start,2,wall],[end,2,wall],[end,11,wall],[start,11,wall]], palette.clear);
      face([[wall,2,start],[wall,2,end],[wall,11,end],[wall,11,start]], palette.clear);
    }
  }
  const rails = [palette.rail,palette.railTop,palette.rail];
  for (const wall of [-72,72]) {
    for (const height of [0,11]) {
      for (let i=0; i<6; i++) {
        const p=-72+i*24;
        box(p+12,height,wall,24,1.2,1.35,rails);
        box(wall,height,p+12,1.35,1.2,24,rails);
      }
    }
    for (const p of [-72,-24,24,72]) {
      box(p,0,wall,1.6,12.3,1.6,rails);
      if (Math.abs(p) !== 72) box(wall,0,p,1.6,12.3,1.6,rails);
    }
  }

}

const seasonSelect = document.querySelector('#season-select');
const title = document.querySelector('#scene-title');
const subtitle = document.querySelector('#scene-subtitle');
const guideLink = document.querySelector('#guide-link');
const fieldState = document.querySelector('#field-state');
const sceneStatus = document.querySelector('#viewer-status');
const retryField = document.querySelector('#retry-field');
const reloadField = document.querySelector('#reload-field');
const geometry = { face, heatFace, rect, box, bar, hollowCup, palette,
  orb(point,radius,kind) { setupOrbs.push({point,radius,kind}); },
};
const gameNames = {
  2019: 'Skystone', 2020: 'Ultimate Goal', 2021: 'Freight Frenzy', 2022: 'Power Play',
  2023: 'Centerstage', 2024: 'Into the Deep', 2025: 'Decode', 2026: 'BioBuzz',
};
const defaultFieldGuide = guideLink.href;
const cadLink = document.querySelector('#cad-link');
const supported = new Set(Object.keys(gameNames).map(Number));
const requestedYear = Number(params.get('year'));
const initialYear = supported.has(requestedYear) ? requestedYear : 2026;
let loadId = 0;
let retryNumber = 0;
let requestedScene = initialYear;
const parentWindow = embed ? window.parent : null;
const viewer = document.querySelector('.viewer');
const heatEvidence = document.querySelector('#heat-evidence');
const heatSummary = document.querySelector('#heat-evidence-summary');
const heatLegend = document.querySelector('#heat-evidence-legend');
let sceneHeatAnchors = {};
let requestedHeightFrame = 0;
let previousHeightKey = '';
const matchEvidence = document.querySelector('#match-evidence');
const evidenceSummary = document.querySelector('#match-evidence-summary');
const annotationDetails = document.querySelector('#match-annotations');
const annotationList = document.querySelector('#match-markers');
const overlaySwitch = document.querySelector('#overlay-switch');
const overlayToggle = document.querySelector('#show-match-data');
let pendingOverlay = null;
let overlayRequest = 0;
let overlayMarkers = [];
let flowerOrbs = [];
let overlayModulePromise;

function addFieldMarkerAnnotation(text) {
  if (!annotationList) return;
  const item = document.createElement('li');
  item.textContent = text;
  annotationList.appendChild(item);
}

const flowerPieceLabels = {POLLEN:'Pollen', RED_NECTAR:'Red nectar', BLUE_NECTAR:'Blue nectar'};

function addFlowersToMarkerKey(flowers) {
  const item = document.createElement('li');
  item.className = 'flower-key';
  const title = document.createElement('strong');
  title.textContent = 'Final Flower contents';
  const rows = document.createElement('ul');
  rows.className = 'flower-key-grid';
  for (const {label,marker,pieces} of flowers) {
    const row = document.createElement('li');
    const name = document.createElement('strong');
    name.textContent = marker + ' · ' + label;
    const seq = document.createElement('span');
    seq.className = 'flower-key-sequence';
    if (!pieces?.length) {
      seq.textContent = pieces === null ? 'Not reported' : 'Empty';
    } else {
      seq.setAttribute('role', 'img');
      seq.setAttribute('aria-label', pieces.map(piece => flowerPieceLabels[piece]).join(', '));
      for (const piece of pieces) {
        const token = document.createElement('span');
        token.className = 'flower-piece';
        token.dataset.piece = piece;
        token.title = flowerPieceLabels[piece];
        token.setAttribute('aria-hidden', 'true');
        seq.appendChild(token);
      }
    }
    row.append(name,seq);
    rows.appendChild(row);
  }
  const legend = document.createElement('p');
  legend.className = 'flower-key-legend';
  for (const [token,name] of Object.entries(flowerPieceLabels)) {
    const tag = document.createElement('span');
    const swatch = document.createElement('span');
    swatch.className = 'flower-piece';
    swatch.dataset.piece = token;
    swatch.setAttribute('aria-hidden', 'true');
    tag.append(swatch,name);
    legend.appendChild(tag);
  }
  item.append(title,rows,legend);
  annotationList.appendChild(item);
}

function clearMatchEvidence() {
  overlayFaces.length = 0;
  overlayMarkers = [];
  flowerOrbs = [];
  delete canvas.dataset.flowerPieces;
  delete canvas.dataset.overlay;
  if (matchEvidence) matchEvidence.hidden = !matchContext;
  if (heatEvidence) heatEvidence.hidden = true;
  if (annotationDetails) annotationDetails.hidden = !matchContext;
  if (annotationList) {
    annotationList.replaceChildren();
    if (matchContext) addFieldMarkerAnnotation('No field markers for this phase.');
  }
  announceHeight();
}

function postToParent(type, season, fields = {}) {
  parentWindow?.postMessage({type,season,...fields}, location.origin);
}

function announceHeight() {
  if (!parentWindow || !viewer || requestedHeightFrame) return;
  requestedHeightFrame = requestAnimationFrame(() => {
    requestedHeightFrame = 0;
    // Never measure the html/body scrollHeight: it can equal the iframe
    // viewport and cause parent/child height announcements to amplify.
    const height = Math.ceil(viewer.getBoundingClientRect().height);
    if (!Number.isSafeInteger(height) || height < 100 || height > 2000) return;
    const key = requestedScene + ':' + height;
    if (previousHeightKey === key) return;
    previousHeightKey = key;
    postToParent('ares:field-height:v1',requestedScene,{height});
  });
}
if (parentWindow && viewer) {
  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(announceHeight).observe(viewer);
  addEventListener('resize',announceHeight);
  addEventListener('load',announceHeight);
  document.fonts?.ready.then(announceHeight).catch(() => {});
  viewer.addEventListener('toggle',announceHeight,true);
  announceHeight();
}

function overlayModule() {
  if (!overlayModulePromise) {
    const url = new URL('./field-overlay.js', import.meta.url);
    url.searchParams.set('v', release);
    overlayModulePromise = import(url.href);
  }
  return overlayModulePromise;
}

async function applyMatchEvidence(data) {
  const request = ++overlayRequest;
  const year = Number(canvas.dataset.season);
  if (!parentWindow || year !== data.season) return;
  try {
    const module = await overlayModule();
    if (request !== overlayRequest || Number(canvas.dataset.season) !== year) return;
    const evidence = module.validateOverlay(data, year);
    if (!evidence) return;
    clearMatchEvidence();
    faceSink = overlayFaces;
    let rendered;
    try { rendered = module.buildOverlay(geometry, evidence); }
    finally { faceSink = faces; }
    overlayMarkers = rendered.markers;
    flowerOrbs = rendered.flowerOrbs ?? [];
    if (rendered.flowerKey?.length) canvas.dataset.flowerPieces = String(flowerOrbs.length);
    canvas.dataset.overlay = rendered.mode;
    if (rendered.active) {
      const match = evidence.matchLabel ? evidence.matchLabel + ': ' : '';
      const phase = evidence.phase === 'auto' ? 'Autonomous' : 'End of match';
      const reported = evidence.junctions?.some(j => j.cones?.length || j.red || j.blue || j.beacon);
      const exact = evidence.junctions === null ? '' : reported
        ? phase + ' junction snapshot. Cone order appears only where recorded.'
        : phase + ': no junction pieces recorded.';
      const aggregate = rendered.positioned?.size
        ? ' Numbered markers indicate scoring areas, not piece positions.'
        : !exact && !evidence.flowers.length && !evidence.classifier ? 'Scoring totals available; no positions in this feed.' : '';
      const flowers = evidence.flowers.length ? 'Flower stacks show recorded pieces, not exact positions. The key lists the full contents.' : '';
      const classifier = evidence.classifier ? 'Classifier colors are shown in recorded order, not as field positions.' : '';
      evidenceSummary.textContent = match + [exact,aggregate.trim(),flowers,classifier].filter(Boolean).join(' ');
      matchEvidence.hidden = false;
      overlaySwitch.hidden = !overlayFaces.length && !overlayMarkers.length;
      overlayToggle.checked = true;
      if (rendered.positioned?.size || rendered.flowerKey?.length || (!embed && evidence.classifier)) {
        annotationDetails.hidden = false;
        annotationList.replaceChildren();
        for (const entry of evidence.areas) {
          const marker = rendered.positioned.get(entry.fieldArea);
          if (!marker) continue;
          const values = [
            entry.red === null ? null : 'Red ' + entry.red,
            entry.blue === null ? null : 'Blue ' + entry.blue,
          ].filter(Boolean).join(' / ');
          const suffix = entry.unit === 'points' ? ' pts' : '';
          addFieldMarkerAnnotation(marker.label + '. ' + entry.label + ' (' + entry.phase + '): ' + values + suffix);
        }
        if (rendered.flowerKey?.length) addFlowersToMarkerKey(rendered.flowerKey);
        if (!embed && evidence.classifier) {
          const classifierNames = {NONE:'Empty',PURPLE:'Purple',GREEN:'Green'};
          for (const [side,colors] of [['Red',evidence.classifier.red],['Blue',evidence.classifier.blue]]) {
            if (colors) addFieldMarkerAnnotation(side + ' classifier: ' + colors.map(color => classifierNames[color]).join(', '));
          }
        }
      }
    }
    schedule();
    announceHeight();
    postToParent('ares:field-overlay-applied:v1',year,{
      mode:rendered.mode,phase:evidence.phase,
      junctionCount:evidence.junctions?.length ?? null,areaCount:evidence.areas.length,
      flowerCount:evidence.flowers.length,hasClassifier:!!evidence.classifier,
    });
  } catch (error) {
    if (request !== overlayRequest) return;
    clearMatchEvidence();
    canvas.dataset.overlay = 'unavailable';
    matchEvidence.hidden = false;
    overlaySwitch.hidden = true;
    evidenceSummary.textContent = 'Field scoring overlay unavailable; the field layout is still available.';
    console.error('Unable to display match field evidence:', error);
    schedule();
  }
}

async function applyHeatEvidence(data) {
  const request = ++overlayRequest;
  const year = Number(canvas.dataset.season);
  if (!parentWindow || year !== data.season) return;
  if (data.heat === null) {
    clearMatchEvidence();
    canvas.dataset.overlay = 'none';
    schedule();
    announceHeight();
    return;
  }
  try {
    const module = await overlayModule();
    if (request !== overlayRequest || Number(canvas.dataset.season) !== year) return;
    const heat = module.validateHeatOverlay(data,year);
    if (!heat) return;
    clearMatchEvidence();
    faceSink = overlayFaces;
    let drawn;
    try { drawn = module.buildHeatOverlay(geometry,heat,sceneHeatAnchors); }
    finally { faceSink = faces; }
    canvas.dataset.overlay = drawn.mode;
    overlayToggle.checked = true;
    // The event panel owns the legend/status; adding it below its embedded
    // canvas changes the frame height every time phases are toggled.
    heatEvidence.hidden = embed;
    heatLegend.replaceChildren(...drawn.phases.map(({tone,status}) => {
      const label = document.createElement('li');
      label.style.setProperty('--heat-color','rgb(' + tone.rgb.join(',') + ')');
      label.textContent = tone.label + (status === 'zero' ? ' (zero)' : status === 'missing' ? ' (no mapped data)' : '');
      return label;
    }));
    heatLegend.hidden = false;
    const measurement = heat.unit === 'points' ? 'points' : 'counts';
    heatSummary.textContent = drawn.mode === 'heat-compare'
      ? 'Colors blend where scoring areas overlap on one ' + measurement + ' scale. This is not robot tracking.'
      : drawn.mode === 'heat'
        ? 'Relative ' + measurement + ' over mapped scoring areas. Not robot movement or exact piece positions.'
        : 'No positive mapped scoring values to plot. The legend distinguishes zero from missing data.';
    schedule();
    announceHeight();
    postToParent('ares:field-overlay-applied:v1',year,{
      context:'heat',mode:drawn.mode,phase:heat.phase,sampleCount:heat.sampleCount,
      areaCount:drawn.mappedAreaCount,junctionCount:drawn.junctionCount,meshFaces:drawn.meshFaces,
      phases:drawn.phases.map(({key,status,sampleCount})=>({key,status,sampleCount})),
    });
  } catch (error) {
    if (request !== overlayRequest) return;
    clearMatchEvidence();
    canvas.dataset.overlay = 'unavailable';
    heatEvidence.hidden = embed;
    heatLegend.hidden = true;
    heatSummary.textContent = 'Scoring activity unavailable; the field layout is still available.';
    console.error('Unable to display field scoring activity:',error);
    schedule();
    announceHeight();
  }
}

const applyScoring = heatContext ? applyHeatEvidence : applyMatchEvidence;
if (parentWindow) {
  seasonSelect.closest('label').hidden = true;
  if (matchContext || heatContext) {
    overlayToggle.addEventListener('change', schedule);
    window.addEventListener('message', (event) => {
      const data = event.data;
      if (event.source !== parentWindow || event.origin !== location.origin ||
          !data || data.type !== 'ares:field-overlay:v1' || data.season !== requestedScene) return;
      if (heatContext ? data.context !== 'heat' : data.context !== undefined && data.context !== 'match') return;
      pendingOverlay = data;
      if (Number(canvas.dataset.season) === data.season) applyScoring(data);
    });
  }
}

function getSeasonModule(year, retry) {
  // Cache the matched release normally. Explicit Retry uses a new URL because
  // a browser may remember a failed dynamic import for this document.
  const src = new URL(year <= 2022 ? './seasons-early.js' : './seasons-later.js', import.meta.url);
  src.searchParams.set('v', release);
  if (retry) src.searchParams.set('retry', String(retry));
  let timeout;
  const deadline = new Promise((_, reject) => {
    timeout = setTimeout(() => reject(new Error('Field data request timed out')), 10000);
  });
  return Promise.race([import(src.href), deadline]).finally(() => clearTimeout(timeout));
}

async function selectSeason(year, updateUrl = false, retry = 0) {
  const id = ++loadId;
  requestedScene = year;
  sceneHeatAnchors = {};
  previousHeightKey = '';
  overlayRequest++;
  if (pendingOverlay?.season !== year) pendingOverlay = null;
  clearMatchEvidence();
  const name = gameNames[year];
  seasonSelect.value = String(year);
  document.title = name + ' field · ARES';
  title.textContent = name + ' field';
  subtitle.textContent = 'Simplified layout';
  sceneStatus.textContent = 'Loading field…';
  fieldState.hidden = false;
  retryField.hidden = true;
  reloadField.hidden = true;
  guideLink.href = defaultFieldGuide;
  if (cadLink) cadLink.hidden = true;
  faces.length = 0;
  setupOrbs.length = 0;
  delete canvas.dataset.setupPieces;
  delete canvas.dataset.season;
  canvas.setAttribute('aria-label', 'Loading ' + name + ' field layout.');
  stage.setAttribute('aria-busy', 'true');
  for (const control of cameraControls) control.disabled = true;
  schedule();
  if (updateUrl) {
    const url = new URL(location.href);
    url.searchParams.set('year', String(year));
    history.replaceState(null, '', url);
  }
  try {
    const mod = await getSeasonModule(year, retry);
    if (id !== loadId) return;
    const scene = mod.scenes?.[year];
    if (!scene) throw new Error('The field definition was not found');
    faces.length = 0;
    addArena();
    scene.build(geometry,{setup:!matchContext && !heatContext});
    if (setupOrbs.length) canvas.dataset.setupPieces = String(setupOrbs.length);
    sceneHeatAnchors = scene.heatAnchors ?? {};
    subtitle.textContent = scene.period + ' FTC season · ' + (setupOrbs.length ? 'Starting setup' : 'Field layout');
    guideLink.href = scene.guide;
    if (cadLink && scene.cad) {
      cadLink.href = scene.cad;
      cadLink.hidden = false;
    }
    canvas.setAttribute('aria-label', name + ' field schematic. ' + (scene.description || ''));
    canvas.dataset.season = String(year);
    fieldState.hidden = true;
    for (const control of cameraControls) control.disabled = false;
    resetCamera();
    if (pendingOverlay?.season === year) applyScoring(pendingOverlay);
    postToParent('ares:field-ready:v1',year);
    announceHeight();
  } catch (error) {
    if (id !== loadId) return;
    console.error('Unable to render the selected FTC field:', error);
    faces.length = 0;
    subtitle.textContent = 'Field unavailable';
    canvas.setAttribute('aria-label', 'Selected field schematic is unavailable.');
    delete canvas.dataset.season;
    sceneStatus.textContent = 'Could not load this field. Retry, choose another season, or use the field guide.';
    fieldState.hidden = false;
    retryField.hidden = false;
    reloadField.hidden = false;
    schedule();
  } finally {
    if (id === loadId) stage.setAttribute('aria-busy', 'false');
  }
}

const DEFAULT = { yaw: .65, pitch: .67, distance: 320 };
let camera = { ...DEFAULT };
let pendingFrame = 0;
const dot = (a,b) => a.reduce((sum,v,i) => sum + v*b[i],0);
const clamp = (n,min,max) => Math.max(min,Math.min(max,n));
const zoomButtons = [...document.querySelectorAll('[data-zoom]')];
const resetButton = document.querySelector('#reset');
const cameraControls = [...zoomButtons, resetButton];

function makeProjector(width,height) {
  const [cy,sy] = [Math.cos(camera.yaw),Math.sin(camera.yaw)];
  const [cp,sp] = [Math.cos(camera.pitch),Math.sin(camera.pitch)];
  const back = [cp*sy,sp,cp*cy];
  const right = [cy,0,-sy];
  const up = cross(back,right);
  const focal = Math.min(width,height) * 1.51;
  const focusY = 11;
  // Leave room for the camera controls below the near alliance tape.
  const centerY = height * (requestedScene === 2026 ? .44 : .5);
  return ([x,y,z]) => {
    const p = [x,y-focusY,z];
    const depth = camera.distance-dot(back,p);
    return [width/2+focal*dot(right,p)/depth,centerY-focal*dot(up,p)/depth,depth];
  };
}

function projectAll(project, showEvidence) {
  const scene = showEvidence && overlayFaces.length ? faces.concat(overlayFaces) : faces;
  const projectedFaces = scene.map(({points,fill,edge,layer,heat}) => {
    const projected = points.map(project);
    return { points:projected, depth:projected.reduce((sum,p) => sum+p[2],0)/projected.length, fill, edge, layer, heat };
  });
  const orbs = showEvidence && flowerOrbs.length ? flowerOrbs : setupOrbs;
  for (const {point,radius,kind} of orbs) {
    const [x,y,depth] = project(point);
    if (depth < 15) continue;
    const measure = (axis) => {
      const [rimX,rimY] = project(point.map((v,i)=>v+(axis===i?radius:0)));
      return Math.hypot(rimX-x,rimY-y);
    };
    const size = Math.max(1.5,measure(0),measure(1),measure(2));
    projectedFaces.push({depth,layer:0,orb:{x,y,size,kind}});
  }
  return projectedFaces.sort((a,b) => a.layer-b.layer || b.depth-a.depth);
}

const orbColors = {
  POLLEN: ['#fff0a3','#f5bd31','#93500a'],
  RED_NECTAR: ['#ffd3c5','#ec5c52','#8a252e'],
  BLUE_NECTAR: ['#ceeaff','#539fea','#234a94'],
};

function drawFlowerOrb({x,y,size,kind}) {
  const [light,base,shade] = orbColors[kind];
  const finish = ctx.createRadialGradient(x-size*.35,y-size*.35,0,x,y,size);
  finish.addColorStop(0,light);
  finish.addColorStop(.62,base);
  finish.addColorStop(1,shade);
  ctx.beginPath();
  ctx.arc(x,y,size,0,Math.PI*2);
  ctx.fillStyle = finish;
  ctx.fill();
  // A few recesses suggest the molded game pieces at close zoom.
  if (size >= 4) {
    ctx.fillStyle = shade;
    for (const [dx,dy] of [[-.25,-.17],[.33,.07],[-.04,.38]]) {
      ctx.beginPath();
      ctx.arc(x+dx*size,y+dy*size,size*.12,0,Math.PI*2);
      ctx.fill();
    }
  }
}

function heatFill(points, {alphas,color}) {
  const [a,b,c] = points;
  const [v0,v1,v2] = alphas;
  let minIndex = 0, maxIndex = 0;
  for (let i=1; i<3; i++) {
    if (alphas[i] < alphas[minIndex]) minIndex = i;
    if (alphas[i] > alphas[maxIndex]) maxIndex = i;
  }
  const rgb = color.join(',');
  const dx1=b[0]-a[0], dy1=b[1]-a[1], dx2=c[0]-a[0], dy2=c[1]-a[1];
  const det = dx1*dy2-dx2*dy1;
  const span = alphas[maxIndex]-alphas[minIndex];
  if (Math.abs(det) < 1e-5 || span < .015) return 'rgba(' + rgb + ',' + ((v0+v1+v2)/3) + ')';
  // Fit the affine alpha field over the camera-projected triangle. Neighboring
  // triangles share vertex colors so there are no intentional contour bands.
  const gx = ((v1-v0)*dy2-(v2-v0)*dy1)/det;
  const gy = ((v2-v0)*dx1-(v1-v0)*dx2)/det;
  const squared = gx*gx+gy*gy;
  const start = points[minIndex];
  const gradient = ctx.createLinearGradient(start[0],start[1],start[0]+gx*span/squared,start[1]+gy*span/squared);
  gradient.addColorStop(0,'rgba(' + rgb + ',' + alphas[minIndex] + ')');
  gradient.addColorStop(1,'rgba(' + rgb + ',' + alphas[maxIndex] + ')');
  return gradient;
}

function drawMatchMarkers(project,width,height) {
  ctx.font = '600 11px -apple-system, BlinkMacSystemFont, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const marker of overlayMarkers) {
    const [x,y,depth] = project(marker.point);
    if (depth < 15 || x < 0 || x > width || y < 0 || y > height) continue;
    const w = Math.max(21,Math.min(152,ctx.measureText(marker.label).width+12));
    const labelX = Math.max(w/2+4,Math.min(width-w/2-4,x));
    const labelY = Math.max(12,y-16);
    ctx.beginPath();
    ctx.moveTo(x,y);
    ctx.lineTo(labelX,labelY+8);
    ctx.strokeStyle = dark ? '#bec4cc' : '#5b6472';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = dark ? '#2a2a2a' : '#fff';
    ctx.fillRect(labelX-w/2,labelY-9,w,18);
    ctx.strokeRect(labelX-w/2,labelY-9,w,18);
    ctx.fillStyle = dark ? '#f3f4f6' : '#0f1729';
    ctx.fillText(marker.label,labelX,labelY,w-4);
  }
}

function draw() {
  pendingFrame = 0;
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  if (!ctx || !width || !height) return;
  const dpr = Math.min(devicePixelRatio || 1, 2);
  if (canvas.width !== Math.round(width*dpr)) canvas.width = Math.round(width*dpr);
  if (canvas.height !== Math.round(height*dpr)) canvas.height = Math.round(height*dpr);
  ctx.setTransform(dpr,0,0,dpr,0,0);
  ctx.clearRect(0,0,width,height);
  ctx.lineJoin='round';
  const project = makeProjector(width,height);
  const showEvidence = overlayToggle?.checked !== false;
  for (const {points,fill,edge,heat,orb,depth} of projectAll(project,showEvidence)) {
    if (orb) {
      if (depth >= 15) drawFlowerOrb(orb);
      continue;
    }
    if (points.some(([, , depth]) => depth < 15)) continue;
    ctx.beginPath();
    points.forEach(([x,y],i) => { if (i) ctx.lineTo(x,y); else ctx.moveTo(x,y); });
    ctx.closePath();
    ctx.fillStyle=heat ? heatFill(points,heat) : fill;
    ctx.fill();
    if (edge) {
      ctx.lineWidth=.55;
      ctx.strokeStyle=edge;
      ctx.stroke();
    }
  }
  if (showEvidence && overlayMarkers.length) drawMatchMarkers(project,width,height);
}
function schedule() {
  if (!pendingFrame) pendingFrame=requestAnimationFrame(draw);
}
function resetCamera() {
  camera = { ...DEFAULT, ...(requestedScene===2026 ? {distance:365,pitch:.73} : {}) };
  schedule();
}
function orbit(dx,dy) {
  camera.yaw -= dx * .009;
  camera.pitch = clamp(camera.pitch + dy * .009,.15,1.553);
  schedule();
}
function zoom(factor) {
  camera.distance=clamp(camera.distance*factor,170,545);
  schedule();
}

if (!ctx) {
  sceneStatus.textContent = 'This browser cannot display the 3D field. Use the field guide for diagrams.';
  reloadField.hidden = true;
  for (const control of [...cameraControls, seasonSelect]) control.disabled = true;
} else {
  seasonSelect.disabled = false;
  const pointers = new Map();
  let lastPinch = 0;
  const pinchDistance = () => {
    const [a,b] = [...pointers.values()];
    return a&&b ? Math.hypot(a.x-b.x,a.y-b.y) : 0;
  };
  canvas.addEventListener('pointerdown',(ev) => {
    if (ev.button !== 0 || pointers.size >= 2) return;
    canvas.setPointerCapture(ev.pointerId);
    canvas.focus({preventScroll:true});
    pointers.set(ev.pointerId,{x:ev.clientX,y:ev.clientY});
    lastPinch=pinchDistance();
    canvas.classList.add('dragging');
  });
  canvas.addEventListener('pointermove',(ev) => {
    const prev=pointers.get(ev.pointerId);
    if (!prev) return;
    const x=ev.clientX, y=ev.clientY;
    pointers.set(ev.pointerId,{x,y});
    if (pointers.size===2) {
      const pinch=pinchDistance();
      if (lastPinch>0 && pinch>0) zoom(lastPinch/pinch);
      lastPinch=pinch;
    } else {
      orbit(x-prev.x,y-prev.y);
    }
  });
  function endPointer(ev) {
    pointers.delete(ev.pointerId);
    lastPinch=0;
    if (!pointers.size) canvas.classList.remove('dragging');
  }
  canvas.addEventListener('pointerup',endPointer);
  canvas.addEventListener('pointercancel',endPointer);
  canvas.addEventListener('lostpointercapture',endPointer);
  let gestureScale = null;
  canvas.addEventListener('wheel',(ev) => {
    // Chromium/Firefox trackpad pinch arrives as Ctrl+wheel. Only a
    // deliberate modified wheel over this canvas may replace browser zoom.
    const deliberate = ev.ctrlKey || ev.metaKey;
    if (!deliberate && (embed || document.activeElement!==canvas)) return;
    if (!ev.cancelable || !Number.isFinite(ev.deltaY)) return;
    ev.preventDefault();
    if (gestureScale !== null) return; // avoid a duplicate Safari/native pinch
    const pixels = ev.deltaY * (ev.deltaMode === 1 ? 16 : ev.deltaMode === 2 ? canvas.clientHeight : 1);
    zoom(Math.exp(clamp(pixels,-120,120)*.0026));
  },{passive:false});
  canvas.addEventListener('gesturestart',(ev)=>{
    if (!ev.cancelable) return;
    ev.preventDefault();
    gestureScale = Number.isFinite(ev.scale) && ev.scale > 0 ? ev.scale : 1;
  },{passive:false});
  canvas.addEventListener('gesturechange',(ev)=>{
    if (gestureScale === null || !ev.cancelable) return;
    ev.preventDefault();
    if (!Number.isFinite(ev.scale) || ev.scale <= 0) return;
    if (pointers.size < 2) zoom(clamp(gestureScale/ev.scale,.64,1.56));
    gestureScale = ev.scale;
  },{passive:false});
  canvas.addEventListener('gestureend',(ev)=>{
    if (gestureScale === null) return;
    if (ev.cancelable) ev.preventDefault();
    gestureScale = null;
  },{passive:false});
  canvas.addEventListener('keydown',(ev) => {
    if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
    const action = {
      ArrowLeft: () => orbit(-15,0),ArrowRight: () => orbit(15,0),
      ArrowUp: () => orbit(0,11),ArrowDown: () => orbit(0,-11),
      '+': () => zoom(.86),'=': () => zoom(.86),'-': () => zoom(1.16),
      Home: resetCamera,
    }[ev.key];
    if (action) {
      ev.preventDefault();
      action();
    }
  });
  for (const button of zoomButtons) button.addEventListener('click',() => zoom(button.dataset.zoom==='out' ? 1.16 : .86));
  resetButton.addEventListener('click',resetCamera);
  retryField.addEventListener('click', () => selectSeason(requestedScene, false, ++retryNumber));
  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(schedule).observe(stage);
  else addEventListener('resize',schedule);
  seasonSelect.addEventListener('change', () => {
    const next = Number(seasonSelect.value);
    if (supported.has(next)) selectSeason(next, true);
  });
  selectSeason(initialYear);
}
