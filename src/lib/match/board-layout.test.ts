import { describe, expect, it } from "vitest";
import type { Tile } from "@/lib/game";
import { ghostCell, layoutBoard, TURN_TILES, type BoardCell } from "./board-layout";

const chain: Tile[] = [
  [1, 6],
  [6, 6],
  [6, 3],
  [3, 3],
  [3, 5],
  [5, 2],
  [2, 0],
  [0, 4],
  [4, 4],
  [4, 1],
];

const flows = (cells: BoardCell[]) => cells.map((cell) => cell.flow);

function overlaps(a: BoardCell, b: BoardCell) {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
}

/** As duas peças encostam uma na outra (dividem um pedaço de lado). */
function touching(a: BoardCell, b: BoardCell) {
  const sideBySide =
    (a.x + a.width === b.x || b.x + b.width === a.x) && a.y < b.y + b.height && b.y < a.y + a.height;
  const stacked =
    (a.y + a.height === b.y || b.y + b.height === a.y) && a.x < b.x + b.width && b.x < a.x + a.width;
  return sideBySide || stacked;
}

describe("layoutBoard", () => {
  it("mantém tudo numa linha deitada quando cabe", () => {
    const { cells, width, height } = layoutBoard(chain.slice(0, 7), 30);
    expect(flows(cells).every((flow) => flow === "right")).toBe(true);
    expect(cells.map((cell) => cell.index)).toEqual([0, 1, 2, 3, 4, 5, 6]);
    // Carroções atravessados: em pé, centrados na linha.
    expect(cells.filter((cell) => cell.double).map((cell) => cell.orientation)).toEqual(["vertical", "vertical"]);
    expect(width).toBe(2 + 1 + 2 + 1 + 2 + 2 + 2);
    expect(height).toBe(2);
  });

  it("dobra na borda com 2 peças em pé e volta da direita para a esquerda", () => {
    // Linhas deitadas entre as colunas 1 e 9: 1|6, 6|6, 6|3, 3|3, 3|5 ocupam 8 unidades.
    const { cells } = layoutBoard(chain, 10);
    expect(flows(cells)).toEqual(["right", "right", "right", "right", "right", "down", "down", "left", "left", "left"]);

    const turn = cells.filter((cell) => cell.flow === "down");
    expect(turn.map((cell) => cell.orientation)).toEqual(["vertical", "vertical"]);
    // Em pé, a peça mantém a ordem da fileira: a metade de cima encosta na peça anterior.
    expect(turn.map((cell) => cell.tile)).toEqual([
      [5, 2],
      [2, 0],
    ]);
    // Na volta, cada peça aparece virada para as pontas continuarem encostando.
    expect(cells.filter((cell) => cell.flow === "left").map((cell) => cell.tile)).toEqual([
      [4, 0],
      [4, 4],
      [1, 4],
    ]);
  });

  it("não deixa a bucha como a última peça em pé da curva", () => {
    // 1|2 + 2|3 enchem a linha; 3|4 e 4|4 descem, e a bucha não pode fechar a curva.
    const tiles: Tile[] = [
      [1, 2],
      [2, 3],
      [3, 4],
      [4, 4],
      [4, 5],
      [5, 6],
    ];
    const { cells } = layoutBoard(tiles, 6);
    expect(flows(cells)).toEqual(["right", "right", "down", "down", "down", "left"]);
    const turn = cells.filter((cell) => cell.flow === "down");
    expect(turn.at(-1)!.double).toBe(false);
    // Na coluna, a bucha fica atravessada (deitada), ao contrário das peças em pé.
    expect(turn.map((cell) => cell.orientation)).toEqual(["vertical", "horizontal", "vertical"]);
  });

  it("desce a curva embaixo da bucha quando ela é a última da linha", () => {
    // 1|2 + 2|3 enchem a linha; a bucha 3|3 ainda cabe no lugar da coluna e fica no canto.
    const tiles: Tile[] = [
      [1, 2],
      [2, 3],
      [3, 3],
      [3, 4],
      [4, 5],
      [5, 6],
    ];
    const { cells } = layoutBoard(tiles, 6);
    expect(flows(cells)).toEqual(["right", "right", "right", "down", "left", "left"]);
    const [, , bucha, below] = cells;
    expect(bucha.orientation).toBe("vertical");
    // A peça seguinte fica embaixo da bucha, e não do lado.
    expect(below.orientation).toBe("vertical");
    expect(below.x).toBe(bucha.x);
    expect(below.y).toBe(bucha.y + bucha.height);
  });

  it("sai de baixo da coluna em pé, com a peça deitada encaixada embaixo dela", () => {
    const { cells } = layoutBoard(chain, 10);
    const [, lastUp] = cells.filter((cell) => cell.flow === "down");
    const back = cells.find((cell) => cell.flow === "left")!;
    expect(back.orientation).toBe("horizontal");
    expect(back.y).toBe(lastUp.y + lastUp.height);
    // A metade que encosta fica bem embaixo da peça em pé.
    expect(back.x + back.width).toBe(lastUp.x + lastUp.width);
  });

  it("encosta cada peça na anterior, sem sobrepor nenhuma", () => {
    for (const units of [4, 5, 6, 8, 11, 17]) {
      const { cells } = layoutBoard(chain, units);
      cells.slice(1).forEach((cell, i) => {
        expect(touching(cells[i], cell), `${units} unidades, peça ${cell.index}`).toBe(true);
      });
      cells.forEach((a, i) =>
        cells.slice(i + 1).forEach((b) => {
          expect(overlaps(a, b), `${units} unidades, peças ${a.index} e ${b.index}`).toBe(false);
        }),
      );
    }
  });

  it("sempre põe pelo menos 2 peças na curva e nunca fecha com bucha", () => {
    for (const units of [4, 5, 6, 8, 10]) {
      const { cells } = layoutBoard(chain, units);
      let run = 0;
      cells.forEach((cell, i) => {
        if (cell.flow !== "down") return;
        if (run === 0) {
          // A bucha em pé no canto da linha, com a curva embaixo dela, conta como da curva.
          const before = cells[i - 1];
          run = before.double && before.orientation === "vertical" && before.x === cell.x ? 1 : 0;
        }
        run += 1;
        if (cells[i + 1] && cells[i + 1].flow !== "down") {
          expect(run, `${units} unidades, peça ${cell.index}`).toBeGreaterThanOrEqual(TURN_TILES);
          expect(cell.double, `${units} unidades, peça ${cell.index}`).toBe(false);
          run = 0;
        }
      });
    }
  });

  it("não passa da largura pedida e começa no canto de cima à esquerda", () => {
    const { cells, width } = layoutBoard(chain, 8);
    expect(width).toBeLessThanOrEqual(8);
    expect(Math.min(...cells.map((cell) => cell.x))).toBe(0);
    expect(Math.min(...cells.map((cell) => cell.y))).toBe(0);
  });

  it("não quebra com mesa vazia nem com largura menor que uma peça", () => {
    expect(layoutBoard([], 10)).toEqual({ width: 0, height: 0, cells: [] });
    expect(layoutBoard([[1, 2]], 0).cells).toHaveLength(1);
  });
});

