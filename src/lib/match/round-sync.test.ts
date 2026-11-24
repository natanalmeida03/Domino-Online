import { describe, expect, it } from "vitest";
import { toPublicMatch, toPublicRound, type PlayerRound } from "./player-round";
import { applyRoundRow, newerRound } from "./round-sync";

const row = {
  id: "rodada-1",
  match_id: "partida-1",
  number: 1,
  status: "playing" as const,
  board: { tiles: [[6, 6]], openingTile: null },
  starting_seat: 0,
  current_seat: 1,
  tile_counts: [6, 7, 7, 7],
  move_count: 1,
  turn_started_at: "2026-11-24T12:00:00.000Z",
  end_reason: null,
  domino_type: null,
  winner_team: null,
  winner_seat: null,
  points: 0,
  multiplier: 1,
  final_hands: null,
};

const data: PlayerRound = {
  match: toPublicMatch({
    id: "partida-1",
    status: "playing",
    team0_score: 0,
    team1_score: 0,
    winner_team: null,
    forfeit_seat: null,
  }),
  round: toPublicRound(row),
  previousRound: null,
  recentMoves: [{ id: 1, seat: 0, type: "play", tile: [6, 6], side: "right" }],
  hand: [[0, 1], [2, 3]],
};

/** O lugar 1 (bot) jogou o 6|5: a vez passa para o lugar 2. */
const botPlayed = {
  ...row,
  board: { tiles: [[6, 6], [6, 5]], openingTile: null },
  current_seat: 2,
  tile_counts: [6, 6, 7, 7],
  move_count: 2,
};

describe("applyRoundRow", () => {
  it("aplica na hora a jogada de outro lugar, mantendo a mão e as jogadas recentes", () => {
    const next = applyRoundRow(data, botPlayed, 2);
    expect(next?.round.board.tiles).toEqual([[6, 6], [6, 5]]);
    expect(next?.round.currentSeat).toBe(2);
    expect(next?.round.moveCount).toBe(2);
    expect(next?.hand).toBe(data.hand);
    expect(next?.recentMoves).toBe(data.recentMoves);
  });

  it("espera a recarga quando a mão do próprio jogador mudou", () => {
    expect(applyRoundRow(data, botPlayed, 1)).toBeNull();
  });

  it("ignora linha mais antiga, de outra rodada ou inválida", () => {
    expect(applyRoundRow(data, row, 2)).toBeNull();
    expect(applyRoundRow(data, { ...botPlayed, id: "rodada-2" }, 2)).toBeNull();
    expect(applyRoundRow(data, { ...botPlayed, current_seat: 9 }, 2)).toBeNull();
    expect(applyRoundRow(data, null, 2)).toBeNull();
    expect(applyRoundRow(null, botPlayed, 2)).toBeNull();
  });
});

describe("newerRound", () => {
  const ahead = applyRoundRow(data, botPlayed, 2)!;

  it("descarta a recarga que ficou atrás de um evento já aplicado", () => {
    expect(newerRound(ahead, data)).toBe(ahead);
  });

  it("fica com a recarga quando ela alcançou o estado ou é de outra rodada", () => {
    const reloaded = { ...ahead, recentMoves: [] };
    expect(newerRound(ahead, reloaded)).toBe(reloaded);
    const nextRound = { ...data, round: { ...data.round, id: "rodada-2", moveCount: 0 } };
    expect(newerRound(ahead, nextRound)).toBe(nextRound);
    expect(newerRound(null, data)).toBe(data);
    expect(newerRound(ahead, null)).toBeNull();
  });
});
