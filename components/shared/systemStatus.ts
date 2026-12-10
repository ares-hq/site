export type Health = 'checking' | 'operational' | 'degraded' | 'down' | 'unknown';
export type ProbeResult = { health:Health; detail:string; responseMs:number|null };
const PROVIDER_COMPONENTS = [
  {id:'vgxj684rcw7t',name:'Pages'},
  {id:'dp8ppfycqxcs',name:'Authoritative DNS'},
  {id:'y98zlwj1d7zh',name:'Tunnel'},
  {id:'5wnz34mhfhrk',name:'CDN/Cache'},
] as const;
const COMPONENT_LABEL = {
  operational:'Operational', degraded_performance:'Degraded performance',
  partial_outage:'Partial outage', major_outage:'Major outage', under_maintenance:'Under maintenance',
} as const;
export type ProviderComponent = { name:string; status:keyof typeof COMPONENT_LABEL|'unknown' };
export type AdvisoryResult = { kind:'normal'|'advisory'|'unavailable'; detail:string; components?:ProviderComponent[] };
export type AdvisoryState = { result:AdvisoryResult|null; checkedAt:number|null; lastSuccess:{detail:string;checkedAt:number}|null };
export const REFRESH_MS=120_000;
export const STALE_MS=REFRESH_MS*2+10_000;
export const CLOUDFLARE_STATUS='https://www.cloudflarestatus.com/api/v2/summary.json';
const HEALTH_PATH='/ares-health.txt';
const HEALTH_TEXT='ARES static delivery v1';

async function bounded<T>(ms:number, check:(signal:AbortSignal)=>Promise<T>, fail:(timedOut:boolean)=>T):Promise<T> {
  const controller=new AbortController();
  let timer:ReturnType<typeof setTimeout>|undefined;
  let timedOut=false;
  try {
    return await Promise.race([
      check(controller.signal),
      new Promise<T>((resolve)=>{ timer=setTimeout(()=>{
        timedOut=true;
        controller.abort();
        resolve(fail(true));
      },ms); }),
    ]);
  } catch {
    return fail(timedOut);
  } finally {
    clearTimeout(timer);
  }
}

function measured(start:number, detail:string):ProbeResult {
  const responseMs=Math.round(performance.now()-start);
  return {health:responseMs>4_000?'degraded':'operational',detail:responseMs>4_000?detail+' (slow)':detail,responseMs};
}

async function marker(response:Response) {
  if (!response.body) return (await response.text()).trim();
  const reader=response.body.getReader();
  const decoder=new TextDecoder();
  let value='', size=0;
  try {
    for (;;) {
      const item=await reader.read();
      if(item.done) return (value+decoder.decode()).trim();
      size+=item.value.length;
      if(size>128) return '';
      value+=decoder.decode(item.value,{stream:true});
    }
  } finally { void reader.cancel().catch(()=>{}); }
}

/** Verifies delivery of a known asset from the origin serving this dashboard. */
export async function probeAresSite(origin:string|undefined, transport:typeof fetch=fetch):Promise<ProbeResult> {
  let url:URL;
  try { url=new URL(HEALTH_PATH,origin); }
  catch { return {health:'unknown',detail:'This check requires the browser app',responseMs:null}; }
  if (url.protocol !== 'https:') return {health:'unknown',detail:'HTTPS is required for this check',responseMs:null};
  const fail=(timedOut:boolean):ProbeResult=>({
    health:'down', detail:timedOut?'Website check timed out':'Could not verify this website from your network',responseMs:null,
  });
  const start=performance.now();
  return bounded(9000,async(signal)=>{
    const response=await transport(url.href,{mode:'same-origin',credentials:'omit',cache:'no-store',redirect:'error',signal});
    if(!response.ok) return {health:'down',detail:`Website check returned HTTP ${response.status}`,responseMs:Math.round(performance.now()-start)};
    if(response.redirected || (response.url && response.url !== url.href) || await marker(response) !== HEALTH_TEXT)
      return {health:'down',detail:'Expected ARES health file was not returned',responseMs:Math.round(performance.now()-start)};
    return measured(start,'Verified this ARES website');
  },fail);
}

const REMOTE_PATH = '/api/service-status';
type RemoteProbes = Record<'api' | 'studio', ProbeResult>;

function unavailable(detail:string):RemoteProbes {
  const check:ProbeResult = { health:'unknown', detail, responseMs:null };
  return {api:check,studio:check};
}

function isRemoteProbe(value:unknown):value is ProbeResult {
  if (!value || typeof value !== 'object') return false;
  const row = value as Record<string, unknown>;
  return typeof row.health === 'string' && ['operational','degraded','down','unknown'].includes(row.health) &&
    typeof row.detail === 'string' && row.detail.length > 0 && row.detail.length <= 150 &&
    (row.responseMs === null || (typeof row.responseMs === 'number' && Number.isSafeInteger(row.responseMs) &&
      row.responseMs >= 0 && row.responseMs <= 10000));
}

