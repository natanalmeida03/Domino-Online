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

/** Metades da peça como retângulos de 1×1, com o número de cada uma. */
function halves(cell: BoardCell) {
  const [a, b] = cell.tile;
  const box = (x: number, y: number, pips: number): BoardCell => ({ ...cell, x, y, width: 1, height: 1, tile: [pips, pips] });
  return cell.orientation === "horizontal"
    ? [box(cell.x, cell.y, a), box(cell.x + 1, cell.y, b)]
    : [box(cell.x, cell.y, a), box(cell.x, cell.y + 1, b)];
}

/** Números das metades de `a` e de `b` que se encostam. */
function touchingPips(a: BoardCell, b: BoardCell) {
  for (const ha of halves(a)) for (const hb of halves(b)) if (touching(ha, hb)) return [ha.tile[0], hb.tile[0]];
  return null;
}

/**
 * Largura em que o braço direito, saindo de uma peça deitada no meio da linha, tem o mesmo
 * espaço que uma fileira de `units` unidades começando no canto.
 */
const rightArm = (units: number) => 2 * units - 4;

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
    // O braço direito tem 8 unidades: 1|6, 6|6, 6|3, 3|3, 3|5 enchem a linha.
    const { cells } = layoutBoard(chain, rightArm(10));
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
    const { cells } = layoutBoard(tiles, rightArm(6));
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
    const { cells } = layoutBoard(tiles, rightArm(6));
    expect(flows(cells)).toEqual(["right", "right", "right", "down", "left", "left"]);
    const [, , bucha, below] = cells;
    expect(bucha.orientation).toBe("vertical");
    // A peça seguinte fica embaixo da bucha, e não do lado.
    expect(below.orientation).toBe("vertical");
    expect(below.x).toBe(bucha.x);
    expect(below.y).toBe(bucha.y + bucha.height);
  });

  it("sai de baixo da coluna em pé, com a peça deitada encaixada embaixo dela", () => {
    const { cells } = layoutBoard(chain, rightArm(10));
    const [, lastUp] = cells.filter((cell) => cell.flow === "down");
    const back = cells.find((cell) => cell.flow === "left")!;
    expect(back.orientation).toBe("horizontal");
    expect(back.y).toBe(lastUp.y + lastUp.height);
    // A metade que encosta fica bem embaixo da peça em pé.
    expect(back.x + back.width).toBe(lastUp.x + lastUp.width);
  });

  it("encosta cada peça na anterior, sem sobrepor nenhuma", () => {
    for (const units of [4, 5, 6, 8, 11, 17])
    for (const anchor of [0, 1, 4, 7, 9]) {
      const { cells } = layoutBoard(chain, units, anchor);
      cells.slice(1).forEach((cell, i) => {
        expect(touching(cells[i], cell), `${units} unidades, saída ${anchor}, peça ${cell.index}`).toBe(true);
      });
      cells.forEach((a, i) =>
        cells.slice(i + 1).forEach((b) => {
          expect(overlaps(a, b), `${units} unidades, saída ${anchor}, peças ${a.index} e ${b.index}`).toBe(false);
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
    for (const anchor of [0, 3, 6, 9]) {
      const { cells, width } = layoutBoard(chain, 8, anchor);
      // Só a bucha atravessada na coluna da dobra passa meia unidade.
      expect(width).toBeLessThanOrEqual(8.5);
      expect(Math.min(...cells.map((cell) => cell.x))).toBe(0);
      expect(Math.min(...cells.map((cell) => cell.y))).toBe(0);
    }
  });

  it("põe a saída no meio, com a ponta direita dobrando para baixo e a esquerda para cima", () => {
    // 6|6 é a saída; 1|6 entrou na esquerda e o resto, na direita.
    const anchor = 1;
    const { cells } = layoutBoard(chain, 10, anchor);
    const exit = cells[anchor];
    expect(exit.tile).toEqual([6, 6]);
    expect(cells.map((cell) => cell.index)).toEqual(chain.map((_, i) => i));
    // Saída centrada: o mesmo espaço dos dois lados da linha.
    const row = cells.filter((cell) => cell.y <= exit.y + exit.height && cell.y + cell.height >= exit.y);
    expect(row.some((cell) => cell.flow === "down")).toBe(true);

    // Com várias peças na esquerda, ela vira para cima e volta da esquerda para a direita.
    const left = layoutBoard(chain, 10, 9);
    const before = left.cells.slice(0, 9);
    expect(before.some((cell) => cell.flow === "up")).toBe(true);
    expect(before.some((cell) => cell.flow === "right")).toBe(true);
    const anchorCell = left.cells[9];
    expect(before.filter((cell) => cell.flow === "up").every((cell) => cell.y < anchorCell.y)).toBe(true);
  });

  it("vira as peças para as metades que se encostam terem o mesmo número", () => {
    for (const units of [4, 6, 10, 17])
    for (const anchor of [0, 1, 4, 7, 9]) {
      const { cells } = layoutBoard(chain, units, anchor);
      cells.slice(1).forEach((cell, i) => {
        const pips = touchingPips(cells[i], cell);
        expect(pips, `${units} unidades, saída ${anchor}, peça ${cell.index}`).toEqual([
          chain[cell.index][0],
          chain[cell.index][0],
        ]);
      });
    }
  });

  it("encosta cada peça na anterior, sem sobrepor nenhuma", () => {
    for (const units of [4, 5, 6, 8, 11, 17])
    for (const anchor of [0, 1, 4, 7, 9]) {
      const { cells } = layoutBoard(chain, units, anchor);
      cells.slice(1).forEach((cell, i) => {
        expect(touching(cells[i], cell), `${units} unidades, saída ${anchor}, peça ${cell.index}`).toBe(true);
      });
      cells.forEach((a, i) =>
        cells.slice(i + 1).forEach((b) => {
          expect(overlaps(a, b), `${units} unidades, saída ${anchor}, peças ${a.index} e ${b.index}`).toBe(false);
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
    for (const anchor of [0, 3, 6, 9]) {
      const { cells, width } = layoutBoard(chain, 8, anchor);
      // Só a bucha atravessada na coluna da dobra passa meia unidade.
      expect(width).toBeLessThanOrEqual(8.5);
      expect(Math.min(...cells.map((cell) => cell.x))).toBe(0);
      expect(Math.min(...cells.map((cell) => cell.y))).toBe(0);
    }
  });

  it("põe a saída no meio, com a ponta direita dobrando para baixo e a esquerda para cima", () => {
    // 6|6 é a saída; 1|6 entrou na esquerda e o resto, na direita.
    const anchor = 1;
    const { cells } = layoutBoard(chain, 10, anchor);
    const exit = cells[anchor];
    expect(exit.tile).toEqual([6, 6]);
    expect(cells.map((cell) => cell.index)).toEqual(chain.map((_, i) => i));
    // Saída centrada: o mesmo espaço dos dois lados da linha.
    const row = cells.filter((cell) => cell.y <= exit.y + exit.height && cell.y + cell.height >= exit.y);
    expect(row.some((cell) => cell.flow === "down")).toBe(true);

    // Com várias peças na esquerda, ela vira para cima e volta da esquerda para a direita.
    const left = layoutBoard(chain, 10, 9);
    const before = left.cells.slice(0, 9);
    expect(before.some((cell) => cell.flow === "up")).toBe(true);
    expect(before.some((cell) => cell.flow === "right")).toBe(true);
    const anchorCell = left.cells[9];
    expect(before.filter((cell) => cell.flow === "up").every((cell) => cell.y < anchorCell.y)).toBe(true);
  });

  it("vira as peças do braço esquerdo para as pontas continuarem encostando", () => {
    // Saída 4|1, com o resto todo jogado na ponta esquerda.
    const { cells } = layoutBoard(chain, 10, 9);
    const up = cells.filter((cell) => cell.flow === "up");
    expect(up.map((cell) => cell.orientation)).toEqual(["vertical", "vertical"]);
    // Em pé, subindo: a metade de baixo encosta na peça mais perto da saída.
    up.forEach((cell) => {
      const next = cells[cell.index + 1];
      expect(cell.tile[1]).toBe(next.orientation === "vertical" && next.y > cell.y ? next.tile[0] : cell.tile[1]);
    });
    // Na linha da saída, deitadas, cada peça mostra a metade que encosta virada para ela.
    const row = cells.filter((cell) => cell.flow === "left" && cell.index < 9);
    row.forEach((cell) => expect(cell.tile).toEqual(chain[cell.index]));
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
    const ghost = ghostCell({ tiles }, [1, 4], "left", 30)!;
    expect(ghost).toMatchObject({ tile: [4, 1], index: -1, orientation: "horizontal", x: -2, y: 0, width: 2 });
    expect(touching(ghost, cells[0])).toBe(true);
    expect(cells.some((cell) => overlaps(cell, ghost))).toBe(false);
  });

  it("atravessa a bucha no encaixe", () => {
    const ghost = ghostCell({ tiles }, [1, 1], "left", 30)!;
    expect(ghost).toMatchObject({ double: true, orientation: "vertical", x: -1, width: 1, height: 2 });
  });

  it("mostra o encaixe depois da última peça, onde ela ficaria", () => {
    const { cells } = layoutBoard(tiles, 30);
    const ghost = ghostCell({ tiles }, [3, 2], "right", 30)!;
    expect(ghost).toMatchObject({ tile: [3, 2], index: 2, x: 4, y: 0 });
    expect(touching(ghost, cells[1])).toBe(true);
  });

  it("dobra o encaixe na borda, como a peça jogada", () => {
    const { cells } = layoutBoard(chain.slice(0, 5), rightArm(10));
    const ghost = ghostCell({ tiles: chain.slice(0, 5) }, [5, 2], "right", rightArm(10))!;
    expect(ghost.flow).toBe("down");
    expect(ghost.orientation).toBe("vertical");
    expect(touching(ghost, cells.at(-1)!)).toBe(true);
    expect(cells.some((cell) => overlaps(cell, ghost))).toBe(false);
  });

  it("dobra o encaixe da ponta esquerda para cima", () => {
    const board = { tiles: chain.slice(5), anchor: 4 };
    const { cells } = layoutBoard(board.tiles, 10, board.anchor);
    const ghost = ghostCell(board, [5, 5], "left", 10)!;
    expect(touching(ghost, cells[0])).toBe(true);
    expect(cells.some((cell) => overlaps(cell, ghost))).toBe(false);
  });

  it("não mostra encaixe na mesa vazia nem onde a peça não cabe", () => {
    expect(ghostCell({ tiles: [] }, [6, 6], "left", 30)).toBeNull();
    expect(ghostCell({ tiles }, [2, 5], "right", 30)).toBeNull();
  });
});
