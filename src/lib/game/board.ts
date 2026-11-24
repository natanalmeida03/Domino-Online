import { MAX_PIP, sameTile } from "./tiles";
import type { Board, Hand, Side, Tile, ValidMove } from "./types";

export function createBoard(openingTile: Tile | null = null): Board {
  return { tiles: [], openingTile };
}

/** Pontas da mesa `[esquerda, direita]`, ou `null` se a mesa está vazia. */
export function getEnds(board: Board): readonly [number, number] | null {
  if (board.tiles.length === 0) {
    return null;
  }
  return [board.tiles[0][0], board.tiles[board.tiles.length - 1][1]];
}

/** A peça encaixa na ponta indicada? Na mesa vazia, vale a regra da saída. */
export function fits(board: Board, tile: Tile, side: Side): boolean {
  const ends = getEnds(board);
  if (ends === null) {
    return board.openingTile === null || sameTile(board.openingTile, tile);
  }
  const end = side === "left" ? ends[0] : ends[1];
  return tile[0] === end || tile[1] === end;
}

/** Coloca a peça na ponta indicada. Lança erro se ela não encaixa. */
export function placeTile(board: Board, tile: Tile, side: Side): Board {
  if (!fits(board, tile, side)) {
    throw new Error(`A peça ${tile[0]}|${tile[1]} não encaixa na ponta ${side}.`);
  }
  const ends = getEnds(board);
  if (ends === null) {
    return { tiles: [tile], openingTile: null };
  }
  if (side === "left") {
    const oriented: Tile = tile[1] === ends[0] ? tile : [tile[1], tile[0]];
    return { ...board, tiles: [oriented, ...board.tiles], anchor: (board.anchor ?? 0) + 1 };
  }
  const oriented: Tile = tile[0] === ends[1] ? tile : [tile[1], tile[0]];
  return { ...board, tiles: [...board.tiles, oriented] };
}

/**
 * Jogadas possíveis para a mão. Na mesa vazia, cada peça aparece uma vez (lado `left`),
 * já que o lado não importa na saída.
 */
export function getValidMoves(hand: Hand, board: Board): ValidMove[] {
  const sides: readonly Side[] = board.tiles.length === 0 ? ["left"] : ["left", "right"];
  const moves: ValidMove[] = [];
  for (const tile of hand) {
    for (const side of sides) {
      if (fits(board, tile, side)) {
        moves.push({ tile, side });
      }
    }
  }
  return moves;
}

export function canPlay(hand: Hand, board: Board): boolean {
  return getValidMoves(hand, board).length > 0;
}

/**
 * A mesa está trancada só de olhar para ela: as duas pontas têm o mesmo número e as 7 peças
 * com esse número já estão na mesa. Como as 28 peças estão distribuídas, esse é o único
 * jeito de ninguém conseguir jogar (com pontas diferentes, sobraria peça de uma delas). Serve
 * para o cliente saber do trancado sem ver as mãos dos outros.
 */
export function isBoardLocked(board: Board): boolean {
  const ends = getEnds(board);
  if (ends === null || ends[0] !== ends[1]) return false;
  const pip = ends[0];
  const onBoard = board.tiles.filter((tile) => tile[0] === pip || tile[1] === pip).length;
  return onBoard === MAX_PIP + 1;
}
