import { describe, expect, it } from "vitest";
import {
  describeMove,
  describeRoundEnd,
  passesSinceLastPlay,
  multiplierLabel,
  pointsLabel,
  scoreFor,
  seatsAround,
  sidesFor,
  tileName,
} from "./match-view";

describe("describeRoundEnd", () => {
  it("nomeia cada tipo de batida e o trancado", () => {
    const domino = { endReason: "domino" as const, winnerTeam: 0 as const };
    expect(describeRoundEnd({ ...domino, dominoType: "simple" })).toBe("Batida simples");
    expect(describeRoundEnd({ ...domino, dominoType: "double" })).toBe("Batida de bucha");
    expect(describeRoundEnd({ ...domino, dominoType: "both_ends" })).toBe("Batida nas duas pontas");
    expect(describeRoundEnd({ ...domino, dominoType: "double_both_ends" })).toBe(
      "Batida de bucha nas duas pontas",
    );
    expect(describeRoundEnd({ endReason: "blocked", dominoType: null })).toBe("Jogo trancado");
  });

  it("escreve o valor da rodada", () => {
    expect(multiplierLabel(2)).toBe("2x");
    expect(multiplierLabel(16)).toBe("16x");
  });

  it("escreve os pontos no singular e no plural", () => {
    expect(pointsLabel(1)).toBe("1 ponto");
    expect(pointsLabel(4)).toBe("4 pontos");
  });
});

describe("scoreFor", () => {
  it("mostra o placar como Nós × Eles", () => {
    expect(scoreFor([3, 1], 0)).toEqual({ us: 3, them: 1 });
    expect(scoreFor([3, 1], 1)).toEqual({ us: 1, them: 3 });
  });
});

describe("passesSinceLastPlay", () => {
  it("lista quem passou depois da última peça, na ordem da mesa", () => {
    expect(
      passesSinceLastPlay([
        { seat: 2, type: "pass" },
        { seat: 1, type: "pass" },
        { seat: 0, type: "play" },
        { seat: 3, type: "pass" },
      ]),
    ).toEqual([1, 2]);
    expect(passesSinceLastPlay([{ seat: 0, type: "play" }])).toEqual([]);
    expect(passesSinceLastPlay([])).toEqual([]);
  });
});

describe("tileName", () => {
  it("dá o nome da peça para leitores de tela", () => {
    expect(tileName([6, 3])).toBe("Peça 6 e 3");
  });
});

describe("seatsAround", () => {
  it("põe o jogador embaixo, o parceiro em frente e quem joga depois à direita", () => {
    expect(seatsAround(0)).toEqual({ bottom: 0, right: 1, top: 2, left: 3 });
    expect(seatsAround(3)).toEqual({ bottom: 3, right: 0, top: 1, left: 2 });
  });
});

describe("describeMove", () => {
  it("descreve a jogada e o passe", () => {
    expect(describeMove({ id: 1, seat: 1, type: "play", tile: [6, 3], side: "left" }, "Rafa")).toBe(
      "Rafa jogou 6 e 3",
    );
    expect(describeMove({ id: 2, seat: 3, type: "pass" }, "Bia")).toBe("Bia passou");
  });
});

describe("sidesFor", () => {
  const board = { tiles: [[3, 3], [3, 5]] as [number, number][], openingTile: null };

  it("diz em quais pontas a peça encaixa", () => {
    expect(sidesFor([[3, 5], [0, 0]], board, [3, 5])).toEqual(["left", "right"]);
    expect(sidesFor([[1, 3]], board, [1, 3])).toEqual(["left"]);
    expect(sidesFor([[0, 0]], board, [0, 0])).toEqual([]);
  });

  it("não pergunta a ponta quando as duas dão no mesmo", () => {
    const sameEnds = { tiles: [[4, 4]] as [number, number][], openingTile: null };
    expect(sidesFor([[4, 6]], sameEnds, [4, 6])).toEqual(["left"]);
    expect(sidesFor([[6, 6]], { tiles: [], openingTile: [6, 6] }, [6, 6])).toEqual(["left"]);
  });

  it("não pergunta a ponta na batida, que pontua igual dos dois lados", () => {
    // Última peça: batida nas duas pontas.
    expect(sidesFor([[3, 5]], board, [3, 5])).toEqual(["left"]);
    // Última peça, bucha nas duas pontas.
    const doubleEnds = { tiles: [[4, 2], [2, 4]] as [number, number][], openingTile: null };
    expect(sidesFor([[4, 4]], doubleEnds, [4, 4])).toEqual(["left"]);
  });
});
