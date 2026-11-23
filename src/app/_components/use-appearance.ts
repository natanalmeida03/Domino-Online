"use client";

import { useCallback, useSyncExternalStore } from "react";
import {
  APPEARANCE_STORAGE_KEY,
  DEFAULT_APPEARANCE,
  parseAppearance,
  serializeAppearance,
  type Appearance,
} from "@/lib/appearance/appearance";

/** Avisa as telas abertas nesta aba (o evento `storage` só chega nas outras abas). */
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === APPEARANCE_STORAGE_KEY) listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

/** Escolha guardada só na memória, quando o navegador não deixa usar o `localStorage`. */
let memoryRaw: string | null = null;

function readRaw(): string | null {
  try {
    return window.localStorage.getItem(APPEARANCE_STORAGE_KEY);
  } catch {
    // Navegador sem acesso ao armazenamento (modo privado, bloqueio de cookies).
    return memoryRaw;
  }
}

/** Guarda o último valor lido, para o `useSyncExternalStore` receber o mesmo objeto. */
let cache: { raw: string | null; value: Appearance } = { raw: null, value: DEFAULT_APPEARANCE };

function getSnapshot(): Appearance {
  const raw = readRaw();
  if (raw !== cache.raw) cache = { raw, value: parseAppearance(raw) };
  return cache.value;
}

function getServerSnapshot(): Appearance {
  return DEFAULT_APPEARANCE;
}

export function saveAppearance(appearance: Appearance) {
  const raw = serializeAppearance(appearance);
  try {
    window.localStorage.setItem(APPEARANCE_STORAGE_KEY, raw);
  } catch {
    // Sem armazenamento, a escolha vale só enquanto a página está aberta.
    memoryRaw = raw;
  }
  for (const listener of listeners) listener();
}

/** Aparência escolhida pelo jogador, salva no navegador e igual em todas as telas da mesa. */
export function useAppearance(): [Appearance, (appearance: Appearance) => void] {
  const appearance = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const save = useCallback((next: Appearance) => saveAppearance(next), []);
  return [appearance, save];
}
