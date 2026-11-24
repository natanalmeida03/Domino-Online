import { describe, expect, it } from "vitest";
import {
  QUICK_MESSAGES,
  QUICK_MESSAGE_COOLDOWN_MS,
  QUICK_MESSAGE_DURATION_MS,
  QUICK_MESSAGE_MIN_INTERVAL_MS,
  activeBubbles,
  canSendQuickMessage,
  parseQuickMessage,
  quickMessageText,
  receiveQuickMessage,
} from "./quick-messages";

const players = ["ana", "rafa", "lu", "bia"];

describe("catálogo de mensagens rápidas", () => {
  it("tem ids únicos e textos curtos", () => {
    const ids = QUICK_MESSAGES.map((message) => message.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const message of QUICK_MESSAGES) {
      expect(message.text.length).toBeGreaterThan(0);
      expect(message.text.length).toBeLessThanOrEqual(24);
    }
  });

  it("acha o texto pelo id e não inventa texto para id desconhecido", () => {
    expect(quickMessageText(QUICK_MESSAGES[0].id)).toBe(QUICK_MESSAGES[0].text);
    expect(quickMessageText("xingamento")).toBeUndefined();
    expect(quickMessageText("toString")).toBeUndefined();
  });
});

describe("parseQuickMessage", () => {
  const id = QUICK_MESSAGES[0].id;

  it("aceita mensagem do catálogo de um jogador da mesa", () => {
    expect(parseQuickMessage({ senderId: "rafa", messageId: id }, players)).toEqual({
      senderId: "rafa",
      messageId: id,
    });
  });

  it("recusa id fora do catálogo, remetente de fora e formato errado", () => {
    expect(parseQuickMessage({ senderId: "rafa", messageId: "texto livre" }, players)).toBeNull();
    expect(parseQuickMessage({ senderId: "intruso", messageId: id }, players)).toBeNull();
    expect(parseQuickMessage({ senderId: 1, messageId: id }, players)).toBeNull();
    expect(parseQuickMessage(null, players)).toBeNull();
    expect(parseQuickMessage("oi", players)).toBeNull();
  });

  it("descarta campos extras do payload", () => {
    const parsed = parseQuickMessage({ senderId: "lu", messageId: id, text: "<b>oi</b>" }, players);
    expect(parsed).toEqual({ senderId: "lu", messageId: id });
  });
});

describe("canSendQuickMessage", () => {
  it("libera o primeiro envio e espera o intervalo entre envios", () => {
    expect(canSendQuickMessage(null, 1000)).toBe(true);
    expect(canSendQuickMessage(1000, 1000 + QUICK_MESSAGE_COOLDOWN_MS - 1)).toBe(false);
    expect(canSendQuickMessage(1000, 1000 + QUICK_MESSAGE_COOLDOWN_MS)).toBe(true);
  });
});

describe("balões", () => {
  const [first, second] = QUICK_MESSAGES;

  it("mostra a mensagem nova no lugar da anterior do mesmo jogador", () => {
    let bubbles = receiveQuickMessage({}, { senderId: "ana", messageId: first.id }, 0);
    bubbles = receiveQuickMessage(bubbles, { senderId: "rafa", messageId: first.id }, 100);
    bubbles = receiveQuickMessage(
      bubbles,
      { senderId: "ana", messageId: second.id },
      QUICK_MESSAGE_MIN_INTERVAL_MS,
    );
    expect(bubbles).toEqual({
      ana: { messageId: second.id, at: QUICK_MESSAGE_MIN_INTERVAL_MS },
      rafa: { messageId: first.id, at: 100 },
    });
  });

  it("ignora rajadas do mesmo jogador (cliente alterado)", () => {
    const bubbles = receiveQuickMessage({}, { senderId: "ana", messageId: first.id }, 0);
    const next = receiveQuickMessage(bubbles, { senderId: "ana", messageId: second.id }, 10);
    expect(next).toBe(bubbles);
  });

  it("some com os balões vencidos", () => {
    const bubbles = {
      ana: { messageId: first.id, at: 0 },
      rafa: { messageId: first.id, at: 2000 },
    };
    expect(activeBubbles(bubbles, QUICK_MESSAGE_DURATION_MS)).toEqual({ rafa: bubbles.rafa });
    expect(activeBubbles(bubbles, QUICK_MESSAGE_DURATION_MS - 1)).toBe(bubbles);
  });
});
