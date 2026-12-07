import { useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Line, Polyline, Text as SvgText } from 'react-native-svg';
import { useTheme } from '@/components/shared/theme';
import { historyPlot, seasonHistory, type HistoryMetric, type HistoryRow, type TeamHistoryPhase,
  type TeamHistoryPlayed, type TeamHistorySeasons } from './teamHistoryData';

const PHASES: ReadonlyArray<{id:TeamHistoryPhase;label:string}> = [
  {id:'overall',label:'Overall'}, {id:'auto',label:'Auto'},
  {id:'teleop',label:'TeleOp'}, {id:'endgame',label:'Endgame'},
];
const format = (value:number, metric:HistoryMetric) => metric === 'rank' ? '#' + value.toLocaleString()
  : value.toLocaleString(undefined,{maximumFractionDigits:2});
const seasonLabel = (year:number) => `${year}–${String(year+1).slice(2)}`;
const HEIGHT = 64;

function Sparkline({rows,metric,width,years}:{rows:HistoryRow[];metric:HistoryMetric;width:number;years?:boolean}) {
  const t=useTheme();
  const p=historyPlot(rows,metric,width,HEIGHT);
  const step=Math.max(1,Math.ceil(rows.length/Math.max(2,Math.floor(width/41))));
  return <View>
    <View style={styles.metricHeader}>
      <Text style={[t.font.caption,{color:t.c.text,fontWeight:'600'}]}>{metric === 'opr' ? 'OPR' : 'Season rank'}</Text>
      {metric === 'rank' && <Text style={[t.font.caption,{color:t.c.textMuted}]}>#1 is best</Text>}
      {!p.hasData && <Text style={[t.font.caption,{color:t.c.textMuted}]}>Not reported</Text>}
    </View>
    <Svg width="100%" height={HEIGHT+(years?15:0)} viewBox={`0 0 ${width} ${HEIGHT+(years?15:0)}`}
      accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden>
      {p.hasData && <>
        <Line x1={p.left} x2={width-p.right} y1={p.top} y2={p.top} stroke={t.c.border} />
        <Line x1={p.left} x2={width-p.right} y1={p.bottom} y2={p.bottom} stroke={t.c.border} />
        {p.zero !== null && <Line x1={p.left} x2={width-p.right} y1={p.zero} y2={p.zero} stroke={t.c.border} strokeDasharray="3 3" />}
        <SvgText x={p.left-5} y={p.top+3} textAnchor="end" fill={t.c.textMuted} fontSize={9}>{format(p.topValue,metric)}</SvgText>
        <SvgText x={p.left-5} y={p.bottom+3} textAnchor="end" fill={t.c.textMuted} fontSize={9}>{format(p.bottomValue,metric)}</SvgText>
        {p.lines.map((points,i)=><Polyline key={i} points={points} fill="none" stroke={t.c.accentText} strokeWidth={1.75} />)}
        {p.data.map(({year,x,y})=>y === null ? null : <Circle key={year} cx={x} cy={y} r={3} fill={t.c.accentText} />)}
      </>}
      {years && p.data.map(({year,x},i)=>(i%step === 0 || (i === rows.length-1 && i%step > step/2)) &&
        <SvgText key={year} x={x} y={HEIGHT+8} textAnchor="middle" fill={t.c.textMuted} fontSize={9}>{String(year)}</SvgText>)}
    </Svg>
  </View>;
}

export function TeamHistoryChart({seasons,played}:{seasons:TeamHistorySeasons;played?:TeamHistoryPlayed}) {
  const t=useTheme();
  const [phase,setPhase]=useState<TeamHistoryPhase>('overall');
  const [detailsOpen,setDetailsOpen]=useState(false);
  const [width,setWidth]=useState(320);
  const rows=useMemo(()=>seasonHistory(seasons,phase,played),[seasons,phase,played]);
  if (!rows.length) return null;
  const activeLabel=PHASES.find(({id})=>id===phase)?.label ?? 'Overall';
  return <View style={[styles.panel,{borderColor:t.c.border,backgroundColor:t.c.surface}]}>
    <Text accessibilityRole="header" style={[t.font.bodyStrong,{color:t.c.text}]}>Season history</Text>
    <View style={styles.controls} accessibilityLabel="History scoring phase">
      {PHASES.map(({id,label})=><Pressable key={id} accessibilityRole="button" aria-pressed={phase===id}
        onPress={()=>setPhase(id)} style={[styles.chip,{
          backgroundColor:phase===id?t.c.accentSoft:t.c.surface,
          borderColor:phase===id?t.c.borderStrong:t.c.border,
        }]}>
        <Text style={[t.font.caption,{color:t.c.text,fontWeight:phase===id?'700':'600',textDecorationLine:phase===id?'underline':'none'}]}>{label}</Text>
      </Pressable>)}
    </View>
    <View onLayout={({nativeEvent})=>{
      const current=Math.floor(nativeEvent.layout.width);
      if(current>80) setWidth(current);
    }}>
      <Sparkline rows={rows} metric="opr" width={width} />
      <Sparkline rows={rows} metric="rank" width={width} years />
    </View>
    <Pressable accessibilityRole="button" accessibilityLabel={`Show ${activeLabel} season values`}
      aria-haspopup="dialog" onPress={()=>setDetailsOpen(true)} style={styles.valuesToggle}>
      <Text style={[t.font.caption,{color:t.c.accentText}]}>Season values</Text>
    </Pressable>
    {detailsOpen && <Modal transparent visible onRequestClose={()=>setDetailsOpen(false)} accessibilityLabel={`${activeLabel} season values`}>
      <View style={styles.modalOverlay}>
        <Pressable accessible={false} focusable={false} onPress={()=>setDetailsOpen(false)}
          style={[StyleSheet.absoluteFill,{backgroundColor:t.c.overlay}]} />
        <View style={[styles.modal,{backgroundColor:t.c.raised,borderColor:t.c.border}]}>
          <View style={styles.modalHeader}>
            <Text accessibilityRole="header" style={[t.font.bodyStrong,{color:t.c.text}]}>{activeLabel} season values</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Close season values" onPress={()=>setDetailsOpen(false)} style={styles.valuesToggle}>
              <Text style={[t.font.caption,{color:t.c.accentText}]}>Close</Text>
            </Pressable>
          </View>
          <ScrollView style={styles.modalScroll}>
            {rows.map(({year,opr,rank})=><View key={year} style={[styles.valueRow,{borderTopColor:t.c.border}]}>
              <Text style={[t.font.caption,{color:t.c.text}]}>{seasonLabel(year)}</Text>
              <Text style={[t.font.caption,{color:t.c.textMuted}]}>OPR {opr===null?'not reported':format(opr,'opr')}</Text>
              <Text style={[t.font.caption,{color:t.c.textMuted}]}>Rank {rank===null?'not reported':format(rank,'rank')}</Text>
            </View>)}
          </ScrollView>
        </View>
      </View>
    </Modal>}

  </View>;
}

export default TeamHistoryChart;

const styles=StyleSheet.create({
  panel:{borderWidth:1,borderRadius:8,padding:9,gap:5,marginTop:12},
  controls:{flexDirection:'row',alignItems:'center',flexWrap:'wrap',gap:4},
  chip:{minHeight:32,borderWidth:1,borderRadius:6,paddingHorizontal:8,alignItems:'center',justifyContent:'center'},
  metricHeader:{flexDirection:'row',alignItems:'center',gap:8},
  valuesToggle:{alignSelf:'flex-start',minHeight:29,justifyContent:'center'},
  modalOverlay:{flex:1,justifyContent:'center',alignItems:'center',padding:12},
  modal:{width:'100%',maxWidth:380,maxHeight:'80%',borderWidth:1,borderRadius:8,paddingHorizontal:12,paddingBottom:8},
  modalHeader:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8,minHeight:44},
  modalScroll:{flexGrow:0,flexShrink:1},
  valueRow:{borderTopWidth:1,flexDirection:'row',flexWrap:'wrap',gap:10,paddingVertical:5,paddingHorizontal:2},
});
