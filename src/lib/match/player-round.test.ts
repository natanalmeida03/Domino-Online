import { describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import {
  loadPlayerRound,
  parseBoard,
  parseTile,
  parseTiles,
  toPublicMatch,
  toPublicRound,
} from "./player-round";

const roundRow = {
  id: "rodada-1",
  match_id: "partida-1",
  number: 1,
  status: "playing" as const,
  board: { tiles: [], openingTile: [6, 6] },
  starting_seat: 2,
  current_seat: 2,
  tile_counts: [7, 7, 7, 7],
  move_count: 0,
  turn_started_at: "2026-11-23T12:00:00.000Z",
  end_reason: null,
  domino_type: null,
  winner_team: null,
  winner_seat: null,
  points: 0,
  multiplier: 1,
  final_hands: null,
};

const finishedRow = {
  ...roundRow,
  id: "rodada-0",
  number: 1,
  status: "finished" as const,
  end_reason: "domino" as const,
  domino_type: "double" as const,
  winner_team: 1,
  winner_seat: 3,
  points: 2,
  final_hands: [[[0, 1]], [[2, 2]], [[3, 4]], []],
};

const matchRow = { id: "partida-1", status: "playing" as const, team0_score: 1, team1_score: 2, winner_team: null, forfeit_seat: null };

describe("conversão das linhas do banco", () => {
  it("aceita só peças [a, b] com valores de 0 a 6", () => {
    expect(parseTile([3, 5])).toEqual([3, 5]);
    expect(() => parseTile([3, 7])).toThrow();
    expect(() => parseTile([1.5, 2])).toThrow();
    expect(() => parseTile([1])).toThrow();
    expect(() => parseTile("6|6")).toThrow();
    expect(() => parseTiles({ tiles: [] })).toThrow();
  });

  it("lê a mesa com a peça obrigatória da saída", () => {
    expect(parseBoard({ tiles: [[6, 6], [6, 2]], openingTile: null })).toEqual({
      tiles: [[6, 6], [6, 2]],
      openingTile: null,
    });
    expect(parseBoard({ tiles: [], openingTile: [6, 6] }).openingTile).toEqual([6, 6]);
    expect(() => parseBoard([])).toThrow();
  });

  it("monta o estado público da rodada", () => {
    expect(toPublicRound(roundRow)).toEqual({
      id: "rodada-1",
      matchId: "partida-1",
      number: 1,
      status: "playing",
      board: { tiles: [], openingTile: [6, 6] },
      startingSeat: 2,
      currentSeat: 2,
      tileCounts: [7, 7, 7, 7],
      moveCount: 0,
      turnStartedAt: "2026-11-23T12:00:00.000Z",
      endReason: null,
      dominoType: null,
      winnerTeam: null,
      winnerSeat: null,
      points: 0,
      multiplier: 1,
      finalHands: null,
    });
    expect(() => toPublicRound({ ...roundRow, current_seat: 4 })).toThrow();
  });

  it("lê como a rodada terminou e as peças que sobraram", () => {
    expect(toPublicRound(finishedRow)).toMatchObject({
      status: "finished",
      endReason: "domino",
      dominoType: "double",
      winnerTeam: 1,
      winnerSeat: 3,
      points: 2,
      finalHands: [[[0, 1]], [[2, 2]], [[3, 4]], []],
    });
    expect(() => toPublicRound({ ...finishedRow, winner_team: 2 })).toThrow();
  });

  it("monta o placar da partida", () => {
    expect(toPublicMatch({ ...matchRow, status: "finished", winner_team: 1 })).toEqual({
      id: "partida-1",
      status: "finished",
      score: [1, 2],
      winnerTeam: 1,
      forfeitSeat: null,
    });
  });

  it("guarda quem abandonou a partida no W.O.", () => {
    expect(
      toPublicMatch({ ...matchRow, status: "finished", winner_team: 0, forfeit_seat: 3 }),
    ).toMatchObject({ winnerTeam: 0, forfeitSeat: 3 });
    expect(() => toPublicMatch({ ...matchRow, forfeit_seat: 4 })).toThrow();
  });
});

type Filter = [string, unknown];

/** Cliente falso: devolve o resultado de cada tabela e guarda os filtros usados. */
function fakeClient(results: Record<string, unknown>) {
  const filters: Record<string, Filter[]> = {};
  const client = {
    from(table: string) {
      filters[table] = [];
      const builder = {
        select: () => builder,
        eq: (column: string, value: unknown) => (filters[table].push([column, value]), builder),
        order: () => builder,
        limit: () => builder,
        maybeSingle: async () => ({ data: results[table] ?? null, error: null }),
        then: (resolve: (value: unknown) => void) =>
          resolve({ data: results[table] ?? [], error: null }),
      };
      return builder;
    },
  };
  return { client: client as unknown as SupabaseClient<Database>, filters };
}

describe("loadPlayerRound", () => {
  it("carrega a rodada atual da mesa e só a mão do próprio jogador", async () => {
    const { client, filters } = fakeClient({
      matches: matchRow,
      rounds: [roundRow, finishedRow],
      hands: { tiles: [[0, 1], [6, 6]] },
      moves: [
        { id: 12, seat: 1, type: "pass", tile: null, side: null },
        { id: 11, seat: 0, type: "play", tile: [6, 3], side: "right" },
      ],
    });

    const result = await loadPlayerRound(client, "mesa-1", "bia");

    expect(result?.round.currentSeat).toBe(2);
    expect(result?.hand).toEqual([[0, 1], [6, 6]]);
    expect(result?.match.score).toEqual([1, 2]);
    expect(result?.previousRound?.id).toBe("rodada-0");
    expect(result?.recentMoves).toEqual([
      { id: 12, seat: 1, type: "pass" },
      { id: 11, seat: 0, type: "play", tile: [6, 3], side: "right" },
    ]);
    expect(filters.moves).toEqual([["round_id", "rodada-1"]]);
    expect(filters.matches).toEqual([["room_id", "mesa-1"]]);
    expect(filters.rounds).toEqual([["match_id", "partida-1"]]);
    expect(filters.hands).toEqual([
      ["round_id", "rodada-1"],
      ["user_id", "bia"],
    ]);
  });

  it("devolve null enquanto a mesa não tem partida", async () => {
    const { client } = fakeClient({});
    await expect(loadPlayerRound(client, "mesa-1", "bia")).resolves.toBeNull();
  });

  it("devolve a rodada sem mão quando o RLS não mostra nenhuma", async () => {
    const { client } = fakeClient({ matches: matchRow, rounds: [roundRow] });
    await expect(loadPlayerRound(client, "mesa-1", "bia")).resolves.toMatchObject({ hand: null });
  });
});
