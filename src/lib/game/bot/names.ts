import type { Rng } from "../types";
import type { BotLevel } from "./strategy";

/** Nomes de pokémons; o cartão já mostra "Bot · Nível", então o nome vem sem prefixo. */
export const BOT_NAMES: readonly string[] = [
  "Pikachu",
  "Bulbasaur",
  "Charmander",
  "Squirtle",
  "Eevee",
  "Snorlax",
  "Psyduck",
  "Jigglypuff",
  "Meowth",
  "Gengar",
  "Togepi",
  "Mewtwo",
  "Onix",
  "Vulpix",
  "Lapras",
  "Dragonite",
  "Machamp",
  "Slowpoke",
  "Magikarp",
  "Ditto",
  "Chikorita",
  "Totodile",
  "Cyndaquil",
  "Lucario",
];

export const BOT_LEVEL_LABELS: Readonly<Record<BotLevel, string>> = {
  easy: "Fácil",
  medium: "Médio",
  hard: "Difícil",
};

/** Nível de quem acabou de ser adicionado. */
export const DEFAULT_BOT_LEVEL: BotLevel = "medium";

/** Nome para um bot novo, diferente dos que já estão na mesa (se ainda houver). */
export function pickBotName(used: readonly string[], rng: Rng): string {
  const free = BOT_NAMES.filter((name) => !used.includes(name));
  const pool = free.length > 0 ? free : BOT_NAMES;
  return pool[Math.floor(rng() * pool.length)];
}

/**
 * Nome pedido pelo cliente (que já mostra o bot na tela com ele), se é um nome de bot e
 * ainda não está na mesa; senão, sorteia outro.
 */
export function chooseBotName(
  requested: string | undefined,
  used: readonly string[],
  rng: Rng,
): string {
  if (requested && BOT_NAMES.includes(requested) && !used.includes(requested)) return requested;
  return pickBotName(used, rng);
}
