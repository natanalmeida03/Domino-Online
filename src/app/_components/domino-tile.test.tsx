import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { DominoTile } from "./domino-tile";

describe("DominoTile", () => {
  it("desenha as pintas das duas metades, com rótulo", () => {
    render(<DominoTile tile={[6, 3]} size={20} label="Peça 6 e 3" />);
    const tile = screen.getByRole("img", { name: "Peça 6 e 3" });
    // 6 + 3 pintas (o pino do meio é desenhado à parte).
    expect(tile.querySelectorAll('circle[fill="var(--color-ink)"]')).toHaveLength(9);
    expect(tile).toHaveAttribute("width", "20");
    expect(tile).toHaveAttribute("height", "40");
  });

  it("deita a peça com o dobro da largura", () => {
    render(<DominoTile tile={[0, 1]} size={20} orientation="horizontal" label="Peça 0 e 1" />);
    const tile = screen.getByRole("img", { name: "Peça 0 e 1" });
    expect(tile).toHaveAttribute("width", "40");
    expect(tile).toHaveAttribute("height", "20");
  });

  it("virada para baixo não mostra as pintas e, sem rótulo, fica escondida", () => {
    const { container } = render(<DominoTile tile={[6, 6]} size={10} faceDown />);
    const tile = container.querySelector("svg");
    expect(tile).toHaveAttribute("aria-hidden", "true");
    expect(tile?.querySelectorAll('circle[fill="var(--color-ink)"]')).toHaveLength(0);
  });
});
