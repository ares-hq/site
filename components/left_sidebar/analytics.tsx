import { usePathname } from 'expo-router';
import { View } from 'react-native';
import { useSidebarPreference } from './preferences';
import SidebarRow, { SidebarSection, type SidebarNavigate } from './SidebarRow';

const routes = {
  teams: [
    ['Ranks', '/analytics/teams/tranks'], ['Auto', '/analytics/teams/tauto'],
    ['TeleOp', '/analytics/teams/ttele'], ['Endgame', '/analytics/teams/tendgame'],
  ],
  matches: [
    ['Ranks', '/analytics/matches/mranks'], ['Qualifiers', '/analytics/matches/qual'],
    ['Finals', '/analytics/matches/finals'], ['Premier', '/analytics/matches/premier'],
  ],
  events: [
    ['All Events', '/analytics/events/allevents'], ['Premier', '/analytics/events/premier'],
    ['Championship', '/analytics/events/championships'],
  ],
} as const;

export default function Analytics({ onNavigate }: { onNavigate?: SidebarNavigate }) {
  return <SidebarSection label="Analytics">
    <AnalyticsGroup segment="teams" label="Teams" icon="users" onNavigate={onNavigate} />
    <AnalyticsGroup segment="matches" label="Matches" icon="game-controller" onNavigate={onNavigate} />
    <AnalyticsGroup segment="events" label="Events" icon="calendar" onNavigate={onNavigate} />
    <RegionNavigation onNavigate={onNavigate} />
  </SidebarSection>;
}

function AnalyticsGroup({ segment, label, icon, onNavigate }: {
  segment: keyof typeof routes;
  label: string;
  icon: 'users' | 'game-controller' | 'calendar';
  onNavigate?: SidebarNavigate;
}) {
  const path = usePathname();
  const active = path.startsWith(`/analytics/${segment}/`);
  const [expanded, setExpanded] = useSidebarPreference(`${segment}-expanded`, active);
  const controls = `sidebar-${segment}`;
  return (
    <>
      <SidebarRow label={label} icon={icon} active={active} expanded={expanded}
        controls={controls} onToggle={() => setExpanded(!expanded)} />
      {expanded && (
        <View nativeID={controls}>
          {routes[segment].map(([label, href]) => (
            <SidebarRow key={href} label={label} href={href} child onNavigate={onNavigate} />
          ))}
        </View>
      )}
    </>
  );
}

function RegionNavigation({ onNavigate }: { onNavigate?: SidebarNavigate }) {
  const path = usePathname();
  return <SidebarRow label="Regions" icon="map-pin" href="/analytics/regions"
    active={path.startsWith('/analytics/regions/')} onNavigate={onNavigate} />;
}
