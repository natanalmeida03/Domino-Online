import { describe, expect, it } from "vitest";
import {
  addBotPlayer,
  canChangeFormat,
  canMovePlayer,
  canRemovePlayer,
  clampTargetScore,
  DEFAULT_RULES,
  describePlayerChanges,
  describeRules,
  getStartStatus,
  hasFreeSeat,
  inviteUrl,
  isRematchReady,
  canSwapPlayers,
  movePlayerToTeam,
  normalizeHouseRules,
  playersOfTeam,
  swapPlayers,
  removePlayer,
  reseatPlayers,
  setBotLevelOf,
  setPlayerReady,
  type RoomPlayer,
  type WaitingRoomState,
} from "./waiting-room";

function player(userId: string, team: 0 | 1, seat: number, extra: Partial<RoomPlayer> = {}): RoomPlayer {
  return { userId, name: userId, team, seat, isReady: false, isConnected: true, ...extra };
}

const host = player("host", 0, 0);
const rafa = player("rafa", 0, 2);
const marina = player("marina", 1, 1);

function room(players: RoomPlayer[], rules = DEFAULT_RULES): WaitingRoomState {
  return { code: "7K4P2", name: "Mesa", hostId: "host", visibility: "private", rules, players };
}

describe("times e cadeiras", () => {
  it("lista os jogadores do time em ordem de cadeira", () => {
    expect(playersOfTeam([rafa, marina, host], 0)).toEqual([host, rafa]);
  });

  it("sabe se o time ainda tem vaga", () => {
    expect(hasFreeSeat([host, rafa, marina], 0, "pairs")).toBe(false);
    expect(hasFreeSeat([host, rafa, marina], 1, "pairs")).toBe(true);
    expect(hasFreeSeat([marina], 1, "solo")).toBe(false);
  });
});

describe("addBotPlayer", () => {
  const bot = { key: "bot:x", name: "Pikachu", team: 1 as const, level: "hard" as const };

  it("senta o bot pronto na primeira cadeira livre do time", () => {
    expect(addBotPlayer([host, rafa, marina], bot, "pairs").at(-1)).toEqual({
      userId: "bot:x",
      name: "Pikachu",
      team: 1,
      seat: 3,
      isReady: true,
      isConnected: true,
      botLevel: "hard",
    });
  });

  it("devolve a mesma lista com o time cheio", () => {
    const players = [host, rafa, marina];
    expect(addBotPlayer(players, { ...bot, team: 0 }, "pairs")).toBe(players);
  });
});

describe("movePlayerToTeam", () => {
  it("leva o jogador para a cadeira livre do outro time", () => {
    const players = movePlayerToTeam([host, rafa, marina], "rafa", 1, "pairs");
    expect(players.find((p) => p.userId === "rafa")).toMatchObject({ team: 1, seat: 3 });
  });

  it("não muda nada quando o time está cheio ou o jogador já está nele", () => {
    const players = [host, rafa, marina];
    expect(movePlayerToTeam(players, "marina", 0, "pairs")).toBe(players);
    expect(movePlayerToTeam(players, "rafa", 0, "pairs")).toBe(players);
    expect(movePlayerToTeam(players, "ninguem", 1, "pairs")).toBe(players);
  });
});

