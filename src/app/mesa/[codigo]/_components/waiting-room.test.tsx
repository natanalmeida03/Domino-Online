import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_RULES, type RoomPlayer, type WaitingRoomState } from "@/lib/room/waiting-room";
import { WaitingRoom, type WaitingRoomProps } from "./waiting-room";
import { createSampleRoom, WaitingRoomDemo } from "./waiting-room.fixture";

const push = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push }),
}));

function team(number: 1 | 2) {
  return screen.getByRole("region", { name: `Time ${number}` });
}

function playersIn(number: 1 | 2) {
  return Array.from(team(number).querySelectorAll("[data-player]")).map((el) =>
    el.getAttribute("data-player"),
  );
}

function renderRoom(overrides: Partial<WaitingRoomProps> = {}) {
  const props: WaitingRoomProps = {
    room: createSampleRoom("7K4P2"),
    viewerId: "voce",
    onMovePlayer: vi.fn(),
    onRemovePlayer: vi.fn(),
    onToggleReady: vi.fn(),
    onRulesChange: vi.fn(),
    onStart: vi.fn(),
    onLeave: vi.fn(),
    ...overrides,
  };
  render(<WaitingRoom {...props} />);
  return props;
}

function fullRoom(isReady: boolean): WaitingRoomState {
  const room = createSampleRoom("7K4P2");
  const joao: RoomPlayer = {
    userId: "joao",
    name: "João",
    team: 1,
    seat: 3,
    isReady,
    isConnected: true,
  };
  return { ...room, players: [...room.players, joao].map((p) => ({ ...p, isReady })) };
}

