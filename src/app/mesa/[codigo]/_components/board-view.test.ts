import { describe, expect, it } from "vitest";
import type { Tile } from "@/lib/game";
import { layoutBoard } from "@/lib/match/board-layout";
import { fitUnit, unitFor } from "./board-view";

const fullBoard: Tile[] = Array.from({ length: 28 }, (_, i) => [i % 7, (i + 1) % 7] as Tile);

describe("unitFor", () => {
  it("cresce com a largura até o limite", () => {
    expect(unitFor(320)).toBe(18);
    expect(unitFor(1300)).toBe(64);
  });
});

describe("fitUnit", () => {
  it("usa a maior unidade quando a fileira cabe na altura", () => {
    const board = { tiles: [[6, 6], [6, 3]] as Tile[], anchor: 0 };
    expect(fitUnit(board, 1300, 460)).toBe(64);
  });

  it("diminui as peças para a mesa cheia caber na altura", () => {
    const board = { tiles: fullBoard, anchor: 14 };
    const unit = fitUnit(board, 1300, 460);
    expect(unit).toBeLessThan(64);
    const units = Math.floor(1300 / unit) - 1;
    expect(layoutBoard(board.tiles, units, board.anchor).height * unit).toBeLessThanOrEqual(460);
  });

  it("não limita pela altura sem janela", () => {
    expect(fitUnit({ tiles: fullBoard, anchor: 0 }, 1300, Number.POSITIVE_INFINITY)).toBe(64);
  });
});
