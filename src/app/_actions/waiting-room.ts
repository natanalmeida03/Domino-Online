"use server";

import { sessionUserId } from "@/app/_actions/player-session";
import { loadRoomView, type RoomView } from "@/app/_actions/room-view";
import { botIdFromKey } from "@/lib/room/player-key";
import { isValidRoomCode } from "@/lib/room/room-code";
import { roomColumnsFromRules } from "@/lib/room/room-snapshot";
import {
  canAddBot,
  canChangeFormat,
  canMovePlayer,
  canRemovePlayer,
  canSwapPlayers,
  freeSeats,
  getStartStatus,
  isRematchReady,
  movePlayerToTeam,
  normalizeHouseRules,
  reseatPlayers,
  type HouseRules,
  type Team,
} from "@/lib/room/waiting-room";
import { createCryptoRng, dealRound } from "@/lib/game";
import { chooseBotName, isBotLevel, type BotLevel } from "@/lib/game/bot";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Json } from "@/lib/supabase/database.types";

/** Resposta das ações da sala: o estado atualizado e, se a ação falhou, o motivo. */
export type RoomActionResult = { view: RoomView; error?: string };

type AdminClient = ReturnType<typeof createAdminClient>;
type WaitingView = Extract<RoomView, { kind: "waiting" }>;

const GENERIC_ERROR = "Não foi possível atualizar a mesa agora. Tente de novo.";

/** Violação de unicidade no Postgres (aqui, lugar já ocupado). */
const UNIQUE_VIOLATION = "23505";

class RoomActionError extends Error {}

type PlayerRowUpdate = { seat?: number; is_ready?: boolean; bot_level?: BotLevel };

/**
 * Atualiza a linha de um jogador presente pela chave: pessoas pelo `user_id`, bots pelo id
 * da linha (`bot:<id>`).
 */
async function updatePlayerRow(
  admin: AdminClient,
  roomId: string,
  key: string,
  values: PlayerRowUpdate,
) {
  const botId = botIdFromKey(key);
  const query = admin
    .from("room_players")
    .update(values)
    .eq("room_id", roomId)
    .is("left_at", null);
  const { error } = await (botId
    ? query.eq("id", botId).not("bot_level", "is", null)
    : query.eq("user_id", key));
  return error;
}

async function currentView(
  admin: AdminClient,
  code: string,
  options?: { closeStale?: boolean },
): Promise<RoomView> {
  if (!isValidRoomCode(code)) return { kind: "not-found" };
  return loadRoomView(admin, code, await sessionUserId(), options);
}

/**
 * Roda uma ação na sala em espera em que o jogador está sentado e devolve o estado novo.
 * Se o jogador não está mais na sala em espera, só devolve o estado atual.
 */
async function withWaitingRoom(
  code: string,
  action: (admin: AdminClient, view: WaitingView) => Promise<void>,
): Promise<RoomActionResult> {
  const admin = createAdminClient();
  let error: string | undefined;

  try {
    const view = await currentView(admin, code);
    if (view.kind !== "waiting") return { view };
    await action(admin, view);
  } catch (cause) {
    if (cause instanceof RoomActionError) {
      error = cause.message;
    } else {
      console.error("Falha na ação da sala de espera:", cause);
      error = GENERIC_ERROR;
    }
  }

  try {
    // A limpeza das mesas paradas já rodou na leitura de antes da ação.
    return { view: await currentView(admin, code, { closeStale: false }), error };
  } catch (cause) {
    console.error("Falha ao recarregar a sala de espera:", cause);
    throw new Error(GENERIC_ERROR);
  }
}

/**
 * Estado atual da sala para quem está vendo (usado na carga da página e no Realtime). As
 * recargas pelo Realtime passam `closeStale: false`: o evento já é sinal de atividade na
 * mesa, então não precisam rodar a limpeza das mesas paradas a cada mudança.
 */
