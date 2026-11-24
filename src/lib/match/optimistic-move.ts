/**
 * Jogada otimista: o cliente aplica a própria jogada na tela antes de o servidor responder,
 * para a peça sair da mão na hora. O servidor continua sendo a fonte da verdade; o estado
 * otimista só é mostrado até o estado real alcançar a jogada.
 */

import {
  DOMINO_POINTS,
  addRoundScore,
  canPlay,
  fits,
  getDominoType,
  isBoardLocked,
  multiplyPoints,
  nextSeat,
  placeTile,
  sameTile,
  seatsToPlay,
  teamOf,
  type RoundScore,
  type Seat,
  type Side,
  type Tile,
} from "@/lib/game";
import type { PlayerRound, RecentMove } from "./player-round";

export type OptimisticMove = { type: "play"; tile: Tile; side: Side } | { type: "pass" };

/** Quantas jogadas recentes manter, igual à carga do servidor. */
const RECENT_MOVES = 5;

/**
 * Estado da rodada depois da jogada de `seat`, calculado no cliente. Se a jogada encerra a
 * rodada (a batida, ou o trancado, que dá para ver só pela mesa), o estado já vem como
 * rodada encerrada, sem passar a vez; as peças que sobraram chegam depois, do servidor.
 * Devolve `null` se a jogada não pode ser aplicada (não é a vez, a peça não está na mão ou não encaixa, ou o
 * jogador tem peça e tentou passar): aí a tela espera o servidor.
 */
export function applyOptimisticMove(
  data: PlayerRound,
  seat: Seat,
  move: OptimisticMove,
  now: Date,
): PlayerRound | null {
  const { round, match, hand } = data;
  if (round.status !== "playing" || match.status !== "playing") return null;
  if (!seatsToPlay(round).includes(seat) || hand === null) return null;

  // Id provisório e negativo, para não bater com os ids reais da tabela `moves`.
  const id = -(round.moveCount + 1);
  let recent: RecentMove;
  let nextHand = hand;
  let board = round.board;
  const tileCounts = [...round.tileCounts];

  if (move.type === "play") {
    if (!hand.some((tile) => sameTile(tile, move.tile))) return null;
    if (!fits(round.board, move.tile, move.side)) return null;
    board = placeTile(round.board, move.tile, move.side);
    nextHand = hand.filter((tile) => !sameTile(tile, move.tile));
    tileCounts[seat] = Math.max(0, tileCounts[seat] - 1);
    recent = { id, seat, type: "play", tile: move.tile, side: move.side };
  } else {
    if (canPlay(hand, round.board)) return null;
    recent = { id, seat, type: "pass" };
  }

  const next: PlayerRound = {
    ...data,
    hand: nextHand,
    recentMoves: [recent, ...data.recentMoves].slice(0, RECENT_MOVES),
    round: {
      ...round,
      board,
      tileCounts,
      // Na saída livre, quem abre pode ser o parceiro de quem estava na vez.
      startingSeat: round.board.tiles.length === 0 ? seat : round.startingSeat,
      currentSeat: nextSeat(seat),
      moveCount: round.moveCount + 1,
      turnStartedAt: now.toISOString(),
    },
  };

  if (move.type !== "play") return next;
  const score = optimisticRoundEnd(data, seat, move.tile, nextHand.length === 0, board);
  if (score === null) return next;
  return {
    ...next,
    match: { ...match, score: addRoundScore(match.score, score) },
    round: {
      ...next.round,
      status: "finished",
      // A rodada acabou: a vez não passa para ninguém.
      currentSeat: seat,
      endReason: score.reason,
      dominoType: score.dominoType,
      winnerTeam: score.winnerTeam,
      winnerSeat: score.winnerSeat,
      points: score.points,
    },
  };
}

/** Pontuação da rodada se a peça de `seat` a encerrou (batida ou trancado), ou `null`. */
function optimisticRoundEnd(
  data: PlayerRound,
  seat: Seat,
  tile: Tile,
  emptyHand: boolean,
  board: PlayerRound["round"]["board"],
): RoundScore | null {
  const { multiplier } = data.round;
  if (emptyHand) {
    // Mesma conta de `scoreRound`, com a mesa de antes da peça.
    const dominoType = getDominoType(data.round.board, { tile });
    return {
      reason: "domino",
      winnerTeam: teamOf(seat),
      winnerSeat: seat,
      dominoType,
      points: multiplyPoints(DOMINO_POINTS[dominoType], multiplier),
      multiplier,
    };
  }
  if (isBoardLocked(board)) {
    return { reason: "blocked", winnerTeam: null, winnerSeat: null, dominoType: null, points: 0, multiplier };
  }
  return null;
}

/**
 * O que mostrar: o estado otimista enquanto o do servidor ainda não chegou à jogada, ou
 * o do servidor assim que ele alcança (ou passa) a jogada ou a rodada muda.
 */
export function roundToShow(
  server: PlayerRound | null,
  optimistic: PlayerRound | null,
): PlayerRound | null {
  if (!server || !optimistic) return server;
  if (server.match.id !== optimistic.match.id || server.round.id !== optimistic.round.id) return server;
  if (server.round.status !== "playing") return server;
  return server.round.moveCount < optimistic.round.moveCount ? optimistic : server;
}
