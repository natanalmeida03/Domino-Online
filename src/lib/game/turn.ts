import { canPlay, getValidMoves } from "./board";
import { applyMove, isRoundOver } from "./round";
import { addRoundScore, getMatchWinner, scoreRound } from "./scoring";
import type {
  MatchScore,
  Move,
  MoveError,
  RoundScore,
  RoundState,
  Seat,
  Team,
} from "./types";

/** Resultado de uma vez completa: a jogada, os passes automáticos e o fim da rodada, se houver. */
export interface TurnResolution {
  /** Jogada pedida seguida dos passes automáticos de quem não tem o que jogar. */
  readonly moves: readonly Move[];
  readonly state: RoundState;
  /** Pontuação da rodada, ou `null` se ela continua. */
  readonly score: RoundScore | null;
}

export type TurnResult =
  | ({ readonly ok: true } & TurnResolution)
  | { readonly ok: false; readonly error: MoveError };

/**
 * Aplica a jogada e, em seguida, passa automaticamente a vez de quem não tem jogada
 * possível. Para quando alguém pode jogar ou quando a rodada acaba (batida ou trancado).
 * `multiplier` é o valor da rodada, usado para pontuar a batida.
 */
export function resolveTurn(state: RoundState, move: Move, multiplier = 1): TurnResult {
  const first = applyMove(state, move);
  if (!first.ok) return first;

  // A jogada fica registrada com a peça como estava na mão (3|5, mesmo que pedida como 5|3).
  const moves: Move[] = [move.type === "play" && first.state.lastPlay ? first.state.lastPlay : move];
  let current = first.state;
  // No máximo três passes seguidos: se ninguém pode jogar, a rodada está trancada.
  while (isRoundOver(current) === null && !canPlay(current.hands[current.currentSeat], current.board)) {
    const pass: Move = { type: "pass", seat: current.currentSeat };
    const next = applyMove(current, pass);
    if (!next.ok) throw new Error(`Passe automático recusado: ${next.error}`);
    moves.push(pass);
    current = next.state;
  }

  return { ok: true, moves, state: current, score: scoreRound(current, multiplier) };
}

/** Jogada feita pelo servidor quando o tempo da vez acaba: a primeira peça válida, ou passa. */
export function timeoutMove(state: RoundState): Move {
  const seat = state.currentSeat;
  const [first] = getValidMoves(state.hands[seat], state.board);
  return first ? { type: "play", seat, tile: first.tile, side: first.side } : { type: "pass", seat };
}

/** Diz se o tempo da vez acabou. `turnTime` em segundos; `null` é tempo livre. */
export function isTurnExpired(turnStartedAt: Date, turnTime: number | null, now: Date): boolean {
  if (turnTime === null) return false;
  return now.getTime() >= turnStartedAt.getTime() + turnTime * 1000;
}

/** Segundos que faltam na vez (nunca negativo), ou `null` no tempo livre. */
export function turnSecondsLeft(turnStartedAt: Date, turnTime: number | null, now: Date): number | null {
  if (turnTime === null) return null;
  const left = turnStartedAt.getTime() + turnTime * 1000 - now.getTime();
  return Math.max(0, Math.ceil(left / 1000));
}

export interface MatchProgress {
  readonly matchScore: MatchScore;
  /** Dupla que venceu a partida, ou `null` se a partida continua. */
  readonly matchWinner: Team | null;
  /** Quem começa a próxima rodada (`null` depois de um trancado: sai quem tem o 6|6). */
  readonly nextStartingSeat: Seat | null;
}

/** Soma a rodada encerrada ao placar e diz se a partida acabou. */
export function finishRound(score: RoundScore, matchScore: MatchScore, target: number): MatchProgress {
  const next = addRoundScore(matchScore, score);
  return {
    matchScore: next,
    matchWinner: getMatchWinner(next, target),
    nextStartingSeat: score.winnerSeat,
  };
}
