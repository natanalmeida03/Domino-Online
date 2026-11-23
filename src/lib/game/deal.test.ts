import { describe, expect, it } from "vitest";
import {
  MAX_DOUBLES_PER_HAND,
  createSeededRng,
  deal,
  dealValid,
  isValidDeal,
  shuffle,
} from "./deal";
import { countDoubles, createDeck, sameTile } from "./tiles";
import type { Tile } from "./types";

/** Semente cuja primeira distribuição dá 6 ou mais buchas para alguém. */
const INVALID_FIRST_DEAL_SEED = 2120;

const key = (tile: Tile) => `${tile[0]}|${tile[1]}`;

describe("createDeck", () => {
  it("cria as 28 peças do duplo-seis, sem repetir", () => {
    const deck = createDeck();
    expect(deck).toHaveLength(28);
    expect(new Set(deck.map(key)).size).toBe(28);
    expect(countDoubles(deck)).toBe(7);
    expect(deck.every(([a, b]) => a <= b && a >= 0 && b <= 6)).toBe(true);
  });
});

describe("shuffle", () => {
  it("é determinístico com o mesmo rng e não altera o monte original", () => {
    const deck = createDeck();
    const copy = [...deck];
    const a = shuffle(deck, createSeededRng(42));
    const b = shuffle(deck, createSeededRng(42));

    expect(a).toEqual(b);
    expect(a).not.toEqual(deck);
    expect(deck).toEqual(copy);
    expect(new Set(a.map(key))).toEqual(new Set(deck.map(key)));
  });
});

describe("deal", () => {
  it("dá 7 peças para cada um dos 4 jogadores, usando o monte inteiro", () => {
    const hands = deal(shuffle(createDeck(), createSeededRng(1)));
    expect(hands).toHaveLength(4);
    expect(hands.every((hand) => hand.length === 7)).toBe(true);
    expect(new Set(hands.flat().map(key)).size).toBe(28);
  });

  it("recusa distribuir mais peças do que o monte tem", () => {
    expect(() => deal(createDeck(), 5, 7)).toThrow(RangeError);
  });
});

describe("isValidDeal", () => {
  const doubles: Tile[] = [0, 1, 2, 3, 4, 5, 6].map((n) => [n, n]);
  const others = createDeck().filter((tile) => tile[0] !== tile[1]);

  it(`aceita até ${MAX_DOUBLES_PER_HAND} buchas na mesma mão`, () => {
    const hand = [...doubles.slice(0, 5), others[0], others[1]];
    expect(isValidDeal([hand])).toBe(true);
  });

  it("recusa 6 ou 7 buchas na mesma mão", () => {
    expect(isValidDeal([[...doubles.slice(0, 6), others[0]]])).toBe(false);
    expect(isValidDeal([doubles])).toBe(false);
  });
});

describe("dealValid", () => {
  it("embaralha de novo quando a primeira distribuição é inválida", () => {
    const firstTry = deal(shuffle(createDeck(), createSeededRng(INVALID_FIRST_DEAL_SEED)));
    expect(isValidDeal(firstTry)).toBe(false);

    const hands = dealValid(createSeededRng(INVALID_FIRST_DEAL_SEED));
    expect(isValidDeal(hands)).toBe(true);
    expect(hands).not.toEqual(firstTry);
  });

  it("nunca entrega mais de 5 buchas para um jogador", () => {
    for (let seed = 0; seed < 3000; seed++) {
      const hands = dealValid(createSeededRng(seed));
      for (const hand of hands) {
        expect(countDoubles(hand)).toBeLessThanOrEqual(MAX_DOUBLES_PER_HAND);
      }
    }
  });

  it("distribui todas as peças do monte", () => {
    const hands = dealValid(createSeededRng(7));
    const deck = createDeck();
    expect(deck.every((tile) => hands.flat().some((t) => sameTile(t, tile)))).toBe(true);
  });
});
