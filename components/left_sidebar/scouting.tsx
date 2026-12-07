import SidebarRow, { SidebarSection, type SidebarNavigate } from './SidebarRow';

export default function Scouting({ onNavigate }: { onNavigate?: SidebarNavigate }) {
  return <SidebarSection label="Scouting">
    <SidebarRow label="ScoutSheet" href="/scouting/ScoutSheet" icon="clipboard" onNavigate={onNavigate} />
    <SidebarRow label="Match Watch" href="/scouting/MatchWatch" icon="play-circle" onNavigate={onNavigate} />
  </SidebarSection>;
}
