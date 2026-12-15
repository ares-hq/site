// Original simplified ARES geometry, not FIRST artwork or CAD.
// x is left/right from the audience, z increases toward the audience, y is
// elevation (model inches). Geometry conveys relative positions and functions.
// Measurements explicitly noted in comments come from official references;
// all other dimensions, openings, and markings are approximate. Loose scoring
// elements in match views and scannable AprilTags are deliberately omitted.

const FLOOR_Y = .18;
const WHITE = '#f4f2e6';
const YELLOW = '#f0c354';
const baseColors = ['#474e59', '#697484', '#353c46'];

function floorPath(g, coordinates, color, width = 1.15) {
  for (let i = 1; i < coordinates.length; i++) {
    const [x0, z0] = coordinates[i - 1];
    const [x1, z1] = coordinates[i];
    const distance = Math.hypot(x1 - x0, z1 - z0);
    if (!distance) continue;
    const a = (z1 - z0) * width / distance / 2;
    const b = (x0 - x1) * width / distance / 2;
    g.face([[x0 + a, FLOOR_Y, z0 + b], [x1 + a, FLOOR_Y, z1 + b],
      [x1 - a, FLOOR_Y, z1 - b], [x0 - a, FLOOR_Y, z0 - b]], color);
  }
}

function outline(g, x0, z0, x1, z1, color) {
  floorPath(g, [[x0,z0],[x1,z0],[x1,z1],[x0,z1],[x0,z0]], color);
}

function rails(palette) {
  return [palette.rail, palette.railTop, palette.metal];
}

function horizontalBox(g, points, y, colors) {
  const lower = points.map(([x,z]) => [x,0,z]);
  const upper = points.map(([x,z]) => [x,y,z]);
  g.face(upper, colors[1]);
  for (let i = 0; i < points.length; i++) {
    const j = (i + 1) % points.length;
    g.face([lower[i],lower[j],upper[j],upper[i]], colors[i % 3]);
  }
}

function historicBackdrop(g, x, colors) {
  // Low angled scoring surface and an aluminum support frame, not a pixel grid.
  const backZ = -72;
  for (const dx of [-11,11]) {
    g.bar([x+dx,.6,backZ+1],[x+dx,19,backZ+1],1.4,rails(g.palette));
    g.bar([x+dx,.6,backZ+2],[x+dx,2.2,backZ+13],1.1,rails(g.palette));
  }
  g.face([[x-12,2,backZ+12],[x+12,2,backZ+12],[x+12,19,backZ+.5],[x-12,19,backZ+.5]], colors[0], colors[1]);
  for (let i = 1; i <= 3; i++) {
    const y = 2 + i * 4;
    const z = backZ + 12 - 11.5 * (y - 2) / 17 + .08;
    g.face([[x-10,y,z],[x+10,y,z],[x+10,y+.14,z-.08],[x-10,y+.14,z-.08]], colors[2]);
  }
}

