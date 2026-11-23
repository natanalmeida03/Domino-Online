import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PLAYER_NAME_STORAGE_KEY } from "@/lib/player-name";
import { HomeForm } from "./home-form";

const push = vi.fn();
const startGuestSession = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push }),
}));

vi.mock("@/app/_actions/guest-session", () => ({
  startGuestSession: (name: string) => startGuestSession(name),
}));

function typeName(value: string) {
  fireEvent.change(screen.getByLabelText("Seu nome"), { target: { value } });
}

describe("HomeForm", () => {
  beforeEach(() => {
    push.mockReset();
    startGuestSession.mockReset();
    startGuestSession.mockImplementation(async (name: string) => ({ ok: true, name }));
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
    ["Jogar online", "/jogar"],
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
