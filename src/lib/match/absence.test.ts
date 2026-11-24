import { describe, expect, it } from "vitest";
import {
  AWAY_AFTER_SECONDS,
  AWAY_TURN_SECONDS,
  isAway,
  offlineFor,
  turnLimitSeconds,
  updateOfflineSince,
} from "./absence";

const now = new Date("2026-11-24T12:00:00Z");
const secondsAgo = (seconds: number) => new Date(now.getTime() - seconds * 1000);

describe("isAway", () => {
  it("conta como ausente só depois do limite sem sinal de vida", () => {
    expect(isAway(secondsAgo(AWAY_AFTER_SECONDS - 1), now)).toBe(false);
    expect(isAway(secondsAgo(AWAY_AFTER_SECONDS), now)).toBe(true);
  });
});

describe("turnLimitSeconds", () => {
  it("usa o tempo por jogada da mesa, esteja o jogador presente ou não", () => {
    expect(turnLimitSeconds(60, false)).toBe(60);
    expect(turnLimitSeconds(30, true)).toBe(30);
  });

  it("no tempo livre, só limita a vez de quem está ausente", () => {
    expect(turnLimitSeconds(null, false)).toBeNull();
    expect(turnLimitSeconds(null, true)).toBe(AWAY_TURN_SECONDS);
  });
});

describe("updateOfflineSince", () => {
  const players = ["eu", "ana", "bia", "caio"];

  it("marca quem saiu, mantém o horário de quem continua fora e tira quem voltou", () => {
    const first = updateOfflineSince({}, players, new Set(["eu", "ana"]), "eu", 1000);
    expect(first).toEqual({ bia: 1000, caio: 1000 });

    const second = updateOfflineSince(first, players, new Set(["eu", "ana", "caio"]), "eu", 5000);
    expect(second).toEqual({ bia: 1000 });
  });

  it("nunca marca o próprio jogador", () => {
    expect(updateOfflineSince({}, players, new Set(), "eu", 1000)).not.toHaveProperty("eu");
  });
});

describe("offlineFor", () => {
  it("lista quem está fora há pelo menos o tempo pedido", () => {
    expect(offlineFor({ ana: 0, bia: 5000 }, 10, 10_000)).toEqual(["ana"]);
    expect(offlineFor({}, 10, 10_000)).toEqual([]);
  });
});
