/**
 * Conversão entre as linhas do banco (`rooms`, `room_players`, `profiles`) e o estado da
 * sala de espera usado pela tela (`WaitingRoomState`). Funções puras.
 */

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
  user_id: string;
  seat: number;
  is_ready: boolean;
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
    .map((player) => ({
      userId: player.user_id,
      name: names.get(player.user_id) ?? "Jogador",
      // Parceiros sentam frente a frente: lugares pares são o time 0; ímpares, o time 1.
      team: (player.seat % 2) as Team,
      seat: player.seat,
      isReady: player.is_ready,
      isConnected: true,
    }));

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
 * aparece conectado.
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
      isConnected: player.userId === viewerId || online.has(player.userId),
    })),
  };
}
