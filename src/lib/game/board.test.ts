import { describe, expect, it } from "vitest";
import { canPlay, createBoard, fits, getEnds, getValidMoves, isBoardLocked, placeTile } from "./board";
import { createSeededRng } from "./deal";
import { dealRound, isRoundOver } from "./round";
import { resolveTurn, timeoutMove } from "./turn";
import type { Board, Tile } from "./types";

const boardOf = (...tiles: Tile[]): Board => ({ tiles, openingTile: null });

describe("mesa vazia", () => {
  it("não tem pontas", () => {
    expect(getEnds(createBoard())).toBeNull();
  });

  it("aceita só o 6|6 quando a saída é obrigatória", () => {
    const board = createBoard([6, 6]);
    const hand: Tile[] = [[1, 2], [6, 6], [3, 3]];
    expect(getValidMoves(hand, board)).toEqual([{ tile: [6, 6], side: "left" }]);
    expect(fits(board, [1, 2], "left")).toBe(false);
  });

  it("aceita qualquer peça quando a saída é livre", () => {
    const hand: Tile[] = [[1, 2], [3, 3]];
    expect(getValidMoves(hand, createBoard())).toHaveLength(2);
  });

  it("libera a regra da saída depois da primeira peça", () => {
    const board = placeTile(createBoard([6, 6]), [6, 6], "left");
    expect(board).toEqual({ tiles: [[6, 6]], openingTile: null });
    expect(getEnds(board)).toEqual([6, 6]);
  });
});

describe("placeTile", () => {
  it("orienta a peça na ponta esquerda", () => {
    const board = placeTile(boardOf([3, 5]), [1, 3], "left");
    expect(board.tiles).toEqual([[1, 3], [3, 5]]);
    expect(getEnds(board)).toEqual([1, 5]);
  });

  it("vira a peça quando precisa", () => {
    const left = placeTile(boardOf([3, 5]), [3, 1], "left");
    expect(left.tiles[0]).toEqual([1, 3]);

    const right = placeTile(boardOf([3, 5]), [2, 5], "right");
    expect(right.tiles).toEqual([[3, 5], [5, 2]]);
    expect(getEnds(right)).toEqual([3, 2]);
  });

  it("encaixa carroção mantendo a ponta", () => {
    const board = placeTile(boardOf([3, 5]), [5, 5], "right");
    expect(getEnds(board)).toEqual([3, 5]);
  });

  it("lança erro se a peça não encaixa", () => {
    expect(() => placeTile(boardOf([3, 5]), [1, 2], "left")).toThrow();
  });

  it("não altera a mesa original", () => {
    const board = boardOf([3, 5]);
    placeTile(board, [5, 6], "right");
    expect(board.tiles).toEqual([[3, 5]]);
  });
});

describe("getValidMoves e canPlay", () => {
  it("lista a mesma peça nas duas pontas quando ela encaixa nos dois lados", () => {
    const moves = getValidMoves([[3, 5], [0, 0]], boardOf([3, 4], [4, 5]));
    expect(moves).toEqual([
      { tile: [3, 5], side: "left" },
      { tile: [3, 5], side: "right" },
    ]);
  });

  it("diz quando o jogador não tem jogada", () => {
    expect(canPlay([[0, 1], [2, 2]], boardOf([3, 5]))).toBe(false);
    expect(canPlay([[0, 1], [2, 5]], boardOf([3, 5]))).toBe(true);
  });
});

describe("isBoardLocked", () => {
  it("tranca com as pontas iguais e as 7 peças do número na mesa", () => {
    expect(isBoardLocked(boardOf([0, 0], [0, 1], [1, 2], [2, 0], [0, 3], [3, 4], [4, 0], [0, 5], [5, 6], [6, 0]))).toBe(true);
  });

  it("não tranca com pontas diferentes, faltando peça ou na mesa vazia", () => {
    expect(isBoardLocked(createBoard())).toBe(false);
    expect(isBoardLocked(boardOf([6, 6]))).toBe(false);
    expect(isBoardLocked(boardOf([0, 0], [0, 1], [1, 2], [2, 0], [0, 3], [3, 4], [4, 0], [0, 5], [5, 6]))).toBe(false);
    expect(isBoardLocked(boardOf([0, 1], [1, 2], [2, 0], [0, 3], [3, 4], [4, 0]))).toBe(false);
  });

  it("concorda com o trancado calculado pelas mãos em partidas sorteadas", () => {
    let blocked = 0;
    for (let seed = 1; seed <= 300; seed++) {
      let state = dealRound(createSeededRng(seed));
      while (isRoundOver(state) === null) {
        const turn = resolveTurn(state, timeoutMove(state));
        if (!turn.ok) throw new Error(turn.error);
        state = turn.state;
        const outcome = isRoundOver(state);
        if (outcome?.reason !== "domino") {
          expect(isBoardLocked(state.board)).toBe(outcome?.reason === "blocked");
        }
        if (outcome?.reason === "blocked") blocked++;
      }
    }
    // Garante que o sorteio passou por algum trancado.
    expect(blocked).toBeGreaterThan(0);
  });
});
