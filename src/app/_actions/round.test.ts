import { beforeEach, describe, expect, it, vi } from "vitest";

import { claimTurnTimeout, passTurn, playBotTurn, playTile } from "./round";

const ROUND_ID = "0b6f5f7e-6a43-4c55-9d1b-2f0c7a1e9b21";

type Row = Record<string, unknown>;

let single: Record<string, Row | null> = {};
let lists: Record<string, Row[]> = {};
const rpc = vi.fn();
const sessionUserId = vi.fn();
const startNextRound = vi.fn();
/** Tarefas agendadas com `after()`, que o Next roda depois de responder. */
let afterTasks: (() => unknown)[] = [];

async function runAfterTasks() {
  const tasks = afterTasks;
  afterTasks = [];
  for (const task of tasks) await task();
}

/** A rodada vem com a partida e a mesa embutidas, como no `select` com relações. */
function singleRow(table: string): Row | null {
  const row = single[table] ?? null;
  if (table !== "rounds" || !row) return row;
  return { ...row, matches: { ...single.matches, rooms: single.rooms } };
}

const admin = {
  rpc,
  from(table: string) {
    const builder = {
      select: () => builder,
      eq: () => builder,
      is: () => builder,
      not: () => builder,
      order: () => builder,
      maybeSingle: async () => ({ data: singleRow(table), error: null }),
      then: (resolve: (value: unknown) => void) => resolve({ data: lists[table] ?? [], error: null }),
    };
    return builder;
  },
};

vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => admin }));
vi.mock("@/app/_actions/player-session", () => ({ sessionUserId: () => sessionUserId() }));
vi.mock("@/app/_actions/match", () => ({ startNextRound: (id: string) => startNextRound(id) }));
vi.mock("next/server", () => ({ after: (task: () => unknown) => void afterTasks.push(task) }));

const players = ["ana", "rafa", "lu", "bia"];

/** Rodada com o 3|3 na mesa e a vez da Ana (lugar 0). */
function setup(hands: [number, number][][], overrides: Row = {}) {
  single = {
    rounds: {
      match_id: "partida-1",
      status: "playing",
      board: { tiles: [[3, 3]], openingTile: null },
      starting_seat: 0,
      current_seat: 0,
      move_count: 1,
      turn_started_at: new Date().toISOString(),
      multiplier: 1,
      ...overrides,
    },
    matches: { room_id: "mesa-1", status: "playing", team0_score: 2, team1_score: 1 },
    rooms: { target_score: 3, turn_time: 30 },
    // Quem está na vez deu sinal de vida agora.
    room_players: { last_seen_at: new Date().toISOString() },
  };
  lists = {
    hands: hands.map((tiles, seat) => ({ seat, user_id: players[seat], tiles })),
  };
}

function recordArgs(call = 0) {
  const calls = rpc.mock.calls.filter(([fn]) => fn === "record_moves");
  if (!calls[call]) throw new Error("record_moves não foi chamada");
  return calls[call][1] as Record<string, unknown>;
}

