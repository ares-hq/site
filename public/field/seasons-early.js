// Original schematic geometry referencing FIRST's traditional competition manuals.
// x = lateral, +z = toward audience, +y = up. Dimensions are inches.
// The squares, lanes and major structures follow the cited field diagrams;
// production details and nonspecific scoring-piece arrangements are simplified.

const SKY = 'https://github.com/FIRST-South-Carolina/FIRST-archive/blob/main/FTC/FTC-2019-Skystone/game-manual-part-2.pdf#page=7';
const ULT = 'https://github.com/FIRST-South-Carolina/FIRST-archive/blob/main/FTC/FTC-2020-UltimateGoal/game-manual-part-2-traditional-events.pdf#page=7';
const FREIGHT = 'https://ftc-resources.firstinspires.org/ftc/archive/2022/game/gm2#page=8';
const POWER = 'https://ftc-resources.firstinspires.org/ftc/archive/2023/game/gm2#page=7';

const gray = ['#627184','#9ba9ba','#485365'];
const charcoal = ['#343840','#626771','#27292f'];
const tubeGray = ['#a3aab2','#d6dce0','#687382'];
const wireGray = ['#555e69','#8c96a3','#444a52'];
const goldRail = ['#af842b','#eec767','#8c6831'];
const orange = ['#dc732b','#fbad64','#945123'];
const chalk = '#eef0ea';
const redTape = '#f66e6f';
const blueTape = '#69a5fa';

function tape(g,x0,z0,x1,z1,color,width=1.35) {
  const d=Math.hypot(x1-x0,z1-z0);
  if (!d) return;
  const a=-(z1-z0)/d*width/2;
  const b=(x1-x0)/d*width/2;
  g.face([[x0+a,.22,z0+b],[x1+a,.22,z1+b],[x1-a,.22,z1-b],[x0-a,.22,z0-b]],color);
}

function outline(g,x0,z0,x1,z1,color,width) {
  tape(g,x0,z0,x1,z0,color,width);
  tape(g,x1,z0,x1,z1,color,width);
  tape(g,x1,z1,x0,z1,color,width);
  tape(g,x0,z1,x0,z0,color,width);
}

function sideStations(g,z0=-60,z1=62) {
  outline(g,-94,z0,-77,z1,blueTape);
  outline(g,77,z0,94,z1,redTape);
}

function radial(x,z,r,y,sides) {
  return Array.from({length:sides},(_,i)=>{
    const a=i*Math.PI*2/sides+Math.PI/sides;
    return [x+Math.cos(a)*r,y,z+Math.sin(a)*r];
  });
}

function cylinder(g,x,z,y,bottomRadius,topRadius,h,colors,sides=10) {
  const b=radial(x,z,bottomRadius,y,sides);
  const t=radial(x,z,topRadius,y+h,sides);
  g.face(t,colors[1]);
  for(let i=0;i<sides;i++){
    const j=(i+1)%sides;
    g.face([b[i],b[j],t[j],t[i]],colors[i<sides*.36 ? 0 : 2]);
  }
}

function torus(g,x,z,y,r,opening,h,colors,sides=13) {
  const outside=radial(x,z,r,y,sides);
  const top=radial(x,z,r,y+h,sides);
  const hole=radial(x,z,opening,y+h,sides);
  const holeBottom=radial(x,z,opening,y,sides);
  for(let i=0;i<sides;i++){
    const j=(i+1)%sides;
    g.face([outside[i],outside[j],top[j],top[i]],colors[i<sides*.45?0:2]);
    g.face([top[i],top[j],hole[j],hole[i]],colors[1]);
    g.face([holeBottom[i],holeBottom[j],hole[j],hole[i]],colors[2]);
  }
}

function groundJunction(g,x,z) {
  // Traditional Part 2 §4.3: 6 in. disk, 4.25 in. recess, 0.47 in. deep.
  const bottom=.05;
  const rim=bottom+.47;
  torus(g,x,z,bottom,3,2.125,.47,charcoal,12);
  g.face(radial(x,z,2.125,bottom+.001,12),charcoal[2]);
}

function poleJunction(g,x,z,top) {
  // Appendix C identifies the spring mount and the cap. Only the 1 in.
  // shaft and overall heights are used as nominal dimensions here.
  cylinder(g,x,z,.04,1.78,1.60,.47,charcoal,9);
  cylinder(g,x,z,.49,.72,.72,1.36,wireGray,8);
  for(const y of [.65,.98,1.31,1.64]){
    cylinder(g,x,z,y,.85,.85,.095,tubeGray,8);
  }
  cylinder(g,x,z,1.81,.5,.50,top-2.31,goldRail,8);
  cylinder(g,x,z,top-.50,.58,.54,.50,goldRail,8);
}

function coneStack(g,x,z,colors) {
  // A real five-cone pre-match stack; the nested skirts are illustrative.
  for(let i=0;i<5;i++) cylinder(g,x,z,.06+i*1.05,2.1,1.13,4.5,colors,10);
}

