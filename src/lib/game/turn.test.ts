import { describe, expect, it } from "vitest";
import { finishRound, isTurnExpired, resolveTurn, timeoutMove, turnSecondsLeft } from "./turn";
import type { RoundScore, RoundState, Seat, Tile } from "./types";

function makeState(hands: Tile[][], boardTiles: Tile[], currentSeat: Seat = 0): RoundState {
  return {
    hands,
    board: { tiles: boardTiles, openingTile: null },
    startingSeat: 0,
    currentSeat,
    lastPlay: null,
  };
}

describe("resolveTurn", () => {
  it("passa automaticamente a vez de quem não tem jogada", () => {
    const state = makeState(
      [
        [[3, 4], [0, 0]],
        [[1, 1], [2, 2]],
        [[4, 5], [6, 6]],
        [[0, 1]],
      ],
      [[3, 3]],
    );

    const result = resolveTurn(state, { type: "play", seat: 0, tile: [3, 4], side: "right" });
    if (!result.ok) throw new Error(result.error);

    expect(result.moves).toEqual([
      { type: "play", seat: 0, tile: [3, 4], side: "right" },
      { type: "pass", seat: 1 },
    ]);
    expect(result.state.currentSeat).toBe(2);
    expect(result.state.board.tiles).toEqual([[3, 3], [3, 4]]);
    expect(result.score).toBeNull();
  });

  it("na batida encerra a rodada sem passes depois", () => {
    const state = makeState([[[3, 4]], [[1, 1]], [[2, 2]], [[5, 5]]], [[3, 3]]);
    const result = resolveTurn(state, { type: "play", seat: 0, tile: [3, 4], side: "left" });
    if (!result.ok) throw new Error(result.error);

    expect(result.moves).toHaveLength(1);
    expect(result.score).toMatchObject({
      reason: "domino",
      dominoType: "simple",
      points: 1,
      winnerTeam: 0,
      winnerSeat: 0,
    });
  });

  it("no jogo trancado ninguém pontua", () => {
    const state = makeState([[[3, 4], [0, 0]], [[1, 1]], [[2, 2]], [[5, 5]]], [[3, 3]]);
    const result = resolveTurn(state, { type: "play", seat: 0, tile: [3, 4], side: "right" });
    if (!result.ok) throw new Error(result.error);

    expect(result.moves).toHaveLength(1);
    expect(result.score).toMatchObject({ reason: "blocked", points: 0, winnerTeam: null, winnerSeat: null });
  });

  it("multiplica os pontos da batida pelo valor da rodada", () => {
    const state = makeState([[[3, 4]], [[1, 1]], [[2, 2]], [[5, 5]]], [[3, 3]]);
    const result = resolveTurn(state, { type: "play", seat: 0, tile: [3, 4], side: "left" }, 4);
    if (!result.ok) throw new Error(result.error);

    expect(result.score).toMatchObject({ reason: "domino", points: 4, multiplier: 4 });
  });

  it("devolve o erro da jogada inválida", () => {
    const state = makeState([[[3, 4]], [[1, 1]], [[2, 2]], [[5, 5]]], [[3, 3]]);
    expect(resolveTurn(state, { type: "pass", seat: 1 })).toEqual({ ok: false, error: "not_your_turn" });
    expect(resolveTurn(state, { type: "pass", seat: 0 })).toEqual({ ok: false, error: "must_play" });
    expect(
      resolveTurn(state, { type: "play", seat: 0, tile: [1, 1], side: "left" }),
    ).toEqual({ ok: false, error: "tile_not_in_hand" });
  });
});

describe("tempo da vez", () => {
  it("no tempo esgotado joga a primeira peça válida", () => {
    const state = makeState([[[0, 0], [2, 3], [3, 5]], [], [], []], [[3, 3]]);
    expect(timeoutMove(state)).toEqual({ type: "play", seat: 0, tile: [2, 3], side: "left" });
  });

  it("no tempo esgotado passa quando não há jogada", () => {
    const state = makeState([[[0, 0]], [[1, 1]], [[2, 2]], [[3, 4]]], [[3, 3]], 0);
    expect(timeoutMove(state)).toEqual({ type: "pass", seat: 0 });
  });

  it("conta o tempo restante e o fim da vez", () => {
    const start = new Date("2026-11-23T12:00:00Z");
    const at = (seconds: number) => new Date(start.getTime() + seconds * 1000);

    expect(turnSecondsLeft(start, 30, at(0))).toBe(30);
    expect(turnSecondsLeft(start, 30, at(29.2))).toBe(1);
    expect(turnSecondsLeft(start, 30, at(40))).toBe(0);
    expect(turnSecondsLeft(start, null, at(40))).toBeNull();

    expect(isTurnExpired(start, 30, at(29.9))).toBe(false);
    expect(isTurnExpired(start, 30, at(30))).toBe(true);
    expect(isTurnExpired(start, null, at(999))).toBe(false);
  });
});

describe("finishRound", () => {
  const domino: RoundScore = {
    reason: "domino",
    dominoType: "double_both_ends",
    points: 4,
    multiplier: 1,
    winnerTeam: 1,
    winnerSeat: 3,
  };

  it("soma os pontos e diz quem começa a próxima", () => {
    expect(finishRound({ ...domino, dominoType: "simple", points: 1 }, [2, 1], 6)).toEqual({
      matchScore: [2, 2],
      matchWinner: null,
      nextStartingSeat: 3,
    });
  });

  it("encerra a partida ao chegar no placar alvo", () => {
    expect(finishRound(domino, [3, 2], 6)).toMatchObject({ matchScore: [3, 6], matchWinner: 1 });
  });

  it("trancado não soma nada e volta a sair quem tem o 6|6", () => {
    const tie: RoundScore = {
      reason: "blocked",
      dominoType: null,
      points: 0,
      multiplier: 1,
      winnerTeam: null,
      winnerSeat: null,
    };
    expect(finishRound(tie, [1, 1], 4)).toEqual({
      matchScore: [1, 1],
      matchWinner: null,
      nextStartingSeat: null,
    });
  });
});
