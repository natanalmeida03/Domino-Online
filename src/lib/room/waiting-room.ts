/**
 * Regras da sala de espera em funções puras: vagas por time, troca de time,
 * remoção de jogador e o que falta para a partida começar.
 */

import type { BotLevel } from "@/lib/game/bot";

export type Team = 0 | 1;

export type GameFormat = "pairs" | "solo";

/** Tempo por jogada em segundos, ou `null` para tempo livre. */
export type TurnTime = 30 | 60 | null;

export type HouseRules = {
  format: GameFormat;
  targetScore: number;
  turnTime: TurnTime;
};

export type RoomPlayer = {
  /** Chave do jogador: id do usuário, ou `bot:<id>` para bots (ver `player-key`). */
  userId: string;
  name: string;
  team: Team;
  seat: number;
  isReady: boolean;
  isConnected: boolean;
  /** Preenchido só para bots: o nível de jogo. Bot está sempre pronto e conectado. */
  botLevel?: BotLevel;
};

export type WaitingRoomState = {
  code: string;
  name: string;
  hostId: string;
  visibility: "public" | "private";
  rules: HouseRules;
  players: RoomPlayer[];
};

export const TEAMS: readonly Team[] = [0, 1];

export const TARGET_SCORE_MIN = 1;
export const TARGET_SCORE_MAX = 20;
export const DEFAULT_TARGET_SCORE = 4;

export const DEFAULT_RULES: HouseRules = {
  format: "pairs",
  targetScore: DEFAULT_TARGET_SCORE,
  turnTime: 30,
};

/** Quantidade de jogadores de cada formato. */
export function maxPlayersFor(format: GameFormat): number {
  return format === "pairs" ? 4 : 2;
}

/** Vagas de cada time: 2 em duplas, 1 no individual. */
export function teamCapacity(format: GameFormat): number {
  return maxPlayersFor(format) / 2;
}

/**
 * Cadeiras de cada time. Em duplas, os parceiros sentam frente a frente
 * (time 0: cadeiras 0 e 2; time 1: cadeiras 1 e 3). No individual, cadeira = time.
 */
export function teamSeats(team: Team, format: GameFormat): number[] {
  return format === "pairs" ? [team, team + 2] : [team];
}

export function playersOfTeam(players: readonly RoomPlayer[], team: Team): RoomPlayer[] {
  return players.filter((player) => player.team === team).sort((a, b) => a.seat - b.seat);
}

export function hasFreeSeat(
  players: readonly RoomPlayer[],
  team: Team,
  format: GameFormat,
): boolean {
  return playersOfTeam(players, team).length < teamCapacity(format);
}

/** Cadeiras livres do time, em ordem. */
export function freeSeats(players: readonly RoomPlayer[], team: Team, format: GameFormat): number[] {
  const taken = new Set(players.map((player) => player.seat));
  return teamSeats(team, format).filter((seat) => !taken.has(seat));
}

/** Só o anfitrião coloca bots, e só se o time tem cadeira livre. */
export function canAddBot(room: WaitingRoomState, actorId: string, team: Team): boolean {
  return actorId === room.hostId && freeSeats(room.players, team, room.rules.format).length > 0;
}

/**
 * Senta um bot na primeira cadeira livre do time. Devolve a mesma lista quando o time
 * está cheio.
 */
export function addBotPlayer(
  players: readonly RoomPlayer[],
  bot: { key: string; name: string; team: Team; level: BotLevel },
  format: GameFormat,
): readonly RoomPlayer[] {
  const [seat] = freeSeats(players, bot.team, format);
  if (seat === undefined) return players;
  return [
    ...players,
    {
      userId: bot.key,
      name: bot.name,
      team: bot.team,
      seat,
      isReady: true,
      isConnected: true,
      botLevel: bot.level,
    },
  ];
}

/** O anfitrião move qualquer jogador; os demais só movem a si mesmos. */
export function canMovePlayer(room: WaitingRoomState, actorId: string, targetId: string): boolean {
  return actorId === room.hostId || actorId === targetId;
}

/** O anfitrião remove qualquer jogador, menos ele mesmo. */
export function canRemovePlayer(room: WaitingRoomState, actorId: string, targetId: string): boolean {
  return actorId === room.hostId && targetId !== room.hostId;
}