function buildCenterstage(g) {
  const { blue, red, gold } = g.palette;
  const metal = rails(g.palette);
  // Traditional manual, Figure 4.2-2 and Appendix B: blue backstage is
  // audience-left. The wings swap to red left/blue right.
  historicBackdrop(g,-36,blue);
  historicBackdrop(g,36,red);
  floorPath(g,[[-71,-48],[-13,-48],[0,-71]],blue[1]);
  floorPath(g,[[71,-48],[13,-48],[0,-71]],red[1]);
  floorPath(g,[[-71,48],[-48,71]],red[1]);
  floorPath(g,[[71,48],[48,71]],blue[1]);
  for (const [side, color] of [[-1,blue[1]],[1,red[1]]]) {
    for (const baseZ of [-24,24]) {
      floorPath(g,[[side*36,baseZ],[side*25,baseZ]],color);
      floorPath(g,[[side*25,baseZ],[side*25,baseZ+18]],color);
      floorPath(g,[[side*36,baseZ+23],[side*25,baseZ+23]],color);
    }
  }
  // A truss spans left-right just toward the audience from the midline.
  const trussZ = 7;
  for (const x of [-48,-23,23,48]) {
    g.box(x,0,trussZ,2.7,19,3.1,metal);
    g.box(x,0,trussZ,5.4,1.0,5.2,baseColors);
  }
  for (const z of [trussZ-3.4,trussZ+3.4]) {
    for (let x=-49; x<49; x+=14) {
      g.bar([x,19,z],[Math.min(x+14,49),19,z],1.4,metal);
      g.bar([x,17,z],[Math.min(x+14,49),17,z],.8,metal);
      g.bar([x,17,z],[Math.min(x+14,49),19,z],.7,metal);
    }
  }
  g.bar([-48,16.7,trussZ],[-24,16.7,trussZ],1.45,blue);
  g.bar([24,16.7,trussZ],[48,16.7,trussZ],1.45,red);
  // Stage Door under the central bay, shown closed; alliance rigging stays colored.
  g.box(0,1,trussZ,44,4.2,1.2,gold);
  for (const z of [74,87,100]) floorPath(g,[[-71,z],[71,z]],gold[1],1.3);
}

function bracketBasket(g, x, z, color, side) {
  const rail = rails(g.palette);
  g.box(side*69,0,z,1.3,42,1.3,rail);
  g.bar([side*69,23,z],[x,23,z],1.1,rail);
  g.bar([side*69,39,z],[x,39,z],1.1,rail);
  // Draw square openings with four rails so these read as baskets, not goals.
  for (const y of [21,37]) {
    const outer = 4.25;
    const inner = 2.9;
    for (const [a,b,c,d] of [[-1,-1,1,-1],[1,-1,1,1],[1,1,-1,1],[-1,1,-1,-1]]) {
      g.face([[x+a*inner,y,z+b*inner],[x+c*inner,y,z+d*inner],
        [x+c*outer,y+4.5,z+d*outer],[x+a*outer,y+4.5,z+b*outer]],color[0],color[1]);
      g.bar([x+a*outer,y+4.5,z+b*outer],[x+c*outer,y+4.5,z+d*outer],.65,color);
    }
  }
}

function buildIntoTheDeep(g) {
  const { blue, red, gold } = g.palette;
  const metal = rails(g.palette);
  // Figure 9-1/9-2 from the audience: blue basket/NET at far left, red
  // basket/NET at near right; observations in each other corner.
  floorPath(g,[[-71,-47],[-47,-71]],blue[1]);
  floorPath(g,[[71,47],[47,71]],red[1]);
  floorPath(g,[[-71,35],[-58,48],[-58,71]],blue[1]);
  floorPath(g,[[71,-35],[58,-48],[58,-71]],red[1]);
  bracketBasket(g,-66,-66,blue,-1);
  bracketBasket(g,66,66,red,1);

  // The SUBMERSIBLE consists of a central low enclosure and an elevated
  // rectangular frame with alliance-colored chamber rails on opposite ends.
  outline(g,-24,-14,24,14,gold[1]);
  floorPath(g,[[-24,-14],[-24,-23],[0,-34],[24,-23],[24,-14]],blue[1]);
  floorPath(g,[[-24,14],[-24,23],[0,34],[24,23],[24,14]],red[1]);
  for (const x of [-23.5,23.5]) {
    for (const z of [-14,14]) g.box(x,0,z,2.1,43,2.1,metal);
    g.box(x,0,0,1.1,4.0,28,metal);
    g.bar([x,42,-14],[x,42,14],1.35,metal);
  }
  for (const [z,color] of [[-14,blue],[14,red]]) {
    g.bar([-23.5,42,z],[23.5,42,z],1.45,metal);
    g.bar([-23.5,14,z],[23.5,14,z],1.6,color);
    g.bar([-23.5,26,z],[23.5,26,z],1.6,color);
  }
  for (const [x,color] of [[-24,blue[1]],[24,red[1]]]) {
    for (const z of [-69,-59,-49,49,59,69]) {
      floorPath(g,[[x-.25,z],[x+(x<0?-3:3),z]],(x<0 ? z>0 : z<0) ? color : WHITE,.85);
    }
  }
}