describe("playTile", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    afterTasks = [];
    vi.spyOn(console, "error").mockImplementation(() => {});
    sessionUserId.mockResolvedValue("ana");
    startNextRound.mockResolvedValue({ ok: true, roundId: "r2" });
    rpc.mockResolvedValue({
      data: [{ status: "ok", round_finished: false, match_finished: false }],
      error: null,
    });
    setup([
      [[3, 4], [0, 0]],
      [[1, 1], [2, 2]],
      [[4, 5], [6, 6]],
      [[0, 1]],
    ]);
  });

  it("grava a jogada, os passes automáticos e a versão lida", async () => {
    await expect(playTile(ROUND_ID, [4, 3], "right")).resolves.toEqual({ ok: true });

    const args = recordArgs();
    expect(args).toMatchObject({
      p_round_id: ROUND_ID,
      p_expected_move_count: 1,
      p_current_seat: 2,
      p_board: { tiles: [[3, 3], [3, 4]], openingTile: null },
      p_moves: [
        { seat: 0, type: "play", tile: [3, 4], side: "right" },
        { seat: 1, type: "pass", tile: null, side: null },
      ],
      p_hands: [[[0, 0]], [[1, 1], [2, 2]], [[4, 5], [6, 6]], [[0, 1]]],
    });
    expect(args).not.toHaveProperty("p_result");
    expect(args).not.toHaveProperty("p_timeout_seconds");
    expect(startNextRound).not.toHaveBeenCalled();
  });

  it("recusa jogada fora da vez com erro tipado", async () => {
    sessionUserId.mockResolvedValue("rafa");
    await expect(playTile(ROUND_ID, [1, 1], "left")).resolves.toEqual({
      ok: false,
      error: "not_your_turn",
      message: "Não é a sua vez.",
    });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("recusa peça que não está na mão ou não encaixa", async () => {
    await expect(playTile(ROUND_ID, [4, 5], "left")).resolves.toMatchObject({
      error: "tile_not_in_hand",
    });
    await expect(playTile(ROUND_ID, [0, 0], "left")).resolves.toMatchObject({
      error: "tile_does_not_fit",
    });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("recusa entrada inválida, quem não está na rodada e rodada encerrada", async () => {
    await expect(playTile(ROUND_ID, [3, 9] as never, "left")).resolves.toMatchObject({
      error: "invalid_input",
    });
    await expect(playTile(ROUND_ID, [3, 4], "up" as never)).resolves.toMatchObject({
      error: "invalid_input",
    });
    await expect(playTile("x", [3, 4], "left")).resolves.toMatchObject({ error: "not_found" });

    sessionUserId.mockResolvedValue("outra-pessoa");
    await expect(playTile(ROUND_ID, [3, 4], "left")).resolves.toMatchObject({ error: "not_member" });

    sessionUserId.mockResolvedValue("ana");
    setup([[[3, 4]], [], [], []], { status: "finished" });
    await expect(playTile(ROUND_ID, [3, 4], "left")).resolves.toMatchObject({ error: "round_over" });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("recusa jogada em partida cancelada pelo anfitrião, mesmo com a rodada aberta", async () => {
    setup([[[3, 4]], [], [], []]);
    single.matches = { ...single.matches, status: "cancelled" };
    await expect(playTile(ROUND_ID, [3, 4], "left")).resolves.toMatchObject({ error: "round_over" });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("jogada simultânea: tenta de novo com a versão nova e recusa se não é mais a vez", async () => {
    rpc.mockResolvedValueOnce({
      data: [{ status: "conflict", round_finished: false, match_finished: false }],
      error: null,
    });
    // Na segunda leitura a outra jogada já entrou e a vez é do lugar 1.
    let reads = 0;
    const original = admin.from;
    admin.from = (table: string) => {
      if (table === "rounds" && ++reads === 2) {
        single.rounds = { ...single.rounds, current_seat: 1, move_count: 2 };
      }
      return original(table);
    };

    try {
      await expect(playTile(ROUND_ID, [3, 4], "left")).resolves.toMatchObject({
        ok: false,
        error: "not_your_turn",
      });
      expect(rpc).toHaveBeenCalledTimes(1);
    } finally {
      admin.from = original;
    }
  });

  it("desiste depois de dois conflitos seguidos", async () => {
    rpc.mockResolvedValue({
      data: [{ status: "conflict", round_finished: false, match_finished: false }],
      error: null,
    });
    await expect(playTile(ROUND_ID, [3, 4], "left")).resolves.toMatchObject({ error: "conflict" });
    expect(rpc).toHaveBeenCalledTimes(2);
  });

  it("na batida grava a pontuação e o placar e começa a próxima rodada", async () => {
    setup([[[3, 6]], [[1, 1]], [[2, 2]], [[5, 5]]], {
      board: { tiles: [[6, 3]], openingTile: null },
    });
    rpc.mockResolvedValue({
      data: [{ status: "ok", round_finished: true, match_finished: false }],
      error: null,
    });

    await expect(playTile(ROUND_ID, [3, 6], "left")).resolves.toEqual({ ok: true });

    // 3|6 com as pontas 6 e 3: batida nas duas pontas, 2 pontos.
    expect(recordArgs().p_result).toEqual({
      reason: "domino",
      domino_type: "both_ends",
      winner_team: 0,
      winner_seat: 0,
      points: 2,
      match_score: [4, 1],
      match_winner: 0,
    });
    // A próxima rodada só começa depois da resposta.
    expect(startNextRound).not.toHaveBeenCalled();
    await runAfterTasks();
    expect(startNextRound).toHaveBeenCalledWith("partida-1");
  });

  it("depois de trancados, a batida vale os pontos multiplicados pelo valor da rodada", async () => {
    setup([[[3, 6]], [[1, 1]], [[2, 2]], [[5, 5]]], {
      board: { tiles: [[6, 3]], openingTile: null },
      multiplier: 4,
    });
    single.rooms = { target_score: 12, turn_time: 30 };
    rpc.mockResolvedValue({
      data: [{ status: "ok", round_finished: true, match_finished: false }],
      error: null,
    });

    await expect(playTile(ROUND_ID, [3, 6], "left")).resolves.toEqual({ ok: true });

    // Batida nas duas pontas (2 pontos) valendo 4x.
    expect(recordArgs().p_result).toMatchObject({ points: 8, match_score: [10, 1], match_winner: null });
  });

  it("não começa outra rodada quando a partida acabou", async () => {
    setup([[[3, 6]], [[1, 1]], [[2, 2]], [[5, 5]]], {
      board: { tiles: [[6, 3]], openingTile: null },
    });
    rpc.mockResolvedValue({
      data: [{ status: "ok", round_finished: true, match_finished: true }],
      error: null,
    });
    await expect(playTile(ROUND_ID, [3, 6], "left")).resolves.toEqual({ ok: true });
    await runAfterTasks();
    expect(startNextRound).not.toHaveBeenCalled();
  });

  it("trata falha do banco como erro genérico", async () => {
    rpc.mockResolvedValue({ data: null, error: { message: "boom" } });
    await expect(playTile(ROUND_ID, [3, 4], "left")).resolves.toMatchObject({ error: "unknown" });
  });
});

describe("passTurn", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    afterTasks = [];
    sessionUserId.mockResolvedValue("ana");
    rpc.mockResolvedValue({
      data: [{ status: "ok", round_finished: false, match_finished: false }],
      error: null,
    });
  });

  it("só passa quem não tem jogada", async () => {
    setup([[[3, 4]], [[1, 1]], [[2, 2]], [[5, 5]]]);
    await expect(passTurn(ROUND_ID)).resolves.toMatchObject({ error: "must_play" });

    setup([[[0, 0], [1, 2]], [[1, 3]], [[2, 2]], [[5, 5]]]);
    await expect(passTurn(ROUND_ID)).resolves.toEqual({ ok: true });
    expect(recordArgs().p_moves).toEqual([{ seat: 0, type: "pass", tile: null, side: null }]);
    expect(recordArgs().p_current_seat).toBe(1);
  });
});

describe("claimTurnTimeout", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    afterTasks = [];
    sessionUserId.mockResolvedValue("bia");
    rpc.mockResolvedValue({
      data: [{ status: "ok", round_finished: false, match_finished: false }],
      error: null,
    });
  });

  it("com o tempo esgotado joga a primeira peça válida de quem está na vez", async () => {
    setup([[[0, 0], [2, 3]], [[1, 3]], [[2, 2]], [[5, 5]]], {
      turn_started_at: new Date(Date.now() - 31_000).toISOString(),
    });

    await expect(claimTurnTimeout(ROUND_ID)).resolves.toEqual({ ok: true });
    expect(recordArgs()).toMatchObject({
      p_timeout_seconds: 30,
      p_moves: [{ seat: 0, type: "play", tile: [2, 3], side: "left" }],
    });
  });

  it("não faz nada antes do tempo acabar ou no tempo livre", async () => {
    setup([[[2, 3]], [[1, 3]], [[2, 2]], [[5, 5]]]);
    await expect(claimTurnTimeout(ROUND_ID)).resolves.toMatchObject({ error: "not_expired" });

    setup([[[2, 3]], [[1, 3]], [[2, 2]], [[5, 5]]], {
      turn_started_at: new Date(Date.now() - 600_000).toISOString(),
    });
    single.rooms = { target_score: 3, turn_time: null };
    await expect(claimTurnTimeout(ROUND_ID)).resolves.toMatchObject({ error: "not_expired" });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("no tempo livre, joga no lugar de quem está ausente depois do tempo da vez", async () => {
    setup([[[0, 0], [2, 3]], [[1, 3]], [[2, 2]], [[5, 5]]], {
      turn_started_at: new Date(Date.now() - 31_000).toISOString(),
    });
    single.rooms = { target_score: 3, turn_time: null };
    single.room_players = { last_seen_at: new Date(Date.now() - 60_000).toISOString() };

    await expect(claimTurnTimeout(ROUND_ID)).resolves.toEqual({ ok: true });
    expect(recordArgs()).toMatchObject({
      p_timeout_seconds: 30,
      p_moves: [{ seat: 0, type: "play", tile: [2, 3], side: "left" }],
    });
  });

  it("no tempo livre, espera o tempo da vez mesmo com o jogador ausente", async () => {
    setup([[[2, 3]], [[1, 3]], [[2, 2]], [[5, 5]]]);
    single.rooms = { target_score: 3, turn_time: null };
    single.room_players = { last_seen_at: new Date(Date.now() - 60_000).toISOString() };

    await expect(claimTurnTimeout(ROUND_ID)).resolves.toMatchObject({ error: "not_expired" });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("o banco recusa se pelo relógio dele o tempo não acabou", async () => {
    setup([[[2, 3]], [[1, 3]], [[2, 2]], [[5, 5]]], {
      turn_started_at: new Date(Date.now() - 31_000).toISOString(),
    });
    rpc.mockResolvedValue({
      data: [{ status: "not_expired", round_finished: false, match_finished: false }],
      error: null,
    });
    await expect(claimTurnTimeout(ROUND_ID)).resolves.toMatchObject({ error: "not_expired" });
  });
});

describe("playBotTurn", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    afterTasks = [];
    vi.spyOn(console, "error").mockImplementation(() => {});
    sessionUserId.mockResolvedValue("ana");
    startNextRound.mockResolvedValue({ ok: true, roundId: "r2" });
    rpc.mockResolvedValue({
      data: [{ status: "ok", round_finished: false, match_finished: false }],
      error: null,
    });
    // Vez do lugar 1, que é um bot. A Ana (lugar 0) pede a jogada.
    setup(
      [
        [[0, 0], [5, 5]],
        [[3, 1], [2, 6]],
        [[4, 5], [6, 6]],
        [[0, 1]],
      ],
      { current_seat: 1 },
    );
    lists.room_players = [{ seat: 1, bot_level: "easy" }];
    lists.moves = [{ seat: 0, type: "play", tile: [3, 3], side: "left" }];
  });

  it("joga uma peça válida pelo bot na vez dele", async () => {
    await expect(playBotTurn(ROUND_ID, 1)).resolves.toEqual({ ok: true });
    const args = recordArgs();
    expect(args).toMatchObject({ p_expected_move_count: 1 });
    expect((args.p_moves as unknown[])[0]).toMatchObject({ seat: 1, type: "play", tile: [3, 1] });
  });

  it("não joga se a vez não é de um bot", async () => {
    lists.room_players = [];
    await expect(playBotTurn(ROUND_ID, 1)).resolves.toMatchObject({ error: "not_bot" });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("não joga de novo se outra jogada já entrou", async () => {
    await expect(playBotTurn(ROUND_ID, 0)).resolves.toMatchObject({ error: "conflict" });
    expect(rpc).not.toHaveBeenCalled();

    rpc.mockResolvedValue({ data: [{ status: "conflict" }], error: null });
    await expect(playBotTurn(ROUND_ID, 1)).resolves.toMatchObject({ error: "conflict" });
    expect(rpc).toHaveBeenCalledTimes(1);
  });

  it("só quem está na mesa pode pedir", async () => {
    sessionUserId.mockResolvedValue("estranho");
    await expect(playBotTurn(ROUND_ID, 1)).resolves.toMatchObject({ error: "not_member" });
  });

  it("recusa versão inválida", async () => {
    await expect(playBotTurn(ROUND_ID, -1)).resolves.toMatchObject({ error: "invalid_input" });
  });
});
