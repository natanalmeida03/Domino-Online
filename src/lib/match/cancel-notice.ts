/**
 * Aviso "O anfitrião cancelou a partida". A tela da partida grava o aviso antes de levar o
 * jogador de volta para a sala de espera, e a sala de espera mostra uma vez e apaga. Fica na
 * `sessionStorage` (só nesta aba): a sala de espera é outra tela, montada do zero.
 */

/** Texto do aviso mostrado na sala de espera. */
export const CANCEL_NOTICE = "O anfitrião cancelou a partida.";

type NoticeStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

const keyFor = (roomId: string) => `domino:partida-cancelada:${roomId}`;

/** A `sessionStorage` do navegador, ou `null` se não existe ou está bloqueada. */
export function browserStorage(): NoticeStorage | null {
  try {
    return typeof window === "undefined" ? null : window.sessionStorage;
  } catch {
    return null;
  }
}

/** Guarda o aviso para a sala de espera desta mesa. */
export function rememberCancelNotice(storage: NoticeStorage | null, roomId: string): void {
  try {
    storage?.setItem(keyFor(roomId), "1");
  } catch {
    // Sem armazenamento (modo privado, cota cheia): o jogador só não vê o aviso.
  }
}

/** Diz se há aviso guardado para a mesa, sem apagar. */
export function hasCancelNotice(storage: NoticeStorage | null, roomId: string): boolean {
  try {
    return storage?.getItem(keyFor(roomId)) === "1";
  } catch {
    return false;
  }
}

/** Apaga o aviso da mesa, depois de mostrado. */
export function clearCancelNotice(storage: NoticeStorage | null, roomId: string): void {
  try {
    storage?.removeItem(keyFor(roomId));
  } catch {
    // Nada a fazer.
  }
}
