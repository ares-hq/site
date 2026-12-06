// Match view protocol v1. No robot poses, paths, or unverified item positions.
export const OVERLAY = 'ares:field-overlay:v1';
export const READY = 'ares:field-ready:v1';
export const APPLIED = 'ares:field-overlay-applied:v1';

const areaAnchors = {
  2019: { foundation:[0,12,-52],skybridge:[0,25,0],quarry:[0,7,48] },
  2020: { 'tower-goal':[0,38,-74],'power-shot':[0,21,-72],'wobble-goal':[0,15,48] },
  2021: { 'shipping-hub':[0,20,13],'shared-hub':[0,12,-48],carousel:[-36,10,71],warehouse:[-48,9,-54],'storage-unit':[40,8,58] },
  2022: { junction:[0,9,0],terminal:[-57,8,58],substation:[62,8,0] },
  2023: { backdrop:[0,25,-67],backstage:[48,6,-48],truss:[0,25,0],'spike-mark':[-23,8,35] },
  2024: { basket:[-52,39,-58],submersible:[0,48,0],'observation-zone':[56,8,-52],chamber:[0,27,15],'net-zone':[53,20,58] },
  2025: { goal:[0,31,-64],target:[0,28,-64],ramp:[61,21,-28],depot:[50,8,56] },
  2026: { hive:[0,53,0],flower:[-63,24,-24],'loading-zone':[0,9,60],garden:[58,8,-55] },
};

const isObject = value => !!value && typeof value === 'object' && !Array.isArray(value);
const isAlliance = color => color === 'red' || color === 'blue';
const phases = new Set(['autonomous','driver','endgame','match']);
const units = new Set(['points','count']);
const flowerPieces = new Set(['POLLEN','RED_NECTAR','BLUE_NECTAR']);
const artifacts = new Set(['NONE','PURPLE','GREEN']);
// BIOBUZZ Figure 9-2 cardinal sides, expressed in the same audience-facing
// coordinates and offsets used by the base field. Mark the recorded count,
// never an inferred order or height inside the Flower.
const flowerLocations = {
  'flower-red': [-69,24,24], 'flower-scoring': [-24,24,-69],
  'flower-blue': [69,24,-24], 'flower-audience': [24,24,69],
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
    result.push({label,point:flowerLocations[record.id],pieces:[...record.pieces]});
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
  const flowers = expectedSeason === 2026 ? normalizeFlowers(raw.flowers) : [];
  const classifier = expectedSeason === 2025 ? normalizeClassifier(raw.classifier) : null;
  return {season:expectedSeason,matchLabel:str(raw.matchLabel,48),phase,junctions,areas,flowers,classifier};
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

export function buildOverlay(g, overlay) {
  const markers = [];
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
  for (const flower of overlay.flowers) {
    markers.push({point:flower.point,label:flower.pieces.length + (flower.pieces.length === 1 ? ' piece' : ' pieces'),kind:'flower'});
  }
  const positioned = new Map();
  for (const entry of overlay.areas) {
    if (!entry.anchor) continue;
    if (entry.fieldArea === 'junction' && exact) continue;
    if (entry.fieldArea === 'flower' && overlay.flowers.length) continue;
    let tagged = positioned.get(entry.fieldArea);
    if (!tagged) {
      tagged = {point:entry.anchor,label:String(positioned.size+1),kind:'area'};
      markers.push(tagged);
      positioned.set(entry.fieldArea,tagged);
    }
  }
  const mode = exact ? (overlay.areas.length?'mixed':'junctions')
    : overlay.flowers.length ? 'flowers' : overlay.classifier ? 'classifier' : positioned.size ? 'areas' : 'summary';
  return {active:true,mode,markers,positioned};
}
