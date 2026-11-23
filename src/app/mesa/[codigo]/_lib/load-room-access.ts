import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

/** O que a página `/mesa/[codigo]` deve mostrar para quem está abrindo. */
export type RoomAccess =
  | { kind: "not-found" }
  | { kind: "closed" }
  | { kind: "member"; status: "waiting" | "playing"; userId: string }
  | { kind: "outsider" };

/** Descobre se a mesa existe e se o jogador da sessão já está sentado nela. */
export async function loadRoomAccess(code: string): Promise<RoomAccess> {
  const admin = createAdminClient();
  const { data: room, error } = await admin
    .from("rooms")
    .select("id, status")
    .eq("code", code)
    .maybeSingle();
  if (error) throw error;
  if (!room) return { kind: "not-found" };
  if (room.status === "finished") return { kind: "closed" };

  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims.sub;
  if (!userId) return { kind: "outsider" };

  const { data: seat, error: seatError } = await admin
    .from("room_players")
    .select("seat")
    .eq("room_id", room.id)
    .eq("user_id", userId)
    .is("left_at", null)
    .maybeSingle();
  if (seatError) throw seatError;

  return seat ? { kind: "member", status: room.status, userId } : { kind: "outsider" };
}
