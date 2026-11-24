"use server";

import { sessionUserId } from "@/app/_actions/player-session";
import { createAdminClient } from "@/lib/supabase/admin";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** O que acontece com a mesa depois de cancelar a partida. */
export type CancelMode = "waiting" | "close";

export type CancelMatchError = "not_host" | "no_match" | "unknown";

export type CancelMatchResult =
  | { ok: true; room: "waiting" | "closed" }
  | { ok: false; error: CancelMatchError; message: string };

const MESSAGES: Record<CancelMatchError, string> = {
  not_host: "Só o anfitrião pode cancelar a partida.",
  no_match: "A partida já terminou.",
  unknown: "Não foi possível cancelar a partida. Tente de novo.",
};

function fail(error: CancelMatchError): CancelMatchResult {
  return { ok: false, error, message: MESSAGES[error] };
}

/**
 * O anfitrião cancela a partida em andamento, sem vencedor e sem W.O. Com `waiting`, a mesa
 * volta para a sala de espera com os mesmos jogadores, duplas e regras; com `close`, a mesa
 * é encerrada para todos. O banco confere que quem pede é o anfitrião.
 */
export async function cancelMatch(roomId: string, mode: CancelMode): Promise<CancelMatchResult> {
  if (!UUID.test(roomId)) return fail("not_host");
  try {
    const userId = await sessionUserId();
    if (!userId) return fail("not_host");

    const { data, error } = await createAdminClient().rpc("cancel_match", {
      p_room_id: roomId,
      p_user_id: userId,
      p_close_room: mode === "close",
    });
    if (error) throw error;
    switch (data) {
      case "waiting":
        return { ok: true, room: "waiting" };
      case "closed":
        return { ok: true, room: "closed" };
      case "not_host":
      case "not_found":
        return fail("not_host");
      case "no_match":
        return fail("no_match");
      default:
        throw new Error(`cancel_match devolveu ${JSON.stringify(data)}`);
    }
  } catch (cause) {
    console.error("Falha ao cancelar a partida:", cause);
    return fail("unknown");
  }
}
