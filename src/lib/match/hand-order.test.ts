import { describe, expect, it } from "vitest";
import type { Tile } from "@/lib/game";
import {
  dropIndex,
  handOrderKey,
  moveItem,
  orderHand,
  parseHandOrder,
  serializeHandOrder,
  sortHand,
} from "./hand-order";

const hand: Tile[] = [
  [0, 1],
  [2, 2],
  [3, 5],
  [1, 6],
];

describe("orderHand", () => {
  it("sem ordem guardada, mantém a ordem que chegou", () => {
    expect(orderHand(hand, null)).toEqual(hand);
    expect(orderHand(hand, [])).toEqual(hand);
  });

  it("segue a ordem guardada", () => {
    expect(orderHand(hand, ["3|5", "1|6", "0|1", "2|2"])).toEqual([
      [3, 5],
      [1, 6],
      [0, 1],
      [2, 2],
    ]);
  });

  it("depois de jogar uma pedra, as outras mantêm a ordem escolhida", () => {
    const rest: Tile[] = [
      [0, 1],
      [3, 5],
      [1, 6],
    ];
    expect(orderHand(rest, ["1|6", "2|2", "0|1", "3|5"])).toEqual([
      [1, 6],
      [0, 1],
      [3, 5],
    ]);
  });

  it("põe no fim as pedras que não estavam na ordem guardada", () => {
    expect(orderHand(hand, ["1|6", "0|1"])).toEqual([
      [1, 6],
      [0, 1],
      [2, 2],
      [3, 5],
    ]);
  });
});

describe("moveItem", () => {
  it("move o item para a frente e para trás", () => {
    expect(moveItem(["a", "b", "c", "d"], 0, 2)).toEqual(["b", "c", "a", "d"]);
    expect(moveItem(["a", "b", "c", "d"], 3, 1)).toEqual(["a", "d", "b", "c"]);
  });

  it("não muda nada com índices fora da lista ou iguais", () => {
    const items = ["a", "b", "c"];
    expect(moveItem(items, 1, 1)).toEqual(items);
    expect(moveItem(items, -1, 1)).toEqual(items);
    expect(moveItem(items, 0, 3)).toEqual(items);
  });

  it("não altera a lista original", () => {
    const items = ["a", "b", "c"];
    moveItem(items, 0, 2);
    expect(items).toEqual(["a", "b", "c"]);
  });
});

describe("dropIndex", () => {
  it("solta antes ou depois de uma pedra mais à frente", () => {
    // [a, b, c, d]: "a" solta antes de "c" fica em 1; depois de "c", em 2.
    expect(dropIndex(0, 2, false)).toBe(1);
    expect(dropIndex(0, 2, true)).toBe(2);
  });

  it("solta antes ou depois de uma pedra mais atrás", () => {
    // [a, b, c, d]: "d" solta antes de "b" fica em 1; depois de "b", em 2.
    expect(dropIndex(3, 1, false)).toBe(1);
    expect(dropIndex(3, 1, true)).toBe(2);
  });

  it("solta junto da vizinha sem sair do lugar", () => {
    expect(dropIndex(1, 0, true)).toBe(1);
    expect(dropIndex(1, 2, false)).toBe(1);
  });
});

describe("sortHand", () => {
  it("põe as buchas juntas no começo e agrupa as outras pelo número", () => {
    const messy: Tile[] = [
      [3, 5],
      [6, 6],
      [1, 6],
      [0, 4],
      [2, 2],
      [1, 2],
    ];
    expect(sortHand(messy)).toEqual([
      [2, 2],
      [6, 6],
      [0, 4],
      [1, 2],
      [1, 6],
      [3, 5],
    ]);
  });
});

describe("guardar a ordem", () => {
  it("guarda e lê a ordem pelos rótulos das pedras", () => {
    const raw = serializeHandOrder(hand);
    expect(parseHandOrder(raw)).toEqual(["0|1", "2|2", "3|5", "1|6"]);
  });

  it("ignora ordem ausente ou estragada", () => {
    expect(parseHandOrder(null)).toBeNull();
    expect(parseHandOrder("{")).toBeNull();
    expect(parseHandOrder('{"a":1}')).toBeNull();
    expect(parseHandOrder("[1,2]")).toBeNull();
  });

  it("usa uma chave por rodada", () => {
    expect(handOrderKey("r1")).not.toBe(handOrderKey("r2"));
  });
});
