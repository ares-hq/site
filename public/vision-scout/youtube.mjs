import { youtubeSource, reviewInput, proposedReviewWindow, MAX_REPLAY_START, MAX_REVIEW_END, ACTIONS } from './youtube-model.mjs';
const $=id=>document.getElementById(id);
const form=$('yt-form'), link=$('yt-url'), start=$('yt-start'), end=$('yt-end');
const player=$('yt-player'), output=$('yt-results'), banner=$('yt-status');
const endpoint='/api/vision-youtube';
let available=false, checking=false, running=false;
const query=new URLSearchParams(location.search), preset=youtubeSource(query.get('youtube')??'');
function secondsLabel(n){
  const hours=Math.floor(n/3600), minutes=Math.floor(n/60)%60, seconds=String(n%60).padStart(2,'0');
  return hours?hours+':'+String(minutes).padStart(2,'0')+':'+seconds:minutes+':'+seconds;
}
function showFrame(source,at){
  player.src='https://www.youtube-nocookie.com/embed/'+source.id+'?'+new URLSearchParams({start:String(at)});
  player.hidden=false;
}
function changeSource() {
  const source=youtubeSource(link.value);
  if(!source)return;
  const window=proposedReviewWindow(source.start);
  start.value=window ? String(window.start) : '';
  end.value=window ? String(window.end) : '';
  $('yt-range-note').hidden=Boolean(window);
  output.replaceChildren();
}
function enabled(){$('yt-run').disabled=running||checking||!available;$('yt-access').hidden=!available;}
async function loadStatus(){
  checking=true;enabled();
  try {
    const reply=await fetch(endpoint,{cache:'no-store',signal:AbortSignal.timeout(4500)});
    const status=reply.ok?await reply.json():null;
    available=status?.available===true;
    banner.textContent=available?'Private preview. Only this video link and time range are sent to Google when you start a review.':
      'Video playback works below. Automatic YouTube review isn’t enabled on this preview yet.';
  }catch{available=false;banner.textContent='Couldn’t check automatic review. You can still open the replay or use a local clip.';}
  finally{checking=false;enabled();}
}
link.addEventListener('change',changeSource);
$('yt-play').addEventListener('click',()=>{
  const source=youtubeSource(link.value), at=Number(start.value);
  if(source){showFrame(source,proposedReviewWindow(source.start)&&start.value!==''&&Number.isSafeInteger(at)&&at>=0&&at<=MAX_REPLAY_START?at:source.start);}
  else banner.textContent='Enter a valid public YouTube link first.';
});
$('yt-section').addEventListener('toggle',()=>{if($('yt-section').open&&!available&&!checking)void loadStatus();});
if(preset){link.value=preset.url+(preset.start?'&t='+preset.start:'');changeSource();$('yt-section').open=true;}
function renderReport(result,bounds){
  if(result.videoId!==bounds.source.id||result.start!==bounds.start||result.end!==bounds.end||!Array.isArray(result.notes))throw Error('The returned notes didn’t match this clip.');
  const intro=document.createElement('p');intro.className='muted';
  intro.textContent=result.visibility==='not_visible'?'The FTC field wasn’t visible enough to review.':
    (result.visibility==='partial'?'Part of the clip was unclear. ':'')+'AI-suggested moments · check against the replay. Not official scores.';
  output.replaceChildren(intro);
  if(!result.notes.length&&result.visibility!=='not_visible') {const empty=document.createElement('p');empty.textContent='No clear scouting moments found in this interval.';output.append(empty);}
  for(const row of result.notes.slice(0,18)){
    if(!ACTIONS.includes(row?.action)||!['Red','Blue','Unknown'].includes(row?.alliance)||!Number.isSafeInteger(row?.at)||row.at<bounds.start||row.at>bounds.end||typeof row?.evidence!=='string')continue;
    const item=document.createElement('div');item.className='yt-observation';
    const button=document.createElement('button');button.type='button';button.textContent=secondsLabel(row.at);
    button.setAttribute('aria-label','Open replay at '+secondsLabel(row.at));
    button.addEventListener('click',()=>{showFrame(bounds.source,row.at);player.scrollIntoView({block:'nearest'});});
    const line=document.createElement('div'), title=document.createElement('strong'), note=document.createElement('p');
    title.textContent=row.action+(row.alliance==='Unknown'?'':' · '+row.alliance);
    note.className='muted';note.textContent=row.evidence.slice(0,180);
    line.append(title,note);item.append(button,line);output.append(item);
  }
}
form.addEventListener('submit',async e=>{
  e.preventDefault();
  if(!available||running)return;
  const bounds=reviewInput({url:link.value,start:start.value===''?NaN:Number(start.value),end:end.value===''?NaN:Number(end.value)});
  if(!bounds){banner.textContent=`Choose a valid link and a 5-second to 3-minute window within the first ${MAX_REVIEW_END/3600} hours.`;return;}
  const code=$('yt-code').value;
  $('yt-code').value='';
  if(code.length<24||code.length>160){banner.textContent='Enter the private review code.';return;}
  running=true;enabled();banner.textContent='Reviewing the selected video interval…';output.replaceChildren();
  for(const input of [link,start,end,$('yt-play')])input.disabled=true;
  try{
    const response=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json','X-Vision-Review-Code':code},
      body:JSON.stringify({url:bounds.source.url,start:bounds.start,end:bounds.end}),signal:AbortSignal.timeout(62000)});
    const data=await response.json();
    if(!response.ok)throw Error(typeof data.error==='string'?data.error:'Couldn’t review this interval.');
    renderReport(data,bounds);banner.textContent='Video review complete.';
  }catch(e){banner.textContent=e.name==='TimeoutError'?'Video review timed out. Try a shorter window.':e.message || 'Couldn’t review this interval.';}
  finally{running=false;enabled();for(const input of [link,start,end,$('yt-play')])input.disabled=false;}
});
