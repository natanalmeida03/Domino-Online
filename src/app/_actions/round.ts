"use server";

import { after } from "next/server";
import { startNextRound } from "@/app/_actions/match";
import { sessionUserId } from "@/app/_actions/player-session";
import { isAway, turnLimitSeconds } from "@/lib/match/absence";
import {
  createCryptoRng,
  finishRound,
  isTurnExpired,
  resolveTurn,
  timeoutMove,
  type MatchScore,
  type Move,
  type MoveError,
  type RoundState,
  type Seat,
  type Side,
  type Tile,
} from "@/lib/game";
import { chooseMove, isBotLevel, type BotLevel } from "@/lib/game/bot";
import { parseBoard, parseTile, parseTiles } from "@/lib/match/player-round";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Json } from "@/lib/supabase/database.types";

type AdminClient = ReturnType<typeof createAdminClient>;

/** Motivo de uma jogada recusada. Os da lógica do jogo vêm de `MoveError`. */
export type MoveActionError =
  | MoveError
  | "invalid_input"
  | "not_found"
  | "not_member"
  | "not_expired"
  | "conflict"
  | "not_bot"
  | "unknown";

export type MoveActionResult =
  | { ok: true }
  | { ok: false; error: MoveActionError; message: string };

const MESSAGES: Record<MoveActionError, string> = {
  round_over: "A rodada já terminou.",
  not_your_turn: "Não é a sua vez.",
  tile_not_in_hand: "Essa peça não está na sua mão.",
  tile_does_not_fit: "Essa peça não encaixa nessa ponta.",
  must_play: "Você tem peça para jogar, então não pode passar.",
  invalid_input: "Jogada inválida.",
  not_found: "Rodada não encontrada.",
  not_member: "Você não está nesta partida.",
  not_expired: "O tempo da vez ainda não acabou.",
  conflict: "Outra jogada entrou antes da sua. Tente de novo.",
  not_bot: "Não é a vez de um bot.",
  unknown: "Não foi possível fazer a jogada. Tente de novo.",
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Tentativas quando outra jogada entra entre a leitura e a gravação. */
const MAX_ATTEMPTS = 2;

function fail(error: MoveActionError): MoveActionResult {
  return { ok: false, error, message: MESSAGES[error] };
}

type LoadedRound = {
  state: RoundState;
  status: "playing" | "finished";
  moveCount: number;
  turnStartedAt: Date;
  /** Valor da rodada (2x, 4x... depois de trancados seguidos), para pontuar a batida. */
  multiplier: number;
  matchId: string;
  matchScore: MatchScore;
  targetScore: number;
  turnTime: number | null;
  /** Quem está na vez está sem sinal de vida (fechou a aba ou caiu a conexão). */
  currentSeatAway: boolean;
  /** Lugar de quem fez o pedido, ou `null` se não está na rodada. */
  viewerSeat: Seat | null;
  /** Nível do bot em cada lugar (`null` = pessoa). */
  botLevels: (BotLevel | null)[];
  /** Jogadas e passes da rodada, do primeiro ao último (só carregado para a vez do bot). */
  history: Move[];
};

/**
 * Carrega a rodada, todas as mãos e o placar com o cliente administrativo, em duas etapas
 * de consultas em paralelo: a rodada (com a partida e a mesa embutidas), as mãos e o
 * histórico só dependem do id da rodada; os bots e o sinal de vida de quem está na vez
 * dependem da mesa e das mãos.
 */
async function loadRound(
  admin: AdminClient,
  roundId: string,
  userId: string,
  options: { history?: boolean } = {},
): Promise<LoadedRound | null> {
  const [roundResult, handsResult, movesResult] = await Promise.all([
    admin
      .from("rounds")
      .select(
        "match_id, status, board, starting_seat, current_seat, move_count, turn_started_at, multiplier, matches!inner(room_id, status, team0_score, team1_score, rooms!inner(target_score, turn_time))",
      )
      .eq("id", roundId)
      .maybeSingle(),
    admin.from("hands").select("seat, user_id, tiles").eq("round_id", roundId),
    options.history
      ? admin
          .from("moves")
          .select("seat, type, tile, side")
          .eq("round_id", roundId)
          .order("id", { ascending: true })
      : null,
  ]);
  if (roundResult.error) throw roundResult.error;
  if (handsResult.error) throw handsResult.error;
  if (movesResult?.error) throw movesResult.error;
  const round = roundResult.data;
  if (!round) return null;
  const match = round.matches;
  const room = match.rooms;

  const hands: Tile[][] = [[], [], [], []];
  let viewerSeat: Seat | null = null;
  let currentSeatUserId: string | null = null;
  for (const row of handsResult.data ?? []) {
    hands[row.seat] = parseTiles(row.tiles);
    if (row.user_id === userId) viewerSeat = row.seat as Seat;
    if (row.seat === round.current_seat) currentSeatUserId = row.user_id;
  }

  const history: Move[] = [];
  for (const row of movesResult?.data ?? []) {
    const seat = row.seat as Seat;
    history.push(
      row.type === "play" && row.side
        ? { type: "play", seat, tile: parseTile(row.tile), side: row.side }
        : { type: "pass", seat },
    );
  }

  const [botsResult, playerResult] = await Promise.all([
    admin
      .from("room_players")
      .select("seat, bot_level")
      .eq("room_id", match.room_id)
      .is("left_at", null)
      .not("bot_level", "is", null),
    currentSeatUserId
      ? admin
          .from("room_players")
          .select("last_seen_at")
          .eq("room_id", match.room_id)
          .eq("user_id", currentSeatUserId)
          .maybeSingle()
      : null,
  ]);
  if (botsResult.error) throw botsResult.error;
  if (playerResult?.error) throw playerResult.error;

  const botLevels: (BotLevel | null)[] = [null, null, null, null];
  for (const row of botsResult.data ?? []) {
    if (isBotLevel(row.bot_level)) botLevels[row.seat] = row.bot_level;
  }

  let currentSeatAway = false;
  if (playerResult) {
    const player = playerResult.data;
    // Quem saiu da mesa no meio da rodada também conta como ausente.
    currentSeatAway = !player || isAway(new Date(player.last_seen_at), new Date());
  }

  return {
    state: {
      hands,
      board: parseBoard(round.board),
      startingSeat: round.starting_seat as Seat,
      currentSeat: round.current_seat as Seat,
      // Só a jogada que acabou de ser feita pontua a batida; ela é calculada na hora.
      lastPlay: null,
    },
    // Partida encerrada (W.O. ou cancelada pelo anfitrião) com a rodada aberta: não aceita
    // mais jogadas.
    status: match.status === "playing" ? round.status : "finished",
    moveCount: round.move_count,
    turnStartedAt: new Date(round.turn_started_at),
    multiplier: round.multiplier,
    matchId: round.match_id,
    matchScore: [match.team0_score, match.team1_score],
    targetScore: room.target_score,
    turnTime: room.turn_time,
    currentSeatAway,
    viewerSeat,
    botLevels,
    history,
  };
}

function toMoveJson(move: Move): Json {
  return move.type === "play"
    ? { seat: move.seat, type: "play", tile: [...move.tile], side: move.side }
    : { seat: move.seat, type: "pass", tile: null, side: null };
}

type Decide = (round: LoadedRound) => Move | MoveActionError;

/**
 * Valida a jogada com a lógica pura, calcula os passes automáticos e o fim da rodada, e
 * grava tudo com `record_moves()`, que trava a rodada e confere a versão lida
 * (`move_count`). Se outra jogada entrou antes, recarrega e valida de novo uma vez.
 */
async function submitMove(
  roundId: string,
  decide: Decide,
  options: { timeout?: boolean; bot?: boolean; expectedMoveCount?: number } = {},
): Promise<MoveActionResult> {
  if (!UUID.test(roundId)) return fail("not_found");

  try {
    const userId = await sessionUserId();
    if (!userId) return fail("not_member");

    const admin = createAdminClient();

    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
      const round = await loadRound(admin, roundId, userId, { history: options.bot });
      if (!round) return fail("not_found");
      if (round.viewerSeat === null) return fail("not_member");
      if (round.status !== "playing") return fail("round_over");
      // A jogada do bot vale só para a vez que a tela viu: se outra jogada entrou antes,
      // não joga de novo no lugar do bot seguinte.
      if (options.expectedMoveCount !== undefined && round.moveCount !== options.expectedMoveCount) {
        return fail("conflict");
      }
      const turnLimit = turnLimitSeconds(round.turnTime, round.currentSeatAway);
      if (options.timeout && !isTurnExpired(round.turnStartedAt, turnLimit, new Date())) {
        return fail("not_expired");
      }

      const move = decide(round);
      if (typeof move === "string") return fail(move);

      const turn = resolveTurn(round.state, move, round.multiplier);
      if (!turn.ok) return fail(turn.error);

      let result: Json = null;
      if (turn.score) {
        const progress = finishRound(turn.score, round.matchScore, round.targetScore);
        result = {
          reason: turn.score.reason,
          domino_type: turn.score.dominoType,
          winner_team: turn.score.winnerTeam,
          winner_seat: turn.score.winnerSeat,
          points: turn.score.points,
          match_score: [...progress.matchScore],
          match_winner: progress.matchWinner,
        };
      }

      const { data, error } = await admin.rpc("record_moves", {
        p_round_id: roundId,
        p_expected_move_count: round.moveCount,
        p_moves: turn.moves.map(toMoveJson),
        p_board: turn.state.board as unknown as Json,
        p_current_seat: turn.state.currentSeat,
        p_hands: turn.state.hands as unknown as Json,
        ...(result === null ? {} : { p_result: result }),
        ...(options.timeout && turnLimit !== null ? { p_timeout_seconds: turnLimit } : {}),
      });
      if (error) throw error;

      const recorded = data?.[0];
      switch (recorded?.status) {
        case "ok":
          if (recorded.round_finished && !recorded.match_finished) {
            // Começa a próxima rodada (sai quem bateu, ou quem tem o 6|6 depois de um
            // trancado) depois de responder: a tela mostra o fim da rodada sem esperar a
            // próxima ser criada. Se falhar, qualquer jogador consegue começar depois, pela
            // tela de resumo da rodada.
            const matchId = round.matchId;
            after(async () => {
              const next = await startNextRound(matchId);
              if (!next.ok) console.error("Falha ao começar a próxima rodada:", next.error);
            });
          }
          return { ok: true };
        case "conflict":
          if (options.expectedMoveCount !== undefined) return fail("conflict");
          continue;
        case "round_over":
          return fail("round_over");
        case "not_expired":
          return fail("not_expired");
        case "not_found":
          return fail("not_found");
        default:
          throw new Error(`record_moves devolveu ${JSON.stringify(data)}`);
      }
    }
    return fail("conflict");
  } catch (cause) {
    console.error("Falha ao gravar a jogada:", cause);
    return fail("unknown");
  }
}

