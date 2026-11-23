import { beforeEach, describe, expect, it, vi } from "vitest";

import type { RoomView } from "./room-view";
import {
  getRoomView,
  leaveRoom,
  movePlayer,
  removePlayer,
  setReady,
  startMatch,
  updateRules,
} from "./waiting-room";
import type { RoomPlayer, WaitingRoomState } from "@/lib/room/waiting-room";

type Result = { data?: unknown; error: { code?: string; message?: string } | null };
type Call = { table: string; op: string; payload?: unknown; filters: [string, string, unknown][] };

const calls: Call[] = [];
let updateResult: Result = { data: null, error: null };

function query(table: string, op: string, payload?: unknown) {
  const call: Call = { table, op, payload, filters: [] };
  calls.push(call);
  const builder = {
    eq: (column: string, value: unknown) => (call.filters.push(["eq", column, value]), builder),
    is: (column: string, value: unknown) => (call.filters.push(["is", column, value]), builder),
    then: (resolve: (value: Result) => unknown, reject: (reason: unknown) => unknown) =>
      Promise.resolve(updateResult).then(resolve, reject),
  };
  return builder;
}

const rpc = vi.fn();
const admin = {
  rpc,
  from: (table: string) => ({ update: (payload: unknown) => query(table, "update", payload) }),
};

const loadRoomView = vi.fn();
const sessionUserId = vi.fn();

vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => admin }));
vi.mock("@/app/_actions/player-session", () => ({ sessionUserId: () => sessionUserId() }));
vi.mock("@/app/_actions/room-view", () => ({
  loadRoomView: (_admin: unknown, code: string, viewerId: string | null) =>
    loadRoomView(code, viewerId),
}));

function player(userId: string, seat: number, isReady = false): RoomPlayer {
  return { userId, name: userId, seat, team: (seat % 2) as 0 | 1, isReady, isConnected: true };
}

function waiting(viewerId: string, players: RoomPlayer[], hostId = "host"): RoomView {
  const room: WaitingRoomState = {
    code: "K7P4XM",
    name: "Mesa de host",
    hostId,
    visibility: "private",
    rules: { format: "pairs", targetScore: 4, turnTime: 30 },
    players,
  };
  return { kind: "waiting", roomId: "mesa-1", viewerId, room };
}

const threePlayers = [player("host", 0), player("rafa", 1), player("lu", 2)];
const fullReady = [player("host", 0, true), player("rafa", 1, true), player("lu", 2, true), player("bia", 3, true)];

const updatesTo = (table: string) => calls.filter((c) => c.table === table && c.op === "update");

