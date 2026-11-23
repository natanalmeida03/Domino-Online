import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { PlayerRound } from "@/lib/match/player-round";
import { MatchSummary } from "./match-summary";

const players = [
  { userId: "host", seat: 0, name: "Ana" },
  { userId: "rafa", seat: 1, name: "Rafa" },
  { userId: "lu", seat: 2, name: "Lu" },
  { userId: "bia", seat: 3, name: "Bia" },
];

const data: PlayerRound = {
  round: {
    id: "r1",
    matchId: "p1",
    number: 1,
    status: "playing",
    board: { tiles: [], openingTile: [6, 6] },
    startingSeat: 2,
    currentSeat: 2,
    tileCounts: [7, 7, 7, 7],
  },
  hand: [
    [0, 1],
    [2, 2],
    [3, 5],
  ],
};

describe("MatchSummary", () => {
  it("mostra de quem é a vez, a saída com o 6|6 e as peças de cada um", () => {
    render(<MatchSummary data={data} players={players} viewerId="host" />);

    expect(screen.getByRole("heading", { name: "Rodada 1" })).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Vez de Lu, saindo com o 6|6.");
    expect(screen.getByText("Você")).toBeInTheDocument();
    expect(screen.getAllByText("7 peças")).toHaveLength(4);
  });

  it("mostra só a mão do jogador", () => {
    render(<MatchSummary data={data} players={players} viewerId="host" />);
    const hand = screen.getByRole("list", { name: "3 peças" });
    expect(within(hand).getAllByRole("listitem").map((item) => item.textContent)).toEqual([
      "0|1",
      "2|2",
      "3|5",
    ]);
  });

  it("avisa quando é a vez do próprio jogador", () => {
    render(<MatchSummary data={data} players={players} viewerId="lu" />);
    expect(screen.getByRole("status")).toHaveTextContent("É a sua vez, saindo com o 6|6.");
  });
});
