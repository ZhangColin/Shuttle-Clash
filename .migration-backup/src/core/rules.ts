export type Side = "home" | "away";
export type ServiceCourt = "right" | "left";

export interface RuleConfig {
  id: "official21" | "future15" | "short11";
  name: string;
  pointsToWin: number;
  winBy: number;
  cap: number;
  bestOf: number;
  breakPoint: number;
}

export interface GameScore {
  home: number;
  away: number;
  winner?: Side;
}

export interface MatchState {
  games: GameScore[];
  server: Side;
  matchWinner?: Side;
}

export interface PointResult {
  state: MatchState;
  gameWon: boolean;
  matchWon: boolean;
  winner: Side;
}

export const RULE_CONFIGS: RuleConfig[] = [
  { id: "official21", name: "21 分正式制", pointsToWin: 21, winBy: 2, cap: 30, bestOf: 3, breakPoint: 11 },
  { id: "future15", name: "15 分新制", pointsToWin: 15, winBy: 2, cap: 21, bestOf: 3, breakPoint: 8 },
  { id: "short11", name: "11 分短局", pointsToWin: 11, winBy: 2, cap: 15, bestOf: 1, breakPoint: 6 }
];

export function cloneState(state: MatchState): MatchState {
  return {
    server: state.server,
    matchWinner: state.matchWinner,
    games: state.games.map((game) => ({ ...game }))
  };
}

export class BadmintonRuleEngine {
  readonly config: RuleConfig;
  private state: MatchState;

  constructor(config: RuleConfig = RULE_CONFIGS[0], firstServer: Side = "home") {
    this.config = config;
    this.state = { server: firstServer, games: [{ home: 0, away: 0 }] };
  }

  get snapshot(): MatchState {
    return cloneState(this.state);
  }

  reset(firstServer: Side = "home"): MatchState {
    this.state = { server: firstServer, games: [{ home: 0, away: 0 }] };
    return this.snapshot;
  }

  currentGame(): GameScore {
    return this.state.games[this.state.games.length - 1];
  }

  currentServerCourt(): ServiceCourt {
    const score = this.currentGame()[this.state.server];
    return score % 2 === 0 ? "right" : "left";
  }

  isGamePoint(side: Side): boolean {
    const game = this.currentGame();
    const other = side === "home" ? "away" : "home";
    const next = { ...game, [side]: game[side] + 1 };
    return this.wouldWinGame(next[side], next[other]);
  }

  isMatchPoint(side: Side): boolean {
    if (!this.isGamePoint(side)) return false;
    const wonGames = this.countGames(side);
    return wonGames + 1 >= Math.ceil(this.config.bestOf / 2);
  }

  awardPoint(winner: Side): PointResult {
    if (this.state.matchWinner) {
      return { state: this.snapshot, gameWon: false, matchWon: true, winner: this.state.matchWinner };
    }

    const game = this.currentGame();
    game[winner] += 1;
    this.state.server = winner;

    const loser: Side = winner === "home" ? "away" : "home";
    const gameWon = this.wouldWinGame(game[winner], game[loser]);
    let matchWon = false;

    if (gameWon) {
      game.winner = winner;
      matchWon = this.countGames(winner) >= Math.ceil(this.config.bestOf / 2);
      if (matchWon) {
        this.state.matchWinner = winner;
      } else {
        this.state.games.push({ home: 0, away: 0 });
        this.state.server = winner;
      }
    }

    return { state: this.snapshot, gameWon, matchWon, winner };
  }

  private wouldWinGame(score: number, otherScore: number): boolean {
    if (score >= this.config.cap) return true;
    return score >= this.config.pointsToWin && score - otherScore >= this.config.winBy;
  }

  private countGames(side: Side): number {
    return this.state.games.filter((game) => game.winner === side).length;
  }
}
