import { VERSION, fieldProjection, seed, track, rejectOverlap, frameStamp, cameraChanged, summarize, csv } from './tracker.mjs';

const $=id=>document.getElementById(id), video=$('video'), markers=$('markers'), screen=markers.getContext('2d');
const frameCanvas=document.createElement('canvas'), frameCtx=frameCanvas.getContext('2d',{willReadFrequently:true});
const colors=['#d52642','#b05603','#2764dd','#007c86'];
const slots=['Red 1','Red 2','Blue 1','Blue 2'];
const bots=slots.map((slot,id)=>({id,slot,color:colors[id],track:null,seedTime:null,points:[],segment:0,visible:true,label:''}));
const STEP=.17, MAX_WINDOW=180, MAX_POINTS=6500;
let corners=[], project=null, mode='', job=0, running=false, heat=false, clipUrl, duration=0, clipName='', lastFrameTime=null, cursor=null, observations=[];
let timingUpdate=0;
const query=new URLSearchParams(location.search), event=query.get('eventCode'), year=query.get('year');
if(event&&/^[\p{L}\p{N}_.!'() -]{1,40}$/u.test(event)&&/^20\d{2}$/.test(year??'')){
  $('context').textContent=year+' · '+event;
  $('back').href='/scouting/MatchWatch?'+new URLSearchParams({eventCode:event,year});
}
const actions=['Pickup','Scoring attempt','Handoff','Defense','Other'];
for(const action of actions)$('action').append(new Option(action,action));
for(const b of bots) {
  $('robot').append(new Option(b.slot,String(b.id)));
  const row=document.createElement('div');row.className='compact-row';
  const visible=document.createElement('input');visible.type='checkbox';visible.checked=true;visible.setAttribute('aria-label','Show '+b.slot);
  const swatch=document.createElement('span');swatch.className='swatch';swatch.style.background=b.color;
  const label=document.createElement('label');label.append(visible,swatch);
  const name=document.createElement('input');name.type='text';name.inputMode='numeric';name.maxLength=7;name.placeholder=b.slot;
  name.setAttribute('aria-label',b.slot+' team number');name.addEventListener('input',()=>{
    name.value=name.value.replace(/[^0-9]/g,'');b.label=name.value;renderNotes();
  });
  const metric=document.createElement('span');metric.className='metric';b.metric=metric;b.name=name;
  visible.addEventListener('change',()=>{b.visible=visible.checked;renderField();});
  row.append(label,name,metric);$('teams').append(row);
}
const time=()=>video.currentTime;
const selected=()=>bots[Number($('robot').value)];
const windowRange=()=>{const a=Number($('from').value)||0,b=$('to').value===''?duration:Number($('to').value);
  return [Math.max(0,Math.min(a,b)),Math.min(duration,Math.max(a,b))];};
const printable=t=>Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0');
const warn=message=>{$('error').textContent=message??'';$('error').hidden=!message;};
function processFrame(){
  frameCtx.drawImage(video,0,0,frameCanvas.width,frameCanvas.height);
  return frameCtx.getImageData(0,0,frameCanvas.width,frameCanvas.height);
}
function drawMarkers(){
  screen.clearRect(0,0,markers.width,markers.height);
  screen.strokeStyle='#fff';screen.lineWidth=1.4;
  if(corners.length){
    screen.beginPath();corners.forEach((p,i)=>i?screen.lineTo(p.x,p.y):screen.moveTo(p.x,p.y));
    if(corners.length===4)screen.closePath();screen.stroke();
    corners.forEach((p,i)=>tag(p,'#26354f',i+1));
  }
  if(mode&&cursor){
    screen.beginPath();screen.moveTo(cursor.x-7,cursor.y);screen.lineTo(cursor.x+7,cursor.y);
    screen.moveTo(cursor.x,cursor.y-7);screen.lineTo(cursor.x,cursor.y+7);screen.stroke();
  }
  for(const b of bots){
    if(!b.visible)continue;
    const p=b.track&&Math.abs((lastFrameTime??b.seedTime??0)-time())<STEP+.16?b.track:null;
    if(!p)continue;
    screen.strokeStyle=b.color;screen.lineWidth=1.8;screen.strokeRect(p.x-p.radius,p.y-p.radius,p.radius*2,p.radius*2);
    tag({x:p.x,y:p.y-p.radius-6},b.color,b.label||b.slot.replace('ed ','').replace('lue ',''));
  }
}
function tag(p,color,label){
  screen.font='bold 10px system-ui';const w=screen.measureText(String(label)).width+8;
  screen.fillStyle=color;screen.fillRect(p.x-w/2,p.y-7,w,14);
  screen.textAlign='center';screen.textBaseline='middle';screen.fillStyle='#fff';screen.fillText(String(label),p.x,p.y);
}
const svg=(tag,attrs)=>{
  const e=document.createElementNS('http://www.w3.org/2000/svg',tag);
  Object.entries(attrs??{}).forEach(([k,v])=>e.setAttribute(k,String(v)));return e;
};
function renderField(){
  const map=$('map'), [from,to]=windowRange();
  map.replaceChildren();
  map.append(svg('rect',{x:7,y:7,width:226,height:226,fill:'none',stroke:'currentColor',opacity:.34}));
  for(let i=1;i<6;i++){const x=7+226*i/6;
    map.append(svg('path',{d:'M'+x+' 7V233M7 '+x+'H233',stroke:'currentColor',opacity:i===3?.2:.1}));}
  const visible=bots.filter(b=>b.visible);
  const analyses=bots.map(b=>summarize(b.points,from,to));
  const peak=Math.max(1,...visible.flatMap(b=>[...analyses[b.id].cells.values()]));
  const fit=p=>7+p*226;
  for(const b of bots){
    const a=analyses[b.id];
    b.metric.textContent=(b.track?'Tracking':b.points.length?'Not locked':'Not marked')+
      (a.count?' · '+a.visible.toFixed(1)+'s tracked':'');
    if(!b.visible||!a.count)continue;
    if(heat){
      for(const [key,count] of a.cells){const [x,y]=key.split(':').map(Number);
        map.append(svg('rect',{x:7+x*14.125,y:7+y*14.125,width:14.125,height:14.125,fill:b.color,opacity:.12+.7*Math.sqrt(count/peak)}));}
      continue;
    }
    const pts=b.points.filter(p=>p.t>=from&&p.t<=to);let segment=-1, prev;
    const d=pts.map(p=>{
      const cmd=segment===p.segment&&prev!==undefined&&p.t-prev<.45?'L':'M';segment=p.segment;prev=p.t;
      return cmd+fit(p.x).toFixed(2)+' '+fit(p.y).toFixed(2);
    }).join(' ');
    if(d)map.append(svg('path',{d,fill:'none',stroke:b.color,'stroke-width':2.2,'stroke-linecap':'round','stroke-linejoin':'round',opacity:.86}));
    const p=pts.reduce((nearest,point)=>!nearest||Math.abs(time()-point.t)<Math.abs(time()-nearest.t)?point:nearest,null);
    if(p&&Math.abs(time()-p.t)<.42)map.append(svg('circle',{cx:fit(p.x),cy:fit(p.y),r:3.9,fill:b.color,stroke:'#fff','stroke-width':1.2}));
  }
  const hasData=bots.some(b=>b.points.length)||observations.length;
  $('json').disabled=!hasData||running;$('csv').disabled=!hasData||running;
}
function renderNotes(){
  const list=$('notes');list.replaceChildren();
  for(const item of observations){
    const b=bots[item.bot],row=document.createElement('div'), jump=document.createElement('button'), remove=document.createElement('button');
    row.className='compact-row';
    jump.textContent=printable(item.t)+' · '+(b.label||b.slot)+' · '+item.action;
    jump.addEventListener('click',()=>{if(!running){video.pause();video.currentTime=item.t;}});
    remove.textContent='×';remove.setAttribute('aria-label','Remove observation');remove.addEventListener('click',()=>{ if(!running){observations=observations.filter(x=>x!==item);renderNotes();renderField();} });
    row.append(jump,remove);list.append(row);
  }
}
function controls(){
  const playable=duration>0;
  $('start').disabled=!playable||running||!project||!bots.some(b=>b.track);$('stop').disabled=!running;
  $('calibrate').disabled=!playable||running;$('select').disabled=!project||running;$('robot').disabled=running;
  $('play').disabled=!playable||running;$('clip').disabled=running;$('end').disabled=running;$('observe').disabled=running;
  video.controls=!mode&&!running;
  markers.classList.toggle('placing',!!mode);markers.tabIndex=mode?0:-1;
  markers.setAttribute('aria-label',mode==='corners'?'Place field corner '+(corners.length+1)+' using arrow keys then Enter.':'Place selected robot using arrow keys then Enter.');
}
function resetTracks(){
  for(const b of bots){b.track=null;b.seedTime=null;b.points=[];b.segment=0;}
  lastFrameTime=null;
}
$('clip').addEventListener('change',()=>{
  const file=$('clip').files?.[0];if(!file)return;
  job++;running=false;mode='';project=null;corners=[];observations=[];cursor=null;duration=0;resetTracks();renderNotes();
  $('workspace').hidden=true;warn('');video.pause();
  if(clipUrl)URL.revokeObjectURL(clipUrl);
  clipUrl=URL.createObjectURL(file);clipName=file.name;video.src=clipUrl;video.load();
});
video.addEventListener('error',()=>warn('This video couldn’t be decoded. Try an MP4 with H.264 or a WebM your browser can play.'));
video.addEventListener('loadedmetadata',()=>{
  if(!Number.isFinite(video.duration)||video.duration<=0||!video.videoWidth||!video.videoHeight){warn('Choose a finite, playable match clip.');return;}
  duration=video.duration;
  const scale=Math.min(1,420/video.videoWidth,380/video.videoHeight);
  markers.width=frameCanvas.width=Math.ceil(video.videoWidth*scale);
  markers.height=frameCanvas.height=Math.ceil(video.videoHeight*scale);
  $('stage').style.aspectRatio=video.videoWidth+'/'+video.videoHeight;
  $('end').max=$('to').max=$('from').max=String(duration);
  $('end').value=Math.min(180,duration).toFixed(1);$('to').value=duration.toFixed(1);$('from').value='0';
  $('guide').textContent='Pause where all four outside corners are visible. Then set the field corners.';
  $('progress').textContent='';$('workspace').hidden=false;controls();renderField();drawMarkers();
});
$('play').addEventListener('click',()=>{if(mode){mode='';controls();drawMarkers();}if(video.paused)void video.play().catch(()=>warn('Tap Play on the video.'));else video.pause();});
const cornerName=['upper left','upper right','lower right','lower left'];
$('calibrate').addEventListener('click',()=>{
  if(mode==='corners'){mode='';project=fieldProjection(corners);controls();drawMarkers();return;}
  if(bots.some(b=>b.points.length)&&!window.confirm('Reset the tracked paths for this clip? Manual observations will stay.'))return;
  video.pause();resetTracks();corners=[];project=null;mode='corners';cursor={x:markers.width*.22,y:markers.height*.22};
  $('guide').textContent='Mark the upper-left outside floor corner.';
  controls();drawMarkers();renderField();
});
$('select').addEventListener('click',()=>{
  video.pause();mode='robot';cursor={x:markers.width/2,y:markers.height/2};
  $('guide').textContent='Mark the lower center of '+(selected().label||selected().slot)+' where it touches the field.';
  controls();drawMarkers();
});
function place(p){
  if(!mode||running)return;
  warn('');
  if(mode==='corners'){
    corners.push(p);
    if(corners.length<4)$('guide').textContent='Mark the '+cornerName[corners.length]+' outside floor corner.';
    else{
      project=fieldProjection(corners);mode='';
      if(project)$('guide').textContent='Field calibrated. Choose a robot and mark its lower center.';
      else {corners=[];warn('Those four corners didn’t form an ordered field. Try again clockwise.');}
    }
  } else {
    if(!project?.(p)){warn('Mark the robot inside the calibrated field.');return;}
    if(video.readyState<2){warn('The selected frame is still loading. Try again in a moment.');return;}
    const r=Math.max(5,Math.min(12,Math.round(markers.width*.023)));
    const found=seed(processFrame(),p,r);
    if(!found){warn('Choose a sharper patch around the robot’s lower edge.');return;}
    if(bots.some(b=>b!==selected()&&b.track&&Math.abs((b.seedTime??0)-time())<STEP+.1&&Math.hypot(p.x-b.track.x,p.y-b.track.y)<r*2)){
      warn('Those robots are too close to distinguish. Try a clearer frame.');return;
    }
    const b=selected();
    if(Math.abs((lastFrameTime??time())-time())>STEP+.12)for(const other of bots){if(other!==b){other.track=null;other.seedTime=null;}}
    lastFrameTime=time();b.track=found;b.seedTime=time();b.segment++;mode='';
    $('robot').value=String((b.id+1)%4);
    $('guide').textContent='Robot marked. Mark another robot on this frame or track forward.';
  }
  controls();renderField();drawMarkers();
}
markers.addEventListener('click',e=>{
  if(!mode)return;const box=markers.getBoundingClientRect();
  place({x:(e.clientX-box.left)*markers.width/box.width,y:(e.clientY-box.top)*markers.height/box.height});
});
markers.addEventListener('keydown',e=>{
  if(!mode||!cursor)return;
  const d=e.shiftKey?10:2;
  const move={ArrowLeft:[-d,0],ArrowRight:[d,0],ArrowUp:[0,-d],ArrowDown:[0,d]}[e.key];
  if(move){e.preventDefault();cursor.x=Math.min(markers.width-1,Math.max(0,cursor.x+move[0]));cursor.y=Math.min(markers.height-1,Math.max(0,cursor.y+move[1]));drawMarkers();}
  else if(e.key==='Enter'||e.key===' '){e.preventDefault();place(cursor);}
  else if(e.key==='Escape'){mode='';controls();drawMarkers();}
});
function seek(t){
  if(Math.abs(video.currentTime-t)<.006&&!video.seeking)return Promise.resolve();
  return new Promise((resolve,reject)=>{
    const finish=(ok)=>{clearTimeout(timeout);video.removeEventListener('seeked',done);ok?resolve():reject(new Error('The clip stopped decoding. Try a shorter MP4.'));};
    const done=()=>finish(true),timeout=setTimeout(()=>finish(false),3500);
    video.addEventListener('seeked',done,{once:true});video.currentTime=t;
  });
}
function stop(reason,loseAll=false){
  if(!running)return;
  job++;running=false;
  if(loseAll)for(const b of bots){b.track=null;b.seedTime=null;}
  $('progress').textContent=reason;controls();renderField();drawMarkers();
}
$('stop').addEventListener('click',()=>stop('Tracking paused.',true));
$('start').addEventListener('click',async()=>{
  if(running||!project)return;
  if(bots.every(b=>!b.track)||Math.abs((lastFrameTime??-100)-time())>STEP+.12){
    warn('Mark at least one robot at the current video time first.');return;
  }
  const start=time(), requested=Number($('end').value), end=Math.min(duration-.01,start+MAX_WINDOW,requested);
  if(!Number.isFinite(end)||end<=start+.035){warn('Choose an end time after the current frame.');return;}
  mode='';running=true;warn('');video.pause();controls();
  const token=++job;
  let previous=frameStamp(processFrame()), n=0;
  try{
    for(let i=0;start+i*STEP<=end&&token===job;i++){
      const t=start+i*STEP;
      await seek(t);
      if(token!==job)break;
      const frame=processFrame(),stamp=frameStamp(frame);
      if(i&&cameraChanged(previous,stamp)){stop('Camera moved or the shot changed. Recalibrate before tracking this angle.',true);project=null;corners=[];controls();drawMarkers();break;}
      previous=stamp;
      const located=rejectOverlap(bots.map(b=>b.track?(i?track(frame,b.track,project):b.track):null));
      for(const b of bots){
        b.track=located[b.id];if(!b.track)continue;
        const field=project(b.track);if(!field){b.track=null;continue;}
        const prev=b.points.at(-1);
        if(prev&&prev.t>=t)continue;
        if(b.points.length>=MAX_POINTS){stop('Clip tracking limit reached. Export these results before loading another clip.',true);break;}
        b.points.push({t:Number(t.toFixed(3)),...field,segment:b.segment,quality:b.track.quality??null});
      }
      if(token!==job)break;
      lastFrameTime=t;
      if(!located.some(Boolean)){stop('No robots are locked. Re-mark them on a clearer frame to continue.',true);break;}
      n=located.filter(Boolean).length;
      if(i%4===0){$('progress').textContent=printable(t)+' / '+printable(end)+' · '+n+' tracked';renderField();}
      drawMarkers();
    }
    if(token===job)stop('Tracked through '+printable(lastFrameTime??start)+' · '+n+' remained locked.',false);
  }catch(err){if(token===job)stop(err instanceof Error?err.message:'The clip stopped decoding.',true);}
});
video.addEventListener('timeupdate',()=>{if(!running){drawMarkers();if(performance.now()-timingUpdate>120){timingUpdate=performance.now();renderField();}}});
$('observe').addEventListener('click',()=>{
  if(running||observations.length>=250)return;
  observations.push({t:Number(time().toFixed(3)),bot:selected().id,action:$('action').value});
  observations.sort((a,b)=>a.t-b.t);renderNotes();renderField();
});
for(const id of ['from','to'])$(id).addEventListener('input',renderField);
for(const id of ['paths','heat'])$(id).addEventListener('click',()=>{heat=id==='heat';$('heat').setAttribute('aria-pressed',String(heat));$('paths').setAttribute('aria-pressed',String(!heat));renderField();});
function exportFile(payload,type,ext){
  const a=document.createElement('a'),url=URL.createObjectURL(new Blob([payload],{type}));
  a.href=url;a.download='ares-vision-scout.'+ext;a.click();setTimeout(()=>URL.revokeObjectURL(url),12000);
}
$('json').addEventListener('click',()=>exportFile(JSON.stringify({
  version:VERSION, source:'Video estimates and human-reviewed actions. Not official scores.',
  event:$('context').textContent||null, clipName,duration,sampleSeconds:STEP,fieldSpace:'normalized', pointsByRobot:bots.map(b=>({slot:b.slot,team:b.label||null,points:b.points})),
  observations:observations.map(item=>({t:item.t,slot:bots[item.bot].slot,team:bots[item.bot].label||null,action:item.action})),
},null,2),'application/json','json'));
$('csv').addEventListener('click',()=>{
  const rows=[['type','clip_seconds','slot','team','normalized_x','normalized_y','segment','match_quality','manual_action']];
  bots.forEach(b=>b.points.forEach(p=>rows.push(['track',p.t,b.slot,b.label,p.x,p.y,p.segment,p.quality,''])));
  for(const p of observations){const b=bots[p.bot];rows.push(['manual action',p.t,b.slot,b.label,'','','','',p.action]);}
  exportFile(rows.map(csv).join('\r\n'),'text/csv;charset=utf-8','csv');
});

