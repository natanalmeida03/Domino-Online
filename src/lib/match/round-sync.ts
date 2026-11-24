/**
 * Sincronização da rodada pelo Realtime: aplica na hora a linha de `rounds` que chega no
 * evento (a jogada dos outros, inclusive dos bots, aparece sem esperar a recarga) e evita
 * que uma recarga mais antiga apague um estado mais novo. A recarga completa continua
 * trazendo o que o evento não tem (jogadas recentes e a mão do jogador).
 */

import type { Seat } from "@/lib/game";
import { toPublicRound, type PlayerRound } from "./player-round";

/**
 * Estado com a linha nova da rodada atual, vinda do evento `UPDATE` de `rounds`. Devolve
 * `null` quando não dá para aplicar só com a linha: é outra rodada, a linha é mais antiga
 * que o estado, ela é inválida ou a mão do próprio jogador mudou (a mão só vem na recarga).
 */
export function applyRoundRow(
  data: PlayerRound | null,
  row: unknown,
  viewerSeat: Seat,
): PlayerRound | null {
  if (!data || !row || typeof row !== "object") return null;
  let round;
  try {
    round = toPublicRound(row as Parameters<typeof toPublicRound>[0]);
  } catch {
    return null;
  }
  if (round.id !== data.round.id || round.matchId !== data.match.id) return null;
  if (round.moveCount <= data.round.moveCount) return null;
  if (round.tileCounts[viewerSeat] !== data.round.tileCounts[viewerSeat]) return null;
  return { ...data, round };
}

/**
 * Escolhe entre o estado atual e o que uma recarga trouxe: fica com o atual só quando a
 * recarga é da mesma rodada e está atrás dele (começou antes de um evento já aplicado).
 */
export function newerRound(current: PlayerRound | null, loaded: PlayerRound | null): PlayerRound | null {
  if (!current || !loaded) return loaded;
  if (current.round.id !== loaded.round.id) return loaded;
  return loaded.round.moveCount < current.round.moveCount ? current : loaded;
}