function skystone(g){
  sideStations(g,-71,47);
  outline(g,-94,49,-77,71,redTape);
  outline(g,77,49,94,71,blueTape);
  // Figure 1.3-2: audience/load at +Z; blue left, red right.
  tape(g,-71,0,-24,0,blueTape);
  tape(g,24,0,71,0,redTape);
  tape(g,0,25,0,69,'#8ac28b',1.05);
  for(const [x,col] of [[-1,blueTape],[1,redTape]]){
    tape(g,x*49,-71,x*71,-49,col);
    const opposite=x<0?redTape:blueTape;
    tape(g,x*71,48,x*48,48,opposite);
    tape(g,x*48,48,x*48,71,opposite);
  }
  // Two foundations in the far half, narrowly flanking the center line.
  for(const [x,colors] of [[-14,g.palette.blue],[14,g.palette.red]]){
    g.box(x,.3,-51.5,18,3.5,33,colors);
    for(const i of [-5,0,5]) for(const dz of [-12,-6,0,6,12]){
      cylinder(g,x+i,-51.5+dz,3.8,1.25,1.25,.55,colors,7);
    }
  }
  // The bridge divides the middle of the field: 14 in. side clearances and a 20 in. neutral span.
  for(const [left,right,clearance,colors] of [
    [-71,-23,14,g.palette.blue],[-23,23,20,goldRail],[23,71,14,g.palette.red],
  ]){
    for(const z of [-3,3]){
      for(const x of [left,right]) g.box(x,0,z,1.65,clearance+1.4,1.65,charcoal);
      g.bar([left,clearance+.72,z],[right,clearance+.72,z],1.45,colors);
      if(left===-23) g.bar([left,clearance+2.6,z],[right,clearance+2.6,z],1.1,colors);
    }
    for(const x of [left,right]) g.bar([x,clearance+1.3,-3],[x,clearance+1.3,3],1.35,colors);
  }
  // Six per visible quarry position. Special marked blocks are illustrated rather than randomized.
  for(const [x,marked] of [[-21,1],[21,4]]){
    for(let i=0;i<6;i++){
      const z=28.5+7.8*i;
      const colors=i===marked?charcoal:g.palette.gold;
      g.box(x,.04,z,4.05,5,7.6,colors);
      for(const dz of [-1.55,1.55]) g.box(x,5.04,z+dz,2.2,.25,1.9,colors);
    }
  }
}

function ultimate(g){
  sideStations(g,-50,71);
  outline(g,-47,-91,-3,-74,blueTape);
  outline(g,3,-91,47,-74,redTape);
  tape(g,-71,-12,71,-12,chalk,1.4);
  for(const [sign,color,colors] of [[-1,blueTape,g.palette.blue],[1,redTape,g.palette.red]]){
    for(const [x,z] of [[60,-60],[36,-36],[60,-12]]){
      outline(g,Math.min(sign*x-9.9,sign*x+9.9),z-10.5,Math.max(sign*x-9.9,sign*x+9.9),z+10.5,color);
    }
    for(const x of [24,48]){
      tape(g,sign*x,48,sign*x,71,color);
      cylinder(g,sign*x,48,.2,3.7,2.9,2.2,colors,12);
      cylinder(g,sign*x,48,2.3,.70,.70,10.5,charcoal,8);
      cylinder(g,sign*x,48,12.7,1.2,.73,.85,colors,8);
    }
    for(let k=0;k<4;k++) torus(g,sign*36,22,.1+k*.72,2.5,1.45,.65,orange,12);
    // Tower against far wall; three colored scoring shelves and a protective wire panel.
    const x=sign*36,z=-74.3;
    for(const s of [-1,1]) g.box(x+s*11.15,0,z,1.7,34.3,3.4,charcoal);
    for(const y of [7,16,25.5]){
      g.box(x,y,z+.3,21.5,1.15,7,colors);
      g.box(x,y,z-3.35,21.5,4.5,1,colors);
      for(const dx of [-10.4,10.4]) g.box(x+dx,y,z+.25,1.0,4.3,6.4,colors);
    }
    g.box(x,34.3,z,23,1.15,3.7,gray);
    for(const dx of [-9.4,-6.3,-3.1,0,3.1,6.3,9.4]) g.box(x+dx,1,z-4.1,.28,32,.30,wireGray);
    g.box(sign*12,9,-73.7,16,1.1,6.2,colors);
    for(const dx of [-5.6,0,5.6]){
      g.box(sign*12+dx,19.1,-72.3,1.15,5.0,1.75,colors);
      g.box(sign*12+dx,24,-72.3,1.45,1.5,2.25,colors);
    }
  }
  g.bar([-21,19,-72.7],[21,19,-72.7],1.15,gray);
}

