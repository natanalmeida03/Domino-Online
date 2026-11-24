import { describe, expect, it } from "vitest";
import { createSeededRng, dealValid } from "./deal";
import {
  applyMove,
  createRound,
  dealRound,
  findStartingSeat,
  isOpenStart,
  isRoundOver,
  seatsToPlay,
} from "./round";
import { DOUBLE_SIX, sameTile } from "./tiles";
import type { Hand, PlayMove, RoundState, Seat, Tile } from "./types";

function makeState(
  hands: Tile[][],
  boardTiles: Tile[],
  currentSeat: Seat = 0,
  lastPlay: PlayMove | null = null,
): RoundState {
  return {
    hands,
    board: { tiles: boardTiles, openingTile: null },
    startingSeat: 0,
    currentSeat,
    lastPlay,
  };
}

function expectOk(result: ReturnType<typeof applyMove>): RoundState {
  if (!result.ok) throw new Error(`Jogada recusada: ${result.error}`);
  return result.state;
}

const hands: Hand[] = [
  [[0, 0], [0, 1], [1, 1], [2, 3], [4, 5], [1, 6], [2, 2]],
  [[0, 2], [0, 3], [1, 2], [3, 3], [4, 6], [5, 5], [1, 5]],
  [[6, 6], [0, 4], [1, 3], [2, 4], [3, 6], [4, 4], [2, 5]],
  [[0, 5], [0, 6], [1, 4], [2, 6], [3, 4], [3, 5], [5, 6]],
];

describe("início da rodada", () => {
  it("na primeira rodada começa quem tem o 6|6", () => {
    expect(findStartingSeat(hands)).toBe(2);
    expect(findStartingSeat(hands, null)).toBe(2);
  });

  it("nas seguintes começa quem venceu a anterior", () => {
    expect(findStartingSeat(hands, 1)).toBe(1);
  });

  it("na primeira rodada a saída é obrigatória com o 6|6", () => {
    const state = createRound(hands);
    expect(state.currentSeat).toBe(2);
    expect(applyMove(state, { type: "play", seat: 2, tile: [0, 4], side: "left" })).toEqual({
      ok: false,
      error: "tile_does_not_fit",
    });
    const next = expectOk(applyMove(state, { type: "play", seat: 2, tile: [6, 6], side: "left" }));
    expect(next.board.tiles).toEqual([[6, 6]]);
    expect(next.currentSeat).toBe(3);
    expect(next.hands[2]).toHaveLength(6);
  });

  it("com vencedor anterior, ele sai com qualquer peça", () => {
    const state = createRound(hands, 0);
    expect(state.currentSeat).toBe(0);
    expectOk(applyMove(state, { type: "play", seat: 0, tile: [2, 3], side: "right" }));
  });

  it("com vencedor anterior, o parceiro dele também pode sair", () => {
    const state = createRound(hands, 1);
    expect(isOpenStart(state.board)).toBe(true);
    expect(seatsToPlay(state)).toEqual([1, 3]);

    const next = expectOk(applyMove(state, { type: "play", seat: 3, tile: [0, 5], side: "right" }));
    expect(next.startingSeat).toBe(3);
    expect(next.currentSeat).toBe(0);
    expect(next.hands[3]).toHaveLength(6);
    // Depois da saída, só quem está na vez joga.
    expect(seatsToPlay(next)).toEqual([0]);
  });

  it("na saída livre, os adversários continuam sem poder jogar", () => {
    const state = createRound(hands, 1);
    for (const seat of [0, 2] as const) {
      expect(applyMove(state, { type: "play", seat, tile: hands[seat][0], side: "left" })).toEqual({
        ok: false,
        error: "not_your_turn",
      });
    }
  });

  it("na primeira rodada e depois de um trancado, só quem tem o 6|6 sai", () => {
    const state = createRound(hands);
    expect(isOpenStart(state.board)).toBe(false);
    expect(seatsToPlay(state)).toEqual([2]);
    expect(applyMove(state, { type: "play", seat: 0, tile: [6, 6], side: "left" })).toEqual({
      ok: false,
      error: "not_your_turn",
    });
  });

  it("funciona com uma distribuição embaralhada", () => {
    const dealt = dealValid(createSeededRng(99));
    const state = createRound(dealt);
    expect(state.hands[state.currentSeat].some(([a, b]) => a === 6 && b === 6)).toBe(true);
  });
});

