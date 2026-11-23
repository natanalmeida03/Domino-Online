import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { PlayerRound, PublicRound } from "@/lib/match/player-round";
import { MatchResult } from "./match-result";
import { MatchTable } from "./match-table";
import { RoundSummary } from "./round-summary";

const players = [
  { userId: "host", seat: 0, name: "Ana" },
  { userId: "rafa", seat: 1, name: "Rafa" },
  { userId: "lu", seat: 2, name: "Lu" },
  { userId: "bia", seat: 3, name: "Bia" },
];

const round: PublicRound = {
  id: "r1",
  matchId: "p1",
  number: 1,
  status: "playing",
  board: { tiles: [], openingTile: [6, 6] },
  startingSeat: 2,
  currentSeat: 2,
  tileCounts: [7, 7, 7, 7],
  moveCount: 0,
  turnStartedAt: "2026-11-23T12:00:00.000Z",
  endReason: null,
  dominoType: null,
  winnerTeam: null,
  winnerSeat: null,
  points: 0,
  finalHands: null,
};

const data: PlayerRound = {
  match: { id: "p1", status: "playing", score: [1, 3], winnerTeam: null },
  round,
  previousRound: null,
  recentMoves: [],
  hand: [
    [0, 1],
    [2, 2],
    [3, 5],
  ],
};

function renderTable(overrides: Partial<Parameters<typeof MatchTable>[0]> = {}) {
  const onPlay = vi.fn();
  const onPass = vi.fn();
  render(
    <MatchTable
      data={data}
      players={players}
      viewerId="host"
      targetScore={6}
      secondsLeft={null}
      pending={false}
      error={null}
      onPlay={onPlay}
      onPass={onPass}
      {...overrides}
    />,
  );
  return { onPlay, onPass };
}

describe("MatchTable", () => {
  it("mostra de quem é a vez, a saída com o 6|6 e as peças de cada um", () => {
    renderTable();

    expect(screen.getByRole("heading", { name: "Rodada 1" })).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Vez de Lu, saindo com o 6|6.");
    expect(screen.getByText("Você")).toBeInTheDocument();
    expect(screen.getAllByText("7 peças")).toHaveLength(4);
  });

  it("deixa o placar sempre visível como Nós × Eles", () => {
    renderTable({ viewerId: "rafa" });
    expect(screen.getByLabelText("Placar: nós 3, eles 1. Vence quem fizer 6.")).toBeInTheDocument();
  });

  it("mostra só a mão do jogador, sem jogada fora da vez", () => {
    renderTable();
    const hand = screen.getByRole("list", { name: "3 peças" });
    const tiles = within(hand).getAllByRole("button");
    expect(tiles.map((tile) => tile.textContent)).toEqual(["0|1", "2|2", "3|5"]);
    expect(tiles.every((tile) => (tile as HTMLButtonElement).disabled)).toBe(true);
  });

  it("na vez do jogador, joga direto quando a peça só cabe em uma ponta", () => {
    const { onPlay } = renderTable({
      viewerId: "lu",
      data: { ...data, hand: [[6, 6], [1, 2]] },
    });
    expect(screen.getByRole("status")).toHaveTextContent("É a sua vez, saindo com o 6|6.");
    expect(screen.getByRole("button", { name: "1|2" })).toBeDisabled();

    fireEvent.click(screen.getByRole("button", { name: "Jogar 6|6" }));
    expect(onPlay).toHaveBeenCalledWith([6, 6], "left");
  });

  it("pergunta a ponta quando a peça cabe nas duas", () => {
    const { onPlay } = renderTable({
      viewerId: "lu",
      data: {
        ...data,
        round: { ...round, board: { tiles: [[3, 6], [6, 5]], openingTile: null } },
        hand: [[3, 5]],
      },
    });

    fireEvent.click(screen.getByRole("button", { name: "Jogar 3|5" }));
    expect(onPlay).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Na ponta direita" }));
    expect(onPlay).toHaveBeenCalledWith([3, 5], "right");
  });

  it("avisa quem passou e mostra o tempo da vez", () => {
    renderTable({
      secondsLeft: 12,
      data: {
        ...data,
        round: { ...round, board: { tiles: [[6, 6]], openingTile: null }, currentSeat: 0 },
        recentMoves: [
          { seat: 3, type: "pass" },
          { seat: 2, type: "play" },
        ],
      },
    });
    expect(screen.getByText("Bia passou.")).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("É a sua vez. 12s");
  });

  it("oferece passar a vez só para quem não tem jogada", () => {
    const { onPass } = renderTable({
      data: {
        ...data,
        round: { ...round, board: { tiles: [[6, 6]], openingTile: null }, currentSeat: 0 },
      },
    });
    fireEvent.click(screen.getByRole("button", { name: "Passar a vez" }));
    expect(onPass).toHaveBeenCalled();
  });

  it("mostra o erro da jogada recusada", () => {
    renderTable({ error: "Não é a sua vez." });
    expect(screen.getByRole("alert")).toHaveTextContent("Não é a sua vez.");
  });
});

