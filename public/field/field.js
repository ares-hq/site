'use strict';

// ARES original schematic using the official Section 9 measurements for the tile grid
// and principal elements. Small dimensions, geometry and item placement are illustrative.
// x/z are floor coordinates in inches; +y is height. No position or scoring data is loaded.
const params = new URLSearchParams(location.search);
if (params.get('theme') === 'dark' ||
    (!params.has('theme') && matchMedia('(prefers-color-scheme: dark)').matches)) {
  document.documentElement.classList.add('dark');
}

const canvas = document.querySelector('#field');
const stage = canvas.parentElement;
const ctx = canvas.getContext('2d', { alpha: true });
const dark = document.documentElement.classList.contains('dark');
const faces = [];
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

function face(points, fill, edge = null) {
  faces.push({ points, fill, edge });
}
function rect(x0, z0, x1, z1, y, fill, edge = null) {
  face([[x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]], fill, edge);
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

function addField() {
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
      rect(start,z,end,z+24,0,(i+j)%2 ? palette.floor : palette.floorAlt,palette.seam);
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

  // Red is left from the ordinary audience side. These are orientation marks,
  // not surveyed locations or official tape templates.
  for (const [x0,x1,col] of [[-64,-18,palette.red[1]],[18,64,palette.blue[1]]]) {
    rect(x0,73,x1,75,.1,col);
    rect(x0,84,x1,86,.1,col);
    rect(x0,75,x0+2,84,.1,col);
    rect(x1-2,75,x1,84,.1,col);
  }

  const frame = [palette.rail,palette.railTop,palette.metal];
  // Approximate 49.46 × 38.95 in. base with a 43.95 in. pivot height.
  for (const x of [-24.7,24.7]) {
    bar([x,0,-19.5],[x,43.95,0],2.6,frame);
    bar([x,0,19.5],[x,43.95,0],2.6,frame);
    bar([x,0,-19.5],[x,0,19.5],2.4,frame);
  }
  bar([-24.7,43.95,0],[24.7,43.95,0],2.4,frame);
  for (const [x, colors, angle] of [[-12,palette.red,-.19],[12,palette.blue,.19]]) {
    const pose = ([px,py,pz]) => [
      px,43.95+(py-43.95)*Math.cos(angle)-pz*Math.sin(angle),
      (py-43.95)*Math.sin(angle)+pz*Math.cos(angle),
    ];
    box(x,42.2,0,4,2.7,20,colors,pose);
    hollowCup(x,-9.5,40,9,5.5,8,colors,pose);
    hollowCup(x,9.5,40,9,5.5,8,colors,pose);
  }

  // Four perimeter Flowers: place visual stand-ins on the left/right rails.
  for (const [x,z] of [[-68,-43],[-68,43],[68,-43],[68,43]]) {
    const pipe = [palette.rail,palette.railTop,palette.rail];
    box(x,0,z,5.2,.5,5.2,pipe);
    for (const dz of [-1.4,1.4]) {
      box(x+1.15,4,z+dz,.7,15,.7,pipe);
      box(x-1.15,4,z+dz,.7,15,.7,pipe);
    }
    hollowCup(x,z,18.5,3.5,2.2,3,palette.gold);
  }
}
addField();

const DEFAULT = { yaw: .65, pitch: .67, distance: 320 };
const TOP = { yaw: 0, pitch: 1.553, distance: 315 };
let camera = { ...DEFAULT };
let pendingFrame = 0;
let view = 'perspective';
const viewButtons = [...document.querySelectorAll('[data-view]')];
const viewTag = document.querySelector('#view-tag');
const dot = (a,b) => a.reduce((sum,v,i) => sum + v*b[i],0);
const clamp = (n,min,max) => Math.max(min,Math.min(max,n));
const zoomButtons = [...document.querySelectorAll('[data-zoom]')];

function projectAll(width,height) {
  const [cy,sy] = [Math.cos(camera.yaw),Math.sin(camera.yaw)];
  const [cp,sp] = [Math.cos(camera.pitch),Math.sin(camera.pitch)];
  const back = [cp*sy,sp,cp*cy];
  const right = [cy,0,-sy];
  const up = cross(back,right);
  const focal = Math.min(width,height) * 1.51;
  const focusY = 11;
  return faces.map(({points,fill,edge}) => {
    const projected = points.map(([x,y,z]) => {
      const p = [x,y-focusY,z];
      const depth = camera.distance-dot(back,p);
      return [width/2+focal*dot(right,p)/depth,height/2-focal*dot(up,p)/depth,depth];
    });
    return { points:projected, depth:projected.reduce((sum,p) => sum+p[2],0)/projected.length, fill, edge };
  }).sort((a,b) => b.depth-a.depth);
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
  for (const {points,fill,edge} of projectAll(width,height)) {
    if (points.some(([, , depth]) => depth < 15)) continue;
    ctx.beginPath();
    points.forEach(([x,y],i) => { if (i) ctx.lineTo(x,y); else ctx.moveTo(x,y); });
    ctx.closePath();
    ctx.fillStyle=fill;
    ctx.fill();
    if (edge) {
      ctx.lineWidth=.55;
      ctx.strokeStyle=edge;
      ctx.stroke();
    }
  }
}
function schedule() {
  if (!pendingFrame) pendingFrame=requestAnimationFrame(draw);
}
function setView(next, resetDistance = true) {
  view = next;
  if (resetDistance) camera = { ...(next === 'overview' ? TOP : DEFAULT) };
  for (const button of viewButtons) button.setAttribute('aria-pressed',String(button.dataset.view===next));
  viewTag.textContent = next==='overview' ? 'Overhead' : next==='perspective' ? 'Perspective' : 'Custom view';
  schedule();
}
function orbit(dx,dy) {
  camera.yaw -= dx * .009;
  camera.pitch = clamp(camera.pitch + dy * .009,.15,1.553);
  if (view !== 'custom') setView('custom',false);
  schedule();
}
function zoom(factor) {
  camera.distance=clamp(camera.distance*factor,170,545);
  schedule();
}

if (!ctx) {
  document.querySelector('#viewer-error').hidden=false;
  for (const button of document.querySelectorAll('button')) button.disabled=true;
} else {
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
  canvas.addEventListener('wheel',(ev) => {
    if (document.activeElement!==canvas || ev.ctrlKey || ev.metaKey) return;
    ev.preventDefault();
    zoom(Math.exp(clamp(ev.deltaY,-120,120)*.0026));
  },{passive:false});
  canvas.addEventListener('keydown',(ev) => {
    if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
    const action = {
      ArrowLeft: () => orbit(-15,0),ArrowRight: () => orbit(15,0),
      ArrowUp: () => orbit(0,11),ArrowDown: () => orbit(0,-11),
      '+': () => zoom(.86),'=': () => zoom(.86),'-': () => zoom(1.16),
      Home: () => setView('perspective'),
    }[ev.key];
    if (action) {
      ev.preventDefault();
      action();
    }
  });
  for (const button of viewButtons) button.addEventListener('click',() => setView(button.dataset.view));
  for (const button of zoomButtons) button.addEventListener('click',() => zoom(button.dataset.zoom==='out' ? 1.16 : .86));
  document.querySelector('#reset').addEventListener('click',() => setView('perspective'));
  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(schedule).observe(stage);
  else addEventListener('resize',schedule);
  schedule();
}