describe("applyMove", () => {
  const state = makeState(
    [[[5, 1], [0, 0]], [[2, 2]], [[3, 6]], [[4, 4]]],
    [[3, 4], [4, 5]],
  );

  it("recusa jogada fora da vez", () => {
    expect(applyMove(state, { type: "play", seat: 1, tile: [2, 2], side: "left" })).toEqual({
      ok: false,
      error: "not_your_turn",
    });
  });

  it("recusa peça que não está na mão", () => {
    expect(applyMove(state, { type: "play", seat: 0, tile: [3, 3], side: "left" })).toEqual({
      ok: false,
      error: "tile_not_in_hand",
    });
  });

  it("recusa peça que não encaixa na ponta escolhida", () => {
    expect(applyMove(state, { type: "play", seat: 0, tile: [1, 5], side: "left" })).toEqual({
      ok: false,
      error: "tile_does_not_fit",
    });
  });

  it("aceita a peça em qualquer orientação e passa a vez", () => {
    const next = expectOk(applyMove(state, { type: "play", seat: 0, tile: [1, 5], side: "right" }));
    expect(next.board.tiles).toEqual([[3, 4], [4, 5], [5, 1]]);
    expect(next.hands[0]).toEqual([[0, 0]]);
    expect(next.currentSeat).toBe(1);
    expect(next.lastPlay).toEqual({ type: "play", seat: 0, tile: [5, 1], side: "right" });
    expect(state.hands[0]).toHaveLength(2);
  });

  it("não deixa passar quem tem jogada", () => {
    expect(applyMove(state, { type: "pass", seat: 0 })).toEqual({ ok: false, error: "must_play" });
  });

  it("deixa passar quem não tem jogada, sem comprar", () => {
    const atSeat1 = { ...state, currentSeat: 1 as Seat };
    const next = expectOk(applyMove(atSeat1, { type: "pass", seat: 1 }));
    expect(next.currentSeat).toBe(2);
    expect(next.hands).toBe(atSeat1.hands);
    expect(next.board).toBe(atSeat1.board);
  });

  it("joga nas duas pontas", () => {
    const both = makeState([[[3, 5], [3, 1]], [[0, 0]], [[0, 0]], [[0, 0]]], [[3, 4], [4, 5]]);
    const left = expectOk(applyMove(both, { type: "play", seat: 0, tile: [3, 5], side: "left" }));
    expect(left.board.tiles[0]).toEqual([5, 3]);
    const right = expectOk(applyMove(both, { type: "play", seat: 0, tile: [3, 5], side: "right" }));
    expect(right.board.tiles.at(-1)).toEqual([5, 3]);
  });

  it("encaixa carroção", () => {
    const withDouble = makeState([[[5, 5], [0, 1]], [[0, 0]], [[0, 0]], [[0, 0]]], [[3, 5]]);
    const next = expectOk(
      applyMove(withDouble, { type: "play", seat: 0, tile: [5, 5], side: "right" }),
    );
    expect(next.board.tiles).toEqual([[3, 5], [5, 5]]);
  });

  it("recusa qualquer jogada depois que a rodada acabou", () => {
    const over = makeState([[], [[0, 0]], [[0, 0]], [[0, 0]]], [[3, 5]], 1);
    expect(applyMove(over, { type: "pass", seat: 1 })).toEqual({ ok: false, error: "round_over" });
  });
});

describe("isRoundOver", () => {
  it("não acaba enquanto alguém pode jogar", () => {
    expect(isRoundOver(createRound(hands))).toBeNull();
    expect(isRoundOver(makeState([[[5, 1]], [[0, 0]], [[0, 0]], [[0, 0]]], [[3, 5]]))).toBeNull();
  });

  it("acaba na batida, com a dupla de quem ficou sem peças", () => {
    expect(isRoundOver(makeState([[[0, 0]], [], [[0, 1]], [[1, 1]]], [[3, 5]]))).toEqual({
      reason: "domino",
      winnerTeam: 1,
      winnerSeat: 1,
    });
  });

  it("jogo trancado (fechado): ninguém vence, mesmo com menos pontos na mão", () => {
    // Pontas 6 e 6, ninguém tem 6. Dupla 0: 1 + 4 = 5; dupla 1: 3 + 5 = 8.
    const blocked = makeState([[[0, 1]], [[1, 2]], [[2, 2]], [[0, 5]]], [[6, 6]]);
    expect(isRoundOver(blocked)).toEqual({ reason: "blocked", winnerTeam: null, winnerSeat: null });
  });

  it("jogo trancado empatado: ninguém vence", () => {
    // Dupla 0: 1 + 4 = 5; dupla 1: 2 + 3 = 5.
    const tied = makeState([[[0, 1]], [[0, 2]], [[2, 2]], [[0, 3]]], [[6, 6]]);
    expect(isRoundOver(tied)).toEqual({ reason: "blocked", winnerTeam: null, winnerSeat: null });
  });
});

describe("dealRound", () => {
  const holderOfDoubleSix = (state: RoundState) =>
    state.hands.findIndex((hand) => hand.some((tile) => sameTile(tile, DOUBLE_SIX)));

  it("na primeira rodada sai quem recebeu o 6|6, com ele", () => {
    for (let seed = 0; seed < 50; seed++) {
      const state = dealRound(createSeededRng(seed));
      expect(state.hands.map((hand) => hand.length)).toEqual([7, 7, 7, 7]);
      expect(state.startingSeat).toBe(holderOfDoubleSix(state));
      expect(state.currentSeat).toBe(state.startingSeat);
      expect(state.board).toEqual({ tiles: [], openingTile: DOUBLE_SIX });
      expect(state.lastPlay).toBeNull();
    }
  });

  it("nas seguintes sai quem venceu a anterior, com qualquer peça", () => {
    const state = dealRound(createSeededRng(7), 1);
    expect(state.startingSeat).toBe(1);
    expect(state.currentSeat).toBe(1);
    expect(state.board).toEqual({ tiles: [], openingTile: null });
  });

  it("depois de um trancado volta a sair quem tem o 6|6", () => {
    const state = dealRound(createSeededRng(7), null);
    expect(state.startingSeat).toBe(holderOfDoubleSix(state));
    expect(state.board.openingTile).toEqual(DOUBLE_SIX);
  });
});
