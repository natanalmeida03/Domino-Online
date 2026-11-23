/**
 * Leitura da rodada em andamento pelo cliente, com o cliente do navegador (sujeito ao RLS):
 * o estado público da rodada (mesa, vez e quantas peças cada um tem) e só a mão do próprio
 * jogador. As conversões das linhas do banco são funções puras.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import type { Board, Seat, Tile } from "@/lib/game";
import type { Database, Json } from "@/lib/supabase/database.types";

export type PublicRound = {
  id: string;
  matchId: string;
  number: number;
  status: "playing" | "finished";
  board: Board;
  startingSeat: Seat;
  currentSeat: Seat;
  /** Quantas peças cada lugar tem na mão (índice = lugar). */
  tileCounts: number[];
};

export type PlayerRound = {
  round: PublicRound;
  /** Mão do jogador, ou `null` se ele não recebeu peças nesta rodada. */
  hand: Tile[] | null;
};

type RoundRow = Pick<
  Database["public"]["Tables"]["rounds"]["Row"],
  "id" | "match_id" | "number" | "status" | "board" | "starting_seat" | "current_seat" | "tile_counts"
>;

const ROUND_COLUMNS =
  "id, match_id, number, status, board, starting_seat, current_seat, tile_counts";

function isPip(value: unknown): value is number {
  return Number.isInteger(value) && (value as number) >= 0 && (value as number) <= 6;
}

function toSeat(value: number): Seat {
  if (!Number.isInteger(value) || value < 0 || value > 3) {
    throw new Error(`Lugar inválido: ${value}`);
  }
  return value as Seat;
}

/** Converte `[a, b]` do banco em peça; recusa qualquer outra coisa. */
export function parseTile(value: unknown): Tile {
  if (!Array.isArray(value) || value.length !== 2 || !isPip(value[0]) || !isPip(value[1])) {
    throw new Error(`Peça inválida: ${JSON.stringify(value)}`);
  }
  return [value[0], value[1]];
}

export function parseTiles(value: Json): Tile[] {
  if (!Array.isArray(value)) throw new Error("Lista de peças inválida.");
  return value.map(parseTile);
}

export function parseBoard(value: Json): Board {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Mesa inválida.");
  }
  const { tiles, openingTile } = value;
  return {
    tiles: parseTiles(tiles ?? []),
    openingTile: openingTile == null ? null : parseTile(openingTile),
  };
}

export function toPublicRound(row: RoundRow): PublicRound {
  return {
    id: row.id,
    matchId: row.match_id,
    number: row.number,
    status: row.status,
    board: parseBoard(row.board),
    startingSeat: toSeat(row.starting_seat),
    currentSeat: toSeat(row.current_seat),
    tileCounts: [...row.tile_counts],
  };
}

/**
 * Rodada mais recente da partida mais recente da mesa, com a mão do jogador.
 * Devolve `null` enquanto a mesa não tem partida.
 */
export async function loadPlayerRound(
  supabase: SupabaseClient<Database>,
  roomId: string,
  userId: string,
): Promise<PlayerRound | null> {
  const { data: match, error: matchError } = await supabase
    .from("matches")
    .select("id")
    .eq("room_id", roomId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (matchError) throw matchError;
  if (!match) return null;

  const { data: round, error: roundError } = await supabase
    .from("rounds")
    .select(ROUND_COLUMNS)
    .eq("match_id", match.id)
    .order("number", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (roundError) throw roundError;
  if (!round) return null;

  const { data: hand, error: handError } = await supabase
    .from("hands")
    .select("tiles")
    .eq("round_id", round.id)
    .eq("user_id", userId)
    .maybeSingle();
  if (handError) throw handError;

  return { round: toPublicRound(round), hand: hand ? parseTiles(hand.tiles) : null };
}