describe("swapPlayers", () => {
  const joao = player("joao", 1, 3);

  it("troca dois jogadores de times diferentes de cadeira", () => {
    const players = swapPlayers([host, rafa, marina, joao], "rafa", "joao");
    expect(players.find((p) => p.userId === "rafa")).toMatchObject({ team: 1, seat: 3 });
    expect(players.find((p) => p.userId === "joao")).toMatchObject({ team: 0, seat: 2 });
    expect(players.find((p) => p.userId === "host")).toBe(host);
    expect(players.find((p) => p.userId === "marina")).toBe(marina);
  });

  it("mantém o pronto e o resto de cada jogador", () => {
    const ready = player("rafa", 0, 2, { isReady: true, botLevel: "hard" });
    const players = swapPlayers([ready, marina], "marina", "rafa");
    expect(players.find((p) => p.userId === "rafa")).toMatchObject({
      isReady: true,
      botLevel: "hard",
      seat: 1,
    });
  });

  it("devolve a mesma lista quando a troca não faz sentido", () => {
    const players = [host, rafa, marina, joao];
    expect(swapPlayers(players, "host", "rafa")).toBe(players);
    expect(swapPlayers(players, "rafa", "rafa")).toBe(players);
    expect(swapPlayers(players, "rafa", "ninguem")).toBe(players);
  });

  it("só o anfitrião troca jogadores entre si", () => {
    const state = room([host, rafa, marina, joao]);
    expect(canSwapPlayers(state, "host", "rafa", "joao")).toBe(true);
    expect(canSwapPlayers(state, "host", "host", "marina")).toBe(true);
    expect(canSwapPlayers(state, "rafa", "rafa", "joao")).toBe(false);
    expect(canSwapPlayers(state, "host", "host", "rafa")).toBe(false);
    expect(canSwapPlayers(state, "host", "rafa", "ninguem")).toBe(false);
  });
});

describe("permissões", () => {
  const state = room([host, rafa, marina]);

  it("anfitrião move qualquer um; os demais só a si mesmos", () => {
    expect(canMovePlayer(state, "host", "rafa")).toBe(true);
    expect(canMovePlayer(state, "rafa", "rafa")).toBe(true);
    expect(canMovePlayer(state, "rafa", "marina")).toBe(false);
  });

  it("só o anfitrião remove, e não remove a si mesmo", () => {
    expect(canRemovePlayer(state, "host", "rafa")).toBe(true);
    expect(canRemovePlayer(state, "host", "host")).toBe(false);
    expect(canRemovePlayer(state, "rafa", "marina")).toBe(false);
  });
});

describe("jogadores", () => {
  it("remove e marca pronto", () => {
    expect(removePlayer([host, rafa], "rafa")).toEqual([host]);
    expect(setPlayerReady([host, rafa], "rafa", true)[1].isReady).toBe(true);
  });

  it("muda o nível só do bot indicado", () => {
    const bot = player("bot:1", 1, 3, { botLevel: "easy" });
    expect(setBotLevelOf([host, bot], "bot:1", "hard")).toEqual([host, { ...bot, botLevel: "hard" }]);
    expect(setBotLevelOf([host, bot], "host", "hard")).toEqual([host, bot]);
  });
});

describe("regras", () => {
  it("limita os pontos para vencer", () => {
    expect(clampTargetScore(0)).toBe(1);
    expect(clampTargetScore(99)).toBe(20);
    expect(clampTargetScore(5.6)).toBe(6);
    expect(clampTargetScore(Number.NaN)).toBe(4);
  });

  it("normaliza as regras como a mesa grava: duplas, pontos na faixa e tempo válido", () => {
    expect(normalizeHouseRules({ format: "solo", targetScore: 99, turnTime: 60 })).toEqual({
      format: "pairs",
      targetScore: 20,
      turnTime: 60,
    });
    expect(normalizeHouseRules({ format: "pairs", targetScore: 3, turnTime: null }).turnTime).toBeNull();
    expect(normalizeHouseRules({ format: "pairs", targetScore: 3, turnTime: 45 as never }).turnTime).toBe(30);
  });

  it("só troca para individual se cada time tiver no máximo 1 jogador", () => {
    expect(canChangeFormat([host, rafa], "solo")).toBe(false);
    expect(canChangeFormat([host, marina], "solo")).toBe(true);
  });

  it("recoloca os jogadores nas cadeiras do novo formato", () => {
    const moved = { ...marina, seat: 3 };
    expect(reseatPlayers([host, moved], "solo")).toEqual([
      { ...host, seat: 0 },
      { ...moved, seat: 1 },
    ]);
  });
});

