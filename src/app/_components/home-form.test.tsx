import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { HomeForm, PLAYER_NAME_STORAGE_KEY } from "./home-form";

const push = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push }),
}));

function typeName(value: string) {
  fireEvent.change(screen.getByLabelText("Seu nome"), { target: { value } });
}

describe("HomeForm", () => {
  beforeEach(() => {
    push.mockReset();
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
  ])("com nome válido, %s leva para %s e guarda o nome", (label, href) => {
    render(<HomeForm />);
    typeName("  Natan ");
    fireEvent.click(screen.getByRole("button", { name: label }));

    expect(push).toHaveBeenCalledWith(href);
    expect(window.localStorage.getItem(PLAYER_NAME_STORAGE_KEY)).toBe("Natan");
  });

  it("limpa o erro quando o jogador volta a digitar", () => {
    render(<HomeForm />);
    fireEvent.click(screen.getByRole("button", { name: "Jogar online" }));
    typeName("Na");

    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});
