/**
 * Ordem das pedras na mão do jogador. É só visual e local: o jogador arruma a mão do jeito
 * que prefere, e a ordem fica no navegador (por rodada), sem ir para o servidor. As pedras
 * são identificadas pelo rótulo (`"2|5"`), que é único na mão.
 */

import type { Tile } from "@/lib/game";
import { tileLabel } from "./match-view";

/** Prefixo das chaves da `sessionStorage` com a ordem da mão. */
export const HAND_ORDER_PREFIX = "domino:ordem-mao:";

/** Chave da ordem da mão de uma rodada: cada rodada começa na ordem padrão. */
export const handOrderKey = (roundId: string) => `${HAND_ORDER_PREFIX}${roundId}`;

/**
 * Põe a mão na ordem guardada. As pedras que já saíram da mão são ignoradas, e as que não
 * estavam na ordem guardada vão para o fim, na ordem em que chegaram.
 */
export function orderHand(hand: readonly Tile[], saved: readonly string[] | null): Tile[] {
  if (!saved || saved.length === 0) return [...hand];
  const position = new Map(saved.map((label, index) => [label, index]));
  const known = hand.filter((tile) => position.has(tileLabel(tile)));
  const unknown = hand.filter((tile) => !position.has(tileLabel(tile)));
  known.sort((a, b) => position.get(tileLabel(a))! - position.get(tileLabel(b))!);
  return [...known, ...unknown];
}

/** Tira o item de `from` e o põe em `to` (índices da lista final). Índices fora da lista não mudam nada. */
export function moveItem<T>(items: readonly T[], from: number, to: number): T[] {
  const next = [...items];
  if (from < 0 || from >= items.length || to < 0 || to >= items.length || from === to) return next;
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

/**
 * Posição final da pedra `from` solta antes (`after = false`) ou depois da pedra `target`,
 * com os índices da mão antes do arraste.
 */
export function dropIndex(from: number, target: number, after: boolean): number {
  const slot = target + (after ? 1 : 0);
  return slot > from ? slot - 1 : slot;
}

/**
 * Mão arrumada pelo botão "Organizar": as buchas juntas no começo, da menor para a maior, e
 * depois as outras pedras agrupadas pelo menor número e, dentro dele, pelo maior.
 */
export function sortHand(hand: readonly Tile[]): Tile[] {
  const low = (tile: Tile) => Math.min(tile[0], tile[1]);
  const high = (tile: Tile) => Math.max(tile[0], tile[1]);
  const isDouble = (tile: Tile) => tile[0] === tile[1];
  return [...hand].sort(
    (a, b) =>
      Number(isDouble(b)) - Number(isDouble(a)) || low(a) - low(b) || high(a) - high(b),
  );
}

/** Lê a ordem guardada (lista de rótulos), ou `null` se não há ou está estragada. */
export function parseHandOrder(raw: string | null): string[] | null {
  if (!raw) return null;
  try {
    const value: unknown = JSON.parse(raw);
    return Array.isArray(value) && value.every((item) => typeof item === "string") ? value : null;
  } catch {
    return null;
  }
}

/** Ordem da mão para guardar. */
export const serializeHandOrder = (hand: readonly Tile[]) => JSON.stringify(hand.map(tileLabel));
