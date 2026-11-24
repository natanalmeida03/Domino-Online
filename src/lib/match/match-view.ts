/**
 * Textos e contas da tela da partida, em funções puras: como a rodada terminou, o placar
 * do ponto de vista do jogador (Nós × Eles) e quem passou a vez desde a última peça.
 */

import {
  getEnds,
  getValidMoves,
  sameTile,
  type Board,
  type DominoType,
  type Hand,
  type MatchScore,
  type Seat,
  type Side,
  type Team,
  type Tile,
} from "@/lib/game";
import type { PublicRound, RecentMove } from "./player-round";

export const tileLabel = (tile: Tile) => `${tile[0]}|${tile[1]}`;

/** Nome da peça para leitores de tela: "Peça 6 e 3". */
export const tileName = (tile: Tile) => `Peça ${tile[0]} e ${tile[1]}`;

/** Lugares em volta da mesa vistos por quem joga: ele embaixo, o parceiro em frente. */
export type SeatPosition = "bottom" | "right" | "top" | "left";

/** Onde cada lugar aparece na tela. A vez passa para a direita (sentido anti-horário). */
export function seatsAround(viewerSeat: Seat): Record<SeatPosition, Seat> {
  const at = (offset: number) => ((viewerSeat + offset) % 4) as Seat;
  return { bottom: viewerSeat, right: at(1), top: at(2), left: at(3) };
}

/** Nome de quem está no lugar, ou "Você" para o próprio jogador. */
export function seatName(
  players: readonly { userId: string; seat: number; name: string }[],
  viewerId: string,
  seat: Seat,
): string {
  const player = players.find((p) => p.seat === seat);
  if (!player) return `Lugar ${seat + 1}`;
  return player.userId === viewerId ? "Você" : player.name;
}

const DOMINO_LABELS: Readonly<Record<DominoType, string>> = {
  simple: "Batida simples",
  double: "Batida de bucha",
  both_ends: "Batida nas duas pontas",
  double_both_ends: "Batida de bucha nas duas pontas",
};

/** Como a rodada terminou, para o resumo. */
export function describeRoundEnd(round: Pick<PublicRound, "endReason" | "dominoType">): string {
  if (round.endReason === "blocked") return "Jogo trancado";
  if (round.endReason === "domino" && round.dominoType) return DOMINO_LABELS[round.dominoType];
  return "Rodada em andamento";
}

/** Valor da rodada: "2x", "4x"... */
export function multiplierLabel(multiplier: number): string {
  return `${multiplier}x`;
}

export function pointsLabel(points: number): string {
  return points === 1 ? "1 ponto" : `${points} pontos`;
}

/** Placar do ponto de vista de quem está jogando. */
export function scoreFor(score: MatchScore, viewerTeam: Team): { us: number; them: number } {
  return { us: score[viewerTeam], them: score[viewerTeam === 0 ? 1 : 0] };
}

/** Quem passou a vez desde a última peça jogada, do primeiro ao último. */
export function passesSinceLastPlay(
  recentMoves: readonly Pick<RecentMove, "seat" | "type">[],
): Seat[] {
  const seats: Seat[] = [];
  for (const move of recentMoves) {
    if (move.type !== "pass") break;
    seats.unshift(move.seat);
  }
  return seats;
}

/**
 * Pontas em que a peça pode ser jogada. Se as duas pontas dão no mesmo (mesa vazia, pontas
 * iguais ou a última peça da mão, que bate e encerra a rodada do mesmo jeito), devolve uma só,
 * para não perguntar à toa.
 */
export function sidesFor(hand: Hand, board: Board, tile: Tile): Side[] {
  const sides = getValidMoves(hand, board)
    .filter((move) => sameTile(move.tile, tile))
    .map((move) => move.side);
  const ends = getEnds(board);
  if (sides.length === 2 && ends !== null && ends[0] === ends[1]) return ["left"];
  if (sides.length === 2 && hand.length === 1) return ["left"];
  return sides;
}

/** Valores da peça para leitores de tela, sem a palavra "Peça": "6 e 3". */
export const tilePips = (tile: Tile) => `${tile[0]} e ${tile[1]}`;

/** Lugar do parceiro: o que fica em frente. */
export const partnerSeat = (seat: Seat) => ((seat + 2) % 4) as Seat;

/** Linha do registro das últimas jogadas: o texto e, se foi jogada, a peça. */
export type MoveLogLine = {
  /** "Rafa jogou" (a peça vem depois, em imagem) ou "Bia passou". */
  text: string;
  /** Peça jogada, ou `null` no passe. */
  tile: Tile | null;
  /** A jogada é do parceiro de quem está vendo, para destacar. */
  partner: boolean;
};

/** Linha do registro das últimas jogadas, do ponto de vista de quem está no lugar `viewerSeat`. */
export function describeMove(move: RecentMove, name: string, viewerSeat: Seat): MoveLogLine {
  const partner = move.seat === partnerSeat(viewerSeat);
  if (move.type === "pass") return { text: `${name} passou`, tile: null, partner };
  return { text: `${name} jogou`, tile: move.tile, partner };
}
