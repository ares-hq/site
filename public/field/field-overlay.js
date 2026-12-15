// Match view and event heat protocol v1. No robot poses, paths, or unverified item positions.
export const OVERLAY = 'ares:field-overlay:v1';
export const READY = 'ares:field-ready:v1';
export const APPLIED = 'ares:field-overlay-applied:v1';
export const HEIGHT = 'ares:field-height:v1';

const areaAnchors = {
  2019: { foundation:[0,12,-52],skybridge:[0,25,0],quarry:[0,7,48] },
  2020: { 'tower-goal':[0,38,-74],'power-shot':[0,21,-72],'wobble-goal':[0,15,48] },
  2021: { 'shipping-hub':[0,20,13],'shared-hub':[0,12,-48],carousel:[-36,10,71],warehouse:[-48,9,-54],'storage-unit':[40,8,58] },
  2022: { junction:[0,9,0],terminal:[-57,8,58],substation:[62,8,0] },
  2023: { backdrop:[0,25,-67],backstage:[48,6,-48],truss:[0,25,0],'spike-mark':[-23,8,35] },
  2024: { basket:[-52,39,-58],submersible:[0,48,0],'observation-zone':[56,8,-52],chamber:[0,27,15],'net-zone':[53,20,58] },
  2025: { goal:[0,31,-64],target:[0,28,-64],ramp:[61,21,-28],depot:[50,8,56] },
  2026: { hive:[0,53,0],'loading-zone':[0,4,0],garden:[0,4,0] },
};

// Floor projections of the actual scoring mechanisms in the ARES schematics.
// Paired mechanisms require a side; genuinely shared mechanisms may use either
// side. Omit ambiguous objects (e.g. movable Wobble goals or aggregate Flowers).
const heatCenters = {
  2019: { foundation:{blue:[-14,-51.5],red:[14,-51.5]} },
  2020: {
    'tower-goal':{blue:[-36,-71],red:[36,-71]},
    'power-shot':{blue:[-12,-71],red:[12,-71]},
  },
  2021: {
    'shipping-hub':{blue:[-24,12],red:[24,12]}, 'shared-hub':{shared:[0,-48]},
    carousel:{blue:[-69,69],red:[69,69]}, 'storage-unit':{blue:[-36,60],red:[36,60]},
  },
  2023: {
    backdrop:{blue:[-36,-65],red:[36,-65]},
    backstage:{blue:[-43,-59],red:[43,-59]},
  },
  2024: {
    basket:{blue:[-66,-66],red:[66,66]}, 'net-zone':{blue:[-62,-62],red:[62,62]},
    chamber:{blue:[0,-14],red:[0,14]}, submersible:{blue:[0,-14],red:[0,14]},
  },
  2025: {
    goal:{blue:[-61,-61],red:[61,-61]}, ramp:{blue:[-68,-26],red:[68,-26]},
  },
  2026: {
    hive:{red:[-12.75,0],blue:[12.75,0]}, garden:{red:[-60,70],blue:[60,-70]},
    'flower-red':{shared:[-69,24]}, 'flower-scoring':{shared:[-24,-69]},
    'flower-blue':{shared:[69,-24]}, 'flower-audience':{shared:[24,69]},
  },
};

const heatPhases = {
  autonomous:{ label:'Auto', rgb:[230,130,22] },
  driver:{ label:'TeleOp', rgb:[24,167,98] },
  endgame:{ label:'Endgame', rgb:[219,66,69] },
};
const MAX_HEAT_AREAS = 66;
const MAX_HEAT_INTENSITY = 1e8;
const HEAT_EDGE = 71;
const HEAT_CELLS = 25;
const HEAT_FLOOR = .34;
const HEAT_HEIGHT = 9.5;

const isObject = value => !!value && typeof value === 'object' && !Array.isArray(value);
const isAlliance = color => color === 'red' || color === 'blue';
const phases = new Set(['autonomous','driver','endgame','match']);
const units = new Set(['points','count']);
const flowerPieces = new Set(['POLLEN','RED_NECTAR','BLUE_NECTAR']);
const artifacts = new Set(['NONE','PURPLE','GREEN']);
// BIOBUZZ Figure 9-2 cardinal sides, expressed in the same audience-facing
// coordinates and offsets used by the base field. The color stack shows
// reported pieces, not measured positions or a scoring timeline.
const flowerLocations = {
  'flower-red': { marker:'F1', label:'Red alliance wall', point:[-69,24,24] },
  'flower-blue': { marker:'F2', label:'Blue alliance wall', point:[69,24,-24] },
  'flower-scoring': { marker:'F3', label:'Scoring wall', point:[-24,24,-69] },
  'flower-audience': { marker:'F4', label:'Audience wall', point:[24,24,69] },
};
const nonnegative = (n, limit) => Number.isSafeInteger(n) && n >= 0 && n <= limit;
const str = (s, len) => typeof s === 'string' && s.length <= len
  ? s.replace(/[\u0000-\u001f\u007f]/g, ' ').trim() : '';

