"use server";

import { resolvePlayerId } from "@/app/_actions/player-session";
import { isValidRoomCode, parseRoomCodeInput } from "@/lib/room/room-code";
import { createAdminClient } from "@/lib/supabase/admin";

export type JoinRoomFailure = "invalid" | "not-found" | "full" | "started" | "closed" | "error";

export type JoinRoomResult =
  | { ok: true; code: string }
  | { ok: false; reason: "no-session" }
  | { ok: false; reason: JoinRoomFailure; error: string };

const JOIN_ROOM_ERRORS: Record<JoinRoomFailure, string> = {
  invalid: "Código inválido. Confira as 6 letras e números do convite.",
  "not-found": "Mesa não encontrada. Confira o código com quem te convidou.",
  full: "Mesa cheia. Todos os lugares já estão ocupados.",
  started: "A partida já começou nesta mesa.",
  closed: "Esta mesa foi encerrada.",
  error: "Não foi possível entrar na mesa agora. Tente de novo em instantes.",
};

/** Respostas de `public.join_room` que barram a entrada. */
const FAILURES: Record<string, JoinRoomFailure> = {
  not_found: "not-found",
  full: "full",
  started: "started",
  closed: "closed",
};

function failure(reason: JoinRoomFailure): JoinRoomResult {
  return { ok: false, reason, error: JOIN_ROOM_ERRORS[reason] };
}

/**
 * Coloca o jogador no próximo lugar livre da mesa (e na dupla desse lugar).
 *
 * Aceita o código ou o link de convite. Se o jogador já está na mesa, só confirma. A
 * checagem de vagas é atômica no banco (`public.join_room`), então duas entradas ao mesmo
 * tempo não passam do limite. Sem sessão e sem `savedName`, devolve `no-session` para a
 * tela pedir o nome.
 */
export async function joinRoom(rawCode: string, savedName?: string): Promise<JoinRoomResult> {
  const code = parseRoomCodeInput(rawCode);
  if (!isValidRoomCode(code)) return failure("invalid");

  try {
    const admin = createAdminClient();

    const userId = await resolvePlayerId(admin, savedName);
    if (!userId) return { ok: false, reason: "no-session" };

    const { data, error } = await admin.rpc("join_room", { p_code: code, p_user_id: userId });
    if (error) throw error;

    const status = data?.[0]?.status;
    if (status === "joined" || status === "already_member") return { ok: true, code };
    if (status && status in FAILURES) return failure(FAILURES[status]);
    throw new Error(`Resposta inesperada de join_room: ${String(status)}`);
  } catch (error) {
    console.error("Falha ao entrar na mesa:", error);
    return failure("error");
  }
}
