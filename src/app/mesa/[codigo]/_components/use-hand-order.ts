"use client";

import { useCallback, useSyncExternalStore } from "react";
import type { Tile } from "@/lib/game";
import { HAND_ORDER_PREFIX, handOrderKey, serializeHandOrder } from "@/lib/match/hand-order";

/** Avisa a mesa aberta nesta aba quando a ordem muda. */
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Ordem guardada só na memória, quando o navegador não deixa usar a `sessionStorage`. */
const memory = new Map<string, string>();

function storage(): Storage | null {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

function readRaw(key: string): string | null {
  try {
    return storage()?.getItem(key) ?? memory.get(key) ?? null;
  } catch {
    return memory.get(key) ?? null;
  }
}

function writeRaw(key: string, raw: string) {
  const store = storage();
  try {
    if (!store) throw new Error("sem armazenamento");
    // Só a rodada atual importa: apaga a ordem das rodadas anteriores.
    for (let i = store.length - 1; i >= 0; i--) {
      const other = store.key(i);
      if (other?.startsWith(HAND_ORDER_PREFIX) && other !== key) store.removeItem(other);
    }
    store.setItem(key, raw);
  } catch {
    // Sem armazenamento (modo privado, cota cheia), a ordem vale só enquanto a página está aberta.
    memory.clear();
    memory.set(key, raw);
  }
  for (const listener of listeners) listener();
}

/**
 * Ordem da mão escolhida pelo jogador nesta rodada, guardada na `sessionStorage` (texto cru,
 * para o `useSyncExternalStore` comparar), e a função que guarda uma nova ordem.
 */
export function useHandOrder(roundId: string): [string | null, (hand: readonly Tile[]) => void] {
  const key = handOrderKey(roundId);
  const raw = useSyncExternalStore(
    subscribe,
    () => readRaw(key),
    () => null,
  );
  const save = useCallback((hand: readonly Tile[]) => writeRaw(key, serializeHandOrder(hand)), [key]);
  return [raw, save];
}
