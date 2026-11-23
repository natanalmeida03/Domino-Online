/**
 * Código de convite das mesas: curto, fácil de ditar e de digitar.
 *
 * Usa só letras maiúsculas e algarismos, sem os caracteres que se confundem
 * (`0`/`O` e `1`/`I`). Segue o formato aceito pelo banco (`^[A-Z0-9]{6}$`).
 */

export const ROOM_CODE_LENGTH = 6;

export const ROOM_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/** Tentativas de sortear um código ainda livre antes de desistir de criar a mesa. */
export const ROOM_CODE_MAX_ATTEMPTS = 5;

/** Devolve um número aleatório em `[0, 1)`, como `Math.random`. */
export type RandomSource = () => number;

/** Gera um código de mesa. Receba `random` para tornar o resultado previsível nos testes. */
export function generateRoomCode(random: RandomSource = Math.random): string {
  let code = "";
  for (let i = 0; i < ROOM_CODE_LENGTH; i++) {
    const index = Math.floor(random() * ROOM_CODE_ALPHABET.length);
    code += ROOM_CODE_ALPHABET[Math.min(index, ROOM_CODE_ALPHABET.length - 1)];
  }
  return code;
}

/** Deixa o código digitado no formato canônico: sem espaços e em maiúsculas. */
export function normalizeRoomCode(raw: string): string {
  return raw.replace(/[\s-]+/g, "").toUpperCase();
}

/**
 * Extrai o código do que o jogador digitou ou colou: o próprio código (com ou sem
 * espaços e hífens, em qualquer caixa) ou o link de convite inteiro (`.../mesa/K7P4XM`).
 */
export function parseRoomCodeInput(raw: string): string {
  const fromLink = raw.match(/\/mesa\/([^/?#\s]+)/i);
  return normalizeRoomCode(fromLink ? decodeURIComponent(fromLink[1]) : raw);
}

const ROOM_CODE_PATTERN = new RegExp(`^[${ROOM_CODE_ALPHABET}]{${ROOM_CODE_LENGTH}}$`);

/** Diz se o código (já normalizado) pode ser de uma mesa. */
export function isValidRoomCode(code: string): boolean {
  return ROOM_CODE_PATTERN.test(code);
}
