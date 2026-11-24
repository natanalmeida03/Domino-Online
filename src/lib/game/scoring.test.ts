import { describe, expect, it } from "vitest";
import { applyMove } from "./round";
import {
  DEFAULT_TARGET_SCORE,
  addRoundScore,
  getDominoType,
  getMatchWinner,
  isMatchOver,
  MAX_ROUND_MULTIPLIER,
  multiplyPoints,
  nextRoundMultiplier,
  scoreRound,
} from "./scoring";
import type { RoundState, Side, Tile } from "./types";

/** Lugar 0 tem só `lastTile` e bate jogando na ponta `side` da mesa `boardTiles`. */
function dominoWith(boardTiles: Tile[], lastTile: Tile, side: Side) {
  const state: RoundState = {
    hands: [[lastTile], [[0, 0]], [[0, 1]], [[1, 1]]],
    board: { tiles: boardTiles, openingTile: null },
    startingSeat: 0,
    currentSeat: 0,
    lastPlay: null,
  };
  const result = applyMove(state, { type: "play", seat: 0, tile: lastTile, side });
  if (!result.ok) throw new Error(result.error);
  return scoreRound(result.state);
}

describe("getDominoType", () => {
  const board = (left: number, right: number) => ({
    tiles: [[left, 2], [2, right]] as Tile[],
    openingTile: null,
  });

  it("classifica cada tipo de batida", () => {
    expect(getDominoType(board(3, 6), { tile: [3, 1] })).toBe("simple");
    expect(getDominoType(board(3, 6), { tile: [3, 3] })).toBe("double");
    expect(getDominoType(board(3, 5), { tile: [5, 3] })).toBe("both_ends");
    expect(getDominoType(board(4, 4), { tile: [4, 4] })).toBe("double_both_ends");
  });

  it("peça que encaixa em uma ponta com o mesmo número dos dois lados não é nas duas pontas", () => {
    expect(getDominoType(board(4, 4), { tile: [4, 2] })).toBe("simple");
  });
});

describe("scoreRound", () => {
  it("não pontua rodada em andamento", () => {
    const state: RoundState = {
      hands: [[[3, 1]], [[0, 0]], [[0, 1]], [[1, 1]]],
      board: { tiles: [[3, 5]], openingTile: null },
      startingSeat: 0,
      currentSeat: 0,
      lastPlay: null,
    };
    expect(scoreRound(state)).toBeNull();
  });

  it("batida simples vale 1", () => {
    expect(dominoWith([[3, 2], [2, 6]], [1, 3], "left")).toEqual({
      reason: "domino",
      winnerTeam: 0,
      winnerSeat: 0,
      dominoType: "simple",
      points: 1,
      multiplier: 1,
    });
  });

  it("batida de bucha vale 2", () => {
    const score = dominoWith([[3, 2], [2, 6]], [6, 6], "right");
    expect(score).toMatchObject({ dominoType: "double", points: 2 });
  });

  it("batida nas duas pontas vale 2", () => {
    const score = dominoWith([[3, 2], [2, 5]], [3, 5], "right");
    expect(score).toMatchObject({ dominoType: "both_ends", points: 2 });
  });

  it("batida de bucha nas duas pontas vale 4", () => {
    const score = dominoWith([[4, 2], [2, 4]], [4, 4], "left");
    expect(score).toMatchObject({ dominoType: "double_both_ends", points: 4 });
  });

  it("jogo trancado não dá ponto para ninguém, mesmo com menos pontos na mão", () => {
    const blocked: RoundState = {
      hands: [[[0, 1]], [[1, 2]], [[2, 2]], [[0, 5]]],
      board: { tiles: [[6, 6]], openingTile: null },
      startingSeat: 0,
      currentSeat: 0,
      lastPlay: { type: "play", seat: 3, tile: [6, 6], side: "left" },
    };
    expect(scoreRound(blocked)).toEqual({
      reason: "blocked",
      winnerTeam: null,
      winnerSeat: null,
      dominoType: null,
      points: 0,
      multiplier: 1,
    });
  });

  it("jogo trancado não pontua mesmo com a rodada valendo mais", () => {
    const tied: RoundState = {
      hands: [[[0, 1]], [[0, 2]], [[2, 2]], [[0, 3]]],
      board: { tiles: [[6, 6]], openingTile: null },
      startingSeat: 0,
      currentSeat: 0,
      lastPlay: null,
    };
    expect(scoreRound(tied, 4)).toMatchObject({ winnerTeam: null, points: 0, multiplier: 4 });
  });

  it("a batida vale os pontos multiplicados pelo valor da rodada", () => {
    const state: RoundState = {
      hands: [[[4, 4]], [[0, 0]], [[0, 1]], [[1, 1]]],
      board: { tiles: [[4, 2], [2, 4]], openingTile: null },
      startingSeat: 0,
      currentSeat: 0,
      lastPlay: null,
    };
    const result = applyMove(state, { type: "play", seat: 0, tile: [4, 4], side: "left" });
    if (!result.ok) throw new Error(result.error);
    expect(scoreRound(result.state, 2)).toMatchObject({
      dominoType: "double_both_ends",
      points: 8,
      multiplier: 2,
    });
  });
});

describe("multiplicador da rodada", () => {
  it("dobra a cada rodada trancada seguida", () => {
    expect(nextRoundMultiplier("blocked", 1)).toBe(2);
    expect(nextRoundMultiplier("blocked", 2)).toBe(4);
    expect(nextRoundMultiplier("blocked", 4)).toBe(8);
  });

  it("volta a 1x depois de uma batida", () => {
    expect(nextRoundMultiplier("domino", 1)).toBe(1);
    expect(nextRoundMultiplier("domino", 8)).toBe(1);
  });

  it("não passa do limite", () => {
    expect(nextRoundMultiplier("blocked", MAX_ROUND_MULTIPLIER)).toBe(MAX_ROUND_MULTIPLIER);
  });

  it("multiplica os pontos da rodada", () => {
    expect(multiplyPoints(1, 1)).toBe(1);
    expect(multiplyPoints(2, 4)).toBe(8);
    expect(multiplyPoints(0, 8)).toBe(0);
  });
});

describe("placar da partida", () => {
  it("soma os pontos para a dupla vencedora", () => {
    const round = dominoWith([[4, 2], [2, 4]], [4, 4], "left")!;
    expect(addRoundScore([1, 2], round)).toEqual([5, 2]);
  });

  it("o trancado não muda o placar", () => {
    const tied = {
      reason: "blocked",
      winnerTeam: null,
      winnerSeat: null,
      dominoType: null,
      points: 0,
      multiplier: 1,
    } as const;
    expect(addRoundScore([1, 2], tied)).toEqual([1, 2]);
  });

  it(`termina quando uma dupla chega ao alvo (padrão ${DEFAULT_TARGET_SCORE})`, () => {
    expect(isMatchOver([3, 3], DEFAULT_TARGET_SCORE)).toBe(false);
    expect(isMatchOver([3, 4], DEFAULT_TARGET_SCORE)).toBe(true);
    expect(getMatchWinner([5, 3], DEFAULT_TARGET_SCORE)).toBe(0);
    expect(getMatchWinner([3, 3], DEFAULT_TARGET_SCORE)).toBeNull();
  });

  it("respeita um alvo configurado", () => {
    expect(isMatchOver([4, 0], 6)).toBe(false);
    expect(getMatchWinner([0, 6], 6)).toBe(1);
  });
});
