/**
 * Como desenhar a fileira de peças da mesa: a peça de saída no meio, e cada ponta seguindo
 * deitada para o seu lado e, ao chegar na borda, dobrando como uma cobra — a direita para
 * baixo e a esquerda para cima (o mesmo desenho, girado meia-volta). Descrito para a direita: Na dobra, 2 peças em pé descem encostadas na ponta da
 * última peça deitada, e a linha seguinte sai de baixo da segunda, no sentido contrário,
 * como na mesa de verdade. A bucha fica sempre atravessada (ao contrário das outras peças)
 * e nunca fecha um canto: se ela for a última da linha, a coluna desce embaixo dela, e na
 * coluna ela nunca é a última. Atravessada na coluna, ela passa meia unidade de cada lado.
 *
 * Função pura, medida em "unidades": o lado menor da peça é 1 e o maior é 2.
 */

import { fits, isDouble, placeTile, type Board, type Side, type Tile } from "@/lib/game";

/** Sentido em que a fileira corre naquele trecho. */
export type BoardFlow = "right" | "left" | "down" | "up";

export type BoardCell = {
  /** Peça como aparece na tela: a primeira metade fica à esquerda (deitada) ou em cima (em pé). */
  tile: Tile;
  /** Posição da peça na mesa, da ponta esquerda (0) à direita. */
  index: number;
  double: boolean;
  orientation: "horizontal" | "vertical";
  flow: BoardFlow;
  /** Canto de cima à esquerda, em unidades. */
  x: number;
  y: number;
  width: number;
  height: number;
};

export type BoardLayout = {
  /** Tamanho da área ocupada pelas peças, em unidades. */
  width: number;
  height: number;
  /** Peças na ordem da mesa, da ponta esquerda à direita. */
  cells: BoardCell[];
};

/** Peças em cada dobra da fileira (no mínimo; mais uma se a última for bucha). */
export const TURN_TILES = 2;

/** Largura mínima: uma peça deitada e uma coluna de dobra de cada lado. */
const MIN_UNITS = 4;

/**
 * Um braço da fileira, saindo da peça de saída (a primeira de `tiles`) para a direita, com a
 * borda esquerda dela em `start`, e dobrando para baixo. Sem normalizar as coordenadas; a
 * linha do meio da primeira linha deitada fica em y = 1.
 */
function layoutArm(tiles: readonly Tile[], limit: number, start: number): BoardCell[] {
  const cells: BoardCell[] = [];

  // As linhas deitadas ficam entre as colunas de dobra (a 0 e a `limit - 1`).
  let flow: BoardFlow = "right";
  /** Sentido da última linha deitada, para saber para onde voltar depois da dobra. */
  let lastRun: "right" | "left" = "right";
  /** Linha do meio da linha deitada atual. */
  let middle = 1;
  /** Ponta livre da linha deitada (x) ou da coluna de dobra (y). */
  let cursor = start;
  let inRun = 0;
  let turnX = 0;
  let inTurn = 0;
  let afterTurn = false;

  tiles.forEach((tile, index) => {
    const double = isDouble(tile);
    const length = double ? 1 : 2;

    if (flow !== "down" && !afterTurn && inRun > 0) {
      // A bucha (1 unidade) ainda cabe no lugar da coluna de dobra; a peça deitada, não.
      const fits =
        flow === "right"
          ? cursor + length <= limit - 1 || (double && cursor + 1 <= limit)
          : cursor - length >= 1 || (double && cursor - 1 >= 0);
      if (!fits) {
        const last = cells[cells.length - 1];
        if (last.double && last.orientation === "vertical") {
          // A bucha não pode ficar no canto com a curva ao lado: a coluna desce embaixo dela,
          // e ela, já em pé, conta como uma das peças em pé da curva.
          turnX = last.x;
          cursor = last.y + last.height;
          inTurn = 1;
        } else {
          // A primeira peça em pé encosta a metade de cima na ponta da última peça deitada.
          turnX = flow === "right" ? cursor : cursor - 1;
          cursor = middle - 0.5;
        }
        flow = "down";
      }
    }

    if (flow === "down") {
      if (double) {
        // Na coluna, a bucha fica atravessada (deitada), centrada nela.
        cells.push({ tile, index, double, orientation: "horizontal", flow, x: turnX - 0.5, y: cursor, width: 2, height: 1 });
        cursor += 1;
      } else {
        cells.push({ tile, index, double, orientation: "vertical", flow, x: turnX, y: cursor, width: 1, height: 2 });
        cursor += 2;
      }
      inTurn += 1;
      // A bucha nunca fecha a curva: se a última da coluna for bucha, a coluna desce mais uma.
      if (inTurn >= TURN_TILES && !double) {
        // A linha seguinte sai de baixo da última peça em pé, no sentido contrário.
        middle = cursor + 0.5;
        flow = lastRun === "right" ? "left" : "right";
        lastRun = flow;
        inRun = 0;
        inTurn = 0;
        afterTurn = true;
      }
      return;
    }

    if (afterTurn) {
      // A primeira peça da volta fica embaixo da coluna: deitada, com a metade que encosta
      // logo abaixo da peça em pé; o carroção, atravessado, fica centrado embaixo dela.
      afterTurn = false;
      const x = double ? turnX - 0.5 : flow === "left" ? turnX - 1 : turnX;
      cells.push({
        tile: flow === "left" ? ([tile[1], tile[0]] as Tile) : tile,
        index,
        double,
        orientation: "horizontal",
        flow,
        x,
        y: middle - 0.5,
        width: 2,
        height: 1,
      });
      cursor = flow === "left" ? x : x + 2;
      inRun += 1;
      return;
    }

    // Deitada, ou o carroção atravessado (em pé, centrado na linha).
    const x = flow === "right" ? cursor : cursor - length;
    cells.push({
      tile: flow === "left" ? ([tile[1], tile[0]] as Tile) : tile,
      index,
      double,
      orientation: double ? "vertical" : "horizontal",
      flow,
      x,
      y: double ? middle - 1 : middle - 0.5,
      width: length,
      height: double ? 2 : 1,
    });
    cursor = flow === "right" ? cursor + length : cursor - length;
    inRun += 1;
  });

  return cells;
}

