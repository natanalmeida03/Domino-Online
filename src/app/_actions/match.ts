"use server";

import { sessionUserId } from "@/app/_actions/player-session";
import { createCryptoRng, dealRound, type Seat } from "@/lib/game";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Json } from "@/lib/supabase/database.types";

export type StartNextRoundResult =
  | { ok: true; roundId: string }
  | { ok: false; error: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const GENERIC_ERROR = "Não foi possível começar a próxima rodada. Tente de novo.";

/**
 * Começa a próxima rodada da partida, depois que a atual terminou e enquanto a partida não
 * acabou. A vez começa em quem bateu a rodada anterior, mas ele ou o parceiro podem sair
 * (saída livre, veja `seatsToPlay`); depois de um trancado sai quem tem o 6|6. O valor da
 * rodada (2x, 4x... depois de trancados seguidos) é definido pelo banco.
 *
 * Qualquer jogador da mesa pode chamar: `start_next_round()` trava a partida, então
 * chamadas ao mesmo tempo criam uma rodada só, e quem chega depois recebe a mesma rodada.
 */
export async function startNextRound(matchId: string): Promise<StartNextRoundResult> {
  if (!UUID.test(matchId)) return { ok: false, error: "Partida não encontrada." };

  try {
    const userId = await sessionUserId();
    if (!userId) return { ok: false, error: "Você não está nesta partida." };

    const admin = createAdminClient();

    const { data: match, error: matchError } = await admin
      .from("matches")
      .select("room_id, status")
      .eq("id", matchId)
      .maybeSingle();
    if (matchError) throw matchError;
    if (!match) return { ok: false, error: "Partida não encontrada." };

    const { data: member, error: memberError } = await admin
      .from("room_players")
      .select("seat")
      .eq("room_id", match.room_id)
      .eq("user_id", userId)
      .is("left_at", null)
      .maybeSingle();
    if (memberError) throw memberError;
    if (!member) return { ok: false, error: "Você não está nesta partida." };

    if (match.status !== "playing") return { ok: false, error: "A partida já terminou." };

    const { data: previous, error: previousError } = await admin
      .from("rounds")
      .select("id, status, winner_seat")
      .eq("match_id", matchId)
      .order("number", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (previousError) throw previousError;
    if (!previous) return { ok: false, error: "Partida não encontrada." };
    if (previous.status === "playing") return { ok: true, roundId: previous.id };

    const round = dealRound(createCryptoRng(), previous.winner_seat as Seat | null);
    const { data, error } = await admin.rpc("start_next_round", {
      p_match_id: matchId,
      p_hands: round.hands as unknown as Json,
      p_starting_seat: round.startingSeat,
    });
    if (error) throw error;

    const result = data?.[0];
    switch (result?.status) {
      case "started":
      // Outro jogador começou a rodada ao mesmo tempo: é a mesma rodada para todos.
      case "round_in_progress":
        return { ok: true, roundId: result.round_id };
      case "match_over":
        return { ok: false, error: "A partida já terminou." };
      case "missing_players":
        return { ok: false, error: "Faltam jogadores na mesa para a próxima rodada." };
      case "not_found":
        return { ok: false, error: "Partida não encontrada." };
      default:
        throw new Error(`start_next_round devolveu ${JSON.stringify(data)}`);
    }
  } catch (cause) {
    console.error("Falha ao começar a próxima rodada:", cause);
    return { ok: false, error: GENERIC_ERROR };
  }
}
