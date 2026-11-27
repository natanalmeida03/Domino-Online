import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PLAYER_NAME_STORAGE_KEY } from "@/lib/player-name";
import { HomeForm } from "./home-form";

const push = vi.fn();
const startGuestSession = vi.fn();
const createRoom = vi.fn();
const joinRoom = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push }),
}));

vi.mock("@/app/_actions/guest-session", () => ({
  startGuestSession: (name: string) => startGuestSession(name),
}));

vi.mock("@/app/_actions/create-room", () => ({
  createRoom: (name?: string) => createRoom(name),
}));

vi.mock("@/app/_actions/join-room", () => ({
  joinRoom: (code: string, name?: string) => joinRoom(code, name),
}));

function typeName(value: string) {
  fireEvent.change(screen.getByLabelText("Seu nome"), { target: { value } });
}

function typeCode(value: string) {
  fireEvent.change(screen.getByLabelText("Código da mesa"), { target: { value } });
}

function click(label: string) {
  fireEvent.click(screen.getByRole("button", { name: label }));
}

describe("HomeForm", () => {
  beforeEach(() => {
    push.mockReset();
    startGuestSession.mockReset();
    startGuestSession.mockImplementation(async (name: string) => ({ ok: true, name }));
    createRoom.mockReset();
    createRoom.mockResolvedValue({ ok: true, code: "NOVA23" });
    joinRoom.mockReset();
    joinRoom.mockImplementation(async (code: string) => ({ ok: true, code }));
    window.localStorage.clear();
  });

  it("liga os rótulos aos campos", () => {
    render(<HomeForm />);
    expect(screen.getByLabelText("Seu nome")).toHaveAttribute(
      "placeholder",
      "Como quer ser chamado?",
    );
    expect(screen.getByLabelText("Código da mesa")).toHaveAttribute(
      "placeholder",
      "Digite o código",
    );
  });

  it("preenche o nome salvo no navegador", () => {
    window.localStorage.setItem(PLAYER_NAME_STORAGE_KEY, "Natan");
    render(<HomeForm />);
    expect(screen.getByLabelText("Seu nome")).toHaveValue("Natan");
  });

  it("deixa o nome vazio sem acesso ao storage", () => {
    const getItem = vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("bloqueado");
    });
    try {
      render(<HomeForm />);
      expect(screen.getByLabelText("Seu nome")).toHaveValue("");
    } finally {
      getItem.mockRestore();
    }
  });

  it("usa o nome salvo e guarda o nome novo quando o jogador troca", async () => {
    window.localStorage.setItem(PLAYER_NAME_STORAGE_KEY, "Natan");
    render(<HomeForm />);
    click("Criar mesa");
    await waitFor(() => expect(push).toHaveBeenCalledWith("/mesa/NOVA23"));
    expect(startGuestSession).toHaveBeenCalledWith("Natan");

    typeName("Maria");
    click("Criar mesa");
    await waitFor(() => expect(startGuestSession).toHaveBeenLastCalledWith("Maria"));
    await waitFor(() =>
      expect(window.localStorage.getItem(PLAYER_NAME_STORAGE_KEY)).toBe("Maria"),
    );
  });

  it("permite apagar o nome salvo", () => {
    window.localStorage.setItem(PLAYER_NAME_STORAGE_KEY, "Natan");
    render(<HomeForm />);
    typeName("");
    expect(screen.getByLabelText("Seu nome")).toHaveValue("");
  });

  it("não cria a mesa sem nome e mostra o erro", () => {
    render(<HomeForm />);
    click("Criar mesa");

    expect(startGuestSession).not.toHaveBeenCalled();
    expect(createRoom).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent("Informe seu nome para jogar.");
    expect(screen.getByLabelText("Seu nome")).toHaveAttribute("aria-invalid", "true");
  });

  it("Criar mesa inicia a sessão, cria a mesa e leva para ela", async () => {
    render(<HomeForm />);
    typeName("  Natan ");
    click("Criar mesa");

    await waitFor(() => expect(push).toHaveBeenCalledWith("/mesa/NOVA23"));
    expect(startGuestSession).toHaveBeenCalledWith("Natan");
    expect(createRoom).toHaveBeenCalledWith("Natan");
    expect(joinRoom).not.toHaveBeenCalled();
    expect(window.localStorage.getItem(PLAYER_NAME_STORAGE_KEY)).toBe("Natan");
  });

  it("Entrar na mesa usa o código digitado", async () => {
    render(<HomeForm />);
    typeName("Natan");
    typeCode("k7p4xm");
    click("Entrar na mesa");

    await waitFor(() => expect(push).toHaveBeenCalledWith("/mesa/K7P4XM"));
    expect(joinRoom).toHaveBeenCalledWith("K7P4XM", "Natan");
    expect(createRoom).not.toHaveBeenCalled();
  });

  it("Enter no campo de código entra na mesa", async () => {
    render(<HomeForm />);
    typeName("Natan");
    typeCode("K7P4XM");
    fireEvent.keyDown(screen.getByLabelText("Código da mesa"), { key: "Enter" });

    await waitFor(() => expect(push).toHaveBeenCalledWith("/mesa/K7P4XM"));
    expect(createRoom).not.toHaveBeenCalled();
  });

  it("aceita o link de convite colado no campo de código", async () => {
    render(<HomeForm />);
    typeName("Natan");
    typeCode("https://domino.app/mesa/K7P4XM");
    click("Entrar na mesa");

    await waitFor(() => expect(push).toHaveBeenCalledWith("/mesa/K7P4XM"));
  });

  it.each([
    ["", "Digite o código da mesa para entrar."],
    ["ABC", "O código tem 6 letras e números"],
  ])("não entra com o código %j", (value, message) => {
    render(<HomeForm />);
    typeName("Natan");
    typeCode(value);
    click("Entrar na mesa");

    expect(startGuestSession).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent(message);
    expect(screen.getByLabelText("Código da mesa")).toHaveAttribute("aria-invalid", "true");
  });

  it("mostra o erro da mesa no campo de código e não navega", async () => {
    joinRoom.mockResolvedValue({ ok: false, reason: "full", error: "Mesa cheia." });
    render(<HomeForm />);
    typeName("Natan");
    typeCode("K7P4XM");
    click("Entrar na mesa");

    expect(await screen.findByRole("alert")).toHaveTextContent("Mesa cheia.");
    expect(screen.getByLabelText("Código da mesa")).toHaveAttribute("aria-invalid", "true");
    expect(push).not.toHaveBeenCalled();
  });

  it("mostra o erro do servidor e não navega quando a sessão falha", async () => {
    startGuestSession.mockResolvedValue({ ok: false, error: "Não foi possível entrar agora." });
    render(<HomeForm />);
    typeName("Natan");
    click("Criar mesa");

    expect(await screen.findByRole("alert")).toHaveTextContent("Não foi possível entrar agora.");
    expect(push).not.toHaveBeenCalled();
    expect(createRoom).not.toHaveBeenCalled();
    expect(window.localStorage.getItem(PLAYER_NAME_STORAGE_KEY)).toBeNull();
  });

  it("limpa o erro quando o jogador volta a digitar", () => {
    render(<HomeForm />);
    click("Criar mesa");
    typeName("Na");

    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});