/**
 * Leva o jogador para a primeira cadeira livre do time. Devolve a mesma lista quando
 * o jogador não existe, já está no time ou o time está cheio.
 */
export function movePlayerToTeam(
  players: readonly RoomPlayer[],
  userId: string,
  team: Team,
  format: GameFormat,
): readonly RoomPlayer[] {
  const player = players.find((p) => p.userId === userId);
  if (!player || player.team === team) return players;

  const taken = new Set(players.filter((p) => p.team === team).map((p) => p.seat));
  const seat = teamSeats(team, format).find((s) => !taken.has(s));
  if (seat === undefined) return players;

  return players.map((p) => (p.userId === userId ? { ...p, team, seat } : p));
}

/**
 * Só o anfitrião troca dois jogadores de lugar, e só entre times diferentes: a troca
 * mexe em outra pessoa sem pedir, então quem não é anfitrião só muda a si mesmo para
 * uma vaga livre (`canMovePlayer`).
 */
export function canSwapPlayers(
  room: WaitingRoomState,
  actorId: string,
  userId: string,
  otherId: string,
): boolean {
  return actorId === room.hostId && swapPlayers(room.players, userId, otherId) !== room.players;
}

/**
 * Troca dois jogadores de times diferentes de cadeira (e, com ela, de time). Devolve a
 * mesma lista quando um deles não existe, são o mesmo jogador ou já estão no mesmo time.
 */
export function swapPlayers(
  players: readonly RoomPlayer[],
  userId: string,
  otherId: string,
): readonly RoomPlayer[] {
  const first = players.find((p) => p.userId === userId);
  const second = players.find((p) => p.userId === otherId);
  if (!first || !second || first === second || first.team === second.team) return players;

  return players.map((p) => {
    if (p === first) return { ...p, team: second.team, seat: second.seat };
    if (p === second) return { ...p, team: first.team, seat: first.seat };
    return p;
  });
}

export function removePlayer(players: readonly RoomPlayer[], userId: string): RoomPlayer[] {
  return players.filter((player) => player.userId !== userId);
}

export function setPlayerReady(
  players: readonly RoomPlayer[],
  userId: string,
  isReady: boolean,
): RoomPlayer[] {
  return players.map((player) => (player.userId === userId ? { ...player, isReady } : player));
}

/** Muda o nível de um bot da lista (pessoas não mudam). */
export function setBotLevelOf(
  players: readonly RoomPlayer[],
  key: string,
  botLevel: BotLevel,
): RoomPlayer[] {
  return players.map((player) =>
    player.userId === key && player.botLevel ? { ...player, botLevel } : player,
  );
}

/**
 * Regras que a mesa realmente grava: sempre em duplas, pontos dentro da faixa e tempo por
 * jogada de 30 s, 60 s ou livre.
 */
export function normalizeHouseRules(rules: HouseRules): HouseRules {
  return {
    format: "pairs",
    targetScore: clampTargetScore(rules.targetScore),
    turnTime: rules.turnTime === 60 ? 60 : rules.turnTime === null ? null : 30,
  };
}

/** Limita os pontos para vencer à faixa permitida (inteiro). */
export function clampTargetScore(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_TARGET_SCORE;
  return Math.min(TARGET_SCORE_MAX, Math.max(TARGET_SCORE_MIN, Math.round(value)));
}

/** Só dá para trocar de formato se os jogadores sentados cabem no novo formato. */
export function canChangeFormat(players: readonly RoomPlayer[], format: GameFormat): boolean {
  return TEAMS.every((team) => playersOfTeam(players, team).length <= teamCapacity(format));
}

/** Recoloca os jogadores nas cadeiras do formato, mantendo o time de cada um. */
export function reseatPlayers(players: readonly RoomPlayer[], format: GameFormat): RoomPlayer[] {
  return TEAMS.flatMap((team) => {
    const seats = teamSeats(team, format);
    return playersOfTeam(players, team).map((player, index) => ({ ...player, seat: seats[index] }));
  });
}

/** Resumo curto das regras escolhidas, para quem não é anfitrião (sempre em duplas). */
export function describeRules(rules: HouseRules): string[] {
  return [
    `${rules.targetScore} ${plural(rules.targetScore, "ponto", "pontos")} para vencer`,
    rules.turnTime === null ? "Tempo livre" : `${rules.turnTime} s por jogada`,
  ];
}

