import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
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
  multiplier: 1,
  finalHands: null,
};

const data: PlayerRound = {
  match: { id: "p1", status: "playing", score: [1, 3], winnerTeam: null, forfeitSeat: null },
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
  // A ordem da mão fica na `sessionStorage`, por rodada: cada teste começa na ordem padrão.
  afterEach(() => sessionStorage.clear());

  it("desenha a mão e a mesa no estilo de pedra escolhido", () => {
    renderTable({
      tileStyle: "wood",
      data: { ...data, round: { ...round, board: { tiles: [[3, 6]], openingTile: null } } },
    });
    const faces = document.querySelectorAll("[data-variant]");
    expect(faces).toHaveLength(4);
    for (const face of faces) expect(face).toHaveAttribute("data-variant", "wood");
  });

  it("abre a aparência pelo botão da mesa", () => {
    const onOpenAppearance = vi.fn();
    renderTable({ onOpenAppearance });
    fireEvent.click(screen.getByRole("button", { name: "Aparência" }));
    expect(onOpenAppearance).toHaveBeenCalled();
  });

  it("marca quem está desconectado no assento", () => {
    renderTable({ offlineIds: new Set(["rafa"]) });
    expect(screen.getByRole("region", { name: "Rafa, eles: 7 peças, desconectado" })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Bia, eles: 7 peças" })).toBeInTheDocument();
    expect(screen.getAllByTestId("disconnected-icon")).toHaveLength(1);
  });

  it("manda uma mensagem rápida pelo menu de mensagens", () => {
    const onSendMessage = vi.fn();
    renderTable({ onSendMessage });

    fireEvent.click(screen.getByRole("button", { name: "Mensagens" }));
    const menu = screen.getByRole("menu", { name: "Mensagens" });
    expect(within(menu).getAllByRole("menuitem").length).toBeGreaterThan(3);
    fireEvent.click(within(menu).getByRole("menuitem", { name: "Pode começar!" }));

    expect(onSendMessage).toHaveBeenCalledWith("you-start");
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  });

  it("não manda mensagem enquanto está no intervalo entre envios", () => {
    const onSendMessage = vi.fn();
    renderTable({ onSendMessage, messageCoolingDown: true });

    fireEvent.click(screen.getByRole("button", { name: "Mensagens" }));
    const item = screen.getByRole("menuitem", { name: "Olá!" });
    expect(item).toHaveAttribute("aria-disabled", "true");
    fireEvent.click(item);
    expect(onSendMessage).not.toHaveBeenCalled();
  });

  it("sem onSendMessage, não mostra o botão de mensagens", () => {
    renderTable();
    expect(screen.queryByRole("button", { name: "Mensagens" })).not.toBeInTheDocument();
  });

  it("mostra o balão da mensagem no assento de quem mandou e anuncia a última", () => {
    renderTable({
      messages: { rafa: "Boa sorte!", host: "Valeu!" },
      messageAnnouncement: "Rafa: Boa sorte!",
    });

    expect(within(screen.getByRole("region", { name: "Rafa, eles: 7 peças" })).getByText("Boa sorte!")).toBeInTheDocument();
    expect(within(screen.getByRole("region", { name: /^Você, nós/ })).getByText("Valeu!")).toBeInTheDocument();
    expect(screen.getAllByTestId("quick-message-bubble")).toHaveLength(2);
    expect(screen.getByText("Rafa: Boa sorte!")).toBeInTheDocument();
  });

  it("só abandona a partida depois de confirmar", () => {
    const onAbandon = vi.fn();
    renderTable({ onAbandon });

    fireEvent.click(screen.getByRole("button", { name: "Abandonar" }));
    const dialog = screen.getByRole("dialog", { name: "Abandonar a partida?" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancelar" }));
    expect(onAbandon).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Abandonar" }));
    fireEvent.click(
      within(screen.getByRole("dialog", { name: "Abandonar a partida?" })).getByRole("button", {
        name: "Abandonar",
      }),
    );
    expect(onAbandon).toHaveBeenCalledTimes(1);
  });

  it("sem onCancelMatch (jogador comum), não mostra o botão de cancelar", () => {
    renderTable({ onAbandon: vi.fn() });
    expect(screen.queryByRole("button", { name: "Cancelar partida" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Abandonar" })).toBeInTheDocument();
  });

  it("o anfitrião escolhe como cancelar a partida, e pode desistir", () => {
    const onCancelMatch = vi.fn();
    renderTable({ onCancelMatch, onAbandon: vi.fn() });

    fireEvent.click(screen.getByRole("button", { name: "Cancelar partida" }));
    let dialog = screen.getByRole("dialog", { name: "Cancelar a partida?" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Continuar jogando" }));
    expect(onCancelMatch).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog", { name: "Cancelar a partida?" })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Cancelar partida" }));
    dialog = screen.getByRole("dialog", { name: "Cancelar a partida?" });
    fireEvent.click(within(dialog).getByRole("button", { name: /voltar para a sala de espera/ }));
    expect(onCancelMatch).toHaveBeenLastCalledWith("waiting");

    fireEvent.click(screen.getByRole("button", { name: "Cancelar partida" }));
    dialog = screen.getByRole("dialog", { name: "Cancelar a partida?" });
    fireEvent.click(within(dialog).getByRole("button", { name: /encerrar a mesa/ }));
    expect(onCancelMatch).toHaveBeenLastCalledWith("close");
    expect(onCancelMatch).toHaveBeenCalledTimes(2);
  });

  it("mostra quanto vale a rodada só quando ela vale mais que 1x", () => {
    renderTable();
    expect(screen.queryByText(/Esta rodada vale/)).not.toBeInTheDocument();

    cleanup();
    renderTable({ data: { ...data, round: { ...round, multiplier: 4 } } });
    expect(screen.getByText("Esta rodada vale 4x")).toBeInTheDocument();
  });

  it("anuncia de quem é a vez e a saída com o 6|6", () => {
    renderTable();

    expect(screen.getByRole("heading", { name: "Rodada 1" })).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Vez de Lu, saindo com a peça 6 e 6.");
    expect(screen.getByText("Saída com a peça 6 e 6")).toBeInTheDocument();
  });

  it("põe o parceiro em frente e os adversários dos lados, com as peças viradas", () => {
    renderTable({ secondsLeft: 12, turnTime: 30 });

    expect(screen.getByRole("region", { name: "Lu, nós: 7 peças, na vez" })).toHaveTextContent("12s");
    expect(screen.getByRole("region", { name: "Rafa, eles: 7 peças" })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Bia, eles: 7 peças" })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Você, nós: 3 peças" })).toBeInTheDocument();
  });

  it("deixa o placar sempre visível como Nós × Eles", () => {
    renderTable({ viewerId: "rafa" });
    expect(screen.getByLabelText("Placar: nós 3, eles 1. Vence quem fizer 6.")).toBeInTheDocument();
  });

  it("mostra a mão com rótulos e sem jogada fora da vez", () => {
    const { onPlay } = renderTable();
    const hand = screen.getByRole("list", { name: "3 peças" });
    const tiles = within(hand).getAllByRole("button");
    expect(tiles.map((tile) => tile.getAttribute("aria-label"))).toEqual([
      "Peça 0 e 1",
      "Peça 2 e 2",
      "Peça 3 e 5",
    ]);
    expect(tiles.every((tile) => tile.getAttribute("aria-disabled") === "true")).toBe(true);

    fireEvent.click(tiles[0]);
    expect(onPlay).not.toHaveBeenCalled();
  });

  it("na vez do jogador, joga direto quando a peça só cabe em uma ponta", () => {
    const { onPlay } = renderTable({
      viewerId: "lu",
      data: { ...data, hand: [[6, 6], [1, 2]] },
    });
    expect(screen.getByRole("status")).toHaveTextContent("É a sua vez, saindo com a peça 6 e 6.");
    expect(screen.getByRole("button", { name: "Peça 1 e 2" })).toHaveAttribute("aria-disabled", "true");

    fireEvent.click(screen.getByRole("button", { name: "Peça 6 e 6" }));
    expect(onPlay).toHaveBeenCalledWith([6, 6], "left");
  });

  it("desenha as peças da mesa em sequência, com rótulos", () => {
    renderTable({
      data: { ...data, round: { ...round, board: { tiles: [[3, 6], [6, 6], [6, 5]], openingTile: null } } },
    });
    const board = screen.getByRole("list", { name: "Mesa: 3 peças, pontas 3 e 5" });
    expect(within(board).getAllByRole("img").map((tile) => tile.getAttribute("aria-label"))).toEqual([
      "Peça 3 e 6",
      "Peça 6 e 6",
      "Peça 6 e 5",
    ]);
  });

  it("pergunta a ponta quando a peça cabe nas duas, pelo botão ou pela mesa", () => {
    const { onPlay } = renderTable({
      viewerId: "lu",
      data: { ...data, round: { ...round, board: { tiles: [[3, 6], [6, 5]], openingTile: null } }, hand: [[3, 5], [0, 0]] },
    });

    fireEvent.click(screen.getByRole("button", { name: "Peça 3 e 5" }));
    expect(onPlay).not.toHaveBeenCalled();
    const group = screen.getByRole("group", { name: "Onde jogar a peça 3 e 5" });
    // Uma ponta de cada lado e o "Cancelar" no meio.
    expect(within(group).getAllByRole("button").map((button) => button.textContent)).toEqual([
      "Na ponta do 3",
      "Cancelar",
      "Na ponta do 5",
    ]);
    // O foco vai para a primeira ponta, para seguir só com o teclado.
    expect(within(group).getByRole("button", { name: "Na ponta do 3" })).toHaveFocus();

    fireEvent.click(within(group).getByRole("button", { name: "Na ponta do 5" }));
    expect(onPlay).toHaveBeenCalledWith([3, 5], "right");

    fireEvent.click(screen.getByRole("button", { name: "Peça 3 e 5" }));
    const leftEnd = document.querySelector<HTMLButtonElement>('[data-end="left"]');
    expect(leftEnd).not.toBeNull();
    fireEvent.click(leftEnd!);
    expect(onPlay).toHaveBeenLastCalledWith([3, 5], "left");
  });

  it("não pergunta a ponta quando a última peça bate nas duas", () => {
    const { onPlay } = renderTable({
      viewerId: "lu",
      data: { ...data, round: { ...round, board: { tiles: [[3, 6], [6, 5]], openingTile: null } }, hand: [[3, 5]] },
    });
    fireEvent.click(screen.getByRole("button", { name: "Peça 3 e 5" }));
    expect(onPlay).toHaveBeenCalledWith([3, 5], "left");
    expect(screen.queryByRole("group", { name: /Onde jogar/ })).not.toBeInTheDocument();
  });

  it("cancela a escolha da ponta com Esc", () => {
    renderTable({
      viewerId: "lu",
      data: { ...data, round: { ...round, board: { tiles: [[3, 6], [6, 5]], openingTile: null } }, hand: [[3, 5], [0, 0]] },
    });
    fireEvent.click(screen.getByRole("button", { name: "Peça 3 e 5" }));
    fireEvent.keyDown(screen.getByRole("button", { name: "Na ponta do 3" }), { key: "Escape" });
    expect(screen.queryByRole("group", { name: /Onde jogar/ })).not.toBeInTheDocument();
  });

  it("anda pela mão com as setas", () => {
    renderTable();
    const [first, second, third] = within(screen.getByRole("list", { name: "3 peças" })).getAllByRole("button");
    first.focus();
    fireEvent.keyDown(first, { key: "ArrowRight" });
    expect(second).toHaveFocus();
    fireEvent.keyDown(second, { key: "ArrowLeft" });
    fireEvent.keyDown(first, { key: "ArrowLeft" });
    expect(third).toHaveFocus();
  });

  /** Faz `document.elementsFromPoint` devolver o elemento indicado (o jsdom não tem layout). */
  function pointAt(element: () => Element | null) {
    Object.defineProperty(document, "elementsFromPoint", {
      value: vi.fn(() => {
        const found = element();
        return found ? [found] : [];
      }),
      configurable: true,
    });
  }

  it("joga a peça arrastada para a mesa", () => {
    const { onPlay } = renderTable({
      viewerId: "lu",
      data: { ...data, round: { ...round, board: { tiles: [[6, 6]], openingTile: null } }, hand: [[6, 2]] },
    });
    pointAt(() => screen.getByRole("list", { name: /Mesa/ }));
    const tile = screen.getByRole("button", { name: "Peça 6 e 2" });
    fireEvent.pointerDown(tile, { button: 0, pointerId: 1, clientX: 10, clientY: 300 });
    fireEvent.pointerMove(tile, { pointerId: 1, clientX: 40, clientY: 100 });
    fireEvent.pointerUp(tile, { pointerId: 1, clientX: 40, clientY: 100 });
    // O clique que o navegador dispara depois de soltar não joga a peça de novo.
    fireEvent.click(tile);
    expect(onPlay).toHaveBeenCalledTimes(1);
    expect(onPlay).toHaveBeenCalledWith([6, 2], "left");
  });

  it("mostra o encaixe tracejado onde a peça arrastada pode entrar e joga ao soltar nele", () => {
    const { onPlay } = renderTable({
      viewerId: "lu",
      data: { ...data, round: { ...round, board: { tiles: [[3, 6], [6, 5]], openingTile: null } }, hand: [[1, 5]] },
    });
    expect(document.querySelector("[data-end]")).toBeNull();

    pointAt(() => document.querySelector('[data-end="right"]'));
    const tile = screen.getByRole("button", { name: "Peça 1 e 5" });
    fireEvent.pointerDown(tile, { button: 0, pointerId: 1, clientX: 10, clientY: 300 });
    // Um toque sem arrastar ainda não mostra os encaixes.
    expect(document.querySelector("[data-end]")).toBeNull();
    fireEvent.pointerMove(tile, { pointerId: 1, clientX: 50, clientY: 150 });
    fireEvent.pointerMove(tile, { pointerId: 1, clientX: 60, clientY: 120 });
    // A peça só cabe na ponta do 5: um encaixe só, à direita, destacado sob o dedo.
    const slots = document.querySelectorAll<HTMLButtonElement>("[data-end]");
    expect([...slots].map((slot) => slot.dataset.end)).toEqual(["right"]);
    expect(slots[0].className).toContain("bg-mustard/35");

    fireEvent.pointerUp(tile, { pointerId: 1, clientX: 60, clientY: 120 });
    expect(onPlay).toHaveBeenCalledWith([1, 5], "right");
    expect(document.querySelector("[data-end]")).toBeNull();
  });

  it("devolve a peça à mão se for solta fora da mesa", () => {
    const { onPlay } = renderTable({
      viewerId: "lu",
      data: { ...data, round: { ...round, board: { tiles: [[6, 6]], openingTile: null } }, hand: [[6, 2]] },
    });
    pointAt(() => null);
    const tile = screen.getByRole("button", { name: "Peça 6 e 2" });
    fireEvent.pointerDown(tile, { button: 0, pointerId: 1, clientX: 10, clientY: 300 });
    fireEvent.pointerMove(tile, { pointerId: 1, clientX: 200, clientY: 300 });
    fireEvent.pointerUp(tile, { pointerId: 1, clientX: 200, clientY: 300 });
    expect(onPlay).not.toHaveBeenCalled();
    expect(tile.style.transform).toBe("");
  });

  const handLabels = () =>
    within(screen.getByRole("list", { name: /peças?$/ }))
      .getAllByRole("button")
      .map((tile) => tile.getAttribute("aria-label"));

  it("reorganiza a mão ao soltar a peça entre as outras, mesmo fora da vez", () => {
    const { onPlay } = renderTable();
    // Solta a 0|1 sobre a 3|5: o jsdom não tem layout, então ela entra depois dela.
    pointAt(() => screen.getByRole("button", { name: "Peça 3 e 5" }));
    const tile = screen.getByRole("button", { name: "Peça 0 e 1" });
    fireEvent.pointerDown(tile, { button: 0, pointerId: 1, clientX: 10, clientY: 300 });
    fireEvent.pointerMove(tile, { pointerId: 1, clientX: 120, clientY: 300 });
    fireEvent.pointerUp(tile, { pointerId: 1, clientX: 120, clientY: 300 });
    expect(onPlay).not.toHaveBeenCalled();
    expect(handLabels()).toEqual(["Peça 2 e 2", "Peça 3 e 5", "Peça 0 e 1"]);
    expect(screen.getByText("Peça 0 e 1 na posição 3 de 3.")).toBeInTheDocument();
  });

  it("muda a peça focada de lugar com Shift e as setas, sem perder o foco", () => {
    renderTable();
    const first = screen.getByRole("button", { name: "Peça 0 e 1" });
    first.focus();
    fireEvent.keyDown(first, { key: "ArrowRight", shiftKey: true });
    expect(handLabels()).toEqual(["Peça 2 e 2", "Peça 0 e 1", "Peça 3 e 5"]);
    expect(screen.getByRole("button", { name: "Peça 0 e 1" })).toHaveFocus();
    expect(screen.getByText("Peça 0 e 1 na posição 2 de 3.")).toBeInTheDocument();

    // Nas pontas da mão, a peça não dá a volta.
    const edge = screen.getByRole("button", { name: "Peça 2 e 2" });
    edge.focus();
    fireEvent.keyDown(edge, { key: "ArrowLeft", shiftKey: true });
    expect(handLabels()).toEqual(["Peça 2 e 2", "Peça 0 e 1", "Peça 3 e 5"]);
  });

  it("organiza a mão com as buchas juntas e as outras pelo número", () => {
    renderTable({ data: { ...data, hand: [[3, 5], [6, 6], [0, 1], [2, 2]] } });
    fireEvent.click(screen.getByRole("button", { name: "Organizar" }));
    expect(handLabels()).toEqual(["Peça 2 e 2", "Peça 6 e 6", "Peça 0 e 1", "Peça 3 e 5"]);
  });

  it("mantém a ordem escolhida depois de jogar e volta à ordem padrão na rodada seguinte", () => {
    const view = { ...data, hand: [[0, 1], [2, 2], [3, 5]] as PlayerRound["hand"] };
    const props = {
      players,
      viewerId: "host",
      targetScore: 6,
      secondsLeft: null,
      pending: false,
      error: null,
      onPlay: vi.fn(),
      onPass: vi.fn(),
    };
    const { rerender } = render(<MatchTable data={view} {...props} />);
    const last = screen.getByRole("button", { name: "Peça 3 e 5" });
    last.focus();
    fireEvent.keyDown(last, { key: "ArrowLeft", shiftKey: true });
    fireEvent.keyDown(screen.getByRole("button", { name: "Peça 3 e 5" }), { key: "ArrowLeft", shiftKey: true });
    expect(handLabels()).toEqual(["Peça 3 e 5", "Peça 0 e 1", "Peça 2 e 2"]);

    // A 0|1 foi jogada: as outras seguem na ordem escolhida.
    rerender(<MatchTable data={{ ...view, hand: [[2, 2], [3, 5]] }} {...props} />);
    expect(handLabels()).toEqual(["Peça 3 e 5", "Peça 2 e 2"]);

    rerender(
      <MatchTable
        data={{ ...view, round: { ...round, id: "r2", number: 2 }, hand: [[0, 1], [2, 2], [3, 5]] }}
        {...props}
      />,
    );
    expect(handLabels()).toEqual(["Peça 0 e 1", "Peça 2 e 2", "Peça 3 e 5"]);
  });

  it("avisa quem passou e mostra o registro das últimas jogadas", () => {
    renderTable({
      data: {
        ...data,
        round: { ...round, board: { tiles: [[6, 6]], openingTile: null }, currentSeat: 0 },
        recentMoves: [
          { id: 2, seat: 3, type: "pass" },
          { id: 1, seat: 2, type: "play", tile: [6, 6], side: "left" },
        ],
      },
    });
    expect(screen.getByText("Bia passou.")).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Bia, eles: 7 peças, passou" })).toHaveTextContent("Passou");
    const log = screen.getByRole("list", { name: "Últimas jogadas" });
    const items = within(log).getAllByRole("listitem");
    expect(items.map((item) => item.textContent)).toEqual(["Bia passou", "Lu jogou"]);
    expect(within(items[0]).queryByRole("img")).toBeNull();
    expect(within(items[1]).getByRole("img", { name: "6 e 6" })).toHaveAttribute("data-tile", "6-6");
    // Lu é a parceira de Ana (quem está vendo): a linha dela fica em negrito.
    expect(items[1]).toHaveClass("font-bold");
    expect(items[0]).not.toHaveClass("font-bold");
    expect(screen.getByRole("status")).toHaveTextContent("É a sua vez.");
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

  it("no trancado ninguém pontua e diz quanto vale a próxima", () => {
    const blocked: PublicRound = {
      ...finished,
      endReason: "blocked",
      dominoType: null,
      winnerTeam: null,
      winnerSeat: null,
      points: 0,
    };
    const { rerender } = render(
      <RoundSummary round={blocked} players={players} viewerId="host" viewerTeam={0} />,
    );
    expect(screen.getByRole("heading", { name: "Jogo trancado" })).toBeInTheDocument();
    expect(screen.getByText("Ninguém pontuou. A próxima vale 2x.")).toBeInTheDocument();

    rerender(
      <RoundSummary round={{ ...blocked, multiplier: 2 }} players={players} viewerId="host" viewerTeam={0} />,
    );
    expect(screen.getByText("Ninguém pontuou. A próxima vale 4x.")).toBeInTheDocument();
  });

  it("na batida de uma rodada que valia mais, mostra o valor", () => {
    render(
      <RoundSummary
        round={{ ...finished, points: 8, multiplier: 2 }}
        players={players}
        viewerId="host"
        viewerTeam={0}
      />,
    );
    expect(screen.getByText("Bia bateu. Eles ganharam 8 pontos (rodada valendo 2x).")).toBeInTheDocument();
  });
});

describe("MatchResult", () => {
  const over: PlayerRound = {
    ...data,
    match: { id: "p1", status: "finished", score: [2, 6], winnerTeam: 1, forfeitSeat: null },
    round: finished,
  };

  function renderResult(viewerId: string, viewerTeam: 0 | 1, waitingRematch = false, result = over) {
    const onPlayAgain = vi.fn();
    const onLeave = vi.fn();
    render(
      <MatchResult
        data={result}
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

  it("no W.O. diz quem abandonou e só oferece a volta ao início", () => {
    const forfeit: PlayerRound = { ...over, match: { ...over.match, winnerTeam: 1, forfeitSeat: 2 } };
    const { onLeave } = renderResult("bia", 1, false, forfeit);
    expect(screen.getByRole("heading", { name: "Vitória!" })).toBeInTheDocument();
    expect(screen.getByText("Vitória por W.O.: Lu abandonou a partida.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Jogar de novo" })).not.toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("A mesa foi encerrada.");
    fireEvent.click(screen.getByRole("button", { name: "Voltar ao início" }));
    expect(onLeave).toHaveBeenCalled();
  });

  it("no W.O. de quem está vendo, mostra a derrota por abandono", () => {
    const forfeit: PlayerRound = { ...over, match: { ...over.match, winnerTeam: 1, forfeitSeat: 0 } };
    renderResult("host", 0, false, forfeit);
    expect(screen.getByRole("heading", { name: "Derrota" })).toBeInTheDocument();
    expect(screen.getByText("Derrota por W.O.: você abandonou a partida.")).toBeInTheDocument();
  });
});
