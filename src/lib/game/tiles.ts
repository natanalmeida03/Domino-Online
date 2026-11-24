import type { Hand, Seat, Team, Tile } from "./types";

export const MAX_PIP = 6;
export const PLAYER_COUNT = 4;
export const HAND_SIZE = 7;

/** Carroção de seis: quem tem essa peça sai na primeira rodada. */
export const DOUBLE_SIX: Tile = [6, 6];

/** Cria as 28 peças do duplo-seis, normalizadas como `[menor, maior]`. */
export function createDeck(): Tile[] {
  const deck: Tile[] = [];
  for (let a = 0; a <= MAX_PIP; a++) {
    for (let b = a; b <= MAX_PIP; b++) {
      deck.push([a, b]);
    }
  }
  return deck;
}

export function isDouble(tile: Tile): boolean {
  return tile[0] === tile[1];
}

/** Compara duas peças sem considerar a orientação (3|5 é a mesma peça que 5|3). */
export function sameTile(x: Tile, y: Tile): boolean {
  return (x[0] === y[0] && x[1] === y[1]) || (x[0] === y[1] && x[1] === y[0]);
}

export function pipCount(tile: Tile): number {
  return tile[0] + tile[1];
}

/** Soma dos pontos das peças de uma mão (usada no jogo trancado). */
export function handPoints(hand: Hand): number {
  return hand.reduce((sum, tile) => sum + pipCount(tile), 0);
}

export function countDoubles(hand: Hand): number {
  return hand.filter(isDouble).length;
}

export function teamOf(seat: Seat): Team {
  return (seat % 2) as Team;
}

export function nextSeat(seat: Seat): Seat {
  return ((seat + 1) % PLAYER_COUNT) as Seat;
}

/** Parceiro de dupla, sentado em frente: 0 e 2, 1 e 3. */
export function partnerOf(seat: Seat): Seat {
  return ((seat + 2) % PLAYER_COUNT) as Seat;
}
