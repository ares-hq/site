import { useTheme } from '@/components/shared/theme';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { officialPostLabel, type WatchResult } from './model';

type Props = {
  checkedAt: number | null;
  rows: WatchResult[];
  timezone: string | null;
  failures: number;
  online: boolean;
  visible: boolean;
  following: boolean;
  compact?: boolean;
};

export default function WatchFreshness({ checkedAt, rows, timezone, failures, online, visible, following, compact = false }: Props) {
  const t = useTheme();
  const [clock,setClock] = useState(Date.now);
  useEffect(() => {
    if (!following || !visible || !online) return;
    setClock(Date.now());
    const timer = setInterval(() => setClock(Date.now()),30_000);
    return () => clearInterval(timer);
  },[following,online,visible]);
  const checkStale = following && checkedAt !== null && clock-checkedAt > 180_000;
  const checked = checkedAt === null ? 'Not checked yet' : new Intl.DateTimeFormat(undefined, {
    ...(compact ? {} : { month:'short', day:'numeric', second:'2-digit' }),hour:'numeric',minute:'2-digit',
  }).format(new Date(checkedAt));
  const latest = rows[0] ? officialPostLabel(rows[0],timezone,true) : 'None in this response';
  const status = !online ? 'Device offline. Automatic checks are paused.'
    : following && !visible ? 'Automatic checks are paused while this tab is hidden.'
    : failures > 0 ? 'Couldn’t reach the scoring feed.'
    : checkStale ? 'Last successful check was more than three minutes ago.'
    : null;
  return (
    <View style={styles.wrap}>
      <View style={styles.times}>
        <Text style={[styles.detail,{color:t.c.textMuted}]}><Text style={styles.label}>{compact ? 'Checked:' : 'Last successful check:'}</Text> {checked}</Text>
        {!compact && <Text style={[styles.detail,{color:t.c.textMuted}]}><Text style={styles.label}>Latest FIRST post:</Text> {checkedAt === null ? 'Not checked' : latest}</Text>}
      </View>
      {status && <Text accessibilityLiveRegion="polite" style={[styles.status,{color:t.c.text,backgroundColor:t.c.bgSubtle}]}>
        {status}
        {rows.length > 0 ? ' Showing last-known scores.' : ''}
        {online && failures >= 3 ? ' Use Refresh scores to resume.' : ''}
      </Text>}
      {!compact && <Text style={[styles.detail,{color:t.c.textMuted}]}>FIRST posting time is separate from the ARES rankings database sync.</Text>}
    </View>
  );
}
const styles = StyleSheet.create({
  wrap:{gap:5},
  times:{flexDirection:'row',flexWrap:'wrap',columnGap:18,rowGap:3},
  detail:{fontSize:12,lineHeight:17},
  label:{fontWeight:'700'},
  status:{fontSize:12,lineHeight:17,borderRadius:7,paddingHorizontal:8,paddingVertical:5},
});
