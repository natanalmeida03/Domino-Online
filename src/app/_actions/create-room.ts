"use server";

import { resolvePlayerId } from "@/app/_actions/player-session";
import { generateRoomCode, ROOM_CODE_MAX_ATTEMPTS } from "@/lib/room/room-code";
import { createAdminClient } from "@/lib/supabase/admin";

export type CreateRoomResult =
  | { ok: true; code: string }
  | { ok: false; reason: "no-session" }
  | { ok: false; reason: "error"; error: string };

const GENERIC_ERROR = "Não foi possível criar a mesa agora. Tente de novo em instantes.";

/** Violação de unicidade no Postgres (aqui, código de mesa repetido). */
const UNIQUE_VIOLATION = "23505";

type AdminClient = ReturnType<typeof createAdminClient>;

/** Cria a mesa com um código livre, gerando outro quando o sorteado já existe. */
async function insertRoom(admin: AdminClient, hostId: string) {
  for (let attempt = 0; attempt < ROOM_CODE_MAX_ATTEMPTS; attempt++) {
    const { data, error } = await admin
      .from("rooms")
      .insert({ code: generateRoomCode(), host_id: hostId, visibility: "private", status: "waiting" })
      .select("id, code")
      .single();

    if (!error) return data;
    if (error.code !== UNIQUE_VIOLATION) throw error;
  }
  throw new Error(`Nenhum código livre em ${ROOM_CODE_MAX_ATTEMPTS} tentativas.`);
}

/**
 * Cria uma mesa privada em espera, com o jogador como anfitrião no lugar 0.
 *
 * Sem sessão (ou sem perfil), usa `savedName` (o nome guardado no navegador) para criar
 * a sessão anônima; sem nome, devolve `no-session` para a tela pedir o nome de novo.
 * Cada jogador tem no máximo uma mesa em espera: as anteriores são fechadas.
 */
export async function createRoom(savedName?: string): Promise<CreateRoomResult> {
  try {
    const admin = createAdminClient();

    const hostId = await resolvePlayerId(admin, savedName);
    if (!hostId) return { ok: false, reason: "no-session" };

    const room = await insertRoom(admin, hostId);

    const { error: seatError } = await admin
      .from("room_players")
      .insert({ room_id: room.id, user_id: hostId, seat: 0 });
    if (seatError) {
      await admin.from("rooms").delete().eq("id", room.id);
      throw seatError;
    }

    // Fecha as outras mesas em espera do jogador só depois que a nova está pronta.
    const { error: closeError } = await admin
      .from("rooms")
      .update({ status: "finished" })
      .eq("host_id", hostId)
      .eq("status", "waiting")
      .neq("id", room.id);
    if (closeError) console.error("Falha ao fechar as mesas antigas:", closeError);

    return { ok: true, code: room.code };
  } catch (error) {
    console.error("Falha ao criar a mesa:", error);
    return { ok: false, reason: "error", error: GENERIC_ERROR };
  }
}