/** Joga uma peça da mão na ponta indicada. */
export async function playTile(roundId: string, tile: Tile, side: Side): Promise<MoveActionResult> {
  let parsed: Tile;
  try {
    parsed = parseTile(tile);
  } catch {
    return fail("invalid_input");
  }
  if (side !== "left" && side !== "right") return fail("invalid_input");

  return submitMove(roundId, ({ viewerSeat }) => ({
    type: "play",
    seat: viewerSeat as Seat,
    tile: parsed,
    side,
  }));
}

/** Passa a vez. Só vale quando o jogador não tem nenhuma peça que encaixe. */
export async function passTurn(roundId: string): Promise<MoveActionResult> {
  return submitMove(roundId, ({ viewerSeat }) => ({ type: "pass", seat: viewerSeat as Seat }));
}

/**
 * O tempo da vez acabou: o servidor joga a primeira peça válida de quem está na vez, ou
 * passa. No tempo livre isso só vale para quem está ausente (sem sinal de vida), para a
 * partida não travar esperando quem fechou a aba. Qualquer jogador da mesa pode pedir; o
 * banco confere o tempo com o próprio relógio e a versão da rodada, então vários pedidos
 * juntos geram uma jogada só.
 */
export async function claimTurnTimeout(roundId: string): Promise<MoveActionResult> {
  return submitMove(roundId, ({ state }) => timeoutMove(state), { timeout: true });
}

/**
 * Vez de um bot: o servidor escolhe a jogada com a estratégia do nível dele, só com o que
 * o bot pode saber (a mão dele, a mesa e o histórico), e grava pelo mesmo caminho das
 * jogadas humanas. Qualquer pessoa da mesa pode pedir, informando a versão da rodada que
 * viu (`moveCount`); pedidos repetidos da mesma vez geram uma jogada só.
 */
export async function playBotTurn(roundId: string, moveCount: number): Promise<MoveActionResult> {
  if (!Number.isInteger(moveCount) || moveCount < 0) return fail("invalid_input");

  return submitMove(
    roundId,
    ({ state, botLevels, history }) => {
      const seat = state.currentSeat;
      const level = botLevels[seat];
      if (!level) return "not_bot";
      return chooseMove(
        { seat, hand: state.hands[seat], board: state.board, history },
        level,
        createCryptoRng(),
      );
    },
    { bot: true, expectedMoveCount: moveCount },
  );
}
