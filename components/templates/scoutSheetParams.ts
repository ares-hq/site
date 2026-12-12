type Param = string | string[] | undefined;

export function normalizeScoutEventCode(value: string) {
  const code = value.trim();
  return /^[A-Za-z0-9][A-Za-z0-9_-]{0,39}$/.test(code) ? code.toUpperCase() : null;
}

export function parseScoutSheetParams<Year extends number>(
  eventCode: Param,
  season: Param,
  team: Param,
  seasons: readonly Year[],
  defaultSeason: Year,
) {
  if (eventCode == null && season == null && team == null) return { kind: 'none' } as const;
  // Repeated query parameters are ambiguous; do not start a request with them.
  if (Array.isArray(eventCode) || Array.isArray(season) || Array.isArray(team)) return { kind: 'invalid' } as const;
  const code = eventCode && normalizeScoutEventCode(eventCode);
  const year = season == null ? defaultSeason : seasons.find((value) => String(value) === season);
  if (!code || year == null) return { kind: 'invalid' } as const;
  const teamNumber = team && /^[1-9][0-9]{0,8}$/.test(team) ? team : '';
  return { kind: 'valid', code, year, teamNumber } as const;
}
