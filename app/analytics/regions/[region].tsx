import { areaFromRegionRoute, regionName } from '@/api/local-rankings';
import { useTheme } from '@/components/shared/theme';
import TeamAnalyticsTemplate from '@/components/templates/TeamAnalyticsTemplate';
import { Link, useLocalSearchParams } from 'expo-router';
import { Text, View } from 'react-native';

export default function RegionDashboard() {
  const { region, year } = useLocalSearchParams<{ region?: string; year?: string }>();
  const area = areaFromRegionRoute(region);
  const t = useTheme();
  if (!area) return (
    <View>
      <Text style={[t.font.body, { color: t.c.textMuted }]}>Region not found.</Text>
      <Link href={{ pathname: '/analytics/regions', params: { year } }}
        style={[t.font.small, { color: t.c.accentText, paddingVertical: 8 }]}>Browse regions</Link>
    </View>
  );
  return <TeamAnalyticsTemplate pageTitle={regionName(area)} regionDashboard={area} dataType="overall" />;
}