function normalizeJunctions(raw) {
  if (!Array.isArray(raw) || raw.length > 25) return null;
  const accepted = [];
  const seen = new Set();
  let total = 0;
  for (const r of raw) {
    if (!isObject(r) || !nonnegative(r.row,4) || !nonnegative(r.col,4)) return null;
    const key = r.row*5 + r.col;
    if (seen.has(key)) return null;
    seen.add(key);
    const beacon = r.beacon == null ? null : r.beacon;
    if (beacon !== null && !isAlliance(beacon)) return null;
    const base = {row:r.row,col:r.col,beacon};
    if (Array.isArray(r.cones)) {
      if (r.cones.length > 64 || !Array.from(r.cones).every(isAlliance)) return null;
      total += r.cones.length;
      accepted.push({...base,cones:[...r.cones]});
    } else {
      if (r.cones !== undefined || !nonnegative(r.red,64) || !nonnegative(r.blue,64)) return null;
      total += r.red+r.blue;
      accepted.push({...base,red:r.red,blue:r.blue});
    }
    if (total > 120) return null;
  }
  return accepted;
}

function normalizeAreas(raw, year) {
  if (!Array.isArray(raw) || raw.length > 45) return [];
  const accepted = [];
  const seen = new Set();
  const anchors = areaAnchors[year] ?? {};
  for (const entry of raw) {
    if (!isObject(entry) || !phases.has(entry.phase) || !units.has(entry.unit)) continue;
    const id = str(entry.id,64);
    const label = str(entry.label,88);
    const fieldArea = str(entry.fieldArea,32);
    if (!id || !label || seen.has(id)) continue;
    const limit = entry.unit === 'points' ? 10000 : 1000;
    const red = nonnegative(entry.red,limit) ? entry.red : null;
    const blue = nonnegative(entry.blue,limit) ? entry.blue : null;
    if (red === null && blue === null) continue;
    const anchor = Object.hasOwn(anchors,fieldArea) ? anchors[fieldArea] : null;
    seen.add(id);
    accepted.push({id,label,fieldArea,phase:entry.phase,unit:entry.unit,red,blue,anchor});
  }
  return accepted;
}

function normalizeFlowers(raw) {
  if (!Array.isArray(raw) || raw.length > 4) return [];
  const seen = new Set();
  const result = [];
  for (const record of raw) {
    if (!isObject(record) || typeof record.id !== 'string' || !Object.hasOwn(flowerLocations, record.id) ||
        seen.has(record.id) || !Array.isArray(record.pieces) || record.pieces.length > 48 ||
        !Array.from(record.pieces).every(piece => flowerPieces.has(piece))) continue;
    const label = str(record.label,56);
    if (!label) continue;
    seen.add(record.id);
    result.push({id:record.id,label,point:flowerLocations[record.id].point,pieces:[...record.pieces]});
  }
  return result;
}

function normalizeClassifier(raw) {
  if (!isObject(raw)) return null;
  const sequence = value => Array.isArray(value) && value.length === 9 &&
    Array.from(value).every(artifact => artifacts.has(artifact)) ? [...value] : null;
  const red = sequence(raw.red);
  const blue = sequence(raw.blue);
  return red || blue ? {red,blue} : null;
}

export function validateOverlay(raw, expectedSeason) {
  if (!isObject(raw) || raw.type !== OVERLAY || raw.season !== expectedSeason || !Object.hasOwn(areaAnchors,expectedSeason)) return null;
  const phase = raw.phase === 'auto' || raw.phase === 'final' ? raw.phase : null;
  const junctions = expectedSeason === 2022 && phase ? normalizeJunctions(raw.junctions) : null;
  const areas = normalizeAreas(raw.areas,expectedSeason);
  const flowers = expectedSeason === 2026 && phase !== 'auto' ? normalizeFlowers(raw.flowers) : [];
  const classifier = expectedSeason === 2025 ? normalizeClassifier(raw.classifier) : null;
  return {season:expectedSeason,matchLabel:str(raw.matchLabel,48),phase,junctions,areas,flowers,classifier};
}