export type StartStatus = {
  canStart: boolean;
  /** Frase de destaque do rodapé. */
  headline: string;
  /** Frase de apoio do rodapé. */
  hint: string;
  /** Motivo exibido embaixo do botão "Iniciar partida". */
  reason: string;
};

function plural(count: number, singular: string, pluralForm: string) {
  return count === 1 ? singular : pluralForm;
}

/**
 * O jogador conta como pronto para o início? O anfitrião sempre conta: ele não marca
 * "Estou pronto", e clicar em "Iniciar partida" já é o pronto dele.
 */
export function countsAsReady(room: WaitingRoomState, player: RoomPlayer): boolean {
  return player.isReady || player.userId === room.hostId;
}

/**
 * Revanche: mesa completa e todos, anfitrião incluído, pediram para jogar de novo.
 * Aqui o anfitrião não conta como pronto sozinho, porque não há "Iniciar partida".
 */
export function isRematchReady(room: WaitingRoomState): boolean {
  return (
    room.players.length === maxPlayersFor(room.rules.format) &&
    room.players.every((player) => player.isReady)
  );
}

/** O que falta para a partida começar: mesa completa e todos prontos. */
export function getStartStatus(room: WaitingRoomState, viewerId: string): StartStatus {
  const missing = maxPlayersFor(room.rules.format) - room.players.length;

  if (missing > 0) {
    return {
      canStart: false,
      headline:
        missing === 1 ? "Falta só mais uma cadeira." : `Faltam ${missing} cadeiras.`,
      hint: "Compartilhe o convite ou adicione bots para completar a mesa.",
      reason: `Aguardando mais ${missing} ${plural(missing, "jogador", "jogadores")}`,
    };
  }

  const notReady = room.players.filter((player) => !countsAsReady(room, player)).length;
  if (notReady > 0) {
    return {
      canStart: false,
      headline: "Mesa completa!",
      hint: "Quando todo mundo marcar que está pronto, a partida pode começar.",
      reason:
        notReady === 1
          ? "Aguardando 1 jogador ficar pronto"
          : `Aguardando ${notReady} jogadores ficarem prontos`,
    };
  }

  const isHost = viewerId === room.hostId;
  return {
    canStart: true,
    headline: "Tudo pronto!",
    hint: isHost ? "É só iniciar a partida." : "Aguardando o anfitrião iniciar a partida.",
    reason: isHost ? "Todos prontos" : "Aguardando o anfitrião",
  };
}

function displayName(player: RoomPlayer, viewerId: string) {
  return player.userId === viewerId ? "Você" : player.name;
}

/**
 * Frases para anunciar (via `aria-live`) o que mudou entre duas versões da lista de
 * jogadores: quem entrou, saiu, trocou de time ou mudou o "pronto".
 */
export function describePlayerChanges(
  previous: readonly RoomPlayer[],
  next: readonly RoomPlayer[],
  viewerId: string,
): string[] {
  const before = new Map(previous.map((player) => [player.userId, player]));
  const after = new Map(next.map((player) => [player.userId, player]));
  const messages: string[] = [];

  for (const player of next) {
    const name = displayName(player, viewerId);
    const old = before.get(player.userId);
    if (!old) {
      messages.push(`${name} entrou na mesa, no time ${player.team + 1}.`);
      continue;
    }
    if (old.team !== player.team) {
      messages.push(`${name} foi para o time ${player.team + 1}.`);
    }
    if (old.isReady !== player.isReady) {
      messages.push(player.isReady ? `${name} está pronto.` : `${name} não está mais pronto.`);
    }
    if (old.isConnected !== player.isConnected) {
      messages.push(player.isConnected ? `${name} reconectou.` : `${name} se desconectou.`);
    }
  }

  for (const player of previous) {
    if (!after.has(player.userId)) {
      messages.push(`${displayName(player, viewerId)} saiu da mesa.`);
    }
  }

  return messages;
}

/** Link de convite da mesa. */
export function inviteUrl(origin: string, code: string): string {
  return `${origin.replace(/\/+$/, "")}/mesa/${encodeURIComponent(code)}`;
}
