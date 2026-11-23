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
  fireEvent.change(screen.getByLabelText(/Código da mesa/), { target: { value } });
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

  it("liga o rótulo ao campo de nome", () => {
    render(<HomeForm />);
    expect(screen.getByLabelText("Seu nome")).toHaveAttribute(
      "placeholder",
      "Como quer ser chamado?",
    );
  });

  it("não prossegue sem nome e mostra o erro", () => {
    render(<HomeForm />);
    fireEvent.click(screen.getByRole("button", { name: "Jogar online" }));

    expect(push).not.toHaveBeenCalled();
    expect(startGuestSession).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Informe seu nome para jogar.",
    );
    expect(screen.getByLabelText("Seu nome")).toHaveAttribute("aria-invalid", "true");
  });

  it("bloqueia também as ações secundárias sem nome", () => {
    render(<HomeForm />);
    fireEvent.click(screen.getByRole("button", { name: "Criar mesa" }));
    fireEvent.click(screen.getByRole("button", { name: "Entrar com código" }));

    expect(push).not.toHaveBeenCalled();
  });

  it.each([
    ["Criar mesa", "/mesa/nova"],
    ["Entrar com código", "/mesa/entrar"],
  ])("com nome válido, %s inicia a sessão, leva para %s e guarda o nome", async (label, href) => {
    render(<HomeForm />);
    typeName("  Natan ");
    fireEvent.click(screen.getByRole("button", { name: label }));

    await waitFor(() => expect(push).toHaveBeenCalledWith(href));
    expect(startGuestSession).toHaveBeenCalledWith("Natan");
    expect(window.localStorage.getItem(PLAYER_NAME_STORAGE_KEY)).toBe("Natan");
  });

  it("Jogar online sem código cria uma mesa e leva para ela", async () => {
    render(<HomeForm />);
    typeName("Natan");
    fireEvent.click(screen.getByRole("button", { name: "Jogar online" }));

    await waitFor(() => expect(push).toHaveBeenCalledWith("/mesa/NOVA23"));
    expect(createRoom).toHaveBeenCalledWith("Natan");
    expect(joinRoom).not.toHaveBeenCalled();
    expect(window.localStorage.getItem(PLAYER_NAME_STORAGE_KEY)).toBe("Natan");
  });

  it("Jogar online com código entra na mesa", async () => {
    render(<HomeForm />);
    typeName("Natan");
    typeCode("k7p4xm");
    fireEvent.click(screen.getByRole("button", { name: "Jogar online" }));

    await waitFor(() => expect(push).toHaveBeenCalledWith("/mesa/K7P4XM"));
    expect(joinRoom).toHaveBeenCalledWith("K7P4XM", "Natan");
    expect(createRoom).not.toHaveBeenCalled();
  });

  it("aceita o link de convite colado no campo de código", async () => {
    render(<HomeForm />);
    typeName("Natan");
    typeCode("https://domino.app/mesa/K7P4XM");
    fireEvent.click(screen.getByRole("button", { name: "Jogar online" }));

    await waitFor(() => expect(push).toHaveBeenCalledWith("/mesa/K7P4XM"));
  });

  it("não prossegue com código inválido", () => {
    render(<HomeForm />);
    typeName("Natan");
    typeCode("ABC");
    fireEvent.click(screen.getByRole("button", { name: "Jogar online" }));

    expect(startGuestSession).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent("O código tem 6 letras e números");
    expect(screen.getByLabelText(/Código da mesa/)).toHaveAttribute("aria-invalid", "true");
  });

  it("mostra o erro da mesa no campo de código e não navega", async () => {
    joinRoom.mockResolvedValue({ ok: false, reason: "full", error: "Mesa cheia." });
    render(<HomeForm />);
    typeName("Natan");
    typeCode("K7P4XM");
    fireEvent.click(screen.getByRole("button", { name: "Jogar online" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Mesa cheia.");
    expect(screen.getByLabelText(/Código da mesa/)).toHaveAttribute("aria-invalid", "true");
    expect(push).not.toHaveBeenCalled();
  });

  it("mostra o erro do servidor e não navega quando a sessão falha", async () => {
    startGuestSession.mockResolvedValue({ ok: false, error: "Não foi possível entrar agora." });
    render(<HomeForm />);
    typeName("Natan");
    fireEvent.click(screen.getByRole("button", { name: "Jogar online" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Não foi possível entrar agora.");
    expect(push).not.toHaveBeenCalled();
    expect(window.localStorage.getItem(PLAYER_NAME_STORAGE_KEY)).toBeNull();
  });

  it("limpa o erro quando o jogador volta a digitar", () => {
    render(<HomeForm />);
    fireEvent.click(screen.getByRole("button", { name: "Jogar online" }));
    typeName("Na");

    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});
