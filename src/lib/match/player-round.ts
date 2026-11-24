/**
 * Leitura da rodada em andamento pelo cliente, com o cliente do navegador (sujeito ao RLS):
 * o estado público da rodada (mesa, vez e quantas peças cada um tem) e só a mão do próprio
 * jogador. As conversões das linhas do banco são funções puras.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import type { Board, DominoType, MatchScore, RoundEndReason, Seat, Side, Team, Tile } from "@/lib/game";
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
  /** Jogadas e passes já feitos: muda a cada jogada. */
  moveCount: number;
  /** Início da vez de `currentSeat` (ISO 8601). */
  turnStartedAt: string;
  /** Como a rodada terminou; tudo `null` enquanto ela está em andamento. */
  endReason: RoundEndReason | null;
  dominoType: DominoType | null;
  winnerTeam: Team | null;
  winnerSeat: Seat | null;
  /** Pontos da dupla vencedora, já multiplicados pelo valor da rodada. */
  points: number;
  /** Valor da rodada: 1x, ou 2x, 4x... depois de trancados seguidos. */
  multiplier: number;
  /** Peças que sobraram em cada mão no fim da rodada (índice = lugar). */
  finalHands: Tile[][] | null;
};

export type PublicMatch = {
  id: string;
  /** `cancelled`: o anfitrião cancelou a partida, sem vencedor. */
  status: "playing" | "finished" | "cancelled";
  /** Pontos da dupla 0 e da dupla 1. */
  score: MatchScore;
  winnerTeam: Team | null;
  /** Lugar de quem abandonou a partida (W.O.), ou `null` se ela terminou no placar. */
  forfeitSeat: Seat | null;
};

/**
 * Jogada ou passe recente, para o aviso de "Passou" e o registro das últimas jogadas.
 * O `id` é o da linha em `moves` e identifica a jogada no registro.
 */
export type RecentMove =
  | { id: number; seat: Seat; type: "play"; tile: Tile; side: Side }
  | { id: number; seat: Seat; type: "pass" };

export type PlayerRound = {
  match: PublicMatch;
  round: PublicRound;
  /** Rodada anterior da partida, para o resumo de como ela terminou. */
  previousRound: PublicRound | null;
  /** Últimas jogadas da rodada atual, da mais nova para a mais antiga. */
  recentMoves: RecentMove[];
  /** Mão do jogador, ou `null` se ele não recebeu peças nesta rodada. */
  hand: Tile[] | null;
};

type RoundRow = Pick<
  Database["public"]["Tables"]["rounds"]["Row"],
  | "id"
  | "match_id"
  | "number"
  | "status"
  | "board"
  | "starting_seat"
  | "current_seat"
  | "tile_counts"
  | "move_count"
  | "turn_started_at"
  | "end_reason"
  | "domino_type"
  | "winner_team"
  | "winner_seat"
  | "points"
  | "multiplier"
  | "final_hands"
>;

type MatchRow = Pick<
  Database["public"]["Tables"]["matches"]["Row"],
  "id" | "status" | "team0_score" | "team1_score" | "winner_team" | "forfeit_seat"
>;

// Uma string só (sem concatenar), para o cliente tipado inferir as colunas.
const ROUND_COLUMNS =
  "id, match_id, number, status, board, starting_seat, current_seat, tile_counts, move_count, turn_started_at, end_reason, domino_type, winner_team, winner_seat, points, multiplier, final_hands";

const MATCH_WITH_ROUNDS =
  `id, status, team0_score, team1_score, winner_team, forfeit_seat, rounds(${ROUND_COLUMNS})` as const;

/** Quantas jogadas recentes carregar: bastam para o registro e para os passes desde a última peça. */
const RECENT_MOVES = 5;

function isPip(value: unknown): value is number {
  return Number.isInteger(value) && (value as number) >= 0 && (value as number) <= 6;
}