const DECODE_DEPOT = 30; // §9.3: nominal length of white DEPOT tape.

function decodeGoal(g, side, colors) {
  // §9.7 / Figures 9-8–9-9. The mouth (26.5 wide × 18.3 deep) is
  // smaller than the exterior; a rim spans the area between the two.
  const wall = side * 71;
  const faceSetback = 27;
  const innerX = side * (71-faceSetback);
  const innerZ = -71+faceSetback;
  const top = 38.75;
  const backboard = 54;
  const outside = [[wall,top,-71],[innerX,top,-71],[wall,top,innerZ]];
  const mx = (innerX+wall)/2, mz = (-71+innerZ)/2;
  const half = 26.5/(2*Math.SQRT2), deep = 18.3/Math.SQRT2;
  const inside = [[mx+side*deep,top,mz-deep],[mx-side*half,top,mz-half],[mx+side*half,top,mz+half]];
  // The documented measurements are nominal; move the opening just off the
  // outer lip so the scaled rim doesn't overlap its own panels at the apex.
  for(const p of inside){p[0]-=side*.5;p[2]+=.5;}
  for(let i=0;i<3;i++){
    const j=(i+1)%3;
    g.face([outside[i],outside[j],inside[j],inside[i]],colors[1]);
  }
  g.face([[wall,0,-71],[innerX,0,-71],[innerX,top,-71],[wall,backboard,-71]],colors[2],colors[1]);
  g.face([[wall,0,-71],[wall,0,innerZ],[wall,top,innerZ],[wall,backboard,-71]],colors[0],colors[1]);
  // Split the wall nearest the classifier to leave a visible exit opening
  // over the ramp rather than drawing an uninterrupted sheet through it.
  const onFront=(t,y)=>[innerX+(wall-innerX)*t,y,-71+(innerZ+71)*t];
  const arch = [[0,0],[.63,0],[.63,19],[.65,22],[.71,24],[.79,25],
    [.87,24],[.93,22],[.95,19],[.95,0],[1,0]];
  for(let i=1;i<arch.length;i++){
    const [a,y]=arch[i-1],[b,v]=arch[i];
    if(a!==b) g.face([onFront(a,y),onFront(b,v),onFront(b,top),onFront(a,top)],colors[0],colors[1]);
  }
  const ramp = rails(g.palette);
  const start=innerZ-3;
  const end=-1;
  const rampY=z=>18.5+(4.5-18.5)*(z-start)/(end-start);
  for (const x of [side*65,side*71]) {
    g.bar([x,18.5,start],[x,4.5,end],1.2,ramp);
    for(const z of [start+3,-24,end]) g.box(x,0,z,1.35,rampY(z),1.35,ramp);
  }
  // Continuous track, scoring square at the head and a gate at the foot.
  g.face([[side*65,18.1,start],[side*71,18.1,start],[side*71,4.1,end],[side*65,4.1,end]],ramp[2]);
  g.face([[side*65.7,rampY(start),start],[side*70.3,rampY(start),start],
    [side*70.3,rampY(start+4.6),start+4.6],[side*65.7,rampY(start+4.6),start+4.6]],colors[1]);
  g.box(side*68,3,-1,5.2,2,1.55,colors);
  const depotMargin=(1-DECODE_DEPOT/(faceSetback*Math.SQRT2))/2;
  const depot=t=>[innerX+(wall-innerX)*t-side*.9,-71+faceSetback*t+.9];
  floorPath(g,[depot(depotMargin),depot(1-depotMargin)],WHITE,1);
}

