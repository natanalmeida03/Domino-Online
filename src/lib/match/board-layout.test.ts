import { describe, expect, it } from "vitest";
import type { Tile } from "@/lib/game";
import { layoutBoard } from "./board-layout";

const chain: Tile[] = [
  [1, 6],
  [6, 6],
  [6, 3],
  [3, 3],
  [3, 5],
  [5, 2],
  [2, 0],
];

describe("layoutBoard", () => {
  it("mantém tudo numa linha quando cabe", () => {
    const rows = layoutBoard(chain, 20);
    expect(rows).toHaveLength(1);
    expect(rows[0].reversed).toBe(false);
    expect(rows[0].cells.map((cell) => cell.index)).toEqual([0, 1, 2, 3, 4, 5, 6]);
    expect(rows[0].cells.filter((cell) => cell.double).map((cell) => cell.tile)).toEqual([
      [6, 6],
      [3, 3],
    ]);
  });

  it("dobra a fileira na borda e volta da direita para a esquerda", () => {
    // 1|6 (2) + 6|6 (1) + 6|3 (2) + 3|3 (1) = 6 unidades; 3|5 já não cabe.
    const rows = layoutBoard(chain, 6);
    expect(rows.map((row) => row.reversed)).toEqual([false, true]);
    expect(rows[0].cells.map((cell) => cell.index)).toEqual([0, 1, 2, 3]);
    // Na volta, a ordem da tela é invertida e cada peça aparece virada.
    expect(rows[1].cells.map((cell) => cell.index)).toEqual([6, 5, 4]);
    expect(rows[1].cells.map((cell) => cell.tile)).toEqual([
      [0, 2],
      [2, 5],
      [5, 3],
    ]);
  });

  it("alterna o sentido a cada linha", () => {
    const rows = layoutBoard(chain, 2);
    expect(rows).toHaveLength(7);
    expect(rows.map((row) => row.reversed)).toEqual([false, true, false, true, false, true, false]);
  });

  it("não quebra com mesa vazia nem com largura menor que uma peça", () => {
    expect(layoutBoard([], 10)).toEqual([]);
    expect(layoutBoard([[1, 2]], 0)).toHaveLength(1);
  });
});
