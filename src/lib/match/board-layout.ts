/**
 * Como desenhar a fileira de peças da mesa: deitada, da esquerda para a direita, e, ao chegar
 * na borda, dobrando como uma cobra. Na dobra, 2 peças em pé descem encostadas na ponta da
 * última peça deitada, e a linha seguinte sai de baixo da segunda, no sentido contrário,
 * como na mesa de verdade. A bucha fica sempre atravessada (ao contrário das outras peças)
 * e nunca fecha um canto: se ela for a última da linha, a coluna desce embaixo dela, e na
 * coluna ela nunca é a última. Atravessada na coluna, ela passa meia unidade de cada lado.
 *
 * Função pura, medida em "unidades": o lado menor da peça é 1 e o maior é 2.
 */

import { fits, isDouble, placeTile, type Side, type Tile } from "@/lib/game";

/** Sentido em que a fileira corre naquele trecho. */
export type BoardFlow = "right" | "left" | "down";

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

/** Distribui as peças da mesa numa fileira de até `unitsPerRow` unidades de largura. */
export function layoutBoard(tiles: readonly Tile[], unitsPerRow: number): BoardLayout {
  const limit = Math.max(MIN_UNITS, Math.floor(unitsPerRow));
  const cells: BoardCell[] = [];

  // As linhas deitadas ficam entre as colunas de dobra (a 0 e a `limit - 1`).
  let flow: BoardFlow = "right";
  /** Sentido da última linha deitada, para saber para onde voltar depois da dobra. */
  let lastRun: "right" | "left" = "right";
  /** Linha do meio da linha deitada atual. */
  let middle = 1;
  /** Ponta livre da linha deitada (x) ou da coluna de dobra (y). */
  let cursor = 1;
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

  if (cells.length === 0) return { width: 0, height: 0, cells };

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
 * nas mesmas coordenadas de `layoutBoard(tiles, unitsPerRow)` (pode sair um pouco da área,
 * com `x` ou `y` negativos). Na ponta esquerda, o encaixe fica antes da primeira peça, na
 * primeira linha; na direita, segue a fileira, dobrando na borda se for o caso. Devolve
 * `null` na mesa vazia ou se a peça não encaixa na ponta.
 */
export function ghostCell(
  tiles: readonly Tile[],
  tile: Tile,
  side: Side,
  unitsPerRow: number,
): BoardCell | null {
  const board = { tiles, openingTile: null };
  if (tiles.length === 0 || !fits(board, tile, side)) return null;
  const base = layoutBoard(tiles, unitsPerRow);
  const placed = placeTile(board, tile, side).tiles;

  if (side === "left") {
    // A primeira linha corre sempre da esquerda para a direita.
    const first = base.cells[0];
    const middle = first.double ? first.y + 1 : first.y + 0.5;
    const double = isDouble(tile);
    const length = double ? 1 : 2;
    return {
      tile: placed[0],
      index: -1,
      double,
      orientation: double ? "vertical" : "horizontal",
      flow: "right",
      x: first.x - length,
      y: double ? middle - 1 : middle - 0.5,
      width: length,
      height: double ? 2 : 1,
    };
  }

  // Na ponta direita, a fileira continua igual; só a origem pode mudar com a peça nova.
  const next = layoutBoard(placed, unitsPerRow);
  const dx = base.cells[0].x - next.cells[0].x;
  const dy = base.cells[0].y - next.cells[0].y;
  const cell = next.cells[next.cells.length - 1];
  return { ...cell, x: cell.x + dx, y: cell.y + dy };
}