describe("ações da sala de espera", () => {
  beforeEach(() => {
    calls.length = 0;
    updateResult = { data: null, error: null };
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    sessionUserId.mockResolvedValue("host");
    rpc.mockResolvedValue({ data: null, error: null });
    loadRoomView.mockImplementation(async (_code: string, viewerId: string) =>
      waiting(viewerId, threePlayers),
    );
  });

  it("getRoomView devolve a mesa para o jogador da sessão", async () => {
    await expect(getRoomView("K7P4XM")).resolves.toMatchObject({ kind: "waiting", viewerId: "host" });
    expect(loadRoomView).toHaveBeenCalledWith("K7P4XM", "host");
  });

  it("getRoomView trata código inválido como mesa inexistente", async () => {
    await expect(getRoomView("nope")).resolves.toEqual({ kind: "not-found" });
    expect(loadRoomView).not.toHaveBeenCalled();
  });

  it("setReady marca só o próprio jogador", async () => {
    sessionUserId.mockResolvedValue("rafa");
    const result = await setReady("K7P4XM", true);

    expect(result.error).toBeUndefined();
    expect(updatesTo("room_players")[0]).toMatchObject({
      payload: { is_ready: true },
      filters: [
        ["eq", "room_id", "mesa-1"],
        ["eq", "user_id", "rafa"],
        ["is", "left_at", null],
      ],
    });
  });

  it("não faz nada quando o jogador não está mais na mesa", async () => {
    loadRoomView.mockResolvedValue({ kind: "outsider" });
    await expect(setReady("K7P4XM", true)).resolves.toEqual({ view: { kind: "outsider" } });
    expect(calls).toHaveLength(0);
  });

  it("movePlayer leva o jogador para o lugar livre do outro time", async () => {
    sessionUserId.mockResolvedValue("lu");
    await movePlayer("K7P4XM", "lu", 1);
    expect(updatesTo("room_players")[0].payload).toEqual({ seat: 3 });
  });

  it("movePlayer impede mover outro jogador sem ser anfitrião", async () => {
    sessionUserId.mockResolvedValue("rafa");
    const result = await movePlayer("K7P4XM", "lu", 1);
    expect(result.error).toMatch(/anfitrião/);
    expect(calls).toHaveLength(0);
  });

  it("movePlayer avisa quando o lugar acabou de ser ocupado", async () => {
    updateResult = { error: { code: "23505" } };
    const result = await movePlayer("K7P4XM", "lu", 1);
    expect(result.error).toMatch(/ocupado/);
  });

  it("removePlayer usa leave_room e só vale para o anfitrião", async () => {
    await removePlayer("K7P4XM", "rafa");
    expect(rpc).toHaveBeenCalledWith("leave_room", { p_room_id: "mesa-1", p_user_id: "rafa" });

    rpc.mockClear();
    sessionUserId.mockResolvedValue("lu");
    const result = await removePlayer("K7P4XM", "rafa");
    expect(result.error).toMatch(/anfitrião/);
    expect(rpc).not.toHaveBeenCalledWith("leave_room", expect.anything());
  });

  it("updateRules salva as regras normalizadas", async () => {
    await updateRules("K7P4XM", { format: "pairs", targetScore: 50, turnTime: null });
    expect(updatesTo("rooms")[0].payload).toMatchObject({
      max_players: 4,
      target_score: 20,
      turn_time: null,
    });
  });

  it("updateRules recusa formato em que os jogadores não cabem", async () => {
    const result = await updateRules("K7P4XM", { format: "solo", targetScore: 4, turnTime: 30 });
    expect(result.error).toMatch(/não cabem/);
    expect(calls).toHaveLength(0);
  });

  it("updateRules reacomoda os jogadores ao passar para o individual", async () => {
    loadRoomView.mockResolvedValue(waiting("host", [player("host", 2), player("rafa", 3)]));
    await updateRules("K7P4XM", { format: "solo", targetScore: 4, turnTime: 30 });

    expect(updatesTo("room_players").map((c) => c.payload)).toEqual([{ seat: 0 }, { seat: 1 }]);
    expect(updatesTo("rooms")[0].payload).toMatchObject({ max_players: 2 });
  });

  it("updateRules só vale para o anfitrião", async () => {
    sessionUserId.mockResolvedValue("lu");
    const result = await updateRules("K7P4XM", { format: "pairs", targetScore: 6, turnTime: 30 });
    expect(result.error).toMatch(/anfitrião/);
    expect(calls).toHaveLength(0);
  });

  it("startMatch só começa com a mesa completa e todos prontos", async () => {
    const result = await startMatch("K7P4XM");
    expect(result.error).toMatch(/Aguardando mais 1 jogador/);
    expect(calls).toHaveLength(0);
  });

  it("startMatch só vale para o anfitrião", async () => {
    sessionUserId.mockResolvedValue("lu");
    loadRoomView.mockResolvedValue(waiting("lu", fullReady));
    const result = await startMatch("K7P4XM");
    expect(result.error).toMatch(/anfitrião/);
    expect(calls).toHaveLength(0);
  });

  it("startMatch passa a mesa para playing", async () => {
    loadRoomView
      .mockResolvedValueOnce(waiting("host", fullReady))
      .mockResolvedValueOnce({ kind: "playing" });

    await expect(startMatch("K7P4XM")).resolves.toEqual({ view: { kind: "playing" } });
    expect(updatesTo("rooms")[0]).toMatchObject({
      payload: { status: "playing" },
      filters: [
        ["eq", "id", "mesa-1"],
        ["eq", "status", "waiting"],
      ],
    });
  });

  it("devolve erro genérico quando o banco falha", async () => {
    updateResult = { error: { message: "boom" } };
    const result = await setReady("K7P4XM", true);
    expect(result.error).toMatch(/Não foi possível/);
    expect(result.view.kind).toBe("waiting");
  });

  it("leaveRoom tira o próprio jogador com leave_room", async () => {
    sessionUserId.mockResolvedValue("lu");
    await expect(leaveRoom("K7P4XM")).resolves.toEqual({ ok: true });
    expect(rpc).toHaveBeenCalledWith("leave_room", { p_room_id: "mesa-1", p_user_id: "lu" });
  });
});
