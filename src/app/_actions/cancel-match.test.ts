import { beforeEach, describe, expect, it, vi } from "vitest";

import { cancelMatch } from "./cancel-match";

const ROOM_ID = "0b6f5f7e-6a43-4c55-9d1b-2f0c7a1e9b21";
const ANA = "11111111-1111-4111-8111-111111111111";

const rpc = vi.fn();
const sessionUserId = vi.fn();

vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({ rpc }) }));
vi.mock("@/app/_actions/player-session", () => ({ sessionUserId: () => sessionUserId() }));

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  sessionUserId.mockResolvedValue(ANA);
});

describe("cancelMatch", () => {
  it("cancela e volta a mesa para a sala de espera", async () => {
    rpc.mockResolvedValue({ data: "waiting", error: null });
    await expect(cancelMatch(ROOM_ID, "waiting")).resolves.toEqual({ ok: true, room: "waiting" });
    expect(rpc).toHaveBeenCalledWith("cancel_match", {
      p_room_id: ROOM_ID,
      p_user_id: ANA,
      p_close_room: false,
    });
  });

  it("cancela e encerra a mesa", async () => {
    rpc.mockResolvedValue({ data: "closed", error: null });
    await expect(cancelMatch(ROOM_ID, "close")).resolves.toEqual({ ok: true, room: "closed" });
    expect(rpc).toHaveBeenCalledWith("cancel_match", {
      p_room_id: ROOM_ID,
      p_user_id: ANA,
      p_close_room: true,
    });
  });

  it("recusa quem não é o anfitrião", async () => {
    rpc.mockResolvedValue({ data: "not_host", error: null });
    await expect(cancelMatch(ROOM_ID, "waiting")).resolves.toMatchObject({ ok: false, error: "not_host" });
  });

  it("partida já encerrada", async () => {
    rpc.mockResolvedValue({ data: "no_match", error: null });
    await expect(cancelMatch(ROOM_ID, "close")).resolves.toMatchObject({ ok: false, error: "no_match" });
  });

  it("recusa mesa inválida ou sem sessão sem chamar o banco", async () => {
    await expect(cancelMatch("abc", "waiting")).resolves.toMatchObject({ ok: false, error: "not_host" });
    sessionUserId.mockResolvedValue(null);
    await expect(cancelMatch(ROOM_ID, "waiting")).resolves.toMatchObject({ ok: false, error: "not_host" });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("erro do banco vira mensagem genérica", async () => {
    rpc.mockResolvedValue({ data: null, error: new Error("falhou") });
    await expect(cancelMatch(ROOM_ID, "waiting")).resolves.toMatchObject({ ok: false, error: "unknown" });
  });
});
