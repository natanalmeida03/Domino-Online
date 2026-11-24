import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import HowToPlay from "./page";

describe("página Como jogar", () => {
  it("mostra o título e as seções das regras", () => {
    render(<HowToPlay />);
    expect(screen.getByRole("heading", { level: 1, name: "Como jogar" })).toBeInTheDocument();
    for (const title of [
      "A mesa",
      "Quem começa",
      "Na sua vez",
      "Batida e pontuação",
      "Jogo trancado",
      "Fim da partida",
    ]) {
      expect(screen.getByRole("heading", { level: 2, name: title })).toBeInTheDocument();
    }
  });

  it("lista a pontuação de cada tipo de batida", () => {
    render(<HowToPlay />);
    const rows = screen.getAllByRole("row").slice(1);
    expect(rows.map((row) => row.lastElementChild?.textContent)).toEqual(["1", "2", "2", "4"]);
  });

  it("explica que o jogo trancado não pontua e dobra a próxima rodada", () => {
    render(<HowToPlay />);
    expect(screen.getByText(/o jogo tranca \(fecha\) e ninguém pontua/)).toBeInTheDocument();
    expect(screen.getByText(/a próxima rodada vale o dobro: 2x/)).toBeInTheDocument();
  });

  it("tem link de volta para a tela inicial", () => {
    render(<HowToPlay />);
    expect(screen.getByRole("link", { name: /voltar para o início/i })).toHaveAttribute("href", "/");
  });
});
