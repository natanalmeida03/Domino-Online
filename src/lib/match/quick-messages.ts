/**
 * Mensagens rápidas da partida: uma lista fixa de frases, sem chat livre. Viajam pelo
 * broadcast do Realtime só como id do catálogo; quem recebe confere o id e o remetente e
 * mostra o texto daqui, então nenhum texto vindo da rede chega à tela. Funções puras.
 */

export type QuickMessage = { id: string; text: string };

/** Frases que os jogadores podem mandar. */
export const QUICK_MESSAGES = [
  { id: "hello", text: "Olá!" },
  { id: "good-luck", text: "Boa sorte!" },
  { id: "you-start", text: "Pode começar!" },
  { id: "i-start", text: "Eu começo!" },
  { id: "go-partner", text: "Vamos lá, parceiro!" },
  { id: "think", text: "Hmm, deixa eu pensar..." },
  { id: "hurry", text: "Anda logo!" },
  { id: "oops", text: "Ops!" },
  { id: "thanks", text: "Valeu!" },
  { id: "good-game", text: "Bom jogo!" },
] as const satisfies readonly QuickMessage[];

export type QuickMessageId = (typeof QUICK_MESSAGES)[number]["id"];

/** Evento de broadcast das mensagens rápidas no canal da partida. */
export const QUICK_MESSAGE_EVENT = "quick-message";

/** Intervalo mínimo entre dois envios do mesmo jogador (na tela de quem manda). */
export const QUICK_MESSAGE_COOLDOWN_MS = 3000;

/** Intervalo mínimo aceito por quem recebe: corta rajadas de um cliente alterado. */
export const QUICK_MESSAGE_MIN_INTERVAL_MS = 1000;

/** Quanto tempo o balão fica no assento de quem mandou. */
export const QUICK_MESSAGE_DURATION_MS = 4000;

const TEXTS: ReadonlyMap<string, string> = new Map(QUICK_MESSAGES.map((m) => [m.id, m.text]));

/** Texto de uma mensagem do catálogo, ou `undefined` se o id não existe. */
export function quickMessageText(id: string): string | undefined {
  return TEXTS.get(id);
}

export type ReceivedQuickMessage = { senderId: string; messageId: QuickMessageId };

/**
 * Lê o payload do broadcast. Só aceita um id do catálogo vindo de um jogador da mesa;
 * qualquer outro campo é descartado.
 */
export function parseQuickMessage(
  payload: unknown,
  playerIds: readonly string[],
): ReceivedQuickMessage | null {
  if (typeof payload !== "object" || payload === null) return null;
  const { senderId, messageId } = payload as Record<string, unknown>;
  if (typeof senderId !== "string" || typeof messageId !== "string") return null;
  if (!playerIds.includes(senderId) || !TEXTS.has(messageId)) return null;
  return { senderId, messageId: messageId as QuickMessageId };
}

/** O jogador pode mandar outra mensagem (já passou o intervalo desde a última)? */
export function canSendQuickMessage(lastSentAt: number | null, now: number): boolean {
  return lastSentAt === null || now - lastSentAt >= QUICK_MESSAGE_COOLDOWN_MS;
}

/** Balão em cada assento: a última mensagem de cada jogador e quando chegou. */
export type QuickMessageBubbles = Readonly<Record<string, { messageId: QuickMessageId; at: number }>>;

/**
 * Põe a mensagem no balão de quem mandou, no lugar da anterior. Mensagens que chegam rápido
 * demais do mesmo jogador são ignoradas (devolve o mesmo objeto).
 */
export function receiveQuickMessage(
  bubbles: QuickMessageBubbles,
  message: ReceivedQuickMessage,
  now: number,
): QuickMessageBubbles {
  const previous = bubbles[message.senderId];
  if (previous && now - previous.at < QUICK_MESSAGE_MIN_INTERVAL_MS) return bubbles;
  return { ...bubbles, [message.senderId]: { messageId: message.messageId, at: now } };
}

/** Tira os balões que já passaram do tempo (devolve o mesmo objeto se nada mudou). */
export function activeBubbles(bubbles: QuickMessageBubbles, now: number): QuickMessageBubbles {
  const entries = Object.entries(bubbles);
  const kept = entries.filter(([, bubble]) => now - bubble.at < QUICK_MESSAGE_DURATION_MS);
  return kept.length === entries.length ? bubbles : Object.fromEntries(kept);
}