export function validateHeatOverlay(raw, expectedSeason) {
  if (!isObject(raw) || raw.type !== OVERLAY || raw.context !== 'heat' ||
      raw.season !== expectedSeason || !Object.hasOwn(areaAnchors,expectedSeason) || !isObject(raw.heat)) return null;
  const {unit,phaseHeat,sampleCount} = raw.heat;
  const base = normalizeHeatLayer(raw.heat,expectedSeason,unit,sampleCount);
  if (!base) return null;
  if (phaseHeat === undefined) return base;
  if (!Array.isArray(phaseHeat) || phaseHeat.length < 1 || phaseHeat.length > 3) return null;
  const layers = new Map();
  for (const item of phaseHeat) {
    if (!isObject(item) || layers.has(item.phase) || (item.unit !== undefined && item.unit !== unit)) return null;
    const layer = normalizeHeatLayer(item,expectedSeason,unit,Object.hasOwn(item,'sampleCount') ? item.sampleCount : sampleCount);
    if (!layer) return null;
    layers.set(layer.phase,layer);
  }
  return {...base,layers:Object.keys(heatPhases).filter(p => layers.has(p)).map(p => layers.get(p))};
}

function normalizeHeatLayer(input, expectedSeason, unit, sampleCount) {
  const {phase,areas=[],junctions=[]} = input;
  if (typeof phase !== 'string' || !Object.hasOwn(heatPhases,phase) || !units.has(unit) ||
      !nonnegative(sampleCount,10000) || !Array.isArray(areas) || areas.length > MAX_HEAT_AREAS ||
      !Array.isArray(junctions) || junctions.length > 25 || (expectedSeason !== 2022 && junctions.length > 0) ||
      (junctions.length > 0 && unit !== 'count')) return null;
  const valueOK = value => typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= MAX_HEAT_INTENSITY;
  const acceptedAreas = [];
  const acceptedJunctions = [];
  const areaKeys = new Set();
  const junctionKeys = new Set();
  for (const item of areas) {
    if (!isObject(item) || typeof item.fieldArea !== 'string' || !/^[a-z][a-z0-9-]{0,31}$/.test(item.fieldArea) ||
        (item.side !== undefined && !isAlliance(item.side)) || !valueOK(item.value)) return null;
    const key = item.fieldArea + ':' + (item.side ?? '');
    if (areaKeys.has(key)) return null;
    areaKeys.add(key);
    acceptedAreas.push({fieldArea:item.fieldArea,side:item.side,value:item.value});
  }
  for (const item of junctions) {
    if (!isObject(item) || !nonnegative(item.row,4) || !nonnegative(item.col,4) || !valueOK(item.value)) return null;
    const key = item.row*5 + item.col;
    if (junctionKeys.has(key)) return null;
    junctionKeys.add(key);
    acceptedJunctions.push({row:item.row,col:item.col,value:item.value});
  }
  return {season:expectedSeason,phase,unit,sampleCount,areas:acceptedAreas,junctions:acceptedJunctions,tone:heatPhases[phase]};
}

function floorPoint(point) {
  return Array.isArray(point) && point.length === 2 &&
    point.every(value => Number.isFinite(value) && Math.abs(value) <= HEAT_EDGE) ? point : null;
}

export function heatSources(heat, sceneAnchors = {}) {
  const byCoordinate = new Map();
  let mappedAreaCount = 0;
  const add = (point,value,sigma) => {
    if (!point || !value) return;
    const [x,z] = point;
    const key = x + ':' + z;
    const existing = byCoordinate.get(key);
    // Several published measurements may describe a mechanism. The upstream
    // view groups them already; still avoid accidentally stacking duplicates.
    if (!existing || existing.value < value) byCoordinate.set(key,{x,z,value,sigma});
  };
  for (const entry of heat.areas) {
    const fallback = heatCenters[heat.season] ?? {};
    const site = Object.hasOwn(sceneAnchors,entry.fieldArea) ? sceneAnchors[entry.fieldArea] :
      Object.hasOwn(fallback,entry.fieldArea) ? fallback[entry.fieldArea] : null;
    if (!isObject(site)) continue;
    const point = floorPoint(site[entry.side ?? 'shared'] ?? site.shared);
    if (!point) continue;
    mappedAreaCount++;
    add(point,entry.value,15);
  }
  for (const entry of heat.junctions) {
    add([(entry.col-2)*24,(entry.row-2)*24],entry.value,8.5);
  }
  return {sources:[...byCoordinate.values()],mappedAreaCount};
}

