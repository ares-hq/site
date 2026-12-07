import SidebarRow, { SidebarSection, type SidebarNavigate } from './SidebarRow';

export default function Platforms({ onNavigate }: { onNavigate?: SidebarNavigate }) {
  return <SidebarSection label="Platforms">
    <SidebarRow label="Discord Bot" href="/platforms/discord" icon="message-circle" onNavigate={onNavigate} />
    <SidebarRow label="Mobile App" href="/platforms/app" icon="smartphone" onNavigate={onNavigate} />
  </SidebarSection>;
}
