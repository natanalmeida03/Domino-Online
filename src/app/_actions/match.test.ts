import { beforeEach, describe, expect, it, vi } from "vitest";

import { startNextRound } from "./match";

const MATCH_ID = "6f1c1e8e-2f6b-4a59-9d1d-3a5a1f0b2c11";

type Row = Record<string, unknown> | null;

let tables: Record<string, Row> = {};
const rpc = vi.fn();
const sessionUserId = vi.fn();

const admin = {
  rpc,
  from(table: string) {
    const builder = {
      select: () => builder,
      eq: () => builder,
      is: () => builder,
      order: () => builder,
      limit: () => builder,
      maybeSingle: async () => ({ data: tables[table] ?? null, error: null }),
    };
    return builder;
  },
};

vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => admin }));
vi.mock("@/app/_actions/player-session", () => ({ sessionUserId: () => sessionUserId() }));

function nextRoundArgs() {
  const call = rpc.mock.calls.find(([fn]) => fn === "start_next_round");
  if (!call) throw new Error("start_next_round não foi chamada");
  return call[1] as { p_match_id: string; p_hands: [number, number][][]; p_starting_seat: number };
}

describe("startNextRound", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    sessionUserId.mockResolvedValue("bia");
    tables = {
      matches: { room_id: "mesa-1", status: "playing" },
      room_players: { seat: 3 },
      rounds: { id: "r1", status: "finished", winner_seat: 1 },
    };
    rpc.mockResolvedValue({ data: [{ status: "started", round_id: "r2" }], error: null });
  });

  it("distribui de novo e faz sair quem venceu a rodada anterior", async () => {
    await expect(startNextRound(MATCH_ID)).resolves.toEqual({ ok: true, roundId: "r2" });

    const args = nextRoundArgs();
    expect(args.p_match_id).toBe(MATCH_ID);
    expect(args.p_starting_seat).toBe(1);
    expect(args.p_hands.map((hand) => hand.length)).toEqual([7, 7, 7, 7]);
    expect(new Set(args.p_hands.flat().map(([a, b]) => `${a}|${b}`)).size).toBe(28);
  });

  it("depois de um trancado empatado sai quem tem o 6|6", async () => {
    tables.rounds = { id: "r1", status: "finished", winner_seat: null };
    await startNextRound(MATCH_ID);

    const { p_hands, p_starting_seat } = nextRoundArgs();
    expect(p_hands[p_starting_seat]).toContainEqual([6, 6]);
  });

  it("devolve a rodada em andamento sem distribuir de novo", async () => {
    tables.rounds = { id: "r1", status: "playing", winner_seat: null };
    await expect(startNextRound(MATCH_ID)).resolves.toEqual({ ok: true, roundId: "r1" });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("chamadas ao mesmo tempo recebem a mesma rodada", async () => {
    rpc.mockResolvedValue({ data: [{ status: "round_in_progress", round_id: "r2" }], error: null });
    await expect(startNextRound(MATCH_ID)).resolves.toEqual({ ok: true, roundId: "r2" });
  });

  it("só vale para quem está na mesa", async () => {
    tables.room_players = null;
    const result = await startNextRound(MATCH_ID);
    expect(result).toEqual({ ok: false, error: "Você não está nesta partida." });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("não começa rodada em partida encerrada", async () => {
    tables.matches = { room_id: "mesa-1", status: "finished" };
    await expect(startNextRound(MATCH_ID)).resolves.toMatchObject({ ok: false });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("recusa id inválido e jogador sem sessão", async () => {
    await expect(startNextRound("x")).resolves.toMatchObject({ ok: false });
    sessionUserId.mockResolvedValue(null);
    await expect(startNextRound(MATCH_ID)).resolves.toMatchObject({ ok: false });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("trata falha do banco como erro genérico", async () => {
    rpc.mockResolvedValue({ data: null, error: { message: "boom" } });
    await expect(startNextRound(MATCH_ID)).resolves.toEqual({
      ok: false,
      error: "Não foi possível começar a próxima rodada. Tente de novo.",
    });
  });
});
