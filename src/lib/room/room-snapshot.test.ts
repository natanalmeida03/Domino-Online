import { describe, expect, it } from "vitest";

import {
  formatForMaxPlayers,
  roomColumnsFromRules,
  toTurnTime,
  toWaitingRoomState,
  withPresence,
  type RoomRow,
} from "./room-snapshot";

const room: RoomRow = {
  code: "K7P4XM",
  host_id: "lu",
  visibility: "private",
  max_players: 4,
  target_score: 6,
  turn_time: 60,
};

const names = new Map([
  ["lu", "Lu"],
  ["rafa", "Rafa"],
  ["marina", "Marina"],
]);

describe("formatForMaxPlayers", () => {
  it("2 lugares é individual e 4 é em duplas", () => {
    expect(formatForMaxPlayers(2)).toBe("solo");
    expect(formatForMaxPlayers(4)).toBe("pairs");
  });
});

describe("toTurnTime", () => {
  it("mantém 30, 60 e livre e corrige valores estranhos", () => {
    expect(toTurnTime(30)).toBe(30);
    expect(toTurnTime(60)).toBe(60);
    expect(toTurnTime(null)).toBeNull();
    expect(toTurnTime(45)).toBe(30);
  });
});

describe("roomColumnsFromRules", () => {
  it("converte as regras nas colunas de rooms", () => {
    expect(roomColumnsFromRules({ format: "solo", targetScore: 99, turnTime: null })).toEqual({
      max_players: 2,
      target_score: 20,
      turn_time: null,
    });
  });
});

describe("toWaitingRoomState", () => {
  it("monta a sala com nomes, times pelos lugares e regras", () => {
    const state = toWaitingRoomState(
      room,
      [
        { user_id: "marina", seat: 1, is_ready: true },
        { user_id: "lu", seat: 0, is_ready: false },
        { user_id: "rafa", seat: 2, is_ready: false },
      ],
      names,
    );

    expect(state).toEqual({
      code: "K7P4XM",
      name: "Mesa de Lu",
      hostId: "lu",
      visibility: "private",
      rules: { format: "pairs", targetScore: 6, turnTime: 60 },
      players: [
        { userId: "lu", name: "Lu", team: 0, seat: 0, isReady: false, isConnected: true },
        { userId: "marina", name: "Marina", team: 1, seat: 1, isReady: true, isConnected: true },
        { userId: "rafa", name: "Rafa", team: 0, seat: 2, isReady: false, isConnected: true },
      ],
    });
  });

  it("usa nomes genéricos quando falta o perfil", () => {
    const state = toWaitingRoomState(room, [{ user_id: "x", seat: 3, is_ready: false }], new Map());
    expect(state.name).toBe("Mesa de dominó");
    expect(state.players[0]).toMatchObject({ name: "Jogador", team: 1 });
  });
});

describe("withPresence", () => {
  const state = toWaitingRoomState(
    room,
    [
      { user_id: "lu", seat: 0, is_ready: false },
      { user_id: "rafa", seat: 2, is_ready: false },
      { user_id: "marina", seat: 1, is_ready: false },
    ],
    names,
  );

  it("mantém todos conectados antes da primeira sincronização", () => {
    expect(withPresence(state, null, "lu")).toBe(state);
  });

  it("marca como desconectado quem não está na presença, menos o próprio jogador", () => {
    const result = withPresence(state, new Set(["rafa"]), "lu");
    const connected = Object.fromEntries(result.players.map((p) => [p.userId, p.isConnected]));
    expect(connected).toEqual({ lu: true, rafa: true, marina: false });
  });
});
