import { describe, expect, it } from "vitest";
import { createSeededRng } from "../deal";
import { dealRound } from "../round";
import { finishRound, resolveTurn } from "../turn";
import type { MatchScore, Move, RoundState, Seat, Tile } from "../types";
import { BOT_LEVELS, chooseMove, isBotLevel, knownMissing, type BotLevel, type BotView } from "./strategy";
import { PLAYER_NAME_MAX_LENGTH } from "@/lib/player-name";
import { BOT_NAMES, chooseBotName, pickBotName } from "./names";

const board = (tiles: Tile[]) => ({ tiles, openingTile: null });

function view(hand: Tile[], tiles: Tile[], history: Move[] = [], seat: Seat = 0): BotView {
  return { seat, hand, board: board(tiles), history };
}

/** Gerador fixo: sempre a primeira opção nos sorteios. */
const first = () => 0;

describe("chooseMove", () => {
  it("passa quando não tem peça que encaixe", () => {
    for (const level of BOT_LEVELS) {
      expect(chooseMove(view([[0, 0]], [[3, 4]]), level, first)).toEqual({ type: "pass", seat: 0 });
    }
  });

  it("fácil joga uma peça válida sorteada", () => {
    const hand: Tile[] = [[3, 1], [4, 2], [0, 0]];
    const picks = new Set<string>();
    for (const value of [0, 0.5, 0.99]) {
      const move = chooseMove(view(hand, [[3, 4]]), "easy", () => value);
      expect(move.type).toBe("play");
      if (move.type === "play") picks.add(`${move.tile}`);
    }
    expect(picks).toEqual(new Set(["3,1", "4,2"]));
  });

  it("médio prefere o carroção e as peças de mais pontos", () => {
    const move = chooseMove(view([[1, 3], [3, 3], [4, 0]], [[3, 4]]), "medium", first);
    expect(move).toMatchObject({ type: "play", tile: [3, 3] });
  });

  it("médio deixa pontas que ele mesmo cobre", () => {
    // 6|4 vale mais pontos, mas 6|3 deixa o 3 na ponta, e o 3|3 da mão cobre depois.
    const move = chooseMove(view([[6, 4], [6, 3], [3, 3]], [[0, 6]]), "medium", first);
    expect(move).toMatchObject({ tile: [6, 3] });
  });

  it("difícil bate valendo mais pontos quando pode escolher", () => {
    // Com 2|2 e 2|5 e pontas 2 e 5: jogar 2|5 no 5 deixa 2 e 2, e o 2|2 bate de bucha nas
    // duas pontas (4 pontos). Jogar o 2|2 antes deixaria uma batida de 2 pontos.
    const move = chooseMove(view([[2, 2], [2, 5]], [[2, 3], [3, 5]]), "hard", first);
    expect(move).toEqual({ type: "play", seat: 0, tile: [2, 5], side: "right" });
  });

  it("difícil deixa a ponta que o adversário seguinte não tem", () => {
    // O lugar 0 (o próximo, adversário) passou com as pontas 5 e 5: não tem 5. Jogando
    // 0|5 na ponta 0, as duas pontas ficam 5 e ele passa de novo.
    const history: Move[] = [
      { type: "play", seat: 3, tile: [5, 5], side: "left" },
      { type: "pass", seat: 0 },
      { type: "play", seat: 1, tile: [1, 5], side: "left" },
      { type: "play", seat: 2, tile: [0, 1], side: "left" },
    ];
    const move = chooseMove(
      view([[0, 5], [0, 3], [6, 6]], [[0, 1], [1, 5], [5, 5]], history, 3),
      "hard",
      first,
    );
    expect(move).toEqual({ type: "play", seat: 3, tile: [0, 5], side: "left" });
  });
});

describe("knownMissing", () => {
  it("anota os números das pontas de quem passou", () => {
    const missing = knownMissing([
      { type: "play", seat: 0, tile: [2, 4], side: "left" },
      { type: "pass", seat: 1 },
    ]);
    expect([...missing[1]].sort()).toEqual([2, 4]);
    expect(missing[0].size).toBe(0);
  });
});

