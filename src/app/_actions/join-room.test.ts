import { beforeEach, describe, expect, it, vi } from "vitest";

import { joinRoom } from "./join-room";

const rpc = vi.fn();
const resolvePlayerId = vi.fn();

vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({ rpc }) }));
vi.mock("@/app/_actions/player-session", () => ({
  resolvePlayerId: (_admin: unknown, savedName?: string) => resolvePlayerId(savedName),
}));

describe("joinRoom", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    resolvePlayerId.mockResolvedValue("jogador-1");
    rpc.mockResolvedValue({ data: [{ status: "joined", room_id: "mesa-1", seat: 1 }], error: null });
  });

  it("entra na mesa pelo código e chama a função atômica do banco", async () => {
    await expect(joinRoom("k7p-4xm")).resolves.toEqual({ ok: true, code: "K7P4XM" });
    expect(rpc).toHaveBeenCalledWith("join_room", { p_code: "K7P4XM", p_user_id: "jogador-1" });
  });

  it("aceita o link de convite inteiro", async () => {
    await expect(joinRoom("https://domino.exemplo.com/mesa/K7P4XM")).resolves.toEqual({
      ok: true,
      code: "K7P4XM",
    });
  });

  it("só confirma quando o jogador já está na mesa", async () => {
    rpc.mockResolvedValue({ data: [{ status: "already_member", room_id: "mesa-1", seat: 0 }], error: null });
    await expect(joinRoom("K7P4XM")).resolves.toEqual({ ok: true, code: "K7P4XM" });
  });

  it("recusa código em formato inválido sem ir ao banco", async () => {
    const result = await joinRoom("ABC10");
    expect(result).toMatchObject({ ok: false, reason: "invalid" });
    expect(rpc).not.toHaveBeenCalled();
    expect(resolvePlayerId).not.toHaveBeenCalled();
  });

  it("pede o nome quando não há sessão nem nome salvo", async () => {
    resolvePlayerId.mockResolvedValue(null);
    await expect(joinRoom("K7P4XM")).resolves.toEqual({ ok: false, reason: "no-session" });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("repassa o nome salvo para criar a sessão", async () => {
    await joinRoom("K7P4XM", "Lu");
    expect(resolvePlayerId).toHaveBeenCalledWith("Lu");
  });

  it.each([
    ["not_found", "not-found", "Mesa não encontrada"],
    ["full", "full", "Mesa cheia"],
    ["started", "started", "A partida já começou"],
    ["closed", "closed", "encerrada"],
  ])("traduz %s em uma mensagem clara", async (status, reason, message) => {
    rpc.mockResolvedValue({ data: [{ status, room_id: null, seat: null }], error: null });
    const result = await joinRoom("K7P4XM");
    expect(result).toMatchObject({ ok: false, reason });
    expect(result.ok === false && "error" in result && result.error).toContain(message);
  });

  it("devolve erro genérico quando o banco falha", async () => {
    rpc.mockResolvedValue({ data: null, error: { message: "boom" } });
    await expect(joinRoom("K7P4XM")).resolves.toMatchObject({ ok: false, reason: "error" });
  });
});