describe("getStartStatus", () => {
  it("pede mais jogadores enquanto a mesa não está completa", () => {
    expect(getStartStatus(room([host, rafa, marina]), "host")).toMatchObject({
      canStart: false,
      headline: "Falta só mais uma cadeira.",
      hint: "Compartilhe o convite ou adicione bots para completar a mesa.",
      reason: "Aguardando mais 1 jogador",
    });
    expect(getStartStatus(room([host, rafa]), "host")).toMatchObject({
      headline: "Faltam 2 cadeiras.",
      reason: "Aguardando mais 2 jogadores",
    });
  });

  it("com a mesa completa, espera todos ficarem prontos", () => {
    const full = [host, rafa, marina, player("joao", 1, 3, { isReady: true })];
    // O anfitrião não marca "Estou pronto": conta como pronto.
    expect(getStartStatus(room(full), "host")).toMatchObject({
      canStart: false,
      reason: "Aguardando 2 jogadores ficarem prontos",
    });
    const almost = full.map((p) => ({ ...p, isReady: p.userId !== "rafa" }));
    expect(getStartStatus(room(almost), "host").reason).toBe("Aguardando 1 jogador ficar pronto");
  });

  it("libera o início sem o anfitrião marcar pronto", () => {
    const others = [rafa, marina, player("joao", 1, 3)].map((p) => ({ ...p, isReady: true }));
    expect(getStartStatus(room([host, ...others]), "host").canStart).toBe(true);
  });

  it("libera o início quando todos estão prontos", () => {
    const ready = [host, rafa, marina, player("joao", 1, 3)].map((p) => ({ ...p, isReady: true }));
    expect(getStartStatus(room(ready), "host")).toMatchObject({ canStart: true, hint: "É só iniciar a partida." });
    expect(getStartStatus(room(ready), "rafa").hint).toBe("Aguardando o anfitrião iniciar a partida.");
  });

  it("no individual, bastam 2 jogadores", () => {
    const players = [host, marina].map((p) => ({ ...p, isReady: true }));
    expect(getStartStatus(room(players, { ...DEFAULT_RULES, format: "solo" }), "host").canStart).toBe(true);
  });
});

describe("isRematchReady", () => {
  const others = [rafa, marina, player("joao", 1, 3)].map((p) => ({ ...p, isReady: true }));

  it("na revanche, o anfitrião também precisa pedir para jogar de novo", () => {
    expect(isRematchReady(room([host, ...others]))).toBe(false);
    expect(isRematchReady(room([{ ...host, isReady: true }, ...others]))).toBe(true);
  });

  it("exige a mesa completa", () => {
    expect(isRematchReady(room([{ ...host, isReady: true }, ...others.slice(0, 2)]))).toBe(false);
  });
});

describe("describeRules", () => {
  it("resume pontos e tempo por jogada", () => {
    expect(describeRules(DEFAULT_RULES)).toEqual(["4 pontos para vencer", "30 s por jogada"]);
    expect(describeRules({ ...DEFAULT_RULES, targetScore: 1, turnTime: null })).toEqual([
      "1 ponto para vencer",
      "Tempo livre",
    ]);
  });
});

describe("describePlayerChanges", () => {
  it("anuncia entradas, saídas, trocas de time e prontidão", () => {
    const joao = player("joao", 1, 3);
    const next = [
      { ...host, isReady: true },
      { ...marina, team: 0 as const, seat: 2 },
      joao,
    ];
    expect(describePlayerChanges([host, rafa, marina], next, "host")).toEqual([
      "Você está pronto.",
      "marina foi para o time 1.",
      "joao entrou na mesa, no time 2.",
      "rafa saiu da mesa.",
    ]);
  });

  it("não anuncia nada quando nada mudou", () => {
    expect(describePlayerChanges([host], [host], "host")).toEqual([]);
  });
});

describe("inviteUrl", () => {
  it("monta o link da mesa", () => {
    expect(inviteUrl("https://domino.app/", "7K4P2")).toBe("https://domino.app/mesa/7K4P2");
  });
});
