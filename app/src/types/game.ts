export interface PlayerRatings {
  off: number;
  def: number;
  sht: number;
  ply: number;
  ath: number;
  iq: number;
}

export interface PlayerInjury {
  team: string;
  injury: string;
  status: string;
  severity: 'season' | 'long' | 'managed';
  gamesOut: number;
}

export interface Player {
  id: string;
  name: string;
  pos: string;
  age: number;
  salary: number;
  contract: string;
  draft: string;
  isTwoWay: boolean;
  isExpiring: boolean;
  ovr: number;
  ratings: PlayerRatings;
  injury: PlayerInjury | null;
}

export interface FreeAgent {
  id: string;
  name: string;
  pos: string;
  age: number;
  expectedDeal: string;
  askingSalary: number;
  draft: string;
  note: string;
  ovr: number;
  ratings: PlayerRatings;
}

export interface TeamGM {
  name: string;
  direction: string;
  financeStyle: string;
  tradeStance: string;
}

export interface TeamCoach {
  name: string;
  archetype: string;
  note: string;
  hotSeat: number;
}

export interface TeamPicks {
  firstRound: Record<string, string>;
  secondRound: Record<string, string>;
}

export interface Team {
  id: string;
  name: string;
  abbr: string;
  conference: 'East' | 'West';
  division: string;
  colors: {
    primary: string;
    secondary: string;
  };
  payroll: number;
  deadCap: number;
  deadCapNote: string;
  statusNote: string;
  hardCap: '1st' | '2nd' | null;
  note: string;
  teamOvr: number;
  gm: TeamGM;
  coach: TeamCoach;
  players: Player[];
  picks: TeamPicks;
  wins?: number;
  losses?: number;
}

export interface CBAConfig {
  salaryFloor: number;
  salaryCap: number;
  luxuryTax: number;
  firstApron: number;
  secondApron: number;
  nonTaxMle: number;
  taxMle: number;
  roomMle: number;
  bae: number;
  twoWaySalary: number;
  vetMinCapHit: number;
  tradeCashLimit: number;
}

export interface LeagueDataFile {
  meta: {
    season: string;
    startDate: string;
    startPhase: string;
    generatedFrom: string;
  };
  cba: CBAConfig;
  teams: Team[];
  freeAgents: FreeAgent[];
}

export interface ActivityLog {
  id: string;
  date: string;
  type: 'signing' | 'waive' | 'system' | 'injury';
  message: string;
}

export interface SaveSlotMeta {
  slotId: number;
  saveName: string;
  timestamp: string;
  season: string;
  currentDate: string;
  gamePhase: string;
  userTeamId: string;
  userTeamName: string;
  teamRecord: string;
  payroll: number;
  version: string;
}

export interface PersistedGameSnapshot {
  meta: SaveSlotMeta;
  state: {
    season: string;
    currentDate: string;
    gamePhase: string;
    userTeamId: string;
    teams: Team[];
    freeAgents: FreeAgent[];
    logs: ActivityLog[];
  };
}