export async function getRoomView(
  code: string,
  options?: { closeStale?: boolean },
): Promise<RoomView> {
  if (!isValidRoomCode(code)) return { kind: "not-found" };
  // Lê a sessão (cookies) antes de criar o cliente administrativo: na carga da página isso
  // marca a renderização como dinâmica antes de o cliente usar o relógio.
  const viewerId = await sessionUserId();
  return loadRoomView(createAdminClient(), code, viewerId, {
    closeStale: options?.closeStale !== false,
  });
}

/** "Estou pronto" / "Não estou pronto". */
export async function setReady(code: string, isReady: boolean): Promise<RoomActionResult> {
  return withWaitingRoom(code, async (admin, { roomId, viewerId }) => {
    const { error } = await admin
      .from("room_players")
      .update({ is_ready: isReady })
      .eq("room_id", roomId)
      .eq("user_id", viewerId)
      .is("left_at", null);
    if (error) throw error;
  });
}

/** Leva um jogador para o primeiro lugar livre do outro time. */
export async function movePlayer(
  code: string,
  userId: string,
  team: Team,
): Promise<RoomActionResult> {
  return withWaitingRoom(code, async (admin, { roomId, viewerId, room }) => {
    if (!canMovePlayer(room, viewerId, userId)) {
      throw new RoomActionError("Só o anfitrião pode trocar outro jogador de time.");
    }

    const moved = movePlayerToTeam(room.players, userId, team, room.rules.format);
    const target = moved.find((player) => player.userId === userId);
    if (moved === room.players || !target) {
      throw new RoomActionError("Não há lugar livre nesse time.");
    }

    const error = await updatePlayerRow(admin, roomId, userId, { seat: target.seat });
    if (error?.code === UNIQUE_VIOLATION) {
      throw new RoomActionError("Esse lugar acabou de ser ocupado. Tente de novo.");
    }
    if (error) throw error;
  });
}

/**
 * O anfitrião troca dois jogadores de times diferentes de lugar. As duas cadeiras trocam
 * numa transação só, em `swap_players()`, então dá para trocar mesmo com a mesa cheia.
 */
export async function swapPlayers(
  code: string,
  userId: string,
  otherId: string,
): Promise<RoomActionResult> {
  return withWaitingRoom(code, async (admin, { roomId, viewerId, room }) => {
    if (viewerId !== room.hostId) {
      throw new RoomActionError("Só o anfitrião pode trocar jogadores de lugar.");
    }
    if (!canSwapPlayers(room, viewerId, userId, otherId)) {
      throw new RoomActionError("Esses jogadores não estão mais em times diferentes.");
    }

    const { data, error } = await admin.rpc("swap_players", {
      p_room_id: roomId,
      p_user_id: viewerId,
      p_first_key: userId,
      p_second_key: otherId,
    });
    if (error) throw error;
    switch (data) {
      case "ok":
      case "not_waiting":
        return;
      case "not_host":
        throw new RoomActionError("Só o anfitrião pode trocar jogadores de lugar.");
      case "not_member":
      case "same_team":
        throw new RoomActionError("A mesa mudou antes da troca. Tente de novo.");
      default:
        throw new Error(`swap_players devolveu ${JSON.stringify(data)}`);
    }
  });
}

/** O anfitrião tira um jogador da mesa. */
export async function removePlayer(code: string, userId: string): Promise<RoomActionResult> {
  return withWaitingRoom(code, async (admin, { roomId, viewerId, room }) => {
    if (!canRemovePlayer(room, viewerId, userId)) {
      throw new RoomActionError("Só o anfitrião pode remover jogadores.");
    }
    const botId = botIdFromKey(userId);
    if (botId) {
      const { error } = await admin.rpc("remove_bot", {
        p_room_id: roomId,
        p_user_id: viewerId,
        p_bot_id: botId,
      });
      if (error) throw error;
      return;
    }
    const { error } = await admin.rpc("leave_room", { p_room_id: roomId, p_user_id: userId });
    if (error) throw error;
  });
}

