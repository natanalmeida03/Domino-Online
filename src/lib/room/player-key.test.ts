import { describe, expect, it } from "vitest";
import { botIdFromKey, botKey, isBotKey, playerKey } from "./player-key";

const ROW_ID = "11111111-1111-4111-8111-111111111111";
const USER_ID = "22222222-2222-4222-8222-222222222222";

describe("player-key", () => {
  it("usa o id do usuário para pessoas e bot:id para bots", () => {
    expect(playerKey({ id: ROW_ID, user_id: USER_ID })).toBe(USER_ID);
    expect(playerKey({ id: ROW_ID, user_id: null })).toBe(`bot:${ROW_ID}`);
  });

  it("recupera o id da linha só de chaves de bot válidas", () => {
    expect(botIdFromKey(botKey(ROW_ID))).toBe(ROW_ID);
    expect(botIdFromKey(USER_ID)).toBeNull();
    expect(botIdFromKey("bot:qualquer-coisa")).toBeNull();
    expect(isBotKey(botKey(ROW_ID))).toBe(true);
    expect(isBotKey(USER_ID)).toBe(false);
  });
});