describe("ghostCell", () => {
  const tiles: Tile[] = [
    [1, 6],
    [6, 3],
  ];

  it("mostra o encaixe antes da primeira peça, com a peça virada para encostar", () => {
    const { cells } = layoutBoard(tiles, 30);
    const ghost = ghostCell(tiles, [1, 4], "left", 30)!;
    expect(ghost).toMatchObject({ tile: [4, 1], index: -1, orientation: "horizontal", x: -2, y: 0, width: 2 });
    expect(touching(ghost, cells[0])).toBe(true);
    expect(cells.some((cell) => overlaps(cell, ghost))).toBe(false);
  });

  it("atravessa a bucha no encaixe", () => {
    const ghost = ghostCell(tiles, [1, 1], "left", 30)!;
    expect(ghost).toMatchObject({ double: true, orientation: "vertical", x: -1, width: 1, height: 2 });
  });

  it("mostra o encaixe depois da última peça, onde ela ficaria", () => {
    const { cells } = layoutBoard(tiles, 30);
    const ghost = ghostCell(tiles, [3, 2], "right", 30)!;
    expect(ghost).toMatchObject({ tile: [3, 2], index: 2, x: 4, y: 0 });
    expect(touching(ghost, cells[1])).toBe(true);
  });

  it("dobra o encaixe na borda, como a peça jogada", () => {
    const { cells } = layoutBoard(chain.slice(0, 5), 10);
    const ghost = ghostCell(chain.slice(0, 5), [5, 2], "right", 10)!;
    expect(ghost.flow).toBe("down");
    expect(ghost.orientation).toBe("vertical");
    expect(touching(ghost, cells.at(-1)!)).toBe(true);
    expect(cells.some((cell) => overlaps(cell, ghost))).toBe(false);
  });

  it("não mostra encaixe na mesa vazia nem onde a peça não cabe", () => {
    expect(ghostCell([], [6, 6], "left", 30)).toBeNull();
    expect(ghostCell(tiles, [2, 5], "right", 30)).toBeNull();
  });
});