const flip = (tile: Tile): Tile => [tile[1], tile[0]];

/** Meia-volta (180°) dentro da faixa de `limit` unidades, em torno da linha y = 1. */
const ROTATED_FLOW: Readonly<Record<BoardFlow, BoardFlow>> = { right: "left", left: "right", down: "up", up: "down" };

function rotate(cell: BoardCell, limit: number): BoardCell {
  return {
    ...cell,
    tile: flip(cell.tile),
    flow: ROTATED_FLOW[cell.flow],
    x: limit - cell.x - cell.width,
    y: 2 - cell.y - cell.height,
  };
}

/**
 * Distribui as peças da mesa numa fileira de até `unitsPerRow` unidades de largura. A peça de
 * saída (`tiles[anchor]`) fica no meio da primeira linha; as peças da ponta direita seguem para
 * a direita e dobram para baixo, e as da esquerda seguem para a esquerda e dobram para cima,
 * no mesmo desenho girado meia-volta. Assim cada peça fica parada onde foi jogada.
 */
export function layoutBoard(tiles: readonly Tile[], unitsPerRow: number, anchor = 0): BoardLayout {
  if (tiles.length === 0) return { width: 0, height: 0, cells: [] };
  const limit = Math.max(MIN_UNITS, Math.floor(unitsPerRow));
  const pivot = Number.isInteger(anchor) && anchor > 0 && anchor < tiles.length ? anchor : 0;
  const length = isDouble(tiles[pivot]) ? 1 : 2;
  // A saída fica centrada entre as colunas de dobra.
  const start = Math.floor((limit - length) / 2);

  const right = layoutArm(tiles.slice(pivot), limit, start).map((cell) => ({
    ...cell,
    index: cell.index + pivot,
  }));
  // O braço esquerdo é o direito girado: as peças em ordem contrária, viradas, saindo da saída.
  const leftTiles = [tiles[pivot], ...tiles.slice(0, pivot).reverse()].map(flip);
  const left = layoutArm(leftTiles, limit, limit - start - length)
    .slice(1)
    .map((cell) => ({ ...rotate(cell, limit), index: pivot - cell.index }))
    .reverse();
  const cells = [...left, ...right];

  const minX = Math.min(...cells.map((cell) => cell.x));
  const minY = Math.min(...cells.map((cell) => cell.y));
  const maxX = Math.max(...cells.map((cell) => cell.x + cell.width));
  const maxY = Math.max(...cells.map((cell) => cell.y + cell.height));
  return {
    width: maxX - minX,
    height: maxY - minY,
    cells: cells.map((cell) => ({ ...cell, x: cell.x - minX, y: cell.y - minY })),
  };
}

/**
 * Encaixe da peça escolhida numa ponta da mesa: onde e como ela ficaria se fosse jogada ali,
 * nas mesmas coordenadas de `layoutBoard(board.tiles, unitsPerRow, board.anchor)` (pode sair
 * um pouco da área, com `x` ou `y` negativos), dobrando na borda se for o caso. Devolve `null`
 * na mesa vazia ou se a peça não encaixa na ponta.
 */
export function ghostCell(
  board: Pick<Board, "tiles" | "anchor">,
  tile: Tile,
  side: Side,
  unitsPerRow: number,
): BoardCell | null {
  const current: Board = { tiles: board.tiles, openingTile: null, anchor: board.anchor };
  if (board.tiles.length === 0 || !fits(current, tile, side)) return null;
  const base = layoutBoard(current.tiles, unitsPerRow, current.anchor);
  const placed = placeTile(current, tile, side);
  const next = layoutBoard(placed.tiles, unitsPerRow, placed.anchor);

  // A fileira fica igual; só a origem pode mudar com a peça nova. Alinha pela peça de saída.
  const anchor = current.anchor ?? 0;
  const before = base.cells.find((cell) => cell.index === anchor)!;
  const after = next.cells.find((cell) => cell.index === (placed.anchor ?? 0))!;
  const cell = side === "left" ? next.cells[0] : next.cells[next.cells.length - 1];
  return {
    ...cell,
    index: side === "left" ? -1 : cell.index,
    x: cell.x + before.x - after.x,
    y: cell.y + before.y - after.y,
  };
}
