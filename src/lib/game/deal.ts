import { HAND_SIZE, PLAYER_COUNT, countDoubles, createDeck } from "./tiles";
import type { Hand, Rng, Tile } from "./types";

/** Máximo de buchas (carroções) que um jogador pode receber na distribuição. */
export const MAX_DOUBLES_PER_HAND = 5;

/** Limite de tentativas do `dealValid`. Na prática uma ou duas bastam. */
const MAX_DEAL_ATTEMPTS = 1000;

/** Embaralha (Fisher–Yates) sem alterar o array recebido. */
export function shuffle(deck: readonly Tile[], rng: Rng): Tile[] {
  const result = [...deck];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

/** Distribui as peças em sequência: as primeiras `handSize` para o lugar 0, e assim por diante. */
export function deal(
  deck: readonly Tile[],
  players: number = PLAYER_COUNT,
  handSize: number = HAND_SIZE,
): Tile[][] {
  if (players * handSize > deck.length) {
    throw new RangeError(
      `Não há peças suficientes para ${players} jogadores com ${handSize} peças cada.`,
    );
  }
  return Array.from({ length: players }, (_, seat) =>
    deck.slice(seat * handSize, (seat + 1) * handSize),
  );
}

/** Ninguém pode receber mais de 5 buchas. */
export function isValidDeal(hands: readonly Hand[]): boolean {
  return hands.every((hand) => countDoubles(hand) <= MAX_DOUBLES_PER_HAND);
}

/** Embaralha e distribui de novo até a distribuição ser válida. */
export function dealValid(rng: Rng): Tile[][] {
  for (let attempt = 0; attempt < MAX_DEAL_ATTEMPTS; attempt++) {
    const hands = deal(shuffle(createDeck(), rng));
    if (isValidDeal(hands)) {
      return hands;
    }
  }
  throw new Error("Não foi possível gerar uma distribuição válida.");
}

/**
 * Gerador determinístico (mulberry32) para testes e para reproduzir uma partida a
 * partir de uma semente. No servidor, prefira uma fonte criptográfica.
 */
export function createSeededRng(seed: number): Rng {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Gerador com aleatoriedade criptográfica (`crypto.getRandomValues`), para embaralhar as
 * peças no servidor sem que ninguém consiga prever a distribuição.
 */
export function createCryptoRng(): Rng {
  const buffer = new Uint32Array(1);
  return () => {
    crypto.getRandomValues(buffer);
    return buffer[0] / 4294967296;
  };
}