export function buildHeatOverlay(g, heat, sceneAnchors) {
  const compare = (heat.layers?.length ?? 0) > 1;
  // The same field mesh is drawn regardless of how many phases are active.
  const cells = HEAT_CELLS;
  const grids=(heat.layers ?? [heat]).map(layer=>heatGrid(layer,sceneAnchors,cells));
  const phases=grids.map(({heat,mappedAreaCount,peak})=>({
    key:heat.phase,tone:heat.tone,sampleCount:heat.sampleCount,
    status:peak>0?'positive':heat.sampleCount && (mappedAreaCount || heat.junctions.length)?'zero':'missing',
  }));
  const meshFaces=drawHeatGrid(g,grids,cells,compare);
  return {
    mode:meshFaces ? compare ? 'heat-compare' : 'heat' : 'none',
    mappedAreaCount:grids.reduce((sum,layer)=>sum+layer.mappedAreaCount,0),
    junctionCount:grids.reduce((sum,layer)=>sum+layer.heat.junctions.length,0),meshFaces,phases,
  };
}

function heatGrid(heat, sceneAnchors, cells) {
  const {sources,mappedAreaCount} = heatSources(heat,sceneAnchors);
  if (!sources.length || !heat.sampleCount) return {heat,mappedAreaCount,peak:0,grid:[]};

  const count = cells + 1;
  const grid = [];
  let peak = 0;
  // Each vertex has a bounded kernel over a verified scoring-area center.
  // Elevation is a relative drawing dimension, not physical activity or height.
  for (let j=0; j<count; j++) {
    const z = -HEAT_EDGE + 2*HEAT_EDGE*j/cells;
    for (let i=0; i<count; i++) {
      const x = -HEAT_EDGE + 2*HEAT_EDGE*i/cells;
      let density = 0;
      for (const source of sources) {
        const distance = (x-source.x)**2 + (z-source.z)**2;
        const variance = source.sigma**2;
        if (distance < 9*variance) density += source.value * Math.exp(-distance/(2*variance));
      }
      grid.push({x,z,density});
      peak = Math.max(peak,density);
    }
  }
  return {heat,mappedAreaCount,peak,grid};
}

function drawHeatGrid(g, layers, cells, compare) {
  const populated = layers.filter(layer => layer.peak > 0);
  if (!populated.length) return 0;
  const count = cells + 1;
  const cutoff = .035;
  // Sum reported intensity at each vertex before normalizing; then mix the
  // phase colors in the same proportions. There are no stacked paints whose
  // result changes with draw order or camera rotation.
  const samples = populated[0].grid.map(({x,z},i)=>({
    x,z, density:populated.reduce((sum,layer)=>sum+layer.grid[i].density,0),
  }));
  const peak = Math.max(...samples.map(sample=>sample.density));
  const vertices = samples.map(({x,z,density}) => {
    const t = Math.max(0,(density/peak-cutoff)/(1-cutoff));
    return {point:[x,HEAT_FLOOR+HEAT_HEIGHT*t,z],alpha:.8*t**.7};
  });
  let meshFaces = 0;
  function triangle(a,b,c) {
    const v = [vertices[a],vertices[b],vertices[c]];
    if (v.every(vertex => vertex.alpha === 0)) return;
    let color = populated[0].heat.tone.rgb;
    if (compare && populated.length > 1) {
      // Approximate linear-light mixing using gamma 2, preventing an opaque
      // top layer and keeping roughly equal orange and green visibly bright.
      const weights = populated.map(layer=>layer.grid[a].density+layer.grid[b].density+layer.grid[c].density);
      const total = weights.reduce((sum,value)=>sum+value,0);
      color = color.map((_,channel)=>Math.round(Math.sqrt(populated.reduce((sum,layer,i)=>
        sum+weights[i]*layer.heat.tone.rgb[channel]**2,0)/total)));
    }
    g.heatFace(v.map(vertex => vertex.point),v.map(vertex => vertex.alpha),color);
    meshFaces++;
  }
  for (let j=0; j<cells; j++) for (let i=0; i<cells; i++) {
    const a=j*count+i,b=a+1,c=a+count,d=c+1;
    if ((i+j)%2) { triangle(a,b,c); triangle(b,d,c); }
    else { triangle(a,b,d); triangle(a,d,c); }
  }
  return meshFaces;
}

const powerGrid = ['GLGLG','LMHML','GHGHG','LMHML','GLGLG'];
const poleTop = {G:.7,L:13.5,M:23.5,H:33.5};
const ring = (x,y,z,radius) => Array.from({length:8},(_,i)=>{
  const angle=i*Math.PI/4;
  return [x+radius*Math.cos(angle),y,z+radius*Math.sin(angle)];
});
function piece(g,x,y,z,colors,capped=false) {
  const bottom = ring(x,y,z,capped?2.3:2.05);
  const top = ring(x,y+(capped?1.6:5),z,capped?2.1:1.02);
  const lip = ring(x,top[0][1]+.04,z,capped?1.55:.66);
  for (let i=0;i<8;i++) {
    const j=(i+1)%8;
    g.face([bottom[i],bottom[j],top[j],top[i]],colors[i<3?0:2]);
    g.face([top[i],top[j],lip[j],lip[i]],colors[1]);
  }
  if (capped) g.face(lip,'#dce3ea');
}

