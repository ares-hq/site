import SidebarRow, { type SidebarNavigate } from './SidebarRow';

export default function Home({ onNavigate }: { onNavigate?: SidebarNavigate }) {
  return <SidebarRow label="Home" href="/" icon="home" onNavigate={onNavigate} />;
}
