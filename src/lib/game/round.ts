import { canPlay, createBoard, placeTile, fits } from "./board";
import { dealValid } from "./deal";
import { DOUBLE_SIX, nextSeat, sameTile, teamOf } from "./tiles";
import type { Hand, Move, MoveResult, Rng, RoundOutcome, RoundState, Seat } from "./types";

/**
 * Quem sai na rodada: quem bateu a anterior ou, na primeira rodada e depois de um jogo
 * trancado, quem tem o carroção de seis.
 */
export function findStartingSeat(hands: readonly Hand[], previousWinner?: Seat | null): Seat {
  if (previousWinner !== undefined && previousWinner !== null) {
    return previousWinner;
  }
  const seat = hands.findIndex((hand) => hand.some((tile) => sameTile(tile, DOUBLE_SIX)));
  if (seat === -1) {
    throw new Error("Nenhum jogador tem o carroção de seis.");
  }
  return seat as Seat;
}

/**
 * Cria o estado inicial da rodada. Sem vencedor anterior, a saída é obrigatoriamente
 * com o 6|6; com vencedor, ele sai com qualquer peça.
 */
export function createRound(hands: readonly Hand[], previousWinner?: Seat | null): RoundState {
  const hasPreviousWinner = previousWinner !== undefined && previousWinner !== null;
  const startingSeat = findStartingSeat(hands, previousWinner);
  return {
    hands,
    board: createBoard(hasPreviousWinner ? null : DOUBLE_SIX),
    startingSeat,
    currentSeat: startingSeat,
    lastPlay: null,
  };
}

/**
 * Embaralha, distribui 7 peças para cada um (ninguém com mais de 5 buchas) e monta a rodada:
 * na primeira (sem vencedor anterior) sai quem tem o 6|6, com ele; nas seguintes sai quem
 * venceu a anterior, com qualquer peça.
 */
export function dealRound(rng: Rng, previousWinner?: Seat | null): RoundState {
  return createRound(dealValid(rng), previousWinner);
}

/** Aplica a jogada e devolve o novo estado, sem alterar o anterior. */
export function applyMove(state: RoundState, move: Move): MoveResult {
  if (isRoundOver(state) !== null) {
    return { ok: false, error: "round_over" };
  }
  if (move.seat !== state.currentSeat) {
    return { ok: false, error: "not_your_turn" };
  }

  const hand = state.hands[move.seat];

  if (move.type === "pass") {
    if (canPlay(hand, state.board)) {
      return { ok: false, error: "must_play" };
    }
    return { ok: true, state: { ...state, currentSeat: nextSeat(move.seat) } };
  }

  const index = hand.findIndex((tile) => sameTile(tile, move.tile));
  if (index === -1) {
    return { ok: false, error: "tile_not_in_hand" };
  }
  const tile = hand[index];
  if (!fits(state.board, tile, move.side)) {
    return { ok: false, error: "tile_does_not_fit" };
  }

  const hands = state.hands.map((h, seat) =>
    seat === move.seat ? h.filter((_, i) => i !== index) : h,
  );
  return {
    ok: true,
    state: {
      ...state,
      hands,
      board: placeTile(state.board, tile, move.side),
      currentSeat: nextSeat(move.seat),
      lastPlay: { type: "play", seat: move.seat, tile, side: move.side },
    },
  };
}

/**
 * Diz se a rodada acabou e quem venceu.
 *
 * - Batida: quem ficou sem peças vence para a sua dupla.
 * - Trancado (fechado): ninguém consegue jogar. Ninguém vence nem pontua; a próxima
 *   rodada vale o dobro (veja `nextRoundMultiplier`) e sai quem tem o carroção de seis.
 */
export function isRoundOver(state: RoundState): RoundOutcome | null {
  const emptySeat = state.hands.findIndex((hand) => hand.length === 0);
  if (emptySeat !== -1) {
    const seat = emptySeat as Seat;
    return { reason: "domino", winnerTeam: teamOf(seat), winnerSeat: seat };
  }

  if (state.board.tiles.length === 0) {
    return null;
  }
  if (state.hands.some((hand) => canPlay(hand, state.board))) {
    return null;
  }

  return { reason: "blocked", winnerTeam: null, winnerSeat: null };
}