function buildDecode(g) {
  const { blue, red } = g.palette;
  // Figure 9-2: blue goal at far-left / red goal at far-right. Driver
  // stations and loading/base-zone ownership are the opposite side.
  decodeGoal(g,-1,blue);
  decodeGoal(g,1,red);
  floorPath(g,[[-71,-71],[0,0],[71,-71]],WHITE);
  floorPath(g,[[-24,71],[0,48],[24,71]],WHITE);

  for (const [side, color] of [[-1,red[1]],[1,blue[1]]]) {
    outline(g,side*24,30,side*42,48,color);
    floorPath(g,[[side*71,48],[side*48,48],[side*48,71]],WHITE);
    floorPath(g,[[side*65,0],[side*65,48]],color);
    for (const z of [-12,12,36]) floorPath(g,[[side*48,z],[side*58,z]],WHITE);
  }
  // Motif obelisk sits just outside the goal-side wall. Which face is
  // presented varies by match; no tag/artwork is drawn here.
  horizontalBox(g,[[-5.5,-73],[5.5,-73],[0,-82.5]],23,baseColors);
}

const flowerSites = {
  'flower-red':[-69,24],
  'flower-scoring':[-24,-69],
  'flower-blue':[69,-24],
  'flower-audience':[24,69],
};

// BIOBUZZ §9.6, Figures 9-8 through 9-11. Depict the pentagonal
// 20 × 14-inch mouth and its 12-inch-deep bin, not an upward-facing cup.
const hivePivot = 43.95;
const hiveHalfSpacing = 25.5 / 2;
const hiveMouthOut = 42.91 / 2;
const hiveMouthUp = 5.63;
const hiveTilt = Math.PI / 6;
function hivePose(direction) {
  const c = Math.cos(hiveTilt), s = Math.sin(hiveTilt)*direction;
  return ([x,y,z]) => [x,hivePivot + y*c + z*s,z*c-y*s];
}
function cellShell(g,x,side,colors,pose) {
  const shell = [[-10,-7],[10,-7],[10,.61],[0,7],[-10,.61]];
  const ring = (scale,depth,offset=0) => shell.map(([u,v]) =>
    pose([x+u*scale,hiveMouthUp+v*scale+offset,side*(hiveMouthOut-depth)]));
  const rim = ring(1,0), throat = ring(.89,.08);
  const back = ring(.94,12), liner = ring(.85,11.93);
  const skin = ['rgba(127,141,159,.24)','rgba(153,168,185,.21)','rgba(182,193,205,.15)','rgba(169,183,197,.18)','rgba(133,150,169,.23)'];
  g.face(liner,'rgba(148,163,180,.32)',colors[2]);
  for (let i=0;i<rim.length;i++) {
    const j=(i+1)%rim.length;
    g.face([rim[i],rim[j],back[j],back[i]],skin[i]);
    if (i===0) g.face([throat[i],throat[j],liner[j],liner[i]],'rgba(172,185,199,.32)');
    g.face([rim[i],rim[j],throat[j],throat[i]],colors[i===0?0:1],colors[2]);
    g.bar(back[i],back[j],.52,colors);
    if (i===0 || i===1 || i===shell.length-1) g.bar(rim[i],back[i],.25,rails(g.palette));
  }
  // Under each bin is a physical tag panel. This is a plain plate, not a
  // simulated scannable target or a calibration image.
  const panel = [-7.6,7.6].map(dx=>x+dx);
  const height=hiveMouthUp-7.22;
  g.face([pose([panel[0],height,side*11.3]),pose([panel[1],height,side*11.3]),
    pose([panel[1],height,side*20.9]),pose([panel[0],height,side*20.9])],'#c6cbd1','#313a46');
  for (const dx of [-5.6,-1.85,1.85,5.6]) {
    g.face([[-1.63,14.5],[1.63,14.5],[1.63,17.76],[-1.63,17.76]].map(([du,z])=>
      pose([x+dx+du,height-.02,side*z])),'#26303c');
  }
}

