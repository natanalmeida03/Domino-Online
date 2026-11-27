"use client";

import { useSyncExternalStore } from "react";
import { readSavedName } from "@/lib/player-name-storage";

/** O nome salvo só é lido ao montar; não há o que observar depois. */
function subscribe() {
  return () => {};
}

function getSnapshot(): string {
  return readSavedName() ?? "";
}

function getServerSnapshot(): string {
  return "";
}

/**
 * Nome guardado no navegador, para preencher os campos de nome. No servidor (e na
 * hidratação) é vazio; sem acesso ao storage, continua vazio.
 */
export function useSavedPlayerName(): string {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
