import { describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { loadPlayerRound, parseBoard, parseTile, parseTiles, toPublicRound } from "./player-round";

const roundRow = {
  id: "rodada-1",
  match_id: "partida-1",
  number: 1,
  status: "playing" as const,
  board: { tiles: [], openingTile: [6, 6] },
  starting_seat: 2,
  current_seat: 2,
  tile_counts: [7, 7, 7, 7],
};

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
    });
    expect(() => toPublicRound({ ...roundRow, current_seat: 4 })).toThrow();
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
      };
      return builder;
    },
  };
  return { client: client as unknown as SupabaseClient<Database>, filters };
}

describe("loadPlayerRound", () => {
  it("carrega a rodada atual da mesa e só a mão do próprio jogador", async () => {
    const { client, filters } = fakeClient({
      matches: { id: "partida-1" },
      rounds: roundRow,
      hands: { tiles: [[0, 1], [6, 6]] },
    });

    const result = await loadPlayerRound(client, "mesa-1", "bia");

    expect(result?.round.currentSeat).toBe(2);
    expect(result?.hand).toEqual([[0, 1], [6, 6]]);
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
    const { client } = fakeClient({ matches: { id: "partida-1" }, rounds: roundRow });
    await expect(loadPlayerRound(client, "mesa-1", "bia")).resolves.toMatchObject({ hand: null });
  });
});
