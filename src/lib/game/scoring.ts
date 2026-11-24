import { getEnds } from "./board";
import { isRoundOver } from "./round";
import { isDouble } from "./tiles";
import type {
  Board,
  DominoType,
  MatchScore,
  PlayMove,
  RoundEndReason,
  RoundScore,
  RoundState,
  Team,
} from "./types";

/** Placar padrão para vencer a partida. O valor de cada mesa vem de `rooms.target_score`. */
export const DEFAULT_TARGET_SCORE = 4;

export const DOMINO_POINTS: Readonly<Record<DominoType, number>> = {
  simple: 1,
  double: 2,
  both_ends: 2,
  double_both_ends: 4,
};

/**
 * Maior valor que uma rodada pode ter (10 trancados seguidos). Só evita estourar o placar
 * em uma sequência de trancados praticamente impossível; o banco usa o mesmo limite.
 */
export const MAX_ROUND_MULTIPLIER = 1024;

/**
 * Quanto vale a próxima rodada. O jogo trancado não dá ponto para ninguém e dobra o valor
 * da seguinte (2x, 4x, 8x...); a batida pontua com o valor acumulado e ele volta a 1x.
 */
export function nextRoundMultiplier(reason: RoundEndReason, multiplier: number): number {
  if (reason === "domino") return 1;
  return Math.min(multiplier * 2, MAX_ROUND_MULTIPLIER);
}

/** Pontos da rodada com o valor acumulado pelos trancados anteriores. */
export function multiplyPoints(points: number, multiplier: number): number {
  return points * multiplier;
}

/**
 * Tipo da batida. `board` é a mesa **antes** da última peça e `lastMove` é a jogada que bateu.
 * A peça "encaixa nas duas pontas" quando os seus dois números são exatamente as duas pontas.
 */
export function getDominoType(board: Board, lastMove: Pick<PlayMove, "tile">): DominoType {
  const tile = lastMove.tile;
  const ends = getEnds(board);
  const bothEnds =
    ends !== null &&
    ((tile[0] === ends[0] && tile[1] === ends[1]) || (tile[0] === ends[1] && tile[1] === ends[0]));
  const double = isDouble(tile);

  if (double && bothEnds) return "double_both_ends";
  if (double) return "double";
  if (bothEnds) return "both_ends";
  return "simple";
}

/** Mesa como estava antes da última peça jogada. */
function boardBeforeLastPlay(board: Board, lastPlay: PlayMove): Board {
  const tiles = lastPlay.side === "left" ? board.tiles.slice(1) : board.tiles.slice(0, -1);
  return { ...board, tiles };
}

/**
 * Pontua a rodada encerrada, ou devolve `null` se ela ainda não acabou. `multiplier` é o
 * valor da rodada (2x, 4x... depois de trancados seguidos); o trancado não pontua.
 */
export function scoreRound(state: RoundState, multiplier = 1): RoundScore | null {
  const outcome = isRoundOver(state);
  if (outcome === null) {
    return null;
  }

  if (outcome.reason === "blocked") {
    return { ...outcome, dominoType: null, points: 0, multiplier };
  }

  if (state.lastPlay === null) {
    throw new Error("Rodada batida sem a última jogada registrada.");
  }
  const dominoType = getDominoType(boardBeforeLastPlay(state.board, state.lastPlay), state.lastPlay);
  return {
    ...outcome,
    dominoType,
    points: multiplyPoints(DOMINO_POINTS[dominoType], multiplier),
    multiplier,
  };
}

/** Soma os pontos da rodada ao placar da partida. */
export function addRoundScore(score: MatchScore, round: RoundScore): MatchScore {
  if (round.winnerTeam === null) {
    return score;
  }
  return round.winnerTeam === 0
    ? [score[0] + round.points, score[1]]
    : [score[0], score[1] + round.points];
}

/** Dupla que chegou ao placar alvo, ou `null` se a partida continua. */
export function getMatchWinner(score: MatchScore, target: number): Team | null {
  if (score[0] >= target) return 0;
  if (score[1] >= target) return 1;
  return null;
}

export function isMatchOver(score: MatchScore, target: number): boolean {
  return getMatchWinner(score, target) !== null;
}
