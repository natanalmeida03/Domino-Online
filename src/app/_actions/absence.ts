"use server";

import { sessionUserId } from "@/app/_actions/player-session";
import { FORFEIT_AFTER_SECONDS } from "@/lib/match/absence";
import { createAdminClient } from "@/lib/supabase/admin";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type ForfeitError = "not_member" | "no_match" | "not_absent" | "unknown";

export type ForfeitResult = { ok: true } | { ok: false; error: ForfeitError; message: string };

const MESSAGES: Record<ForfeitError, string> = {
  not_member: "Você não está nesta partida.",
  no_match: "A partida já terminou.",
  not_absent: "O jogador ainda pode voltar.",
  unknown: "Não foi possível encerrar a partida. Tente de novo.",
};

function fail(error: ForfeitError): ForfeitResult {
  return { ok: false, error, message: MESSAGES[error] };
}

/**
 * Sinal de vida da tela da partida: diz ao servidor que o jogador continua com a mesa
 * aberta. Sem ele por um tempo, a vez do jogador é jogada no automático e, depois, a dupla
 * dele perde por W.O. Devolve `false` se o jogador não está sentado na mesa.
 */
export async function heartbeat(roomId: string): Promise<boolean> {
  if (!UUID.test(roomId)) return false;
  try {
    const userId = await sessionUserId();
    if (!userId) return false;
    const { data, error } = await createAdminClient().rpc("touch_player", {
      p_room_id: roomId,
      p_user_id: userId,
    });
    if (error) throw error;
    return data === true;
  } catch (cause) {
    console.error("Falha ao enviar o sinal de vida:", cause);
    return false;
  }
}

async function forfeit(roomId: string, userId: string, absentSeconds?: number): Promise<ForfeitResult> {
  const admin = createAdminClient();
  const { data, error } = await admin.rpc("forfeit_match", {
    p_room_id: roomId,
    p_user_id: userId,
    ...(absentSeconds === undefined ? {} : { p_absent_seconds: absentSeconds }),
  });
  if (error) throw error;
  switch (data) {
    case "ok":
      return { ok: true };
    case "no_match":
    case "not_member":
    case "not_absent":
      return fail(data);
    default:
      throw new Error(`forfeit_match devolveu ${JSON.stringify(data)}`);
  }
}

/** "Abandonar": a dupla do jogador perde a partida por W.O. e a mesa é encerrada. */
export async function abandonMatch(roomId: string): Promise<ForfeitResult> {
  if (!UUID.test(roomId)) return fail("not_member");
  try {
    const userId = await sessionUserId();
    if (!userId) return fail("not_member");
    return await forfeit(roomId, userId);
  } catch (cause) {
    console.error("Falha ao abandonar a partida:", cause);
    return fail("unknown");
  }
}

/**
 * Pede o W.O. contra um jogador que sumiu. Só quem está sentado na mesa pode pedir, e o
 * banco só aceita se o jogador está sem sinal de vida há `FORFEIT_AFTER_SECONDS`.
 */
export async function claimForfeit(roomId: string, absentUserId: string): Promise<ForfeitResult> {
  if (!UUID.test(roomId) || !UUID.test(absentUserId)) return fail("not_member");
  try {
    const userId = await sessionUserId();
    if (!userId || userId === absentUserId) return fail("not_member");

    const admin = createAdminClient();
    const { data: member, error } = await admin
      .from("room_players")
      .select("user_id")
      .eq("room_id", roomId)
      .eq("user_id", userId)
      .is("left_at", null)
      .maybeSingle();
    if (error) throw error;
    if (!member) return fail("not_member");

    return await forfeit(roomId, absentUserId, FORFEIT_AFTER_SECONDS);
  } catch (cause) {
    console.error("Falha ao pedir o W.O.:", cause);
    return fail("unknown");
  }
}
