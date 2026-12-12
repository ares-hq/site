import type { TeamInfo } from '@/api/utils/types';

export type TeamHistoryPhase = 'overall' | 'auto' | 'teleop' | 'endgame';
export type TeamHistorySeasons = ReadonlyMap<number,TeamInfo|null> | Readonly<Partial<Record<number,TeamInfo|null>>>;
export type TeamHistoryPlayed = Readonly<Partial<Record<number,boolean>>>;
export type HistoryMetric = 'opr' | 'rank';
export type HistoryRow = { year:number; opr:number|null; rank:number|null };

const FIELDS = {
  overall:['overallOPR','overallRank'],auto:['autoOPR','autoRank'],
  teleop:['teleOPR','teleRank'],endgame:['endgameOPR','endgameRank'],
} as const;
const isFiniteNumber = (value:unknown): value is number => typeof value === 'number' && Number.isFinite(value);
const rankValue = (value:unknown) => isFiniteNumber(value) && Number.isSafeInteger(value) && value > 0 ? value : null;
const oprValue = (value:unknown) => isFiniteNumber(value) ? value : null;

function hasCompetition(row:TeamInfo) {
  return !!(row.events?.length || (isFiniteNumber(row.eventsAttended) && row.eventsAttended > 0)
    || Object.values(FIELDS).some(([opr,rank])=>rankValue(row[rank]) !== null ||
      (isFiniteNumber(row[opr]) && row[opr] !== 0)));
}

export function seasonHistory(seasons:TeamHistorySeasons, phase:TeamHistoryPhase, played:TeamHistoryPlayed = {}): HistoryRow[] {
  const entries = 'entries' in seasons && typeof seasons.entries === 'function'
    ? [...seasons.entries()] : Object.entries(seasons).map(([year,row])=>[Number(year),row] as const);
  const rows = new Map<number,HistoryRow>();
  const [opr,rank]=FIELDS[phase];
  for (const [year,row] of entries) {
    if (!Number.isSafeInteger(year) || year < 2019 || year > 2100 || !row) continue;
    // The source includes registered, not-yet-played teams. Do not turn
    // their defaulted zero rows into a plotted OPR observation.
    if (!(played[year] ?? hasCompetition(row))) continue;
    rows.set(year,{year,opr:oprValue(row[opr]),rank:rankValue(row[rank])});
  }
  if (!rows.size) return [];
  const years = [...rows.keys()];
  const first=Math.min(...years), last=Math.max(...years);
  return Array.from({length:last-first+1},(_,i)=>rows.get(first+i) ?? {year:first+i,opr:null,rank:null});
}

export function historyPlot(rows:HistoryRow[], metric:HistoryMetric, width:number, height:number) {
  const left=43, right=13, top=9, bottom=height-10;
  const observed=rows.flatMap(row=>row[metric]===null ? [] : [row[metric]]);
  const maximum=Math.max(metric==='rank'?2:0,...observed);
  const minimum=metric==='rank'?1:Math.min(0,...observed);
  const max=maximum===minimum ? 1 : maximum;
  const min=maximum===minimum ? -1 : minimum;
  const xAt=(i:number)=>rows.length===1 ? (left+width-right)/2 : left+(Math.max(0,width-left-right)*i/Math.max(1,rows.length-1));
  const scale=Math.max(1,Math.abs(min),Math.abs(max));
  const yAt=(value:number)=>{
    const relative=(value/scale-min/scale)/(max/scale-min/scale);
    return metric==='rank' ? top+(bottom-top)*relative : bottom-(bottom-top)*relative;
  };
  const data=rows.map((row,i)=>({year:row.year,value:row[metric],x:xAt(i),y:row[metric]===null ? null : yAt(row[metric]!) }));
  const observedPoints=data.flatMap(point => point.y===null || point.value===null ? [] : [{...point,y:point.y,value:point.value}]);
  const lines:string[]=[], bridges:string[]=[], fills:string[]=[];
  const coordinate = ({x,y}:{x:number;y:number})=>`${x},${y}`;
  let segment: typeof observedPoints=[];
  const finishSegment=()=>{
    if (segment.length>1) {
      const line=segment.map(coordinate).join(' ');
      lines.push(line);
      fills.push(`${segment[0].x},${bottom} ${line} ${segment[segment.length-1].x},${bottom}`);
    }
    segment=[];
  };
  for (const point of observedPoints) {
    const previous=segment[segment.length-1];
    if (previous && point.year-previous.year>1) {
      bridges.push(`${coordinate(previous)} ${coordinate(point)}`);
      finishSegment();
    }
    segment.push(point);
  }
  finishSegment();
  return {data,observedPoints,lines,bridges,fills,top,bottom,left,right,zero:metric==='opr' && min<0 && max>0 ? yAt(0) : null,
    topValue:metric==='rank'?min:max,bottomValue:metric==='rank'?max:min,hasData:observed.length>0};
}