function flower(g,x,z,colors,frame) {
  // §9.7 & Figure 9-12: three rings, four tubes between the upper two,
  // open retrieval bay, and a backstop opposite the robot access side.
  const wallX=Math.abs(x)>Math.abs(z)?Math.sign(x):0;
  const wallZ=wallX===0?Math.sign(z):0;
  const pose=(u,y,v)=>[x+u*wallZ+v*wallX,y,z-u*wallX+v*wallZ];
  const darkRing = ['#222b34','#41484e','#141b23'];
  const pipes = ['#459847','#77bc5f','#2a6635'];
  const annulus=(y,outer,inner,depth,palette=colors)=>{
    const point=(radius,angle,dy)=>pose(radius*Math.cos(angle),y+dy,radius*Math.sin(angle));
    for(let i=0;i<12;i++){
      const a=i*Math.PI/6,b=(i+1)*Math.PI/6;
      g.face([point(outer,a,depth),point(outer,b,depth),point(inner,b,depth),point(inner,a,depth)],palette[1]);
      g.face([point(outer,a,0),point(outer,b,0),point(outer,b,depth),point(outer,a,depth)],palette[0]);
      g.face([point(inner,a,0),point(inner,b,0),point(inner,b,depth),point(inner,a,depth)],palette[2]);
    }
  };
  annulus(0,2.42,2.79/2,.43,darkRing);
  annulus(3.55,2.65,2.0,.48,darkRing);
  annulus(20.85,2.78,2, .65);
  for(const u of [-1.58,1.58]) for(const v of [-1.58,1.58]){
    g.bar(pose(u,4.03,v),pose(u,20.85,v),1.052,pipes);
  }
  for(const u of [-1.8,1.8]){
    g.bar(pose(u,.4,2.12),pose(u,4.1,2.12),.63,frame);
  }
  g.bar(pose(-2.55,11,2.65),pose(2.55,11,2.65),1.05,frame);
  for(let i=0;i<6;i++){
    const a=i*Math.PI/6,b=(i+1)*Math.PI/6;
    g.face([pose(2.78*Math.cos(a),21.5,2.78*Math.sin(a)),pose(2.78*Math.cos(b),21.5,2.78*Math.sin(b)),
      pose(2.78*Math.cos(b),22.75,2.78*Math.sin(b)),pose(2.78*Math.cos(a),22.75,2.78*Math.sin(a))],colors[0]);
  }
}

function buildBioBuzz(g, {setup=false} = {}) {
  const { blue, red, gold } = g.palette;
  const frame = rails(g.palette);
  // Nominal 49.46 × 38.95-inch base. Two end frames and a crossbar.
  for (const x of [-24.73,24.73]) {
    for (const z of [-19.475,19.475]) g.bar([x,0,z],[x,hivePivot,0],2.5,frame);
    g.bar([x,0,-19.475],[x,0,19.475],2.1,frame);
  }
  g.bar([-24.73,hivePivot,0],[24.73,hivePivot,0],2.25,frame);
  for (const side of [-1,1]) {
    // Optional field panels appear on the official frame. Use lightweight
    // unbranded yellow plates rather than copying sponsor artwork.
    g.face([[-19,33,side*5.45],[19,33,side*5.45],[19,40,side*2.4],[-19,40,side*2.4]],
      gold[1],gold[2]);
  }
  for (const [x,colors,upward] of [[-hiveHalfSpacing,red,1],[hiveHalfSpacing,blue,-1]]) {
    const pose = hivePose(upward);
    g.box(x,-1,0,4,2,19.2,colors,pose);
    for (const side of [-1,1]) cellShell(g,x,side,colors,pose);
    if (setup) {
      const color = x<0?'RED_NECTAR':'BLUE_NECTAR';
      for (const dx of [.15,3.8,7.45]) {
        g.orb(pose([x+Math.sign(x)*dx,hiveMouthUp-4.8,11.4*upward]),1.8,color);
      }
    }
  }
  for (const [x,z] of Object.values(flowerSites)) {
    flower(g,x,z,gold,frame);
    if (setup) for (let i=0;i<4;i++) g.orb([x+(i%2 ? .32 : -.32),1.4+2.72*i,z],1.4,'POLLEN');
  }
  // Figure 9-3: the perimeter forms the fourth side of each loading zone.
  // A5/F2 are on opposite sides, and the gardens lie in corners A1/F6.
  for (const [side,color] of [[-1,red[1]],[1,blue[1]]]) {
    floorPath(g,[[side*71.65,side*47.35],[side*61.65,side*47.35],
      [side*61.65,side*24.65],[side*71.65,side*24.65]],color,1.3);
    floorPath(g,[[side*71.6,-side*71],[side*48.6,-side*71]],color,2);
    // The external alliance area is centered between tile seams 1 and 5.
    floorPath(g,[[side*72,-48],[side*126,-48],[side*126,48],[side*72,48]],color,1.7);
    if (setup) {
      for (let i=0;i<4;i++) g.orb([side*(68.6-i*2.85),1.4,-side*70.55],1.4,'POLLEN');
      // The trays are outside the field; robot preloads are not part of the
      // static model. Only the five spare Nectar are shown in each tray.
      g.box(side*77.4,0,0,9,.45,16,baseColors);
      for (const x of [73.25,81.55]) g.box(side*x,.45,0,.45,1.2,16,baseColors);
      for (const z of [-7.8,7.8]) g.box(side*77.4,.45,z,9,1.2,.45,baseColors);
      for (const [x,z] of [[75.5,-5.45],[75.5,-1.82],[75.5,1.82],[75.5,5.45],[79.15,0]]) {
        g.orb([side*x,2.25,z],1.8,side<0?'RED_NECTAR':'BLUE_NECTAR');
      }
    }
  }
}

