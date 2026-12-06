// Original simplified ARES geometry, not FIRST artwork or CAD.
// x is left/right from the audience, z increases toward the audience, y is
// elevation (model inches). Geometry conveys relative positions and functions.
// Measurements explicitly noted in comments come from official references;
// all other dimensions, openings, and markings are approximate. Loose scoring
// elements, AprilTags, and event-specific setups are deliberately omitted.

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

function decodeGoal(g, side, colors) {
  // DECODE Sec. 9: approximately 27 in. square-corner footprint and a 38.75
  // in. mouth, with an attached classifier ramp along the side wall.
  const wall = side * 71;
  const opening = side * 45;
  const top = 38.75;
  const backboard = 54;
  g.face([[wall,0,-71],[opening,0,-71],[opening,top,-71],[wall,backboard,-71]],colors[2],colors[1]);
  g.face([[wall,0,-71],[wall,0,-45],[wall,top,-45],[wall,backboard,-71]],colors[0],colors[1]);
  g.face([[opening,0,-71],[wall,0,-45],[wall,top,-45],[opening,top,-71]],colors[0],colors[1]);
  g.bar([wall,top,-71],[opening,top,-71],1.25,colors);
  g.bar([wall,top,-71],[wall,top,-45],1.25,colors);
  g.bar([wall,top,-45],[opening,top,-71],1.25,colors);
  const ramp = rails(g.palette);
  for (const x of [side*65,side*71]) {
    g.bar([x,20,-50],[x,5,-1],1.2,ramp);
    g.box(x,0,-49,1.35,19,1.35,ramp);
    g.box(x,0,-22,1.35,11,1.35,ramp);
    g.box(x,0,-1,1.35,5,1.35,ramp);
  }
  for (const [i,z] of [-48,-42,-36,-30,-24,-18,-12,-6].entries()) {
    const y = 19.5 - i*1.8;
    g.bar([side*65,y,z],[side*71,y,z],.65,ramp);
  }
  g.box(side*68,3,-1,5.2,2,1.55,colors);
}

function buildDecode(g) {
  const { blue, red } = g.palette;
  // Figure 9-2: blue goal at far-left / red goal at far-right. Driver
  // stations and loading/base-zone ownership are the opposite side.
  decodeGoal(g,-1,blue);
  decodeGoal(g,1,red);
  floorPath(g,[[-71,-71],[0,0],[71,-71]],WHITE);
  floorPath(g,[[-24,71],[0,48],[24,71]],WHITE);
  floorPath(g,[[-45,-71],[-64,-42]],WHITE);
  floorPath(g,[[45,-71],[64,-42]],WHITE);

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

function buildBioBuzz(g) {
  const { blue, red, gold } = g.palette;
  const frame = rails(g.palette);
  // Section 9 TU06 figures 9-2 & 9-7–9-11. Base 49.46 × 38.95 in.,
  // pivot 43.95 in. high. Independent hives shown at opposing schematic tilts.
  const pivot = 43.95;
  for (const x of [-24.73,24.73]) {
    for (const z of [-19.475,19.475]) g.bar([x,0,z],[x,pivot,0],2.5,frame);
    g.bar([x,0,-19.475],[x,0,19.475],2.1,frame);
  }
  g.bar([-24.73,pivot,0],[24.73,pivot,0],2.25,frame);
  for (const [x, colors, inclination] of [[-12,red,-.36],[12,blue,.36]]) {
    const pitch = ([px,py,pz]) => [
      px,pivot+(py-pivot)*Math.cos(inclination)-pz*Math.sin(inclination),
      (py-pivot)*Math.sin(inclination)+pz*Math.cos(inclination),
    ];
    g.box(x,pivot-1.1,0,3.4,2.2,19.2,colors,pitch);
    for (const z of [-9.4,9.4]) {
      // A hinge tips the whole pair, so its opposing cells have different
      // opening orientations. These hollow hexagonal stand-ins are not CAD.
      const tilt = (z > 0 ? 1 : -1) * .51;
      const cellPose = ([px,py,pz]) => {
        const h = py-pivot;
        const d = pz-z;
        return pitch([px,pivot+h*Math.cos(tilt)-d*Math.sin(tilt),z+h*Math.sin(tilt)+d*Math.cos(tilt)]);
      };
      g.hollowCup(x,z,pivot-3,9.2,5.7,8,colors,cellPose);
    }
  }
  // Figure 9-2 places the flowers on all four sides, offset one tile from
  // center; one pair of opposite corners carries short garden tape.
  for (const [x,z] of [[-24,-69],[69,-24],[24,69],[-69,24]]) {
    g.box(x,0,z,5.2,.45,5.2,frame);
    for (const dx of [-1.4,1.4]) {
      for (const dz of [-1.4,1.4]) g.box(x+dx,4,z+dz,.65,15,.65,frame);
    }
    g.hollowCup(x,z,18.5,3.4,2.1,3,gold);
  }
  outline(g,-71,-47,-60,-24,red[1]);
  outline(g,60,24,71,47,blue[1]);
  floorPath(g,[[-71,71],[-48,71]],red[1],2);
  floorPath(g,[[48,-71],[71,-71]],blue[1],2);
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
    version: 'FIRST Competition Manual Section 9 TU06 and Field Setup V1.0; schematic.',
    description: 'A central frame supports two pivoting two-cell Hives. Four offset wall Flowers, mirrored loading zones and garden tape mark the perimeter. Approximate layout, not for field setup or localization.',
    build: buildBioBuzz,
  },
};
