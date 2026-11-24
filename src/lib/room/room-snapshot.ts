/**
 * Conversão entre as linhas do banco (`rooms`, `room_players`, `profiles`) e o estado da
 * sala de espera usado pela tela (`WaitingRoomState`). Funções puras.
 */

import type { BotLevel } from "@/lib/game/bot";
import { playerKey } from "./player-key";
import {
  clampTargetScore,
  maxPlayersFor,
  type GameFormat,
  type HouseRules,
  type RoomPlayer,
  type Team,
  type TurnTime,
  type WaitingRoomState,
} from "./waiting-room";

export type RoomRow = {
  code: string;
  host_id: string;
  visibility: "public" | "private";
  max_players: number;
  target_score: number;
  turn_time: number | null;
};

export type RoomPlayerRow = {
  /** Id da linha; obrigatório para bots, que não têm `user_id`. */
  id?: string;
  user_id: string | null;
  seat: number;
  is_ready: boolean;
  bot_level?: BotLevel | null;
  bot_name?: string | null;
};

export type RoomColumns = {
  max_players: number;
  target_score: number;
  turn_time: number | null;
};

/** Mesa de 2 lugares é individual; de 4, em duplas. */
export function formatForMaxPlayers(maxPlayers: number): GameFormat {
  return maxPlayers <= 2 ? "solo" : "pairs";
}

/** Tempo por jogada salvo no banco; valores fora do esperado viram o padrão (30 s). */
export function toTurnTime(value: number | null): TurnTime {
  if (value === null) return null;
  return value === 60 ? 60 : 30;
}

export function rulesFromRoom(room: RoomRow): HouseRules {
  return {
    format: formatForMaxPlayers(room.max_players),
    targetScore: clampTargetScore(room.target_score),
    turnTime: toTurnTime(room.turn_time),
  };
}

/** Colunas de `rooms` que guardam as regras da casa. */
export function roomColumnsFromRules(rules: HouseRules): RoomColumns {
  return {
    max_players: maxPlayersFor(rules.format),
    target_score: clampTargetScore(rules.targetScore),
    turn_time: rules.turnTime,
  };
}

/** Nome exibido no topo da sala. */
export function roomTitle(hostName: string | undefined): string {
  return hostName ? `Mesa de ${hostName}` : "Mesa de dominó";
}

/** Chave e nome de uma linha de `room_players`: pessoa pelo perfil, bot pelo próprio nome. */
export function describeRow(
  row: RoomPlayerRow,
  names: ReadonlyMap<string, string>,
): { key: string; name: string; botLevel?: BotLevel } {
  if (row.user_id !== null) {
    return { key: row.user_id, name: names.get(row.user_id) ?? "Jogador" };
  }
  return {
    key: playerKey({ id: row.id ?? "", user_id: null }),
    name: row.bot_name ?? "Bot",
    botLevel: row.bot_level ?? "medium",
  };
}

/**
 * Monta o estado da sala a partir das linhas do banco. `names` traz o nome de cada jogador
 * (id → nome). Todos começam conectados; a presença em tempo real ajusta isso na tela.
 */
export function toWaitingRoomState(
  room: RoomRow,
  players: readonly RoomPlayerRow[],
  names: ReadonlyMap<string, string>,
): WaitingRoomState {
  const roomPlayers: RoomPlayer[] = [...players]
    .sort((a, b) => a.seat - b.seat)
    .map((player) => {
      const { key, name, botLevel } = describeRow(player, names);
      return {
        userId: key,
        name,
        // Parceiros sentam frente a frente: lugares pares são o time 0; ímpares, o time 1.
        team: (player.seat % 2) as Team,
        seat: player.seat,
        // Bot está sempre pronto.
        isReady: botLevel !== undefined || player.is_ready,
        isConnected: true,
        ...(botLevel ? { botLevel } : {}),
      };
    });

  return {
    code: room.code,
    name: roomTitle(names.get(room.host_id)),
    hostId: room.host_id,
    visibility: room.visibility,
    rules: rulesFromRoom(room),
    players: roomPlayers,
  };
}

/**
 * Marca quem está conectado segundo a presença do Realtime. `online` nulo significa que a
 * presença ainda não sincronizou: mantém todos como conectados. O próprio jogador sempre
 * aparece conectado, e os bots também.
 */
export function withPresence(
  room: WaitingRoomState,
  online: ReadonlySet<string> | null,
  viewerId: string,
): WaitingRoomState {
  if (!online) return room;
  return {
    ...room,
    players: room.players.map((player) => ({
      ...player,
      isConnected:
        player.botLevel !== undefined || player.userId === viewerId || online.has(player.userId),
    })),
  };
}
