import { beforeEach, describe, expect, it, vi } from "vitest";

import type { RoomView } from "./room-view";
import {
  addBot,
  getRoomView,
  leaveRoom,
  movePlayer,
  playAgain,
  removePlayer,
  setBotLevel,
  setReady,
  startMatch,
  swapPlayers,
  updateRules,
} from "./waiting-room";
import { BOT_NAMES } from "@/lib/game/bot";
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
    not: (column: string, op: string, value: unknown) => (
      call.filters.push(["not", `${column} ${op}`, value]), builder
    ),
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

  it("swapPlayers troca dois jogadores de lugar com swap_players, mesmo com a mesa cheia", async () => {
    loadRoomView.mockResolvedValue(waiting("host", fullReady));
    rpc.mockResolvedValue({ data: "ok", error: null });
    const result = await swapPlayers("K7P4XM", "lu", "bia");

    expect(result.error).toBeUndefined();
    expect(rpc).toHaveBeenCalledWith("swap_players", {
      p_room_id: "mesa-1",
      p_user_id: "host",
      p_first_key: "lu",
      p_second_key: "bia",
    });
    expect(calls).toHaveLength(0);
  });

  it("swapPlayers só vale para o anfitrião e entre times diferentes", async () => {
    loadRoomView.mockImplementation(async (_code: string, viewerId: string) =>
      waiting(viewerId, fullReady),
    );
    sessionUserId.mockResolvedValue("lu");
    expect((await swapPlayers("K7P4XM", "lu", "bia")).error).toMatch(/anfitrião/);

    sessionUserId.mockResolvedValue("host");
    expect((await swapPlayers("K7P4XM", "host", "lu")).error).toMatch(/times diferentes/);
    expect(rpc).not.toHaveBeenCalledWith("swap_players", expect.anything());
  });

  it("swapPlayers avisa quando a mesa mudou antes da troca", async () => {
    loadRoomView.mockResolvedValue(waiting("host", fullReady));
    rpc.mockResolvedValue({ data: "not_member", error: null });
    expect((await swapPlayers("K7P4XM", "lu", "bia")).error).toMatch(/mesa mudou/);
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

  it("updateRules mantém a mesa sempre em duplas", async () => {
    const result = await updateRules("K7P4XM", { format: "solo", targetScore: 4, turnTime: 30 });
    expect(result.error).toBeUndefined();
    expect(updatesTo("room_players")).toHaveLength(0);
    expect(updatesTo("rooms")[0].payload).toMatchObject({ max_players: 4 });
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

  it("startMatch distribui as peças no servidor e chama start_match", async () => {
    const playing = { kind: "playing", roomId: "mesa-1", viewerId: "host", players: [] };
    loadRoomView.mockResolvedValueOnce(waiting("host", fullReady)).mockResolvedValueOnce(playing);
    rpc.mockResolvedValue({ data: [{ status: "started", match_id: "p1", round_id: "r1" }], error: null });

    await expect(startMatch("K7P4XM")).resolves.toEqual({ view: playing, error: undefined });

    const [name, args] = rpc.mock.calls.find(([fn]) => fn === "start_match")!;
    expect(name).toBe("start_match");
    expect(args).toMatchObject({ p_room_id: "mesa-1", p_user_id: "host" });

    const hands = args.p_hands as [number, number][][];
    const tiles = hands.flat().map(([a, b]) => `${a}|${b}`);
    expect(hands.map((hand) => hand.length)).toEqual([7, 7, 7, 7]);
    expect(new Set(tiles).size).toBe(28);
    expect(hands.every((hand) => hand.filter(([a, b]) => a === b).length <= 5)).toBe(true);
    expect(tiles.slice(args.p_starting_seat * 7, args.p_starting_seat * 7 + 7)).toContain("6|6");
  });

  it("startMatch vale como o pronto do anfitrião", async () => {
    const hostNotReady = fullReady.map((p) => (p.userId === "host" ? { ...p, isReady: false } : p));
    loadRoomView.mockResolvedValue(waiting("host", hostNotReady));
    rpc.mockResolvedValue({ data: [{ status: "started" }], error: null });

    const result = await startMatch("K7P4XM");

    expect(result.error).toBeUndefined();
    expect(updatesTo("room_players")).toEqual([
      expect.objectContaining({
        payload: { is_ready: true },
        filters: expect.arrayContaining([["eq", "user_id", "host"]]),
      }),
    ]);
    expect(rpc).toHaveBeenCalledWith("start_match", expect.objectContaining({ p_user_id: "host" }));
  });

  it("startMatch usa aleatoriedade criptográfica", async () => {
    const spy = vi.spyOn(crypto, "getRandomValues");
    loadRoomView.mockResolvedValue(waiting("host", fullReady));
    rpc.mockResolvedValue({ data: [{ status: "started" }], error: null });

    await startMatch("K7P4XM");
    expect(spy).toHaveBeenCalled();
    spy.mockRestore();
  });

  it("startMatch não acusa erro quando outro pedido já começou a partida", async () => {
    loadRoomView.mockResolvedValue(waiting("host", fullReady));
    rpc.mockResolvedValue({ data: [{ status: "not_waiting" }], error: null });
    const result = await startMatch("K7P4XM");
    expect(result.error).toBeUndefined();
  });

  it("startMatch avisa quando a mesa mudou antes de começar", async () => {
    loadRoomView.mockResolvedValue(waiting("host", fullReady));
    rpc.mockResolvedValue({ data: [{ status: "not_ready" }], error: null });
    const result = await startMatch("K7P4XM");
    expect(result.error).toMatch(/a mesa mudou/);
  });

  it("startMatch trata resposta inesperada do banco como erro genérico", async () => {
    loadRoomView.mockResolvedValue(waiting("host", fullReady));
    rpc.mockResolvedValue({ data: [{ status: "invalid_deal" }], error: null });
    const result = await startMatch("K7P4XM");
    expect(result.error).toMatch(/Não foi possível/);
  });

  it("startMatch só joga em duplas", async () => {
    const view = waiting("host", [player("host", 0, true), player("rafa", 1, true)]);
    if (view.kind === "waiting") view.room.rules.format = "solo";
    loadRoomView.mockResolvedValue(view);

    const result = await startMatch("K7P4XM");
    expect(result.error).toMatch(/sempre em duplas/);
    expect(rpc).not.toHaveBeenCalledWith("start_match", expect.anything());
  });

  it("playAgain marca o jogador como pronto e espera os outros", async () => {
    sessionUserId.mockResolvedValue("lu");
    const notAllReady = [player("host", 0), player("rafa", 1, true), player("lu", 2, true), player("bia", 3)];
    loadRoomView.mockResolvedValue(waiting("lu", notAllReady));

    await playAgain("K7P4XM");

    expect(updatesTo("room_players")[0]).toMatchObject({
      payload: { is_ready: true },
      filters: expect.arrayContaining([["eq", "user_id", "lu"]]),
    });
    expect(rpc).not.toHaveBeenCalledWith("start_match", expect.anything());
  });

  it("playAgain não começa sem o anfitrião pedir a revanche", async () => {
    sessionUserId.mockResolvedValue("bia");
    const hostNotReady = fullReady.map((p) => (p.userId === "host" ? { ...p, isReady: false } : p));
    loadRoomView.mockResolvedValue(waiting("bia", hostNotReady));

    await playAgain("K7P4XM");

    expect(rpc).not.toHaveBeenCalledWith("start_match", expect.anything());
  });

  it("playAgain começa a nova partida quando os quatro pediram a revanche", async () => {
    sessionUserId.mockResolvedValue("bia");
    loadRoomView.mockResolvedValue(waiting("bia", fullReady));
    rpc.mockResolvedValue({ data: [{ status: "started" }], error: null });

    const result = await playAgain("K7P4XM");

    expect(result.error).toBeUndefined();
    const [, args] = rpc.mock.calls.find(([fn]) => fn === "start_match")!;
    // Todos concordaram: a partida começa em nome do anfitrião.
    expect(args).toMatchObject({ p_room_id: "mesa-1", p_user_id: "host" });
  });

  it("devolve erro genérico quando o banco falha", async () => {
    updateResult = { error: { message: "boom" } };
    const result = await setReady("K7P4XM", true);
    expect(result.error).toMatch(/Não foi possível/);
    expect(result.view.kind).toBe("waiting");
  });

  describe("bots", () => {
    const BOT_ID = "33333333-3333-4333-8333-333333333333";
    const bot: RoomPlayer = { ...player(`bot:${BOT_ID}`, 3, true), name: "Pikachu", botLevel: "medium" };

    it("addBot coloca o bot na cadeira livre do time com add_bot", async () => {
      rpc.mockResolvedValue({ data: "ok", error: null });
      const result = await addBot("K7P4XM", 1, "hard");

      expect(result.error).toBeUndefined();
      const [, args] = rpc.mock.calls.find(([fn]) => fn === "add_bot")!;
      expect(args).toMatchObject({ p_room_id: "mesa-1", p_user_id: "host", p_seat: 3, p_level: "hard" });
      expect(BOT_NAMES).toContain(args.p_name);
    });

    it("addBot grava o nome que a tela já mostra", async () => {
      rpc.mockResolvedValue({ data: "ok", error: null });
      await addBot("K7P4XM", 1, "easy", "Eevee");
      const [, args] = rpc.mock.calls.find(([fn]) => fn === "add_bot")!;
      expect(args.p_name).toBe("Eevee");
    });

    it("addBot só vale para o anfitrião e com cadeira livre", async () => {
      sessionUserId.mockResolvedValue("lu");
      expect((await addBot("K7P4XM", 1, "easy")).error).toMatch(/anfitrião/);

      sessionUserId.mockResolvedValue("host");
      expect((await addBot("K7P4XM", 0, "easy")).error).toMatch(/lugar livre/);
      expect(rpc).not.toHaveBeenCalledWith("add_bot", expect.anything());
    });

    it("addBot avisa quando a cadeira acabou de ser ocupada", async () => {
      rpc.mockResolvedValue({ data: "seat_taken", error: null });
      expect((await addBot("K7P4XM", 1, "easy")).error).toMatch(/ocupado/);
    });

    it("removePlayer tira o bot com remove_bot", async () => {
      loadRoomView.mockResolvedValue(waiting("host", [...threePlayers, bot]));
      await removePlayer("K7P4XM", bot.userId);
      expect(rpc).toHaveBeenCalledWith("remove_bot", {
        p_room_id: "mesa-1",
        p_user_id: "host",
        p_bot_id: BOT_ID,
      });
      expect(rpc).not.toHaveBeenCalledWith("leave_room", expect.anything());
    });

    it("movePlayer troca o bot de time pela linha dele", async () => {
      loadRoomView.mockResolvedValue(waiting("host", [player("host", 0), bot]));
      await movePlayer("K7P4XM", bot.userId, 0);
      expect(updatesTo("room_players")[0]).toMatchObject({
        payload: { seat: 2 },
        filters: expect.arrayContaining([["eq", "id", BOT_ID]]),
      });
    });

    it("setBotLevel muda o nível só para o anfitrião", async () => {
      loadRoomView.mockResolvedValue(waiting("host", [player("host", 0), bot]));
      await setBotLevel("K7P4XM", bot.userId, "easy");
      expect(updatesTo("room_players")[0]).toMatchObject({
        payload: { bot_level: "easy" },
        filters: expect.arrayContaining([["eq", "id", BOT_ID]]),
      });

      calls.length = 0;
      sessionUserId.mockResolvedValue("lu");
      loadRoomView.mockResolvedValue(waiting("lu", [player("host", 0), player("lu", 2), bot]));
      expect((await setBotLevel("K7P4XM", bot.userId, "hard")).error).toMatch(/anfitrião/);
      expect(calls).toHaveLength(0);
    });
  });

  it("leaveRoom tira o próprio jogador com leave_room", async () => {
    sessionUserId.mockResolvedValue("lu");
    await expect(leaveRoom("K7P4XM")).resolves.toEqual({ ok: true });
    expect(rpc).toHaveBeenCalledWith("leave_room", { p_room_id: "mesa-1", p_user_id: "lu" });
  });
});
