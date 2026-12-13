import { useId, useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Defs, Line, LinearGradient, Polygon, Polyline, Stop, Text as SvgText } from 'react-native-svg';
import { useTheme } from '@/components/shared/theme';
import { Card } from '@/components/shared/ui';
import { Cell, HeadCell, TableHead, TableRow, TableShell } from '@/components/shared/Table';
import { TrendTabs } from '@/components/shared/TrendTabs';
import { Feather } from '@expo/vector-icons';
import { historyPlot, seasonHistory, type HistoryMetric, type HistoryRow, type TeamHistoryPhase,
  type TeamHistoryPlayed, type TeamHistorySeasons } from './teamHistoryData';

const PHASES: ReadonlyArray<{id:TeamHistoryPhase;label:string}> = [
  {id:'overall',label:'Overall'}, {id:'auto',label:'Auto'},
  {id:'teleop',label:'TeleOp'}, {id:'endgame',label:'Endgame'},
];
const format = (value:number, metric:HistoryMetric) => metric === 'rank' ? '#' + value.toLocaleString()
  : value.toLocaleString(undefined,{maximumFractionDigits:2});
const seasonLabel = (year:number) => `${year}–${String(year+1).slice(2)}`;
const HEIGHT = 84;
const CHART_FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';

function Sparkline({rows,metric,width,years,viewedSeason}:{rows:HistoryRow[];metric:HistoryMetric;width:number;years?:boolean;viewedSeason:number}) {
  const t=useTheme();
  const p=historyPlot(rows,metric,width,HEIGHT);
  const gradientId=`season-fill-${useId().replace(/[^a-z0-9_-]/gi,'')}`;
  const [activeYear,setActiveYear]=useState<number|null>(null);
  const active=p.observedPoints.find(point=>point.year===activeYear);
  const title=metric === 'opr' ? 'OPR' : 'Season rank';
  const gold=t.isDark?'#FBBF24':'#B87908';
  const tipWidth=Math.min(width,116);
  const tipLeft= active ? Math.max(0,Math.min(width-tipWidth,active.x+12<=width-tipWidth ? active.x+12 : active.x-tipWidth-12)) : 0;
  const step=Math.max(1,Math.ceil(rows.length/Math.max(2,Math.floor(width/41))));
  return <View>
    <View style={styles.metricHeader}>
      <Text style={[t.font.bodyStrong,{color:t.c.text}]}>{title}</Text>
      {metric === 'rank' && p.hasData && <Text style={[t.font.caption,{color:t.c.textMuted}]}>#1 is best</Text>}
      {!p.hasData && <Text style={[t.font.caption,{color:t.c.textMuted}]}>Not reported</Text>}
    </View>
    <View style={styles.plotSurface} testID={`season-history-${metric}`}>
    <Svg width="100%" height={HEIGHT+(years?15:0)} viewBox={`0 0 ${width} ${HEIGHT+(years?15:0)}`}
      accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden>
      <Defs>
        <LinearGradient id={gradientId} x1="0%" x2="0%" y1="0%" y2="100%">
          <Stop offset="0%" stopColor={t.c.accent} stopOpacity={0.22} />
          <Stop offset="100%" stopColor={t.c.accent} stopOpacity={0} />
        </LinearGradient>
      </Defs>
      {p.hasData && <>
        {p.fills.map((points,i)=><Polygon key={i} points={points} fill={`url(#${gradientId})`} />)}
        <Line x1={p.left} x2={width-p.right} y1={p.top} y2={p.top} stroke={t.c.border} />
        <Line x1={p.left} x2={width-p.right} y1={p.bottom} y2={p.bottom} stroke={t.c.border} />
        {p.zero !== null && <Line x1={p.left} x2={width-p.right} y1={p.zero} y2={p.zero} stroke={t.c.border} strokeDasharray="3 3" />}
        <SvgText x={p.left-5} y={p.top+3} textAnchor="end" fill={t.c.textMuted} fontSize={10} fontFamily={CHART_FONT}>{format(p.topValue,metric)}</SvgText>
        <SvgText x={p.left-5} y={p.bottom+3} textAnchor="end" fill={t.c.textMuted} fontSize={10} fontFamily={CHART_FONT}>{format(p.bottomValue,metric)}</SvgText>
        {active && <Line x1={active.x} x2={active.x} y1={p.top} y2={p.bottom} stroke={t.c.borderStrong} strokeDasharray="3 3" />}
        {p.lines.map((points,i)=><Polyline key={i} points={points} fill="none" stroke={t.c.accent} strokeWidth={1.75} />)}
        {p.bridges.map((points,i)=><Polyline key={i} points={points} fill="none" stroke={t.c.accent} strokeOpacity={0.72} strokeWidth={1.75} strokeDasharray="4 3" />)}
        {p.observedPoints.map(({year,x,y})=>{
          const viewed=year===viewedSeason;
          return <Circle key={year} cx={x} cy={y}
            r={active?.year===year?(viewed?5.5:4.5):viewed?4.4:3}
            fill={viewed?gold:t.c.accent} />;
        })}
      </>}
      {years && p.data.map(({year,x},i)=>(i%step === 0 || (i === rows.length-1 && i%step > step/2)) &&
        <SvgText key={year} x={x} y={HEIGHT+8} textAnchor="middle" fill={t.c.textMuted} fontSize={10} fontFamily={CHART_FONT}>{String(year)}</SvgText>)}
    </Svg>
    {p.observedPoints.map((point,index)=>{
      const prev=p.observedPoints[index-1], next=p.observedPoints[index+1];
      const left=prev ? (prev.x+point.x)/2 : Math.max(0,Math.min(p.left-9,point.x-18));
      const right=next ? (point.x+next.x)/2 : Math.min(width,Math.max(width-p.right+8,point.x+18));
      const value=`${title} ${format(point.value,metric)}`;
      const clear=()=>setActiveYear(current=>current===point.year?null:current);
      return <Pressable key={point.year} accessibilityRole="button" accessibilityLabel={`${seasonLabel(point.year)}, ${value}${point.year===viewedSeason?', viewed season':''}`}
        onHoverIn={()=>setActiveYear(point.year)} onHoverOut={clear} onFocus={()=>setActiveYear(point.year)} onBlur={clear}
        onPress={()=>setActiveYear(point.year)}
        style={[styles.pointHit,{left:`${left/width*100}%`,width:`${(right-left)/width*100}%`,top:p.top-4,height:p.bottom-p.top+8}]} />;
    })}
    {active && <View aria-hidden pointerEvents="none" testID="season-history-hover"
      style={[styles.hoverTip,{left:tipLeft,width:tipWidth,top:Math.max(0,Math.min(HEIGHT-40,active.y-15)),
        borderColor:t.c.border,backgroundColor:t.c.raised}]}>
      <Text style={[t.font.caption,{color:t.c.text,fontWeight:'600'}]}>{seasonLabel(active.year)}{active.year===viewedSeason?' · Viewed':''}</Text>
      <Text style={[t.font.micro,{color:t.c.textMuted}]}>{title} {format(active.value,metric)}</Text>
    </View>}
    </View>
  </View>;
}

export function TeamHistoryChart({seasons,played,loading=false,incomplete=false,viewedSeason}:{
  seasons?:TeamHistorySeasons; played?:TeamHistoryPlayed; loading?:boolean; incomplete?:boolean; viewedSeason:number;
}) {
  const t=useTheme();
  const [phase,setPhase]=useState<TeamHistoryPhase>('overall');
  const [detailsOpen,setDetailsOpen]=useState(false);
  const [width,setWidth]=useState(320);
  const rows=useMemo(()=>seasons ? seasonHistory(seasons,phase,played) : [],[seasons,phase,played]);
  const activeLabel=PHASES.find(({id})=>id===phase)?.label ?? 'Overall';
  const wide = width >= 540;
  const plotWidth = wide ? Math.floor((width - 24) / 2) : width;
  return <>
    <Card style={styles.historyCard}>
      <View style={styles.historyHeader} testID="history-card-header">
        <Text accessibilityRole="header" aria-level={2} style={[t.font.h3,{color:t.c.text}]}>Season history</Text>
        {rows.length > 0 && <Pressable accessibilityRole="button" accessibilityLabel={`Show ${activeLabel} season values`}
          aria-haspopup="dialog" onPress={()=>setDetailsOpen(true)} style={styles.valuesToggle}>
          <Text style={[t.font.caption,{color:t.c.textMuted}]}>Values</Text>
          <Feather name="chevron-right" size={13} color={t.c.textMuted} />
        </Pressable>}
      </View>
      {rows.length === 0 ? (
        <Text accessibilityLiveRegion="polite" style={[t.font.small,{color:t.c.textMuted}]}>
          {loading ? 'Loading season history…' : incomplete ? 'Some season stats couldn’t be checked.' : 'No season stats available for this team.'}
        </Text>
      ) : <>
        <TrendTabs options={PHASES} active={phase} onChange={setPhase} label="History scoring phase" />
        <View style={[styles.plots, wide && styles.plotsWide]} onLayout={({nativeEvent})=>{
          const current=Math.floor(nativeEvent.layout.width);
          if(current>80) setWidth(current);
        }}>
          <View style={wide && styles.metric}><Sparkline key={phase} rows={rows} metric="opr" viewedSeason={viewedSeason} width={plotWidth} years={wide} /></View>
          <View style={wide && styles.metric}><Sparkline key={phase} rows={rows} metric="rank" viewedSeason={viewedSeason} width={plotWidth} years /></View>
        </View>
      </>}
    </Card>
    {detailsOpen && rows.length > 0 && <Modal transparent visible onRequestClose={()=>setDetailsOpen(false)} accessibilityLabel={`${activeLabel} season values`}>
      <View style={styles.modalOverlay}>
        <Pressable accessible={false} focusable={false} onPress={()=>setDetailsOpen(false)}
          style={[StyleSheet.absoluteFill,{backgroundColor:t.c.overlay}]} />
        <View style={[styles.modal,{backgroundColor:t.c.raised,borderColor:t.c.border}]}>
          <View style={styles.modalHeader}>
            <Text accessibilityRole="header" style={[t.font.bodyStrong,{color:t.c.text}]}>{activeLabel} season values</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Close season values" onPress={()=>setDetailsOpen(false)} style={styles.close}>
              <Feather name="x" size={17} color={t.c.text} />
            </Pressable>
          </View>
          <ScrollView style={styles.modalScroll}>
            <TableShell style={{padding:8}}>
              <TableHead>
                <HeadCell label="Season" />
                <HeadCell label="OPR" align="right" />
                <HeadCell label="Rank" align="right" />
              </TableHead>
              {rows.map(({year,opr,rank}, index)=><TableRow key={year} last={index === rows.length-1}>
                <Cell>{seasonLabel(year)}</Cell>
                <Cell numeric align="right" tone={opr===null?'muted':'default'}>{opr===null?'—':format(opr,'opr')}</Cell>
                <Cell numeric align="right" tone={rank===null?'muted':'default'}>{rank===null?'—':format(rank,'rank')}</Cell>
              </TableRow>)}
            </TableShell>
          </ScrollView>
        </View>
      </View>
    </Modal>}

  </>;
}

export default TeamHistoryChart;

const styles=StyleSheet.create({
  historyCard:{padding:17,marginTop:12},
  historyHeader:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:12,marginBottom:4},
  plots:{gap:12,marginTop:12},
  plotsWide:{flexDirection:'row',gap:24},
  metric:{flexGrow:1,flexBasis:0,minWidth:0},
  plotSurface:{position:'relative'},
  pointHit:{position:'absolute'},
  hoverTip:{position:'absolute',zIndex:1,borderWidth:1,borderRadius:6,paddingHorizontal:7,paddingVertical:4},
  metricHeader:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8},
  valuesToggle:{flexDirection:'row',alignItems:'center',gap:3,minHeight:30,paddingHorizontal:4},
  close:{minHeight:34,minWidth:34,alignItems:'center',justifyContent:'center'},
  modalOverlay:{flex:1,justifyContent:'center',alignItems:'center',padding:12},
  modal:{width:'100%',maxWidth:380,maxHeight:'80%',borderWidth:1,borderRadius:16,paddingHorizontal:12,paddingBottom:8},
  modalHeader:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8,minHeight:44},
  modalScroll:{flexGrow:0,flexShrink:1},
});
