import { describe, expect, it } from "vitest";
import type { Tile } from "@/lib/game";
import { applyOptimisticMove, roundToShow } from "./optimistic-move";
import type { PlayerRound } from "./player-round";

const NOW = new Date("2026-11-23T12:00:00.000Z");

function makeRound(overrides: Partial<PlayerRound["round"]> = {}, hand: Tile[] | null = [[6, 3], [2, 2], [1, 5]]): PlayerRound {
  return {
    match: { id: "m1", status: "playing", score: [0, 0], winnerTeam: null, forfeitSeat: null },
    previousRound: null,
    recentMoves: [{ id: 10, seat: 3, type: "play", tile: [6, 6], side: "left" }],
    hand,
    round: {
      id: "r1",
      matchId: "m1",
      number: 1,
      status: "playing",
      board: { tiles: [[6, 6]], openingTile: null },
      startingSeat: 3,
      currentSeat: 0,
      tileCounts: [3, 6, 6, 5],
      moveCount: 1,
      turnStartedAt: "2026-11-23T11:59:50.000Z",
      endReason: null,
      dominoType: null,
      winnerTeam: null,
      winnerSeat: null,
      points: 0,
      multiplier: 1,
      finalHands: null,
      ...overrides,
    },
  };
}

describe("applyOptimisticMove", () => {
  it("tira a peça da mão, põe na mesa e passa a vez", () => {
    const next = applyOptimisticMove(makeRound(), 0, { type: "play", tile: [6, 3], side: "right" }, NOW);
    expect(next).not.toBeNull();
    expect(next!.hand).toEqual([[2, 2], [1, 5]]);
    expect(next!.round.board.tiles).toEqual([[6, 6], [6, 3]]);
    expect(next!.round.currentSeat).toBe(1);
    expect(next!.round.moveCount).toBe(2);
    expect(next!.round.tileCounts).toEqual([2, 6, 6, 5]);
    expect(next!.round.turnStartedAt).toBe(NOW.toISOString());
    expect(next!.recentMoves[0]).toEqual({ id: -2, seat: 0, type: "play", tile: [6, 3], side: "right" });
    expect(next!.recentMoves).toHaveLength(2);
  });

  it("orienta a peça na ponta esquerda", () => {
    const next = applyOptimisticMove(makeRound(), 0, { type: "play", tile: [6, 3], side: "left" }, NOW);
    expect(next!.round.board.tiles).toEqual([[3, 6], [6, 6]]);
  });

  it("registra o passe de quem não tem peça", () => {
    const data = makeRound({}, [[2, 2], [1, 5]]);
    const next = applyOptimisticMove(data, 0, { type: "pass" }, NOW);
    expect(next!.hand).toEqual([[2, 2], [1, 5]]);
    expect(next!.round.board).toBe(data.round.board);
    expect(next!.round.currentSeat).toBe(1);
    expect(next!.recentMoves[0]).toEqual({ id: -2, seat: 0, type: "pass" });
  });

  it("guarda só as últimas jogadas", () => {
    const data = makeRound();
    data.recentMoves = [1, 2, 3, 4, 5].map((id) => ({ id, seat: 1 as const, type: "pass" as const }));
    const next = applyOptimisticMove(data, 0, { type: "play", tile: [6, 3], side: "right" }, NOW);
    expect(next!.recentMoves.map((move) => move.id)).toEqual([-2, 1, 2, 3, 4]);
  });

  it("na saída livre, o parceiro de quem bateu também pode abrir", () => {
    const data = makeRound({ board: { tiles: [], openingTile: null }, currentSeat: 2, startingSeat: 2, moveCount: 0 });
    const next = applyOptimisticMove(data, 0, { type: "play", tile: [2, 2], side: "right" }, NOW);
    expect(next!.round.board.tiles).toEqual([[2, 2]]);
    expect(next!.round.startingSeat).toBe(0);
    expect(next!.round.currentSeat).toBe(1);
    // Os adversários não podem.
    expect(applyOptimisticMove(data, 1, { type: "play", tile: [2, 2], side: "right" }, NOW)).toBeNull();
    // Com a saída obrigatória do 6|6, só quem está na vez.
    const opening = makeRound({ board: { tiles: [], openingTile: [6, 6] }, currentSeat: 2, moveCount: 0 });
    expect(applyOptimisticMove(opening, 0, { type: "play", tile: [6, 3], side: "right" }, NOW)).toBeNull();
  });

  it("na batida, mostra a rodada encerrada na hora, sem passar a vez", () => {
    const data = makeRound({ tileCounts: [1, 6, 6, 5], multiplier: 2 }, [[6, 3]]);
    const next = applyOptimisticMove(data, 0, { type: "play", tile: [6, 3], side: "right" }, NOW);
    expect(next!.hand).toEqual([]);
    expect(next!.round).toMatchObject({
      status: "finished",
      currentSeat: 0,
      endReason: "domino",
      dominoType: "simple",
      winnerTeam: 0,
      winnerSeat: 0,
      // Batida simples valendo 2x.
      points: 2,
      tileCounts: [0, 6, 6, 5],
      finalHands: null,
    });
    expect(next!.match.score).toEqual([2, 0]);
  });

  it("pontua a batida de bucha nas duas pontas", () => {
    const data = makeRound({ board: { tiles: [[2, 6], [6, 2]], openingTile: null } }, [[2, 2]]);
    const next = applyOptimisticMove(data, 0, { type: "play", tile: [2, 2], side: "left" }, NOW);
    expect(next!.round).toMatchObject({ dominoType: "double_both_ends", points: 4 });
  });

  it("no trancado, mostra a rodada encerrada sem vencedor", () => {
    const board = { tiles: [[0, 0], [0, 1], [1, 2], [2, 0], [0, 3], [3, 4], [4, 0], [0, 5], [5, 6]] as Tile[], openingTile: null };
    const data = makeRound({ board }, [[6, 0], [1, 1]]);
    const next = applyOptimisticMove(data, 0, { type: "play", tile: [6, 0], side: "right" }, NOW);
    expect(next!.round).toMatchObject({
      status: "finished",
      currentSeat: 0,
      endReason: "blocked",
      winnerTeam: null,
      winnerSeat: null,
      points: 0,
    });
    expect(next!.match.score).toEqual([0, 0]);
  });

  it("não aplica jogadas que o servidor recusaria", () => {
    const play = { type: "play" as const, tile: [6, 3] as Tile, side: "right" as const };
    expect(applyOptimisticMove(makeRound({ currentSeat: 1 }), 0, play, NOW)).toBeNull();
    expect(applyOptimisticMove(makeRound({ status: "finished" }), 0, play, NOW)).toBeNull();
    expect(applyOptimisticMove(makeRound({}, null), 0, play, NOW)).toBeNull();
    expect(applyOptimisticMove(makeRound(), 0, { ...play, tile: [4, 4] }, NOW)).toBeNull();
    expect(applyOptimisticMove(makeRound(), 0, { ...play, tile: [2, 2] }, NOW)).toBeNull();
    expect(applyOptimisticMove(makeRound(), 0, { type: "pass" }, NOW)).toBeNull();
  });
});

