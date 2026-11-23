/**
 * Como desenhar a fileira de peças da mesa: em linhas que dobram ao chegar na borda, como
 * uma cobra (a primeira linha da esquerda para a direita, a segunda de volta, e assim por
 * diante), com os carroções atravessados. Função pura, medida em "unidades": a peça deitada
 * ocupa 2 e o carroção em pé ocupa 1.
 */

import { isDouble, type Tile } from "@/lib/game";

export type BoardCell = {
  /** Peça como aparece na tela, da esquerda para a direita (ou de cima para baixo, no carroção). */
  tile: Tile;
  /** Posição da peça na mesa, da ponta esquerda (0) à direita. */
  index: number;
  /** Carroção, desenhado atravessado. */
  double: boolean;
};

export type BoardRow = {
  /** A linha corre da direita para a esquerda. */
  reversed: boolean;
  /** Peças na ordem da tela, da esquerda para a direita. */
  cells: BoardCell[];
};

export const cellUnits = (tile: Tile) => (isDouble(tile) ? 1 : 2);

/** Distribui as peças da mesa em linhas de até `unitsPerRow` unidades. */
export function layoutBoard(tiles: readonly Tile[], unitsPerRow: number): BoardRow[] {
  const capacity = Math.max(2, Math.floor(unitsPerRow));
  const chains: { tile: Tile; index: number }[][] = [];
  let used = 0;

  tiles.forEach((tile, index) => {
    const units = cellUnits(tile);
    const current = chains.at(-1);
    if (!current || used + units > capacity) {
      chains.push([{ tile, index }]);
      used = units;
    } else {
      current.push({ tile, index });
      used += units;
    }
  });

  return chains.map((chain, row) => {
    const reversed = row % 2 === 1;
    const cells = chain.map(({ tile, index }) => ({
      // Na volta, a peça é lida ao contrário para as pontas continuarem encostando.
      tile: reversed ? ([tile[1], tile[0]] as Tile) : tile,
      index,
      double: isDouble(tile),
    }));
    return { reversed, cells: reversed ? cells.reverse() : cells };
  });
}
