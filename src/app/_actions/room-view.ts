import type { createAdminClient } from "@/lib/supabase/admin";
import { describeRow, toWaitingRoomState } from "@/lib/room/room-snapshot";
import type { WaitingRoomState } from "@/lib/room/waiting-room";

type AdminClient = ReturnType<typeof createAdminClient>;

/**
 * Jogador sentado na mesa em jogo: os nomes vêm daqui, porque o RLS só mostra o próprio perfil.
 * `userId` é a chave do jogador (`bot:<id>` para bots).
 */
export type SeatedPlayer = { userId: string; seat: number; name: string; isBot?: boolean };

/** O que a página `/mesa/[codigo]` mostra para quem está abrindo. */
export type RoomView =
  | { kind: "waiting"; roomId: string; viewerId: string; room: WaitingRoomState }
  | {
      kind: "playing";
      roomId: string;
      viewerId: string;
      /** Anfitrião da mesa: só ele pode cancelar a partida. */
      hostId: string;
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
 * Lê a mesa, os jogadores presentes (na mesma consulta) e os nomes deles. Antes, encerra
 * as mesas em espera paradas há mais de 30 minutos, para quem abrir uma delas ver que foi
 * encerrada. `closeStale: false` pula essa limpeza quando ela acabou de rodar (a releitura
 * logo depois de uma ação na sala).
 */
export async function loadRoomView(
  admin: AdminClient,
  code: string,
  viewerId: string | null,
  { closeStale = true }: { closeStale?: boolean } = {},
): Promise<RoomView> {
  if (closeStale) {
    const { error: staleError } = await admin.rpc("close_stale_waiting_rooms");
    if (staleError) console.error("Falha ao encerrar as mesas paradas:", staleError);
  }

  const { data: room, error } = await admin
    .from("rooms")
    .select(
      "id, code, host_id, visibility, status, max_players, target_score, turn_time, room_players(id, user_id, seat, is_ready, bot_level, bot_name)",
    )
    .eq("code", code)
    .is("room_players.left_at", null)
    .maybeSingle();
  if (error) throw error;
  if (!room) return { kind: "not-found" };
  if (room.status === "finished") return { kind: "closed" };

  const players = room.room_players;

  if (!viewerId || !players.some((player) => player.user_id === viewerId)) {
    return { kind: "outsider" };
  }
  const people = players.flatMap((player) => (player.user_id ? [player.user_id] : []));
  const ids = [...new Set([room.host_id, ...people])];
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
      hostId: room.host_id,
      targetScore: room.target_score,
      turnTime: room.turn_time,
      players: players
        .map((player) => {
          const { key, name, botLevel } = describeRow(player, names);
          return { userId: key, seat: player.seat, name, ...(botLevel ? { isBot: true } : {}) };
        })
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
