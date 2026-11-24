/**
 * Regras de ausência na partida: quando um jogador conta como desconectado, quando a vez dele
 * é jogada no automático e quando a dupla dele perde por W.O. Funções puras.
 *
 * Há dois sinais:
 * - a Presence do Realtime, na tela, diz na hora quem está com a mesa aberta (o ícone de
 *   desconectado no assento e a hora de pedir ao servidor a jogada automática ou o W.O.);
 * - `room_players.last_seen_at`, renovado pelo sinal de vida, é o que o servidor confere
 *   antes de jogar no lugar de alguém ou dar W.O. (ninguém consegue forjar a ausência do outro).
 */

/** Intervalo do sinal de vida enviado pela tela da partida. */
export const HEARTBEAT_INTERVAL_MS = 15_000;

/** Sem sinal de vida há esse tempo, o jogador conta como ausente para o servidor. */
export const AWAY_AFTER_SECONDS = 40;

/** No tempo livre, a vez de um jogador ausente é jogada no automático depois desse tempo. */
export const AWAY_TURN_SECONDS = 30;

/** Ausente há esse tempo, a dupla do jogador perde a partida por W.O. */
export const FORFEIT_AFTER_SECONDS = 180;

function secondsSince(from: Date, now: Date): number {
  return (now.getTime() - from.getTime()) / 1000;
}

/** Diz se o jogador está sem sinal de vida há `AWAY_AFTER_SECONDS` ou mais. */
export function isAway(lastSeenAt: Date, now: Date): boolean {
  return secondsSince(lastSeenAt, now) >= AWAY_AFTER_SECONDS;
}

/**
 * Segundos da vez de um jogador: o tempo por jogada da mesa ou, no tempo livre, o tempo da
 * vez de quem está ausente. `null` = a vez não tem limite.
 */
export function turnLimitSeconds(turnTime: number | null, away: boolean): number | null {
  if (turnTime !== null) return turnTime;
  return away ? AWAY_TURN_SECONDS : null;
}

/** Para cada jogador desconectado, desde quando (ms) a tela o vê fora da mesa. */
export type OfflineSince = Readonly<Record<string, number>>;

/**
 * Atualiza desde quando cada jogador está desconectado, a partir de quem está com a mesa
 * aberta (`online`). Quem voltou sai da lista; quem saiu entra com `now`; quem continua
 * fora mantém o horário antigo. O próprio jogador nunca está desconectado.
 */
export function updateOfflineSince(
  previous: OfflineSince,
  playerIds: readonly string[],
  online: ReadonlySet<string>,
  viewerId: string,
  now: number,
): OfflineSince {
  const next: Record<string, number> = {};
  for (const id of playerIds) {
    if (id === viewerId || online.has(id)) continue;
    next[id] = previous[id] ?? now;
  }
  return next;
}

/** Jogadores desconectados há pelo menos `seconds`, para pedir o W.O. ao servidor. */
export function offlineFor(offline: OfflineSince, seconds: number, now: number): string[] {
  return Object.entries(offline)
    .filter(([, since]) => now - since >= seconds * 1000)
    .map(([id]) => id);
}