// The marker and key retain the full count even if the 3D column fills up.
const flowerStackCenters = [1.85, 5.4, 8.95, 12.5, 16.05, 19.6];
const flowerOrbRadius = {POLLEN:1.4, RED_NECTAR:1.8, BLUE_NECTAR:1.8};

// ARES coordinates viewed from the audience, matching the modeled mechanisms.
const bioBuzzPairedMarkers = {
  hive:{red:[-12.75,67,7],blue:[12.75,67,-7]},
  'loading-zone':{red:[-66,4,-36],blue:[66,4,36]},
  garden:{red:[-61,4,70],blue:[61,4,-70]},
};

export function buildOverlay(g, overlay) {
  const markers = [];
  const flowerOrbs = [];
  const active = overlay.junctions !== null || overlay.areas.length > 0 ||
    overlay.flowers.length > 0 || overlay.classifier !== null;
  if (!active) return {active:false,mode:'none',markers};

  const exact = overlay.junctions !== null;
  for (const j of overlay.junctions ?? []) {
    const x=(j.col-2)*24,z=(j.row-2)*24;
    const type=powerGrid[j.row][j.col];
    if (j.cones) {
      const clearance=type==='G'?.72:.58;
      const spacing=1.30;
      // Stored order is bottom-to-top. Meshes are schematic and nest at a
      // fixed spacing, without implying measured heights or a scoring timeline.
      for (let i=0;i<j.cones.length;i++) {
        piece(g,x,clearance+i*spacing,z,g.palette[j.cones[i]]);
      }
      if (j.beacon) piece(g,x,clearance+j.cones.length*spacing+3.8,z,g.palette[j.beacon],true);
    } else if (j.red || j.blue || j.beacon) {
      const text = [j.red ? 'R ' + j.red : '',j.blue ? 'B ' + j.blue : '',j.beacon ? j.beacon === 'red' ? 'Red beacon' : 'Blue beacon' : ''].filter(Boolean).join(' / ');
      markers.push({point:[x,poleTop[type]+3,z],label:text,kind:'counts'});
    }
  }
  // The four numbered markers key to the same containers in every view.
  // Add no count or marker when the score does not report that container.
  const flowerById = new Map(overlay.flowers.map(flower => [flower.id, flower]));
  const flowerKey = overlay.flowers.length ? Object.entries(flowerLocations).map(([id, location]) => {
    const pieces = flowerById.get(id)?.pieces ?? null;
    if (pieces !== null) {
      const [x,,z] = location.point;
      for (const [index, kind] of pieces.slice(0,flowerStackCenters.length).entries()) {
        flowerOrbs.push({point:[x,flowerStackCenters[index],z],radius:flowerOrbRadius[kind],kind});
      }
      markers.push({point:location.point,label:location.marker + ' · ' + pieces.length,kind:'flower'});
    }
    return {label:location.label,marker:location.marker,pieces};
  }) : [];

  const positioned = new Map();
  for (const entry of overlay.areas) {
    if (!entry.anchor) continue;
    if (entry.fieldArea === 'junction' && exact) continue;
    if (entry.fieldArea === 'flower' && overlay.flowers.length) continue;
    let tagged = positioned.get(entry.fieldArea);
    if (!tagged) {
      const index=String(positioned.size+1);
      tagged = {point:entry.anchor,label:index,kind:'area'};
      const pair=overlay.season===2026 && Object.hasOwn(bioBuzzPairedMarkers,entry.fieldArea)
        ? bioBuzzPairedMarkers[entry.fieldArea] : null;
      if (pair) {
        markers.push({point:pair.red,label:index+'R',kind:'area'},
          {point:pair.blue,label:index+'B',kind:'area'});
        tagged.label=index+'R / '+index+'B';
      } else {
        markers.push(tagged);
      }
      positioned.set(entry.fieldArea,tagged);
    }
  }
  const mode = exact ? (overlay.areas.length?'mixed':'junctions')
    : overlay.flowers.length ? 'flowers' : overlay.classifier ? 'classifier' : positioned.size ? 'areas' : 'summary';
  return {active:true,mode,markers,positioned,flowerKey,flowerOrbs};
}