/**
 * O anfitrião coloca um bot na primeira cadeira livre do time. `name` é o nome que a tela
 * já mostra (vale se for um nome de bot livre na mesa; senão o servidor sorteia).
 */
export async function addBot(
  code: string,
  team: Team,
  level: BotLevel,
  name?: string,
): Promise<RoomActionResult> {
  return withWaitingRoom(code, async (admin, { roomId, viewerId, room }) => {
    if (viewerId !== room.hostId) {
      throw new RoomActionError("Só o anfitrião pode adicionar bots.");
    }
    const target: Team = team === 1 ? 1 : 0;
    if (!isBotLevel(level)) throw new RoomActionError("Nível de bot inválido.");
    if (!canAddBot(room, viewerId, target)) {
      throw new RoomActionError("Não há lugar livre nesse time.");
    }

    const [seat] = freeSeats(room.players, target, room.rules.format);
    const used = room.players.filter((player) => player.botLevel).map((player) => player.name);
    const { data, error } = await admin.rpc("add_bot", {
      p_room_id: roomId,
      p_user_id: viewerId,
      p_seat: seat,
      p_level: level,
      p_name: chooseBotName(name, used, createCryptoRng()),
    });
    if (error?.code === UNIQUE_VIOLATION) {
      throw new RoomActionError("Esse lugar acabou de ser ocupado. Tente de novo.");
    }
    if (error) throw error;
    switch (data) {
      case "ok":
        return;
      case "seat_taken":
        throw new RoomActionError("Esse lugar acabou de ser ocupado. Tente de novo.");
      case "not_host":
        throw new RoomActionError("Só o anfitrião pode adicionar bots.");
      case "not_waiting":
        return;
      default:
        throw new Error(`add_bot devolveu ${JSON.stringify(data)}`);
    }
  });
}

/** O anfitrião muda o nível de um bot da mesa. */
export async function setBotLevel(
  code: string,
  botKey: string,
  level: BotLevel,
): Promise<RoomActionResult> {
  return withWaitingRoom(code, async (admin, { roomId, viewerId, room }) => {
    if (viewerId !== room.hostId) {
      throw new RoomActionError("Só o anfitrião pode mudar o nível dos bots.");
    }
    if (!botIdFromKey(botKey) || !isBotLevel(level)) {
      throw new RoomActionError("Bot inválido.");
    }
    const error = await updatePlayerRow(admin, roomId, botKey, { bot_level: level });
    if (error) throw error;
  });
}

/**
 * O anfitrião muda as regras da casa (pontos e tempo por jogada). A partida é sempre em
 * duplas: o formato pedido é ignorado e a mesa fica (ou volta a ser) de 4 jogadores.
 */
export async function updateRules(code: string, rules: HouseRules): Promise<RoomActionResult> {
  return withWaitingRoom(code, async (admin, { roomId, viewerId, room }) => {
    if (viewerId !== room.hostId) {
      throw new RoomActionError("Só o anfitrião pode mudar as regras.");
    }

    const next: HouseRules = normalizeHouseRules(rules);

    const formatChanged = next.format !== room.rules.format;
    if (formatChanged && !canChangeFormat(room.players, next.format)) {
      throw new RoomActionError("Os jogadores sentados não cabem nesse formato.");
    }

    // Ao trocar o formato, cada jogador vai para um lugar do novo formato no mesmo time.
    // O lugar de destino está sempre livre (cada time cabe no formato), então dá para mover
    // um de cada vez sem esbarrar no índice de lugar único.
    if (formatChanged) {
      for (const player of reseatPlayers(room.players, next.format)) {
        const before = room.players.find((p) => p.userId === player.userId);
        if (before?.seat === player.seat) continue;
        const error = await updatePlayerRow(admin, roomId, player.userId, { seat: player.seat });
        if (error) throw error;
      }
    }

    const { error } = await admin
      .from("rooms")
      .update({ ...roomColumnsFromRules(next), last_activity_at: new Date().toISOString() })
      .eq("id", roomId)
      .eq("status", "waiting");
    if (error) throw error;
  });
}

