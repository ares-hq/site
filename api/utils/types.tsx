import type { EventScoringData } from '../event-scoring-model';

export interface TeamInfo {
  teamName?: string;
  teamNumber?: number;
  location?: string;
  founded?: string;
  highestScore?: string;
  website?: string;
  eventsAttended?: number;
  averagePlace?: number;
  sponsors?: string;
  achievements?: string;
  overallRank?: number;
  teleRank?: number;
  autoRank?: number;
  endgameRank?: number;
  teleOPR?: number;
  autoOPR?: number;
  endgameOPR?: number;
  overallOPR?: number;
  penalties?: string;
  penaltyRank: number;
  events?: string[];
}

export type SupportedYear = 2019 | 2020 | 2021 | 2022 | 2023 | 2024 | 2025 | 2026;

export interface TeamInfoSimple {
  teamName: string;
  teamNumber: number;
}

export interface AllianceInfo {
  date: string;
  totalPoints: number;
  win: boolean;
  tele: number;
  penalty: number;
  alliance: 'red' | 'blue';
  matchType: 'QUALIFICATION' | 'PLAYOFF' | 'PRACTICE';
  team_1?: TeamInfoSimple;
  team_2?: TeamInfoSimple;
  matchNumber?: string;
  // Average comparison data
  averagePoints?: number;
  averageTele?: number;
  averageEndgame?: number;
  averagePenalty?: number;
  // Detailed score fields (year-specific)
  [key: string]: any; // Allow any additional fields for year-specific scoring
}

export interface MatchInfo {
  matchType: 'QUALIFICATION' | 'PLAYOFF' | 'PRACTICE';
  matchNumber: string;
  date: string;
  redAlliance: AllianceInfo;
  blueAlliance: AllianceInfo;
  series?: number; // For playoff matches
}

export interface EventInfo {
  date: string;
  location: string;
  name: string;
  eventCode: string;
  teamCount: number;
  winRate: number;
  OPR: number;
  averageScore: number;
  place: string;
  record: string;
  matches: MatchInfo[];
  achievements: string;
  type?: string; // Event type (Premier, Championship, etc.)
  schedule?: EventSchedule;
  scoringModel?: EventScoringData;
}

export interface MatchTypeAverages {
  qual: number;
  finals: number;
}

export interface OPRResult {
  team: string;
  totalOPR: number;
  teleOPR: number;
  autoOPR?: number;
  endgameOPR?: number;
  penaltyOPR?: number;
}

export interface MatchInfo {
  matchType: 'QUALIFICATION' | 'PLAYOFF' | 'PRACTICE';
  matchNumber: string;
  date: string;
  redAlliance: AllianceInfo;
  blueAlliance: AllianceInfo;
  series?: number; // For playoff matches
}

export interface EventInfo {
  date: string;
  location: string;
  name: string;
  eventCode: string;
  teamCount: number;
  winRate: number;
  achievements: string;
  OPR: number;
  averageScore: number;
  place: string;
  record: string;
  matches: MatchInfo[];
  type?: string;
}

export interface BasicEventInfo {
  name: string;
  eventCode: string;
  location: string;
  date: string;
  rawDate: string;
  type?: string;
}

export type EventSchedule = { dateStart: unknown; dateEnd: unknown; timezone: unknown };

export interface SeasonPerformanceSummary {
  season: SupportedYear;
  eventsAttended: number;
  totalMatches: number;
  averageWinRate: number;
  averageOPR: number;
  averageScore: number;
  totalAwards: number;
  bestRanking: number;
  events: EventInfo[];
}

export interface TeamProgression {
  seasons: SupportedYear[];
  winRateProgression: number[];
  oprProgression: number[];
  scoreProgression: number[];
  eventsProgression: number[];
  awardsProgression: number[];
}