import type { createAdminClient } from "@/lib/supabase/admin";
import { toWaitingRoomState } from "@/lib/room/room-snapshot";
import type { WaitingRoomState } from "@/lib/room/waiting-room";

type AdminClient = ReturnType<typeof createAdminClient>;

/** Jogador sentado na mesa em jogo: os nomes vêm daqui, porque o RLS só mostra o próprio perfil. */
export type SeatedPlayer = { userId: string; seat: number; name: string };

/** O que a página `/mesa/[codigo]` mostra para quem está abrindo. */
export type RoomView =
  | { kind: "waiting"; roomId: string; viewerId: string; room: WaitingRoomState }
  | {
      kind: "playing";
      roomId: string;
      viewerId: string;
      players: SeatedPlayer[];
      /** Pontos para vencer a partida. */
      targetScore: number;
      /** Segundos por jogada, ou `null` no tempo livre. */
      turnTime: number | null;
    }
  | { kind: "closed" }
  | { kind: "not-found" }
  /** A mesa existe, mas o jogador não está sentado nela (ou não tem sessão). */
  | { kind: "outsider" };

/**
 * Lê a mesa, os jogadores presentes e os nomes deles. Antes, encerra as mesas em espera
 * paradas há mais de 30 minutos, para quem abrir uma delas ver que foi encerrada.
 */
export async function loadRoomView(
  admin: AdminClient,
  code: string,
  viewerId: string | null,
): Promise<RoomView> {
  const { error: staleError } = await admin.rpc("close_stale_waiting_rooms");
  if (staleError) console.error("Falha ao encerrar as mesas paradas:", staleError);

  const { data: room, error } = await admin
    .from("rooms")
    .select("id, code, host_id, visibility, status, max_players, target_score, turn_time")
    .eq("code", code)
    .maybeSingle();
  if (error) throw error;
  if (!room) return { kind: "not-found" };
  if (room.status === "finished") return { kind: "closed" };

  const { data: players, error: playersError } = await admin
    .from("room_players")
    .select("user_id, seat, is_ready")
    .eq("room_id", room.id)
    .is("left_at", null);
  if (playersError) throw playersError;

  if (!viewerId || !players.some((player) => player.user_id === viewerId)) {
    return { kind: "outsider" };
  }
  const ids = [...new Set([room.host_id, ...players.map((player) => player.user_id)])];
  const { data: profiles, error: profilesError } = await admin
    .from("profiles")
    .select("id, display_name")
    .in("id", ids);
  if (profilesError) throw profilesError;

  const names = new Map(profiles.map((profile) => [profile.id, profile.display_name]));

  if (room.status === "playing") {
    return {
      kind: "playing",
      roomId: room.id,
      viewerId,
      targetScore: room.target_score,
      turnTime: room.turn_time,
      players: players
        .map((player) => ({
          userId: player.user_id,
          seat: player.seat,
          name: names.get(player.user_id) ?? "Jogador",
        }))
        .sort((a, b) => a.seat - b.seat),
    };
  }

  return {
    kind: "waiting",
    roomId: room.id,
    viewerId,
    room: toWaitingRoomState(room, players, names),
  };
}
