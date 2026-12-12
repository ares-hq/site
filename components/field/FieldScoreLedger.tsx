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
  const final = rows.find((row) => row.key === 'final');
  const details = rows.filter((row) => row.key !== 'final');
  return <View style={styles.block}>
    {final && <Text accessibilityRole="header" style={[t.font.bodyStrong, { color:t.c.text }]}>
      Official final · Red {value(final.red)} · Blue {value(final.blue)}
    </Text>}
    {!!details.length && <details style={{ color:t.c.textMuted, fontSize:12 }}>
      <summary style={{ cursor:'pointer', paddingBlock:4 }}>Official score breakdown</summary>
    <table aria-label="Official match scoring" style={{ borderCollapse:'collapse', width:'100%', color:t.c.text, fontSize:13 }}>
      <thead><tr>
        <th scope="col" style={{ textAlign:'left', padding:'5px 6px' }}>Points</th>
        <th scope="col" style={{ textAlign:'right', padding:'5px 6px' }}>Red</th>
        <th scope="col" style={{ textAlign:'right', padding:'5px 6px' }}>Blue</th>
      </tr></thead>
      <tbody>{details.map(({key,label,red,blue})=><tr key={key} style={{ borderTop:`1px solid ${t.c.border}` }}>
        <th scope="row" style={{ textAlign:'left', padding:'5px 6px', fontWeight:key === 'final' ? 700 : 400 }}>{label}</th>
        <td aria-label={red === null ? 'Not reported' : undefined} style={{ textAlign:'right', padding:'5px 6px', fontVariantNumeric:'tabular-nums' }}>{value(red)}</td>
        <td aria-label={blue === null ? 'Not reported' : undefined} style={{ textAlign:'right', padding:'5px 6px', fontVariantNumeric:'tabular-nums' }}>{value(blue)}</td>
      </tr>)}</tbody>
    </table>
      <p style={{ marginBlock:'5px 0' }}>The field only shows mapped scoring. Phase totals may overlap. A dash means not reported.</p>
    </details>}
  </View>;
}

export default FieldScoreLedger;

const styles = StyleSheet.create({ block:{ paddingHorizontal:10, paddingVertical:7, gap:2 } });
