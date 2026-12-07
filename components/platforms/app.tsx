import PlatformPage, { type PlatformItem, type PlatformStep } from '@/components/templates/PlatformPage';
import React from 'react';

const features: PlatformItem[] = [
  { title: 'Look up a team', description: 'Find FTC teams by name or number and check their season stats and event history.', icon: 'search' },
  { title: 'Keep teams handy', description: 'Favorite your own team or keep track of teams you’re scouting.', icon: 'heart' },
  { title: 'Scout an event', description: 'Use ScoutSheet to compare potential alliance partners as event scores are posted.', icon: 'clipboard' },
];

const steps: PlatformStep[] = [
  { title: 'Install Apple’s TestFlight app', description: 'You’ll need it to install a beta build.' },
  { title: 'Open the ARES invitation', description: 'Follow the invitation on your iPhone to install ARES if the beta is accepting testers.' },
];

export default function MobileAppPage() {
  return (
    <PlatformPage
      badgeIcon="smartphone"
      badgeLabel="iOS beta"
      title="ARES for iOS"
      description="Team profiles, event results, and scouting tools on your iPhone."
      ctaLabel="Open TestFlight"
      ctaHref="https://testflight.apple.com/join/FYFDhmcA"
      actionNote="iPhone · Apple TestFlight"
      itemsTitle="What you can do"
      items={features}
      steps={steps}
      setupNote="Beta access and build availability are shown in TestFlight."
    />
  );
}