const finished: PublicRound = {
  ...round,
  status: "finished",
  endReason: "domino",
  dominoType: "double_both_ends",
  winnerTeam: 1,
  winnerSeat: 3,
  points: 4,
  finalHands: [[[0, 1], [2, 2]], [[4, 4]], [[3, 5]], []],
};

describe("RoundSummary", () => {
  it("mostra como a rodada terminou, os pontos e as peças que sobraram", () => {
    render(<RoundSummary round={finished} players={players} viewerId="host" viewerTeam={0} />);

    expect(screen.getByRole("heading", { name: "Batida de bucha nas duas pontas" })).toBeInTheDocument();
    expect(screen.getByText("Bia bateu. Eles ganharam 4 pontos.")).toBeInTheDocument();
    const left = within(screen.getByRole("list", { name: "Peças que sobraram" }));
    expect(left.getAllByRole("listitem").map((item) => item.textContent)).toEqual([
      "Você · nós0|1 2|2",
      "Rafa · eles4|4",
      "Lu · nós3|5",
      "Bia · elessem peças",
    ]);
  });

  it("no trancado empatado ninguém pontua", () => {
    render(
      <RoundSummary
        round={{ ...finished, endReason: "blocked", dominoType: null, winnerTeam: null, winnerSeat: null, points: 0 }}
        players={players}
        viewerId="host"
        viewerTeam={0}
      />,
    );
    expect(screen.getByRole("heading", { name: "Jogo trancado e empatado" })).toBeInTheDocument();
    expect(screen.getByText("Ninguém pontuou.")).toBeInTheDocument();
  });
});

describe("MatchResult", () => {
  const over: PlayerRound = {
    ...data,
    match: { id: "p1", status: "finished", score: [2, 6], winnerTeam: 1 },
    round: finished,
  };

  function renderResult(viewerId: string, viewerTeam: 0 | 1, waitingRematch = false) {
    const onPlayAgain = vi.fn();
    const onLeave = vi.fn();
    render(
      <MatchResult
        data={over}
        players={players}
        viewerId={viewerId}
        viewerTeam={viewerTeam}
        targetScore={6}
        waitingRematch={waitingRematch}
        pending={false}
        error={null}
        onPlayAgain={onPlayAgain}
        onLeave={onLeave}
      />,
    );
    return { onPlayAgain, onLeave };
  }

  it("anuncia a vitória da dupla e oferece a revanche", () => {
    const { onPlayAgain, onLeave } = renderResult("bia", 1);
    expect(screen.getByRole("heading", { name: "Vitória!" })).toBeInTheDocument();
    expect(screen.getByLabelText("Placar: nós 6, eles 2. Vence quem fizer 6.")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Jogar de novo" }));
    fireEvent.click(screen.getByRole("button", { name: "Sair da mesa" }));
    expect(onPlayAgain).toHaveBeenCalled();
    expect(onLeave).toHaveBeenCalled();
  });

  it("anuncia a derrota e espera a revanche dos outros", () => {
    renderResult("host", 0, true);
    expect(screen.getByRole("heading", { name: "Derrota" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Jogar de novo" })).toBeDisabled();
    expect(screen.getByRole("status")).toHaveTextContent("Aguardando os outros jogadores");
  });
});
