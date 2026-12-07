import PlatformPage, { type PlatformItem, type PlatformStep } from '@/components/templates/PlatformPage';
import React from 'react';

const commands: PlatformItem[] = [
  { title: '/team', description: 'Find a team’s location, season stats, and event history by team number.', icon: 'users' },
  { title: '/match', description: 'Compare two hypothetical alliances with an OPR-based estimate, not an official result.', icon: 'activity' },
  { title: '/favorite', description: 'Save a team for quicker access in your server.', icon: 'heart' },
];

const steps: PlatformStep[] = [
  { title: 'Choose a server', description: 'Open Discord and select a server where you can add apps.' },
  { title: 'Try /team', description: 'In a channel, type /team and follow Discord’s prompt for a team number.' },
];

export default function DiscordBotPage() {
  return (
    <PlatformPage
      badgeIcon="message-circle"
      badgeLabel="Discord bot"
      title="ARES for Discord"
      description="Look up FTC teams or compare two alliances without leaving your scouting channel."
      ctaLabel="Add to Discord"
      ctaHref="https://discord.com/oauth2/authorize?client_id=1327489137238081566"
      actionNote="Opens Discord authorization."
      itemsTitle="Slash commands"
      items={commands}
      steps={steps}
      commandReference
    />
  );
}