function toSeat(value: number): Seat {
  if (!Number.isInteger(value) || value < 0 || value > 3) {
    throw new Error(`Lugar inválido: ${value}`);
  }
  return value as Seat;
}

function toTeam(value: number): Team {
  if (value !== 0 && value !== 1) throw new Error(`Dupla inválida: ${value}`);
  return value;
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
  const { tiles, openingTile, anchor } = value;
  const parsed = parseTiles(tiles ?? []);
  const board: Board = {
    tiles: parsed,
    openingTile: openingTile == null ? null : parseTile(openingTile),
  };
  // A saída fica dentro da fileira; um valor estranho cai no padrão (a primeira peça).
  return Number.isInteger(anchor) && (anchor as number) > 0 && (anchor as number) < parsed.length
    ? { ...board, anchor: anchor as number }
    : board;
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
    moveCount: row.move_count,
    turnStartedAt: row.turn_started_at,
    endReason: row.end_reason,
    dominoType: row.domino_type,
    winnerTeam: row.winner_team === null ? null : toTeam(row.winner_team),
    winnerSeat: row.winner_seat === null ? null : toSeat(row.winner_seat),
    points: row.points,
    multiplier: row.multiplier,
    finalHands: Array.isArray(row.final_hands) ? row.final_hands.map(parseTiles) : null,
  };
}

export function toPublicMatch(row: MatchRow): PublicMatch {
  return {
    id: row.id,
    status: row.status,
    score: [row.team0_score, row.team1_score],
    winnerTeam: row.winner_team === null ? null : toTeam(row.winner_team),
    forfeitSeat: row.forfeit_seat === null ? null : toSeat(row.forfeit_seat),
  };
}

type MoveRow = Pick<Database["public"]["Tables"]["moves"]["Row"], "id" | "seat" | "type" | "tile" | "side">;

export function toRecentMove(row: MoveRow): RecentMove {
  const seat = toSeat(row.seat);
  if (row.type === "pass") return { id: row.id, seat, type: "pass" };
  return { id: row.id, seat, type: "play", tile: parseTile(row.tile), side: row.side ?? "right" };
}

/**
 * Rodada mais recente da partida mais recente da mesa, com a mão do jogador.
 * Devolve `null` enquanto a mesa não tem partida.
 *
 * Duas idas ao banco: a partida já vem com as duas últimas rodadas embutidas, e a mão e as
 * jogadas recentes (que só dependem da rodada) são lidas em paralelo.
 */
export async function loadPlayerRound(
  supabase: SupabaseClient<Database>,
  roomId: string,
  userId: string,
): Promise<PlayerRound | null> {
  const { data: match, error: matchError } = await supabase
    .from("matches")
    .select(MATCH_WITH_ROUNDS)
    .eq("room_id", roomId)
    .order("created_at", { ascending: false })
    // A rodada atual e a anterior (para o resumo de como ela terminou).
    .order("number", { ascending: false, referencedTable: "rounds" })
    .limit(2, { referencedTable: "rounds" })
    .limit(1)
    .maybeSingle();
  if (matchError) throw matchError;
  if (!match) return null;

  const [round, previous] = match.rounds ?? [];
  if (!round) return null;

  const [handResult, movesResult] = await Promise.all([
    supabase
      .from("hands")
      .select("tiles")
      .eq("round_id", round.id)
      .eq("user_id", userId)
      .maybeSingle(),
    supabase
      .from("moves")
      .select("id, seat, type, tile, side")
      .eq("round_id", round.id)
      .order("id", { ascending: false })
      .limit(RECENT_MOVES),
  ]);
  if (handResult.error) throw handResult.error;
  if (movesResult.error) throw movesResult.error;
  const hand = handResult.data;
  const moves = movesResult.data;

  return {
    match: toPublicMatch(match),
    round: toPublicRound(round),
    previousRound: previous ? toPublicRound(previous) : null,
    recentMoves: (moves ?? []).map(toRecentMove),
    hand: hand ? parseTiles(hand.tiles) : null,
  };
}
