import { useTheme } from '@/components/shared/theme';
import { StyleSheet, Text, View } from 'react-native';
import { fieldScoreLedger, type PostedFinal } from './fieldScoreLedger';

export function FieldScoreLedger({ rawScore, season, fallbackFinal }: {
  rawScore: unknown; season: number; fallbackFinal?: PostedFinal;
}) {
  const t = useTheme();
  const rows = fieldScoreLedger(rawScore,season,fallbackFinal);
  if (!rows.length) return null;
  const value = (n: number | null) => n === null ? '—' : n.toLocaleString();
  return <View style={styles.block}>
    <Text accessibilityRole="header" style={[t.font.body, { color:t.c.text, fontWeight:'600' }]}>Official scoring</Text>
    <table aria-label="Official match scoring" style={{ borderCollapse:'collapse', width:'100%', color:t.c.text, fontSize:13 }}>
      <thead><tr>
        <th scope="col" style={{ textAlign:'left', padding:'5px 6px' }}>Points</th>
        <th scope="col" style={{ textAlign:'right', padding:'5px 6px' }}>Red</th>
        <th scope="col" style={{ textAlign:'right', padding:'5px 6px' }}>Blue</th>
      </tr></thead>
      <tbody>{rows.map(({key,label,red,blue})=><tr key={key} style={{ borderTop:`1px solid ${t.c.border}` }}>
        <th scope="row" style={{ textAlign:'left', padding:'5px 6px', fontWeight:key === 'final' ? 700 : 400 }}>{label}</th>
        <td aria-label={red === null ? 'Not reported' : undefined} style={{ textAlign:'right', padding:'5px 6px', fontVariantNumeric:'tabular-nums' }}>{value(red)}</td>
        <td aria-label={blue === null ? 'Not reported' : undefined} style={{ textAlign:'right', padding:'5px 6px', fontVariantNumeric:'tabular-nums' }}>{value(blue)}</td>
      </tr>)}</tbody>
    </table>
    <Text style={[t.font.caption, { color:t.c.textMuted }]}>
      The field only shows scoring tied to a mapped area. TeleOp may include end-of-match points, so these rows are not additive. A dash means not reported.
    </Text>
  </View>;
}

export default FieldScoreLedger;

const styles = StyleSheet.create({ block:{ gap:5 } });
