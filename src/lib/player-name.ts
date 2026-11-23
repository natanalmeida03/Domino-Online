/** Chave do `localStorage` onde a tela inicial guarda o nome do jogador. */
export const PLAYER_NAME_STORAGE_KEY = "domino:player-name";

export const PLAYER_NAME_MIN_LENGTH = 2;
export const PLAYER_NAME_MAX_LENGTH = 20;

export type PlayerNameResult =
  | { ok: true; name: string }
  | { ok: false; error: string };

/**
 * Normaliza e valida o nome que o jogador digitou na tela inicial.
 * Remove espaços das pontas e junta espaços repetidos antes de validar.
 */
export function validatePlayerName(raw: string): PlayerNameResult {
  const name = raw.trim().replace(/\s+/g, " ");

  if (name.length === 0) {
    return { ok: false, error: "Informe seu nome para jogar." };
  }
  if (name.length < PLAYER_NAME_MIN_LENGTH) {
    return {
      ok: false,
      error: `O nome precisa ter pelo menos ${PLAYER_NAME_MIN_LENGTH} caracteres.`,
    };
  }
  if (name.length > PLAYER_NAME_MAX_LENGTH) {
    return {
      ok: false,
      error: `O nome pode ter no máximo ${PLAYER_NAME_MAX_LENGTH} caracteres.`,
    };
  }
  if (!/[\p{L}\p{N}]/u.test(name)) {
    return { ok: false, error: "Use pelo menos uma letra ou número." };
  }

  return { ok: true, name };
}