export const scenes = {
  2023: {
    name: 'CENTERSTAGE',
    period: '2023–24',
    guide: 'https://ftc-resources.firstinspires.org/ftc/archive/2024/game/gm2',
    version: 'Traditional Game Manual Part 2, revision 1.2; schematic.',
    description: 'Two backdrops along the far wall, a cross-field truss with alliance rigging and Stage Door, and opposite-color wings near the audience. Approximate layout, not for field setup or localization.',
    build: buildCenterstage,
  },
  2024: {
    name: 'INTO THE DEEP',
    period: '2024–25',
    guide: 'https://ftc-resources.firstinspires.org/ftc/archive/2025/game',
    version: 'FIRST Competition Manual Section 9 and Field Assembly/Setup resources; schematic.',
    description: 'Central Submersible and alliance ascent zones, high and low baskets in opposite net corners, and observation zones in the remaining corners. Approximate layout, not for field setup or localization.',
    build: buildIntoTheDeep,
  },
  2025: {
    name: 'DECODE',
    period: '2025–26',
    guide: 'https://ftc-resources.firstinspires.org/ftc/archive/2026/field',
    version: 'FIRST Competition Manual TU32 Section 9 and Event Field Setup V1; schematic.',
    description: 'Two far-corner goals with side classifier ramps, two triangular launch areas, an outside obelisk, and alliance base and loading zones. Approximate layout, not for field setup or localization.',
    build: buildDecode,
  },
  2026: {
    name: 'BIOBUZZ',
    period: '2026–27',
    guide: 'https://ftc-resources.firstinspires.org/ftc/archive/2027/field',
    version: 'FIRST Competition Manual Section 9 TU06 and Field Setup V1.0; dimensioned schematic.',
    cad: 'https://cad.onshape.com/documents/a355e772e3d24813de7852ee/w/f106353168f1f92100b81259/e/95d1e1e442b4138cccaf2d73',
    description: 'A central frame supports two pivoting two-cell Hives. Four offset wall Flowers, loading zones, gardens and exterior alliance areas mark the perimeter. Approximate layout, not for field setup or localization.',
    heatAnchors: {
      ...Object.fromEntries(Object.entries(flowerSites).map(([key,site])=>[key,{shared:site}])),
      hive:{red:[-hiveHalfSpacing,0],blue:[hiveHalfSpacing,0]},
      garden:{red:[-59.5,71],blue:[59.5,-71]},
    },
    build: buildBioBuzz,
  },
};
