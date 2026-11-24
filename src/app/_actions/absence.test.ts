import { beforeEach, describe, expect, it, vi } from "vitest";

import { abandonMatch, claimForfeit, heartbeat } from "./absence";

const ROOM_ID = "0b6f5f7e-6a43-4c55-9d1b-2f0c7a1e9b21";
const ANA = "11111111-1111-4111-8111-111111111111";
const BIA = "22222222-2222-4222-8222-222222222222";

const rpc = vi.fn();
const sessionUserId = vi.fn();
let member: { user_id: string } | null = null;

const admin = {
  rpc,
  from() {
    const builder = {
      select: () => builder,
      eq: () => builder,
      is: () => builder,
      maybeSingle: async () => ({ data: member, error: null }),
    };
    return builder;
  },
};

vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => admin }));
vi.mock("@/app/_actions/player-session", () => ({ sessionUserId: () => sessionUserId() }));

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  sessionUserId.mockResolvedValue(ANA);
  member = { user_id: ANA };
});

describe("heartbeat", () => {
  it("renova o sinal de vida de quem está na sessão", async () => {
    rpc.mockResolvedValue({ data: true, error: null });
    await expect(heartbeat(ROOM_ID)).resolves.toBe(true);
    expect(rpc).toHaveBeenCalledWith("touch_player", { p_room_id: ROOM_ID, p_user_id: ANA });
  });

  it("recusa mesa inválida ou sem sessão", async () => {
    await expect(heartbeat("abc")).resolves.toBe(false);
    sessionUserId.mockResolvedValue(null);
    await expect(heartbeat(ROOM_ID)).resolves.toBe(false);
    expect(rpc).not.toHaveBeenCalled();
  });
});

describe("abandonMatch", () => {
  it("dá W.O. contra a dupla de quem abandona, sem tempo mínimo", async () => {
    rpc.mockResolvedValue({ data: "ok", error: null });
    await expect(abandonMatch(ROOM_ID)).resolves.toEqual({ ok: true });
    expect(rpc).toHaveBeenCalledWith("forfeit_match", { p_room_id: ROOM_ID, p_user_id: ANA });
  });

  it("partida já encerrada", async () => {
    rpc.mockResolvedValue({ data: "no_match", error: null });
    await expect(abandonMatch(ROOM_ID)).resolves.toMatchObject({ ok: false, error: "no_match" });
  });

  it("erro do banco vira mensagem genérica", async () => {
    rpc.mockResolvedValue({ data: null, error: new Error("falhou") });
    await expect(abandonMatch(ROOM_ID)).resolves.toMatchObject({ ok: false, error: "unknown" });
  });
});

describe("claimForfeit", () => {
  it("pede o W.O. contra o ausente com o tempo mínimo de ausência", async () => {
    rpc.mockResolvedValue({ data: "ok", error: null });
    await expect(claimForfeit(ROOM_ID, BIA)).resolves.toEqual({ ok: true });
    expect(rpc).toHaveBeenCalledWith("forfeit_match", {
      p_room_id: ROOM_ID,
      p_user_id: BIA,
      p_absent_seconds: 180,
    });
  });

  it("o banco recusa se o jogador ainda deu sinal de vida há pouco", async () => {
    rpc.mockResolvedValue({ data: "not_absent", error: null });
    await expect(claimForfeit(ROOM_ID, BIA)).resolves.toMatchObject({ ok: false, error: "not_absent" });
  });

  it("só quem está na mesa pede, e nunca contra si mesmo", async () => {
    member = null;
    await expect(claimForfeit(ROOM_ID, BIA)).resolves.toMatchObject({ error: "not_member" });
    member = { user_id: ANA };
    await expect(claimForfeit(ROOM_ID, ANA)).resolves.toMatchObject({ error: "not_member" });
    expect(rpc).not.toHaveBeenCalled();
  });
});
