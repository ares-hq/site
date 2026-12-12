import { ApiClient } from '@/api/utils/api-client';
import type { SupportedYear } from '@/api/utils/types';
import { useTheme } from '@/components/shared/theme';
import { Card, TextButton } from '@/components/shared/ui';
import { useEffect, useId, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { FieldFrame } from './FieldFrame';
import { fieldScoreAverages } from './fieldScoreLedger';
import { eventFieldActivity, type EventFieldActivity } from './eventFieldActivity';
import { comparisonUnits, projectPhaseComparison, type HeatPhase, type HeatUnit } from './eventHeatView';

const api = new ApiClient();
type EventActivityBundle = { activity: EventFieldActivity; scoreAverages: ReturnType<typeof fieldScoreAverages> };
const cache = new Map<string, { at: number; promise: Promise<EventActivityBundle> }>();
const TTL = 60_000;
const PHASES = [
  { id: 'autonomous', name: 'Auto', color: '#e68216' },
  { id: 'driver', name: 'TeleOp', color: '#18a762' },
  { id: 'endgame', name: 'Endgame', color: '#db4245' },
] as const;
const unitName: Record<HeatUnit, string> = { count: 'Counts', points: 'Points' };
const averageValue = ({points,count}: {points:number;count:number}) =>
  count ? `${(points/count).toLocaleString(undefined,{maximumFractionDigits:2})} (${count})` : 'not reported';

function loadActivity(year: SupportedYear, eventCode: string) {
  const key = `${year}:${eventCode}`;
  const now = Date.now();
  const previous = cache.get(key);
  if (previous && now - previous.at < TTL) return previous.promise;
  if (cache.size >= 24) cache.delete(cache.keys().next().value ?? '');
  const promise = api.fetchMatchScores(year, encodeURIComponent(eventCode), 'qual').then((raw: unknown) => {
    if (!raw || typeof raw !== 'object' || !Array.isArray((raw as { matchScores?: unknown }).matchScores)) {
      throw new Error('No qualification score feed');
    }
    return { activity: eventFieldActivity(raw, year), scoreAverages: fieldScoreAverages((raw as { matchScores: unknown[] }).matchScores, year) };
  }).catch((error: unknown) => {
    if (cache.get(key)?.promise === promise) cache.delete(key);
    throw error;
  });
  cache.set(key, { at: now, promise });
  return promise;
}

function Choice({ label, selected, onPress, color }: { label: string; selected: boolean; onPress: () => void; color?: string }) {
  const t = useTheme();
  return <Pressable accessibilityRole="button" accessibilityLabel={label} aria-pressed={selected}
    onPress={onPress} style={({ pressed }) => [styles.choice, { opacity: pressed ? 0.68 : 1 }]}>
    <View style={[styles.choiceFace, {
      backgroundColor: selected ? t.c.accentSoft : t.c.surface,
      borderColor: selected ? t.c.borderStrong : t.c.border,
    }]}>
      {color && <View style={[styles.swatch, { backgroundColor: color }]} />}
      <Text style={[t.font.caption, {
        color: t.c.text,
        fontWeight: selected ? '700' : '600',
        textDecorationLine: selected ? 'underline' : 'none',
      }]}>{label}</Text>
    </View>
  </Pressable>;
}

export default function EventFieldBody({ seasonYear, eventCode, fieldName }: {
  seasonYear: SupportedYear; eventCode?: string; fieldName: string;
}) {
  const t = useTheme();
  const [active, setActive] = useState<HeatPhase[]>([]);
  const [infoOpen, setInfoOpen] = useState(false);
  const infoId = useId();
  const infoButton = useRef<HTMLButtonElement>(null);
  const [wantedUnit, setUnit] = useState<HeatUnit | null>(null);
  const [attempt, retry] = useState(0);
  const [loaded, setLoaded] = useState<{ key:string; bundle:EventActivityBundle } | null>(null);
  const [failedKey, setFailedKey] = useState<string | null>(null);
  const key = `${seasonYear}:${eventCode ?? ''}`;
  const bundle = loaded?.key === key ? loaded.bundle : null;
  const activity = bundle?.activity ?? null;
  const failed = failedKey === key;
  const enabled = !!eventCode && active.length > 0;
  useEffect(() => {
    if (!enabled || !eventCode || activity || failed) return;
    let current = true;
    void loadActivity(seasonYear,eventCode).then((data)=>{
      if (current) setLoaded({key,bundle:data});
    }).catch(()=>{
      if (current) setFailedKey(key);
    });
    return ()=>{ current=false; };
  },[enabled,eventCode,activity,attempt,seasonYear,key,failed]);

  const units = comparisonUnits(activity,active);
  const unit = wantedUnit && units.includes(wantedUnit) ? wantedUnit : (units[0] ?? 'count');
  const projected = projectPhaseComparison(activity,unit,active);
  const payload = eventCode ? {
    type:'ares:field-overlay:v1', season:seasonYear, context:'heat',
    heat:enabled && activity ? projected.heat : null,
  } : null;
  const ordered = PHASES.filter(({id})=>active.includes(id));
  const setPhase = (phase:HeatPhase) => {
    if (!active.length) setFailedKey(null);
    setActive((prev)=>prev.includes(phase) ? prev.filter((id)=>id !== phase) : [...prev,phase]);
  };
  const statuses = !activity ? '' : projected.phases.map((layer,i)=>
    `${ordered[i].name}: ${!layer.hasValues ? 'not reported in this unit'
      : !layer.hasActivity ? 'recorded zero' : `${layer.heat.sampleCount}/${activity.postedMatches} qualifications with phase detail`}`).join(' · ');
  const shortStatus = !enabled ? 'Heat map off' : failed ? 'Scores unavailable' : !activity ? 'Loading…'
    : projected.hasActivity ? 'Heat map on' : projected.phases.some((layer)=>layer.hasValues) ? 'Recorded zero' : 'No mapped data';

  return <Card padded={false} style={{ overflow:'hidden' }}>
    {eventCode && <View style={[styles.toolbar,{borderBottomColor:t.c.border}]}>
      <View style={styles.phaseRow} accessibilityLabel="Scoring heat map phases">
        {PHASES.map((option)=><Choice key={option.id} label={option.name} color={option.color}
          selected={active.includes(option.id)} onPress={()=>setPhase(option.id)} />)}
      </View>
      <Text aria-hidden numberOfLines={1} style={[styles.status,t.font.caption,{color:t.c.textMuted}]}>{shortStatus}</Text>
      <div role="status" style={{ position:'absolute', width:1, height:1, overflow:'hidden', clipPath:'inset(50%)' }}>
        {shortStatus}{statuses ? `. ${statuses}` : ''}
      </div>
      <button ref={infoButton} type="button" aria-expanded={infoOpen} aria-controls={infoOpen ? infoId : undefined}
        onKeyDown={(ev)=>{ if (ev.key === 'Escape' && infoOpen) { ev.preventDefault(); setInfoOpen(false); } }}
        onClick={()=>setInfoOpen((previous)=>!previous)} style={{
          padding:'0 4px', minHeight:44, margin:0, border:0, background:'transparent',
          color:t.c.accentText, font:'inherit', fontSize:12, cursor:'pointer', whiteSpace:'nowrap',
        }}>Legend</button>
    </View>}
    <View style={styles.viewport}>
      {eventCode && infoOpen && <div id={infoId} role="region" aria-label="Heat map legend"
        onKeyDown={(ev)=>{ if (ev.key === 'Escape') { ev.preventDefault(); setInfoOpen(false); infoButton.current?.focus(); } }}
        style={{
          position:'absolute', top:6, right:6, width:'min(340px, calc(100% - 12px))', maxHeight:'min(230px, calc(100% - 52px))',
          overflow:'auto', overscrollBehavior:'contain', boxSizing:'border-box', zIndex:2,
          padding:10, borderRadius:7, border:`1px solid ${t.c.border}`, background:t.c.raised, color:t.c.text, fontSize:12,
        }}>
        <p style={{margin:'0 0 6px'}}>{shortStatus}{statuses ? `. ${statuses}.` : ''}</p>
        {!enabled && <p>Turn on Auto, TeleOp, or Endgame to show reported scoring by area.</p>}
        {enabled && failed && <TextButton label="Try again" icon="rotate-cw" onPress={()=>{ setFailedKey(null); retry((n)=>n+1); }} />}
        {enabled && units.length > 1 && <View style={styles.row} accessibilityLabel="Scoring unit">
          {units.map((option)=><Choice key={option} label={unitName[option]} selected={option === unit} onPress={()=>setUnit(option)} />)}
        </View>}
        {enabled && projected.hasActivity && <View style={styles.row}>
          <Text style={[t.font.caption,{color:t.c.textMuted}]}>Less</Text>
          {ordered.filter((_,i)=>projected.phases[i]?.hasActivity).map(({color,id})=><div key={id} aria-hidden="true"
            style={{width:29,height:6,borderRadius:3,background:`linear-gradient(to right, ${color}26, ${color})`}} />)}
          <Text style={[t.font.caption,{color:t.c.textMuted}]}>More · relative {unitName[unit].toLowerCase()}</Text>
        </View>}
        {enabled && activity && <details style={{color:t.c.textMuted,fontSize:12}}>
        <summary style={{cursor:'pointer'}}>Scoring details</summary>
        <p>Only reported scoring tied to a mapped area is shown. Overlapping metrics are not added, and the field does not show robot movement.</p>
        {activity.truncated && <p>Sampled the first {activity.examinedRows} score records.</p>}
        {!!bundle?.scoreAverages.length && <>
          <strong>Reported point averages</strong>
          <p>Per alliance, with reporting qualifications in parentheses. Phase rows may overlap; the official final includes points without a field location.</p>
          <ul>{bundle.scoreAverages.map((item)=><li key={item.key}>{item.label}: Red {averageValue(item.red)} · Blue {averageValue(item.blue)}</li>)}</ul>
        </>}
        {projected.phases.map((layer,i)=><div key={layer.heat.phase}>
          <strong>{ordered[i].name}</strong>
          {!layer.hasValues && <p>No mapped {unitName[unit].toLowerCase()} reported.</p>}
          {layer.junctionMatches > 0 && <p>Junction averages use recorded pieces per qualification; {layer.junctionMatches} qualifications have junction data.</p>}
          {layer.metrics.length > 0 && <ul>{layer.metrics.map(({id,label,average,samples})=><li key={id}>
            {label}: {average.toLocaleString(undefined,{maximumFractionDigits:2})} average ({samples} alliance reports)
          </li>)}</ul>}
        </div>)}
        </details>}
      </div>}
      <FieldFrame seasonYear={seasonYear} context={eventCode ? 'heat' : 'layout'}
        title={`${fieldName} field and scoring heat map`} payload={payload} />
    </View>
  </Card>;
}

const styles = StyleSheet.create({
  toolbar: { paddingHorizontal: 7, borderBottomWidth: 1, flexDirection:'row', alignItems:'center', gap:4, minHeight:45 },
  phaseRow: { flexDirection:'row', alignItems:'center', gap:4, flexShrink:0 },
  viewport: { position:'relative' },
  status: { flex:1, minWidth:0, textAlign:'right' },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  choice: { minHeight: 44, justifyContent: 'center' },
  choiceFace: { paddingHorizontal: 6, paddingVertical: 4, borderRadius: 5, borderWidth: 1, flexDirection: 'row', alignItems: 'center', gap: 4 },
  swatch: { width: 8, height: 8, borderRadius: 2 },
});