/**
 * O anfitrião começa a partida: só em duplas, com a mesa completa e todos prontos. O
 * anfitrião não marca "Estou pronto": pedir o início já é o pronto dele.
 *
 * As peças são embaralhadas aqui no servidor, com aleatoriedade criptográfica, e gravadas
 * por `start_match()`, que trava a mesa e cria partida, rodada e mãos de uma vez. Se dois
 * pedidos chegarem juntos, o segundo encontra a mesa já em jogo e não cria outra partida.
 */
export async function startMatch(code: string): Promise<RoomActionResult> {
  return withWaitingRoom(code, async (admin, { roomId, viewerId, room }) => {
    if (viewerId !== room.hostId) {
      throw new RoomActionError("Só o anfitrião pode começar a partida.");
    }
    if (room.rules.format !== "pairs") {
      throw new RoomActionError("A partida é sempre em duplas, com 4 jogadores.");
    }
    const status = getStartStatus(room, viewerId);
    if (!status.canStart) throw new RoomActionError(`Ainda não dá para começar: ${status.reason}.`);

    // `start_match()` confere o pronto de todos no banco, então grava o do anfitrião antes.
    const error = await updatePlayerRow(admin, roomId, viewerId, { is_ready: true });
    if (error) throw error;

    await dealAndStart(admin, roomId, viewerId);
  });
}

/**
 * Embaralha, distribui e chama `start_match()` em nome do anfitrião. Se outro pedido
 * começou a partida antes, não faz nada: a mesa recarregada já mostra o jogo.
 */
async function dealAndStart(admin: AdminClient, roomId: string, hostId: string): Promise<void> {
  const round = dealRound(createCryptoRng());
  const { data, error } = await admin.rpc("start_match", {
    p_room_id: roomId,
    p_user_id: hostId,
    p_hands: round.hands as unknown as Json,
    p_starting_seat: round.startingSeat,
  });
  if (error) throw error;

  switch (data?.[0]?.status) {
    case "started":
    case "not_waiting":
      return;
    case "not_host":
      throw new RoomActionError("Só o anfitrião pode começar a partida.");
    case "not_ready":
      throw new RoomActionError("Ainda não dá para começar: a mesa mudou. Confira os jogadores.");
    default:
      throw new Error(`start_match devolveu ${JSON.stringify(data)}`);
  }
}

/**
 * "Jogar de novo" depois do fim da partida: marca o jogador como pronto e, quando os quatro
 * pediram a revanche, começa uma nova partida na mesma mesa, com as mesmas duplas. Todos
 * concordaram, então quem pediu por último começa em nome do anfitrião.
 */
export async function playAgain(code: string): Promise<RoomActionResult> {
  return withWaitingRoom(code, async (admin, { roomId, viewerId }) => {
    const { error } = await admin
      .from("room_players")
      .update({ is_ready: true })
      .eq("room_id", roomId)
      .eq("user_id", viewerId)
      .is("left_at", null);
    if (error) throw error;

    const view = await currentView(admin, code, { closeStale: false });
    if (view.kind !== "waiting" || view.room.rules.format !== "pairs") return;
    if (!isRematchReady(view.room)) return;

    await dealAndStart(admin, roomId, view.room.hostId);
  });
}

/** O jogador sai da mesa. Se era o anfitrião, o posto passa adiante; mesa vazia é fechada. */
export async function leaveRoom(code: string): Promise<{ ok: boolean }> {
  try {
    const admin = createAdminClient();
    const view = await currentView(admin, code);
    if (view.kind !== "waiting") return { ok: true };

    const { error } = await admin.rpc("leave_room", {
      p_room_id: view.roomId,
      p_user_id: view.viewerId,
    });
    if (error) throw error;
    return { ok: true };
  } catch (error) {
    console.error("Falha ao sair da mesa:", error);
    return { ok: false };
  }
}
