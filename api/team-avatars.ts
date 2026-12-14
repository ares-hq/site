export const TEAM_AVATAR_CATALOG_PATH = '/data/team-avatars.json';
const FIRST_PORTAL = 'https://event-portal.firstinspires.org';
const UUID = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;

export function officialTeamAvatar(catalog: unknown, teamNumber: number | null | undefined): string | null {
  if (typeof teamNumber !== 'number' || !Number.isSafeInteger(teamNumber) || teamNumber < 1 || !catalog || typeof catalog !== 'object') return null;
  const { portalYear, teams } = catalog as { portalYear?: number; teams?: Record<string, unknown> };
  if (typeof portalYear !== 'number' || !Number.isInteger(portalYear) || portalYear < 2025 ||
      portalYear > 2100 || !teams || !Object.prototype.hasOwnProperty.call(teams, teamNumber)) return null;
  const uuid = teams[teamNumber];
  if (typeof uuid !== 'string' || !UUID.test(uuid)) return null;
  return FIRST_PORTAL + '/ftc/' + portalYear + '/avatars/composed/' + teamNumber + '_' + uuid;
}
