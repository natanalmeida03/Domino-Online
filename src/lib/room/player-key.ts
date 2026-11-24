/**
 * Chave de cada jogador da mesa na tela e nas ações. Pessoas usam o id do usuário; bots,
 * que não têm usuário, usam `bot:` mais o id da linha em `room_players`.
 */

const BOT_PREFIX = "bot:";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function botKey(rowId: string): string {
  return `${BOT_PREFIX}${rowId}`;
}

/** Id da linha do bot em `room_players`, ou `null` se a chave não é de um bot. */
export function botIdFromKey(key: string): string | null {
  if (!key.startsWith(BOT_PREFIX)) return null;
  const id = key.slice(BOT_PREFIX.length);
  return UUID.test(id) ? id : null;
}

export function isBotKey(key: string): boolean {
  return botIdFromKey(key) !== null;
}

/** Chave de uma linha de `room_players`. */
export function playerKey(row: { id: string; user_id: string | null }): string {
  return row.user_id ?? botKey(row.id);
}
