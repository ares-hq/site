export const VERSION = 'ares-ftc-vision-v1';
const clamp = (n, a, b) => Math.min(b, Math.max(a, n));
const distance = (a,b) => Math.hypot(a.x-b.x,a.y-b.y);

export function fieldProjection(corners) {
  if (corners.length !== 4 || corners.some(p=>!Number.isFinite(p.x)||!Number.isFinite(p.y))) return null;
  const cross = corners.map((a,i)=>{
    const b=corners[(i+1)%4], c=corners[(i+2)%4];
    return (b.x-a.x)*(c.y-b.y)-(b.y-a.y)*(c.x-b.x);
  });
  if (!cross.every(x=>x>5) && !cross.every(x=>x<-5)) return null;
  const a = corners.flatMap(({x,y},i)=>{
    const [u,v]=[[0,0],[1,0],[1,1],[0,1]][i];
    return [[x,y,1,0,0,0,-u*x,-u*y,u],[0,0,0,x,y,1,-v*x,-v*y,v]];
  });
  for(let col=0;col<8;col++){
    let pivot=col;
    for(let i=col+1;i<8;i++)if(Math.abs(a[i][col])>Math.abs(a[pivot][col]))pivot=i;
    [a[col],a[pivot]]=[a[pivot],a[col]];
    const v=a[col][col];
    if(Math.abs(v)<1e-8)return null;
    for(let j=col;j<9;j++)a[col][j]/=v;
    for(let i=0;i<8;i++)if(i!==col){
      const k=a[i][col];for(let j=col;j<9;j++)a[i][j]-=k*a[col][j];
    }
  }
  const h=a.map(row=>row[8]);
  return ({x,y})=>{
    const w=h[6]*x+h[7]*y+1;
    if(Math.abs(w)<1e-7)return null;
    const u=(h[0]*x+h[1]*y+h[2])/w, v=(h[3]*x+h[4]*y+h[5])/w;
    if(!Number.isFinite(u)||!Number.isFinite(v)||u<-.018||u>1.018||v<-.018||v>1.018)return null;
    return {x:clamp(u,0,1),y:clamp(v,0,1)};
  };
}

const GRID = [-1,-.67,-.33,0,.33,.67,1].flatMap(y=>[-1,-.67,-.33,0,.33,.67,1].map(x=>[x,y]));
export function readPatch(frame,x,y,radius,out=new Float32Array(GRID.length*3)) {
  if(x-radius<0||y-radius<0||x+radius>=frame.width||y+radius>=frame.height)return null;
  let k=0;
  for(const [i,j] of GRID) {
    const p=(Math.round(y+j*radius)*frame.width+Math.round(x+i*radius))*4;
    out[k++]=frame.data[p];out[k++]=frame.data[p+1];out[k++]=frame.data[p+2];
  }
  return out;
}
function patchRoughness(patch){
  let detail=0;
  for(let i=3;i<patch.length;i++)detail+=Math.abs(patch[i]-patch[i-3]);
  return detail/(patch.length-3);
}
function error(a,b){
  let diff=0, lighting=0;
  for(let i=0;i<a.length;i++)lighting+=a[i]-b[i];
  lighting=clamp(lighting/a.length,-16,16);
  for(let i=0;i<a.length;i++)diff+=Math.abs(a[i]-b[i]-lighting);
  return diff/a.length;
}
export function seed(frame, point, radius=10){
  const patch=readPatch(frame,point.x,point.y,radius);
  return patch&&patchRoughness(patch)>=8 ? { x:point.x,y:point.y,radius,patch,original:patch.slice(),vx:0,vy:0 } : null;
}

// Conservative appearance matching seeded by a person. No OCR, re-ID, or gap interpolation.
export function track(frame,state,project){
  const {x,y,vx,vy,radius,patch,original}=state;
  const px=x+clamp(vx,-8,8)*.45,py=y+clamp(vy,-8,8)*.45;
  const probe=new Float32Array(patch.length), candidates=[];
  const rank=(x,y)=>{
    if(!project({x,y})||!readPatch(frame,x,y,radius,probe))return null;
    const e=.72*error(patch,probe)+.28*error(original,probe);
    return {x,y,e,cost:e+.085*Math.hypot(x-px,y-py)};
  };
  for(let dy=-24;dy<=24;dy+=3)for(let dx=-24;dx<=24;dx+=3){
    const value=rank(Math.round(px)+dx,Math.round(py)+dy);
    if(value)candidates.push(value);
  }
  candidates.sort((a,b)=>a.cost-b.cost);
  let best=candidates[0];
  if(!best)return null;
  const start=best;
  for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++){
    const fine=rank(start.x+dx,start.y+dy);
    if(fine&&fine.cost<best.cost)best=fine;
  }
  const rival=candidates.find(c=>distance(c,best)>radius*1.2);
  if(best.e>32||Math.hypot(x-best.x,y-best.y)>28||(rival&&rival.e-best.e<4.8))return null;
  const observed=readPatch(frame,best.x,best.y,radius);
  const next=patch.map((v,i)=>.91*v+.09*observed[i]);
  return {...state,x:best.x,y:best.y,patch:next,vx:best.x-x,vy:best.y-y,quality:clamp(1-best.e/34,0,1)};
}
export function rejectOverlap(results){
  return results.map((r,i)=>!r||results.some((s,j)=>s&&i!==j&&distance(r,s)<Math.max(r.radius,s.radius)*1.1)?null:r);
}

export function frameStamp(frame) {
  const samples=[];
  for(let y=1;y<12;y++)for(let x=1;x<16;x++){
    const i=(Math.floor(y*frame.height/12)*frame.width+Math.floor(x*frame.width/16))*4;
    samples.push((frame.data[i]+2*frame.data[i+1]+frame.data[i+2])/4);
  }
  return samples;
}
export function cameraChanged(before,after) {
  if(!before||!after)return false;
  const n=after.filter((x,i)=>Math.abs(x-before[i])>38).length;
  return n>after.length*.35;
}
export function summarize(points,start,end) {
  const count=points.filter(p=>p.t>=start&&p.t<=end).length;
  const cells=new Map();let length=0,visible=0;
  for(let i=0;i<points.length;i++){
    const p=points[i],prev=points[i-1];
    if(p.t<start||p.t>end)continue;
    const key=clamp(Math.floor(p.x*16),0,15)+':'+clamp(Math.floor(p.y*16),0,15);
    cells.set(key,(cells.get(key)||0)+1);
    if(prev&&prev.t>=start&&prev.segment===p.segment&&p.t>prev.t&&p.t-prev.t<.45) {
      length+=distance(p,prev);visible+=p.t-prev.t;
    }
  }
  return {count,length,visible,cells};
}
export const csv=(values)=>values.map(v=>{
  let s=String(v??'');
  if (/^[=+\-@\t\r]/.test(s)&&!Number.isFinite(Number(s)))s="'"+s;
  return '"'+s.replaceAll('"','""')+'"';
}).join(',');

