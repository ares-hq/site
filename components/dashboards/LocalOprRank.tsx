import { areaFromLocation, areaKey, areaLabel } from '@/api/local-rankings';
import { getLocalRankings } from '@/api/local-rankings-service';
import type { SupportedYear, TeamInfo } from '@/api/utils/types';
import { useTheme } from '@/components/shared/theme';
import { Feather } from '@expo/vector-icons';
import { Link } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';

export default function LocalOprRank({ team, year }: { team: TeamInfo; year: SupportedYear }) {
  const t = useTheme();
  const area = useMemo(() => areaFromLocation(team.location), [team.location]);
  const id = team.teamNumber;
  const scope = area ? areaKey(area) : '';
  const key = id && scope && (team.overallRank ?? 0) > 0 ? `${year}:${id}:${scope}` : '';
  const [result, setResult] = useState<{ key: string; rank?: number; total: number }>();
  useEffect(() => {
    if (!key || !area) return;
    let active = true;
    void getLocalRankings(year, area).then(rows => {
      if (active) setResult({ key, rank: rows.find(row => row.teamNumber === id)?.overallRank, total: rows.length });
    }, () => {
      if (active) setResult({ key, total: 0 });
    });
    return () => { active = false; };
  }, [area, id, key, year]);
  if (!area || !key) return null;
  const current = result?.key === key ? result : null;
  const label = areaLabel(area);
  return (
    <View style={{ borderTopWidth: 1, borderColor: t.c.hairline, paddingTop: 8, minHeight: 34 }}>
      <Link
        href={{ pathname: '/analytics/teams/tranks', params: { ...area, year: String(year), focusTeam: String(id) } }}
        accessibilityLabel={current?.rank ? `OPR rank ${current.rank} of ${current.total} in ${label}. View local rankings` : `View OPR rankings for ${label}`}
        style={[t.font.small, { fontWeight: '600', color: t.c.accentText, alignSelf: 'flex-start', paddingVertical: 4 }]}
      >
        {current?.rank ? `#${current.rank} of ${current.total} in ${label}` : `${label} rankings`}{' '}
        <Feather name="chevron-right" size={12} color={t.c.accentText} />
      </Link>
    </View>
  );
}