describe("roundToShow", () => {
  const server = makeRound();
  const optimistic = applyOptimisticMove(server, 0, { type: "play", tile: [6, 3], side: "right" }, NOW);

  it("mostra a jogada otimista até o servidor alcançá-la", () => {
    expect(roundToShow(server, optimistic)).toBe(optimistic);
    const caught = makeRound({ moveCount: 2, currentSeat: 1 });
    expect(roundToShow(caught, optimistic)).toBe(caught);
  });

  it("volta ao servidor se a rodada mudou ou acabou", () => {
    const newRound = makeRound({ id: "r2", moveCount: 0 });
    expect(roundToShow(newRound, optimistic)).toBe(newRound);
    const finished = makeRound({ status: "finished" });
    expect(roundToShow(finished, optimistic)).toBe(finished);
  });

  it("mostra o fim de rodada otimista até o servidor gravar a batida", () => {
    const beforeDomino = makeRound({}, [[6, 3]]);
    const domino = applyOptimisticMove(beforeDomino, 0, { type: "play", tile: [6, 3], side: "right" }, NOW);
    expect(roundToShow(beforeDomino, domino)).toBe(domino);
    // A próxima rodada já começou: o resumo vem da rodada anterior, do servidor.
    const nextRound = makeRound({ id: "r2", moveCount: 0 });
    expect(roundToShow(nextRound, domino)).toBe(nextRound);
  });

  it("sem estado otimista, mostra o do servidor", () => {
    expect(roundToShow(server, null)).toBe(server);
    expect(roundToShow(null, optimistic)).toBeNull();
  });
});