/** Status is measured from ARES' server-side checker, not through cross-origin browser requests. */
export async function probeRemoteServices(origin:string|undefined, transport:typeof fetch=fetch):Promise<RemoteProbes> {
  let url:URL;
  try { url=new URL(REMOTE_PATH,origin); }
  catch { return unavailable('This check requires the browser app'); }
  if (url.protocol !== 'https:') return unavailable('HTTPS is required for this check');
  return bounded(8000,async(signal)=>{
    const response=await transport(url.href,{mode:'same-origin',credentials:'omit',cache:'no-store',redirect:'error',signal});
    if (!response.ok || !response.headers.get('content-type')?.includes('application/json'))
      return unavailable('Server-side checker unavailable');
    const sample=await response.json();
    if (sample?.version !== 1 || !isRemoteProbe(sample.api) || !isRemoteProbe(sample.studio))
      return unavailable('Server-side checker returned an unexpected response');
    return {api:sample.api,studio:sample.studio};
  },timedOut=>unavailable(timedOut?'Status checker timed out':'Could not reach the status checker from this browser'));
}

export async function readCloudflare(transport:typeof fetch=fetch):Promise<AdvisoryResult> {
  return bounded(7000,async(signal)=>{
    const res=await transport(CLOUDFLARE_STATUS,{cache:'no-store',credentials:'omit',signal});
    if(!res.ok) return {kind:'unavailable',detail:`Status feed HTTP ${res.status}`};
    const data=await res.json();
    const status = data?.status;
    const rawComponents:unknown[]=Array.isArray(data?.components) ? data.components : [];
    const components:ProviderComponent[]=PROVIDER_COMPONENTS.map(({id,name})=>{
      const matches=rawComponents.filter((row):row is {status:string}=>!!row && typeof row==='object' &&
        'id' in row && row.id===id && 'name' in row && row.name===name && 'status' in row && typeof row.status==='string');
      const state=matches.length===1 ? matches[0].status : '';
      return {name,status:Object.hasOwn(COMPONENT_LABEL,state)?state as keyof typeof COMPONENT_LABEL:'unknown'};
    });
    const label=status?.description;
    const indicator=status?.indicator;
    if(typeof label !== 'string' || !label.trim() || label.length>180 ||
      !['none','minor','major','critical','maintenance'].includes(indicator))
      return {kind:'unavailable',detail:'Status feed returned an unrecognized global response',components};
    return {kind:indicator === 'none'?'normal':'advisory',detail:label,components};
  },timedOut=>({kind:'unavailable',detail:timedOut?'Status feed timed out':'Status feed unavailable'}));
}

export function recordAdvisory(old:AdvisoryState,result:AdvisoryResult,now:number):AdvisoryState {
  return {result,checkedAt:now,lastSuccess:result.kind==='unavailable' ? old.lastSuccess : {detail:result.detail,checkedAt:now}};
}

export function advisoryView(state:AdvisoryState,now:number) {
  if(!state.result) return {label:'Checking feed',detail:''};
  if(state.checkedAt!==null && now-state.checkedAt>STALE_MS)
    return {label:'Stale feed',detail:state.lastSuccess ? 'Last known: '+state.lastSuccess.detail : 'No recent provider data'};
  if(state.result.kind==='unavailable')
    return {label:'Feed unavailable',detail:state.lastSuccess ? state.result.detail+'. Last known: '+state.lastSuccess.detail : state.result.detail};
  return {label:state.result.kind==='normal'?'No advisory':'Advisory',detail:state.result.detail};
}

export function providerViews(state:AdvisoryState,now:number) {
  const stale=state.checkedAt!==null && now-state.checkedAt>STALE_MS;
  return PROVIDER_COMPONENTS.map(({name})=>{
    const status=state.result?.components?.find(row=>row.name===name)?.status;
    const health:Health = stale || status === 'unknown' ? 'unknown'
      : status === 'operational' ? 'operational'
      : status === 'major_outage' ? 'down'
      : status ? 'degraded'
      : state.result ? 'unknown' : 'checking';
    return {name,health,label:stale?'Stale':status && status!=='unknown'?COMPONENT_LABEL[status]:state.result?'Not reported':'Checking…'};
  });
}

export function sessionHistory(previous:boolean[],health:Health,limit=30) {
  return health==='checking' || health==='unknown' ? previous : [...previous,health==='operational'].slice(-limit);
}

export function aresOverall(services:readonly { health:Health; lastChecked:number|null }[],now:number):{health:Health;label:string} {
  if(services.some(s=>s.health==='checking')) return {health:'checking',label:'Checking ARES…'};
  if(services.some(s=>s.lastChecked===null || now-s.lastChecked>STALE_MS))
    return {health:'unknown',label:'ARES checks are stale'};
  if(services.some(s=>s.health==='down')) return {health:'down',label:'An ARES check failed'};
  if(services.some(s=>s.health==='degraded')) return {health:'degraded',label:'An ARES check is slow'};
  if(services.some(s=>s.health==='unknown')) return {health:'unknown',label:'Some ARES checks are unavailable'};
  return {health:'operational',label:'ARES checks passing'};
}