describe("isBotLevel", () => {
  it("reconhece só os níveis existentes", () => {
    expect(isBotLevel("hard")).toBe(true);
    expect(isBotLevel("expert")).toBe(false);
    expect(isBotLevel(null)).toBe(false);
  });
});

describe("BOT_NAMES", () => {
  it("tem nomes únicos, sem o prefixo Bot e dentro do tamanho máximo de nome", () => {
    expect(BOT_NAMES.length).toBeGreaterThan(8);
    expect(new Set(BOT_NAMES).size).toBe(BOT_NAMES.length);
    for (const name of BOT_NAMES) {
      expect(name).not.toMatch(/^Bot/);
      expect(name.length).toBeLessThanOrEqual(PLAYER_NAME_MAX_LENGTH);
    }
  });
});

describe("pickBotName", () => {
  it("não repete nome de quem já está na mesa", () => {
    const used = BOT_NAMES.slice(0, -1);
    expect(pickBotName(used, first)).toBe(BOT_NAMES.at(-1));
  });

  it("repete quando todos os nomes já estão em uso", () => {
    expect(BOT_NAMES).toContain(pickBotName(BOT_NAMES, first));
  });
});

describe("chooseBotName", () => {
  it("usa o nome pedido quando é de bot e está livre", () => {
    expect(chooseBotName("Eevee", ["Pikachu"], first)).toBe("Eevee");
  });

  it("sorteia outro quando o nome pedido é inválido ou já está na mesa", () => {
    expect(chooseBotName("Fulano", [], first)).toBe(BOT_NAMES[0]);
    expect(chooseBotName("Pikachu", ["Pikachu"], first)).not.toBe("Pikachu");
    expect(BOT_NAMES).toContain(chooseBotName(undefined, [], first));
  });
});

/** Joga uma partida inteira só com bots; falha se algum fizer jogada inválida. */
function playMatch(levels: readonly BotLevel[], seed: number): MatchScore {
  const rng = createSeededRng(seed);
  let score: MatchScore = [0, 0];
  let previousWinner: Seat | null = null;

  for (let roundNumber = 0; roundNumber < 100; roundNumber++) {
    let state: RoundState = dealRound(rng, previousWinner);
    const history: Move[] = [];

    for (let turn = 0; turn < 200; turn++) {
      const seat = state.currentSeat;
      const move = chooseMove(
        { seat, hand: state.hands[seat], board: state.board, history },
        levels[seat],
        rng,
      );
      const result = resolveTurn(state, move);
      if (!result.ok) throw new Error(`Jogada inválida do bot (${levels[seat]}): ${result.error}`);
      history.push(...result.moves);
      state = result.state;

      if (result.score) {
        const progress = finishRound(result.score, score, 4);
        score = progress.matchScore;
        previousWinner = progress.nextStartingSeat;
        if (progress.matchWinner !== null) return score;
        break;
      }
    }
  }
  throw new Error("A partida não terminou.");
}

describe("partidas simuladas", () => {
  it("os bots nunca fazem jogada inválida e sempre terminam a partida", () => {
    const tables: BotLevel[][] = [
      ["easy", "easy", "easy", "easy"],
      ["medium", "medium", "medium", "medium"],
      ["hard", "hard", "hard", "hard"],
      ["hard", "easy", "medium", "easy"],
    ];
    for (const [index, levels] of tables.entries()) {
      for (let seed = 1; seed <= 50; seed++) {
        const score = playMatch(levels, seed * 31 + index);
        expect(Math.max(...score)).toBeGreaterThanOrEqual(4);
      }
    }
  });

  it("a dupla de bots difíceis vence mais que a de bots fáceis", () => {
    let hardWins = 0;
    const games = 200;
    for (let seed = 1; seed <= games; seed++) {
      const score = playMatch(["hard", "easy", "hard", "easy"], seed);
      if (score[0] > score[1]) hardWins++;
    }
    expect(hardWins).toBeGreaterThan(games / 2);
  });
});
