import type { Rng } from "../types";
import type { BotLevel } from "./strategy";

export const BOT_NAMES: readonly string[] = [
  "Bot Zé",
  "Bot Tião",
  "Bot Lia",
  "Bot Nina",
  "Bot Juca",
  "Bot Bia",
  "Bot Dito",
  "Bot Cida",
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
