import { useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Svg, { Circle, Line, Polyline, Text as SvgText } from 'react-native-svg';
import { useTheme } from '@/components/shared/theme';
import { Card, SectionHeader } from '@/components/shared/ui';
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

function Sparkline({rows,metric,width,years}:{rows:HistoryRow[];metric:HistoryMetric;width:number;years?:boolean}) {
  const t=useTheme();
  const p=historyPlot(rows,metric,width,HEIGHT);
  const step=Math.max(1,Math.ceil(rows.length/Math.max(2,Math.floor(width/41))));
  return <View>
    <View style={styles.metricHeader}>
      <Text style={[t.font.bodyStrong,{color:t.c.text}]}>{metric === 'opr' ? 'OPR' : 'Season rank'}</Text>
      {metric === 'rank' && p.hasData && <Text style={[t.font.caption,{color:t.c.textMuted}]}>#1 is best</Text>}
      {!p.hasData && <Text style={[t.font.caption,{color:t.c.textMuted}]}>Not reported</Text>}
    </View>
    <Svg width="100%" height={HEIGHT+(years?15:0)} viewBox={`0 0 ${width} ${HEIGHT+(years?15:0)}`}
      accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden>
      {p.hasData && <>
        <Line x1={p.left} x2={width-p.right} y1={p.top} y2={p.top} stroke={t.c.border} />
        <Line x1={p.left} x2={width-p.right} y1={p.bottom} y2={p.bottom} stroke={t.c.border} />
        {p.zero !== null && <Line x1={p.left} x2={width-p.right} y1={p.zero} y2={p.zero} stroke={t.c.border} strokeDasharray="3 3" />}
        <SvgText x={p.left-5} y={p.top+3} textAnchor="end" fill={t.c.textMuted} fontSize={10} fontFamily={CHART_FONT}>{format(p.topValue,metric)}</SvgText>
        <SvgText x={p.left-5} y={p.bottom+3} textAnchor="end" fill={t.c.textMuted} fontSize={10} fontFamily={CHART_FONT}>{format(p.bottomValue,metric)}</SvgText>
        {p.lines.map((points,i)=><Polyline key={i} points={points} fill="none" stroke={t.c.accent} strokeWidth={1.75} />)}
        {p.data.map(({year,x,y})=>y === null ? null : <Circle key={year} cx={x} cy={y} r={3} fill={t.c.accent} />)}
      </>}
      {years && p.data.map(({year,x},i)=>(i%step === 0 || (i === rows.length-1 && i%step > step/2)) &&
        <SvgText key={year} x={x} y={HEIGHT+8} textAnchor="middle" fill={t.c.textMuted} fontSize={10} fontFamily={CHART_FONT}>{String(year)}</SvgText>)}
    </Svg>
  </View>;
}

export function TeamHistoryChart({seasons,played,loading=false}:{
  seasons?:TeamHistorySeasons; played?:TeamHistoryPlayed; loading?:boolean;
}) {
  const t=useTheme();
  const compact = useWindowDimensions().width < 480;
  const [phase,setPhase]=useState<TeamHistoryPhase>('overall');
  const [detailsOpen,setDetailsOpen]=useState(false);
  const [width,setWidth]=useState(320);
  const rows=useMemo(()=>seasons ? seasonHistory(seasons,phase,played) : [],[seasons,phase,played]);
  const activeLabel=PHASES.find(({id})=>id===phase)?.label ?? 'Overall';
  const wide = width >= 540;
  const plotWidth = wide ? Math.floor((width - 24) / 2) : width;
  return <View style={[styles.inset, compact && styles.insetCompact]}>
    <SectionHeader title="Season history" action={rows.length > 0 ? (
      <Pressable accessibilityRole="button" accessibilityLabel={`Show ${activeLabel} season values`}
        aria-haspopup="dialog" onPress={()=>setDetailsOpen(true)} style={styles.valuesToggle}>
        <Text style={[t.font.caption,{color:t.c.textMuted}]}>Values</Text>
        <Feather name="chevron-right" size={13} color={t.c.textMuted} />
      </Pressable>
    ) : undefined} />
    {rows.length === 0 ? <Card>
      <Text accessibilityLiveRegion="polite" style={[t.font.small,{color:t.c.textMuted}]}>
        {loading ? 'Loading season history…' : 'No season stats available for this team.'}
      </Text>
    </Card> : <Card style={compact && styles.cardCompact}>
      <TrendTabs options={PHASES} active={phase} onChange={setPhase} label="History scoring phase" />
      <View style={[styles.plots, wide && styles.plotsWide]} onLayout={({nativeEvent})=>{
        const current=Math.floor(nativeEvent.layout.width);
        if(current>80) setWidth(current);
      }}>
        <View style={wide && styles.metric}><Sparkline rows={rows} metric="opr" width={plotWidth} years={wide} /></View>
        <View style={wide && styles.metric}><Sparkline rows={rows} metric="rank" width={plotWidth} years /></View>
      </View>
    </Card>}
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

  </View>;
}

export default TeamHistoryChart;

const styles=StyleSheet.create({
  inset:{paddingHorizontal:16},
  insetCompact:{paddingHorizontal:8},
  cardCompact:{paddingHorizontal:16},
  plots:{gap:12,marginTop:12},
  plotsWide:{flexDirection:'row',gap:24},
  metric:{flexGrow:1,flexBasis:0,minWidth:0},
  metricHeader:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8},
  valuesToggle:{flexDirection:'row',alignItems:'center',gap:3,minHeight:30,paddingHorizontal:4},
  close:{minHeight:34,minWidth:34,alignItems:'center',justifyContent:'center'},
  modalOverlay:{flex:1,justifyContent:'center',alignItems:'center',padding:12},
  modal:{width:'100%',maxWidth:380,maxHeight:'80%',borderWidth:1,borderRadius:16,paddingHorizontal:12,paddingBottom:8},
  modalHeader:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8,minHeight:44},
  modalScroll:{flexGrow:0,flexShrink:1},
});
