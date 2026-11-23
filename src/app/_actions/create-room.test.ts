import { beforeEach, describe, expect, it, vi } from "vitest";

import { ROOM_CODE_MAX_ATTEMPTS } from "@/lib/room/room-code";
import { createRoom } from "./create-room";

type Result = { data?: unknown; error: { code?: string; message?: string } | null };
type Call = { table: string; op: string; payload?: unknown; filters: [string, string, unknown][] };

const calls: Call[] = [];
/** Respostas por `tabela.operação`, consumidas em ordem (a última se repete). */
const responses = new Map<string, Result[]>();

function respond(key: string, ...results: Result[]) {
  responses.set(key, results);
}

function nextResult(key: string): Result {
  const queue = responses.get(key) ?? [{ data: null, error: null }];
  return queue.length > 1 ? queue.shift()! : queue[0];
}

/** Imita o query builder do supabase-js: encadeável e "aguardável". */
function query(table: string, op: string, payload?: unknown) {
  const call: Call = { table, op, payload, filters: [] };
  calls.push(call);
  const builder = {
    select: () => builder,
    single: () => builder,
    maybeSingle: () => builder,
    eq: (column: string, value: unknown) => (call.filters.push(["eq", column, value]), builder),
    neq: (column: string, value: unknown) => (call.filters.push(["neq", column, value]), builder),
    then: (resolve: (value: Result) => unknown, reject: (reason: unknown) => unknown) =>
      Promise.resolve(nextResult(`${table}.${op}`)).then(resolve, reject),
  };
  return builder;
}

const admin = {
  from: (table: string) => ({
    select: () => query(table, "select"),
    insert: (payload: unknown) => query(table, "insert", payload),
    update: (payload: unknown) => query(table, "update", payload),
    delete: () => query(table, "delete"),
  }),
};

const getClaims = vi.fn();
const startGuestSession = vi.fn();
const generateRoomCode = vi.fn();

vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => admin }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ auth: { getClaims } }) }));
vi.mock("@/app/_actions/guest-session", () => ({
  startGuestSession: (name: string) => startGuestSession(name),
}));
vi.mock("@/lib/room/room-code", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/room/room-code")>()),
  generateRoomCode: () => generateRoomCode(),
}));

const callsTo = (table: string, op: string) =>
  calls.filter((call) => call.table === table && call.op === op);

describe("createRoom", () => {
  beforeEach(() => {
    calls.length = 0;
    responses.clear();
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});

    getClaims.mockResolvedValue({ data: { claims: { sub: "host-1" } }, error: null });
    generateRoomCode.mockReturnValue("K7P4XM");
    respond("profiles.select", { data: { id: "host-1" }, error: null });
    respond("rooms.insert", { data: { id: "mesa-1", code: "K7P4XM" }, error: null });
  });

  it("cria a mesa privada em espera com o jogador como anfitrião no lugar 0", async () => {
    await expect(createRoom()).resolves.toEqual({ ok: true, code: "K7P4XM" });

    expect(callsTo("rooms", "insert")[0].payload).toEqual({
      code: "K7P4XM",
      host_id: "host-1",
      visibility: "private",
      status: "waiting",
    });
    expect(callsTo("room_players", "insert")[0].payload).toEqual({
      room_id: "mesa-1",
      user_id: "host-1",
      seat: 0,
    });
    expect(startGuestSession).not.toHaveBeenCalled();
  });

  it("fecha as outras mesas em espera do anfitrião, depois de criar a nova", async () => {
    await createRoom();

    const [close] = callsTo("rooms", "update");
    expect(close.payload).toEqual({ status: "finished" });
    expect(close.filters).toEqual([
      ["eq", "host_id", "host-1"],
      ["eq", "status", "waiting"],
      ["neq", "id", "mesa-1"],
    ]);
    expect(calls.indexOf(close)).toBeGreaterThan(calls.indexOf(callsTo("room_players", "insert")[0]));
  });

  it("gera outro código quando o sorteado já existe", async () => {
    generateRoomCode.mockReturnValueOnce("AAAAAA").mockReturnValueOnce("BBBBBB");
    respond(
      "rooms.insert",
      { data: null, error: { code: "23505", message: "duplicate key" } },
      { data: { id: "mesa-2", code: "BBBBBB" }, error: null },
    );

    await expect(createRoom()).resolves.toEqual({ ok: true, code: "BBBBBB" });
    expect(callsTo("rooms", "insert").map((call) => (call.payload as { code: string }).code)).toEqual([
      "AAAAAA",
      "BBBBBB",
    ]);
  });

  it("desiste depois de várias colisões seguidas", async () => {
    respond("rooms.insert", { data: null, error: { code: "23505" } });

    const result = await createRoom();

    expect(result).toMatchObject({ ok: false, reason: "error" });
    expect(callsTo("rooms", "insert")).toHaveLength(ROOM_CODE_MAX_ATTEMPTS);
    expect(callsTo("room_players", "insert")).toHaveLength(0);
  });

  it("não tenta de novo em outros erros do banco", async () => {
    respond("rooms.insert", { data: null, error: { code: "42501", message: "permission denied" } });

    await expect(createRoom()).resolves.toMatchObject({ ok: false, reason: "error" });
    expect(callsTo("rooms", "insert")).toHaveLength(1);
  });

  it("apaga a mesa quando não consegue sentar o anfitrião", async () => {
    respond("room_players.insert", { error: { message: "falhou" } });

    await expect(createRoom()).resolves.toMatchObject({ ok: false, reason: "error" });
    expect(callsTo("rooms", "delete")[0].filters).toEqual([["eq", "id", "mesa-1"]]);
    expect(callsTo("rooms", "update")).toHaveLength(0);
  });

  it("sem sessão e sem nome salvo, pede o nome de novo", async () => {
    getClaims.mockResolvedValue({ data: null, error: null });

    await expect(createRoom()).resolves.toEqual({ ok: false, reason: "no-session" });
    expect(callsTo("rooms", "insert")).toHaveLength(0);
  });

  it("sem sessão, cria a sessão anônima com o nome salvo", async () => {
    getClaims.mockResolvedValue({ data: null, error: null });
    startGuestSession.mockResolvedValue({ ok: true, name: "Natan", userId: "novo" });

    await expect(createRoom("Natan")).resolves.toEqual({ ok: true, code: "K7P4XM" });
    expect(startGuestSession).toHaveBeenCalledWith("Natan");
    expect((callsTo("rooms", "insert")[0].payload as { host_id: string }).host_id).toBe("novo");
  });

  it("com sessão mas sem perfil, salva o perfil antes de criar", async () => {
    respond("profiles.select", { data: null, error: null });
    startGuestSession.mockResolvedValue({ ok: true, name: "Natan", userId: "host-1" });

    await expect(createRoom("Natan")).resolves.toEqual({ ok: true, code: "K7P4XM" });
    expect(startGuestSession).toHaveBeenCalledWith("Natan");
  });

  it("pede o nome de novo quando o nome salvo é recusado", async () => {
    getClaims.mockResolvedValue({ data: null, error: null });
    startGuestSession.mockResolvedValue({ ok: false, error: "Nome inválido" });

    await expect(createRoom("x")).resolves.toEqual({ ok: false, reason: "no-session" });
    expect(callsTo("rooms", "insert")).toHaveLength(0);
  });
});