describe("WaitingRoom", () => {
  beforeEach(() => {
    push.mockReset();
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("mostra a mesa, o código, os times e a ocupação", () => {
    render(<WaitingRoomDemo code="7K4P2" />);

    expect(screen.getByRole("heading", { level: 1, name: "Mesa da turma" })).toBeInTheDocument();
    expect(screen.getByText("7K4P2")).toBeInTheDocument();
    expect(screen.getByText("3 de 4 jogadores")).toBeInTheDocument();
    expect(within(team(1)).getByText("2 / 2")).toBeInTheDocument();
    expect(within(team(2)).getByText("1 / 2")).toBeInTheDocument();
    expect(within(team(2)).getByText("Lugar livre")).toBeInTheDocument();
    expect(screen.getByText("Anfitrião · Conectado")).toBeInTheDocument();
  });

  it("copia o link do convite e confirma", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    render(<WaitingRoomDemo code="7K4P2" />);

    fireEvent.click(screen.getByRole("button", { name: "Compartilhar convite" }));

    // Sem o compartilhamento do aparelho (como no jsdom), o link vai para a área de transferência.
    expect(await screen.findByText("Link do convite copiado.")).toBeInTheDocument();
    expect(writeText).toHaveBeenCalledWith(`${window.location.origin}/mesa/7K4P2`);
  });

  it("copia só o código da mesa", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    render(<WaitingRoomDemo code="7K4P2" />);

    fireEvent.click(screen.getByRole("button", { name: "Copiar código" }));

    expect(await screen.findByText("Código da mesa copiado.")).toBeInTheDocument();
    expect(writeText).toHaveBeenCalledWith("7K4P2");
  });

  it("mostra o link quando não consegue copiar", async () => {
    Object.defineProperty(navigator, "clipboard", { value: undefined, configurable: true });
    render(<WaitingRoomDemo code="7K4P2" />);

    fireEvent.click(screen.getByRole("button", { name: "Compartilhar convite" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      `${window.location.origin}/mesa/7K4P2`,
    );
  });

  it("troca o time pelo teclado e anuncia a mudança", () => {
    render(<WaitingRoomDemo code="7K4P2" />);

    fireEvent.keyDown(screen.getByRole("button", { name: "Mudar Rafa de time" }), { key: "Enter" });

    expect(playersIn(2)).toEqual(["marina", "rafa"]);
    expect(within(team(1)).getByText("Lugar livre")).toBeInTheDocument();
    expect(screen.getByText("Rafa foi para o time 2.")).toBeInTheDocument();
  });

  it("não move para um time cheio", () => {
    render(<WaitingRoomDemo code="7K4P2" />);

    fireEvent.keyDown(screen.getByRole("button", { name: "Mudar Marina de time" }), {
      key: "ArrowLeft",
    });

    expect(playersIn(1)).toEqual(["voce", "rafa"]);
    expect(playersIn(2)).toEqual(["marina"]);
  });

  it("troca o time pelo menu do jogador", () => {
    render(<WaitingRoomDemo code="7K4P2" />);

    fireEvent.click(screen.getByRole("button", { name: "Ações para Rafa" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Mover para o time 2" }));

    expect(playersIn(2)).toEqual(["marina", "rafa"]);
  });

  it("troca o time arrastando pelo puxador", () => {
    render(<WaitingRoomDemo code="7K4P2" />);
    const handle = screen.getByRole("button", { name: "Mudar Rafa de time" });
    const freeSlot = within(team(2)).getByText("Lugar livre");
    const elementsFromPoint = vi.fn(() => [freeSlot]);
    Object.defineProperty(document, "elementsFromPoint", {
      value: elementsFromPoint,
      configurable: true,
    });

    fireEvent.pointerDown(handle, { button: 0, pointerId: 1, clientX: 10, clientY: 10 });
    fireEvent.pointerMove(handle, { pointerId: 1, clientX: 300, clientY: 10 });
    expect(team(2).className).toContain("ring-mustard");
    fireEvent.pointerUp(handle, { pointerId: 1, clientX: 300, clientY: 10 });

    expect(playersIn(2)).toEqual(["marina", "rafa"]);
  });

  describe("troca com quem já está no time", () => {
    function mockPointerOver(element: Element) {
      Object.defineProperty(document, "elementsFromPoint", {
        value: vi.fn(() => [element, element.closest("[data-team]")]),
        configurable: true,
      });
    }

    function dragOnto(handle: HTMLElement, target: Element) {
      mockPointerOver(target);
      fireEvent.pointerDown(handle, { button: 0, pointerId: 1, clientX: 10, clientY: 10 });
      fireEvent.pointerMove(handle, { pointerId: 1, clientX: 300, clientY: 10 });
    }

    it("o anfitrião solta um jogador em cima de outro e os dois trocam de lugar", () => {
      render(<WaitingRoomDemo code="7K4P2" />);
      const marina = team(2).querySelector('[data-player="marina"]')!;

      const handle = screen.getByRole("button", { name: "Mudar Rafa de time" });
      dragOnto(handle, within(marina as HTMLElement).getByText("Marina"));
      expect(marina).toHaveTextContent("Trocar");
      fireEvent.pointerUp(handle, { pointerId: 1, clientX: 300, clientY: 10 });

      expect(playersIn(1)).toEqual(["voce", "marina"]);
      expect(playersIn(2)).toEqual(["rafa"]);
    });

    it("com o outro time cheio, troca pelo menu do jogador", () => {
      const onSwapPlayers = vi.fn();
      const onMovePlayer = vi.fn();
      renderRoom({ room: fullRoom(false), onSwapPlayers, onMovePlayer });

      fireEvent.click(screen.getByRole("button", { name: "Ações para Rafa" }));
      expect(screen.queryByRole("menuitem", { name: /mover para/i })).not.toBeInTheDocument();
      fireEvent.click(screen.getByRole("menuitem", { name: "Trocar de lugar com João" }));

      expect(onSwapPlayers).toHaveBeenCalledWith("rafa", "joao");
      expect(onMovePlayer).not.toHaveBeenCalled();
    });

    it("quem não é anfitrião não troca com outro jogador", () => {
      const onSwapPlayers = vi.fn();
      const onMovePlayer = vi.fn();
      const room = { ...fullRoom(false), hostId: "rafa" };
      renderRoom({ room, onSwapPlayers, onMovePlayer });

      // Sem vaga no outro time e sem poder trocar, o menu do próprio jogador nem aparece.
      expect(screen.queryByRole("button", { name: "Ações para Você" })).not.toBeInTheDocument();

      const handle = screen.getByRole("button", { name: "Mudar Você de time" });
      dragOnto(handle, team(2).querySelector('[data-player="marina"]')!);
      fireEvent.pointerUp(handle, { pointerId: 1, clientX: 300, clientY: 10 });

      expect(onSwapPlayers).not.toHaveBeenCalled();
      expect(onMovePlayer).not.toHaveBeenCalled();
    });
  });

  it("o anfitrião não tem \"Estou pronto\": iniciar já é o pronto dele", () => {
    renderRoom();
    expect(screen.queryByRole("button", { name: /estou pronto/i })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Iniciar partida" })).toBeInTheDocument();
  });

  it("quem não é anfitrião alterna o \"Estou pronto\"", () => {
    const props = renderRoom({ viewerId: "rafa" });
    fireEvent.click(screen.getByRole("button", { name: "Estou pronto" }));
    expect(props.onToggleReady).toHaveBeenCalled();
  });

  it("mostra \"Não estou pronto\" e \"Pronto\" no cartão de quem já está pronto", () => {
    const room = createSampleRoom("7K4P2");
    renderRoom({
      viewerId: "rafa",
      room: { ...room, players: room.players.map((p) => ({ ...p, isReady: p.userId === "rafa" })) },
    });
    const card = team(1).querySelector('[data-player="rafa"]') as HTMLElement;
    expect(within(card).getByText("Pronto")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Não estou pronto" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });

  it("remove um jogador só depois da confirmação", () => {
    render(<WaitingRoomDemo code="7K4P2" />);

    fireEvent.click(screen.getByRole("button", { name: "Ações para Rafa" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Remover da mesa" }));
    const dialog = screen.getByRole("dialog", { name: "Remover Rafa?" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancelar" }));
    expect(playersIn(1)).toEqual(["voce", "rafa"]);

    fireEvent.click(screen.getByRole("button", { name: "Ações para Rafa" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Remover da mesa" }));
    fireEvent.click(screen.getByRole("button", { name: "Remover" }));

    expect(playersIn(1)).toEqual(["voce"]);
    expect(screen.getByText("2 de 4 jogadores")).toBeInTheDocument();
  });

  it("não oferece remover o próprio anfitrião", () => {
    render(<WaitingRoomDemo code="7K4P2" />);
    fireEvent.click(screen.getByRole("button", { name: "Ações para Você" }));
    expect(screen.getByRole("menuitem", { name: "Mover para o time 2" })).toBeInTheDocument();
    expect(screen.queryByRole("menuitem", { name: "Remover da mesa" })).not.toBeInTheDocument();
  });

  it("deixa o anfitrião alterar as regras", async () => {
    const props = renderRoom();

    fireEvent.click(screen.getByRole("radio", { name: "60 s" }));
    expect(props.onRulesChange).toHaveBeenLastCalledWith({ ...DEFAULT_RULES, turnTime: 60 });

    const score = screen.getByRole("group", { name: "Pontos para vencer" });
    expect(within(score).getByText("4 pontos")).toBeInTheDocument();
    // Cliques seguidos mudam o número na hora e mandam só o valor final.
    const less = within(score).getByRole("button", { name: "Menos pontos" });
    fireEvent.click(less);
    fireEvent.click(less);
    fireEvent.click(less);
    // Singular no 1.
    expect(within(score).getByText("1 ponto")).toBeInTheDocument();
    expect(less).toBeDisabled();
    await waitFor(() =>
      expect(props.onRulesChange).toHaveBeenLastCalledWith({ ...DEFAULT_RULES, targetScore: 1 }),
    );
    expect(props.onRulesChange).toHaveBeenCalledTimes(2);

    expect(screen.getByRole("heading", { name: "Regras da casa" })).toBeInTheDocument();
  });

  it("não oferece escolha de formato: é sempre em duplas", () => {
    renderRoom();
    expect(screen.queryByText("Formato")).not.toBeInTheDocument();
    expect(screen.queryByRole("radio", { name: "Individual" })).not.toBeInTheDocument();
    expect(screen.queryByRole("radio", { name: "Em duplas" })).not.toBeInTheDocument();
  });

  it("para quem não é anfitrião, mostra só o resumo das regras e não há \"Iniciar partida\"", () => {
    renderRoom({ viewerId: "rafa" });

    expect(screen.queryByRole("radio")).not.toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "Pontos para vencer" })).not.toBeInTheDocument();
    const summary = screen.getByRole("region", { name: "Regras da casa" });
    expect(within(summary).getAllByRole("listitem")).toHaveLength(2);
    expect(within(summary).getByText("4 pontos para vencer")).toBeInTheDocument();
    expect(within(summary).getByText("30 s por jogada")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Iniciar partida" })).not.toBeInTheDocument();
    // Só move a si mesmo e não remove ninguém.
    expect(screen.queryByRole("button", { name: "Mudar Marina de time" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Ações para Lu" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Ações para Você" }));
    expect(screen.queryByRole("menuitem", { name: "Remover da mesa" })).not.toBeInTheDocument();
  });

  it("desabilita \"Iniciar partida\" com o motivo até a mesa estar completa e pronta", () => {
    renderRoom();
    const start = screen.getByRole("button", { name: "Iniciar partida" });
    expect(start).toBeDisabled();
    expect(start).toHaveAccessibleDescription("Aguardando mais 1 jogador");
    expect(screen.getByText("Falta só mais uma cadeira.")).toBeInTheDocument();
  });

  it("espera todos ficarem prontos e então libera o início", () => {
    const { unmount } = render(
      <WaitingRoom {...renderProps()} room={fullRoom(false)} />,
    );
    expect(screen.getByRole("button", { name: "Iniciar partida" })).toHaveAccessibleDescription(
      "Aguardando 3 jogadores ficarem prontos",
    );
    unmount();

    const props = renderProps();
    render(<WaitingRoom {...props} room={fullRoom(true)} />);
    const start = screen.getByRole("button", { name: "Iniciar partida" });
    expect(start).toBeEnabled();
    fireEvent.click(start);
    expect(props.onStart).toHaveBeenCalled();
  });

  it("abre e fecha o modal de aparência, com Esc e foco preso", () => {
    render(<WaitingRoomDemo code="7K4P2" />);
    const opener = screen.getByRole("button", { name: "Aparência da mesa" });
    opener.focus();
    fireEvent.click(opener);

    const dialog = screen.getByRole("dialog", { name: "Do seu jeito" });
    const close = within(dialog).getByRole("button", { name: "Fechar" });
    const done = within(dialog).getByRole("button", { name: "Concluir" });
    expect(close).toHaveFocus();

    done.focus();
    fireEvent.keyDown(document, { key: "Tab" });
    expect(close).toHaveFocus();

    fireEvent.click(within(dialog).getByRole("radio", { name: /Escura/ }));
    fireEvent.click(done);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(opener).toHaveFocus();

    fireEvent.click(opener);
    const reopened = screen.getByRole("dialog", { name: "Do seu jeito" });
    expect(within(reopened).getByRole("radio", { name: /Escura/ })).toBeChecked();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("mostra as 4 pedras e as 4 mesas e guarda a escolha no navegador", () => {
    const { unmount } = render(<WaitingRoomDemo code="7K4P2" />);
    fireEvent.click(screen.getByRole("button", { name: "Aparência da mesa" }));
    const dialog = screen.getByRole("dialog", { name: "Do seu jeito" });
    const tiles = within(within(dialog).getByRole("group", { name: "Estilo das peças" })).getAllByRole("radio");
    const tables = within(within(dialog).getByRole("group", { name: "Estilo da mesa" })).getAllByRole("radio");
    expect(tiles.map((radio) => radio.closest("label")?.textContent)).toEqual([
      "ClássicaAtual",
      "Escura",
      "Madeira",
      "Azul",
    ]);
    expect(tables.map((radio) => radio.closest("label")?.textContent)).toEqual([
      "VerdeAtual",
      "Azul",
      "Madeira",
      "Branca",
    ]);

    fireEvent.click(tiles[3]);
    fireEvent.click(tables[3]);
    fireEvent.click(within(dialog).getByRole("button", { name: "Concluir" }));
    expect(JSON.parse(window.localStorage.getItem("domino:aparencia") ?? "null")).toEqual({
      tiles: "blue",
      table: "white",
    });
    unmount();

    // Ao voltar para a mesa, a escolha continua lá.
    render(<WaitingRoomDemo code="7K4P2" />);
    fireEvent.click(screen.getByRole("button", { name: "Aparência da mesa" }));
    const reopened = screen.getByRole("dialog", { name: "Do seu jeito" });
    expect(within(reopened).getByRole("radio", { name: /^Azul/, checked: true })).toBeInTheDocument();
    expect(within(reopened).getByRole("radio", { name: /Branca/ })).toBeChecked();
  });

  it("sai da mesa", () => {
    render(<WaitingRoomDemo code="7K4P2" />);
    act(() => {
      fireEvent.click(screen.getByRole("button", { name: "Sair da mesa" }));
    });
    expect(push).toHaveBeenCalledWith("/");
  });

  describe("bots", () => {
    it("o anfitrião preenche o lugar livre com um bot, que já fica pronto", () => {
      render(<WaitingRoomDemo code="7K4P2" />);

      fireEvent.click(screen.getByRole("button", { name: "Adicionar bot ao time 2" }));

      expect(screen.getByText("4 de 4 jogadores")).toBeInTheDocument();
      expect(within(team(2)).getByText("Pikachu")).toBeInTheDocument();
      expect(within(team(2)).getByText("Bot · Médio")).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: /Adicionar bot/ })).not.toBeInTheDocument();
    });

    it("o anfitrião muda o nível e remove o bot pelo menu, sem confirmação", () => {
      render(<WaitingRoomDemo code="7K4P2" />);
      fireEvent.click(screen.getByRole("button", { name: "Adicionar bot ao time 2" }));

      fireEvent.click(screen.getByRole("button", { name: "Ações para Pikachu" }));
      fireEvent.click(screen.getByRole("menuitem", { name: "Nível difícil" }));
      expect(within(team(2)).getByText("Bot · Difícil")).toBeInTheDocument();

      fireEvent.click(screen.getByRole("button", { name: "Ações para Pikachu" }));
      fireEvent.click(screen.getByRole("menuitem", { name: "Remover bot" }));
      expect(screen.queryByText("Pikachu")).not.toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Adicionar bot ao time 2" })).toBeInTheDocument();
    });

    it("o menu do bot abre fora do cartão, por cima dos outros cartões", () => {
      render(<WaitingRoomDemo code="7K4P2" />);
      fireEvent.click(screen.getByRole("button", { name: "Adicionar bot ao time 2" }));

      fireEvent.click(screen.getByRole("button", { name: "Ações para Pikachu" }));
      const menu = screen.getByRole("menu", { name: "Ações para Pikachu" });
      expect(team(2)).not.toContainElement(menu);
      expect(menu.parentElement).toBe(document.body);
      expect(menu).toHaveClass("fixed");

      fireEvent.keyDown(menu, { key: "Escape" });
      expect(screen.queryByRole("menu")).not.toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Ações para Pikachu" })).toHaveFocus();
    });

    it("quem não é anfitrião não vê o botão de adicionar bot", () => {
      renderRoom({ viewerId: "rafa", onAddBot: vi.fn() });
      expect(screen.queryByRole("button", { name: /Adicionar bot/ })).not.toBeInTheDocument();
      expect(within(team(2)).getByRole("button", { name: "Convidar jogador" })).toBeInTheDocument();
    });
  });
});

function renderProps(): WaitingRoomProps {
  return {
    room: createSampleRoom("7K4P2"),
    viewerId: "voce",
    onMovePlayer: vi.fn(),
    onRemovePlayer: vi.fn(),
    onToggleReady: vi.fn(),
    onRulesChange: vi.fn(),
    onStart: vi.fn(),
    onLeave: vi.fn(),
  };
}
