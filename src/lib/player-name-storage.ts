import { PLAYER_NAME_STORAGE_KEY } from "@/lib/player-name";

/** Nome guardado no navegador pela tela inicial (ou `undefined` sem acesso ao storage). */
export function readSavedName(): string | undefined {
  try {
    return window.localStorage.getItem(PLAYER_NAME_STORAGE_KEY) ?? undefined;
  } catch {
    return undefined;
  }
}

/** Guarda o nome no navegador. Sem acesso ao storage (aba anônima, bloqueio etc.), ignora. */
export function savePlayerName(name: string) {
  try {
    window.localStorage.setItem(PLAYER_NAME_STORAGE_KEY, name);
  } catch {
    // Segue sem salvar.
  }
}