function freight(g){
  sideStations(g,-71,72);
  // Figure 4.3-2: audience-side Storage Units and Carousels; warehouses opposite.
  for(const [sign,color,colors] of [[-1,blueTape,g.palette.blue],[1,redTape,g.palette.red]]){
    const x=sign*36;
    outline(g,x-11.4,48.5,x+11.4,71,color);
    const a=sign<0?-71:28.5,b=sign<0?-28.5:71;
    tape(g,a,-29,b,-29,chalk);
    tape(g,sign*28.5,-71,sign*28.5,-29,chalk);
    for(const [z,direction] of [[51,-1],[-3,-1]]){
      for(const k of [0,1,2]){
        const c=k===1?'#f5d777':color;
        g.rect(x-1,z+direction*k*10-1,x+1,z+direction*k*10+1,.28,c);
      }
    }
    const hx=sign*24;
    cylinder(g,hx,12,0,5,3.3,3,charcoal);
    cylinder(g,hx,12,1,1.2,1.2,14.4,gray);
    for(const [radius,y] of [[9,2.1],[7.5,7.6],[6,13.85]]) cylinder(g,hx,12,y,radius,radius,.9,colors,15);
    const cx=sign*69,cz=69;
    cylinder(g,cx,cz,.06,6.9,6.9,1.6,charcoal,14);
    cylinder(g,cx,cz,1.66,5.1,5.1,.45,gray,14);
    g.box(cx+.7,2.1,cz,1.7,2.0,2.8,g.palette.gold);
    // Illustrative cluster of freight in each opposing warehouse, not an exact preload.
    for(const [dx,dz,h] of [[-4,-7,2],[-9,2,2.1],[1,2,2.8],[4,-5,2.2],[7,6,2.35],[-3,7,2.7]]){
      g.box(sign*56+dx,.12,-57+dz,h,h,h,g.palette.gold);
    }
  }
  const barrier = ['#a58c64','#d0bb93','#93784e'];
  for(const x of [-52,-27,0,27,52]) g.box(x,.02,-25,20,1,5.5,barrier);
  for(const x of [-24,24]) g.box(x,.02,-43,5.5,1,31,barrier);
  cylinder(g,0,-48,.2,8.9,8.9,1.55,charcoal,15);
  cylinder(g,0,-48,1.75,6.6,6.6,.65,gray,15);
  for(const x of [-4.7,4.7]) g.box(x,2.4,-48,1.2,1.5,10.6,gray);
}

function powerplay(g){
  sideStations(g,-50,71);
  // Official AndyMark Field Setup Guide, Part 6: 25 locations on tile intersections.
  // G / L / M / H = 9 ground, 8 low, 4 medium, 4 high, respectively.
  const grid=['GLGLG','LMHML','GHGHG','LMHML','GLGLG'];
  const heights={L:13.5,M:23.5,H:33.5};
  for(let ix=0;ix<5;ix++) for(let iz=0;iz<5;iz++){
    const x=(ix-2)*24,z=(iz-2)*24;
    const type=grid[iz][ix];
    if(type==='G') groundJunction(g,x,z);
    else poleJunction(g,x,z,heights[type]);
  }
  for(const [x,z,color] of [[-1,-1,redTape],[1,-1,blueTape],[-1,1,blueTape],[1,1,redTape]]){
    tape(g,x*71,z*47,x*47,z*71,color);
  }
  for(const [sign,color,colors] of [[-1,blueTape,g.palette.blue],[1,redTape,g.palette.red]]){
    tape(g,sign*71,-11,sign*59,0,color);
    tape(g,sign*59,0,sign*71,11,color);
    for(const z of [-1,1]){
      tape(g,sign*12,z*71,sign*12,z*47,color);
      coneStack(g,sign*12,z*69,colors);
      cylinder(g,sign*36,z*36,.08,1.8,1.2,3.1,colors,9);
    }
    for(let i=0;i<4;i++) coneStack(g,sign*76,-9+6*i,colors);
  }
}

export const scenes = {
  2019:{name:'SKYSTONE',period:'2019–20',guide:SKY,description:'The three-part Skybridge divides the near loading zone from the far building zone. Two foundations sit behind the bridge, and two stone quarries sit in front.',build:skystone},
  2020:{name:'ULTIMATE GOAL',period:'2020–21',guide:ULT,description:'Two three-tier Tower Goals and six Power Shot targets stand at the far edge. Color-coded target zones, the launch line, ring stacks, and Wobble Goals mark the field.',build:ultimate},
  2021:{name:'FREIGHT FRENZY',period:'2021–22',guide:FREIGHT,description:'Two alliance Shipping Hubs and a shared hub, two audience-side Carousels and Storage Units, and low barriers in front of the far warehouses.',build:freight},
  2022:{name:'POWERPLAY',period:'2022–23',guide:POWER,description:'A five-by-five grid of ground, low, medium and high junctions, with diagonal terminal lines, perimeter substations and starting cone stacks.',build:powerplay},
};
