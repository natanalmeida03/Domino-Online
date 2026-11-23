import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { DominoTile, tileImage } from "./domino-tile";

describe("tileImage", () => {
  it("usa o SVG clássico com o número menor primeiro", () => {
    expect(tileImage([3, 5], "vertical")).toEqual({ src: "/tiles/classica/3-5.svg", rotate: 0 });
    expect(tileImage([5, 3], "vertical")).toEqual({ src: "/tiles/classica/3-5.svg", rotate: 180 });
  });

  it("deitada, gira para a primeira metade ficar à esquerda", () => {
    expect(tileImage([3, 5], "horizontal").rotate).toBe(-90);
    expect(tileImage([5, 3], "horizontal").rotate).toBe(90);
    expect(tileImage([6, 6], "horizontal")).toEqual({ src: "/tiles/classica/6-6.svg", rotate: -90 });
  });
});

describe("DominoTile", () => {
  it("mostra o SVG da peça, com rótulo", () => {
    render(<DominoTile tile={[6, 3]} size={20} label="Peça 6 e 3" />);
    const tile = screen.getByRole("img", { name: "Peça 6 e 3" });
    expect(tile.querySelector("img")?.getAttribute("src")).toBe("/tiles/classica/3-6.svg");
    expect(tile).toHaveStyle({ width: "20px", height: "40px" });
  });

  it("deita a peça com o dobro da largura", () => {
    render(<DominoTile tile={[0, 1]} size={20} orientation="horizontal" label="Peça 0 e 1" />);
    expect(screen.getByRole("img", { name: "Peça 0 e 1" })).toHaveStyle({ width: "40px", height: "20px" });
  });

  it("virada para baixo não mostra a peça e, sem rótulo, fica escondida", () => {
    const { container } = render(<DominoTile tile={[6, 6]} size={10} faceDown />);
    const tile = container.firstElementChild;
    expect(tile).toHaveAttribute("aria-hidden", "true");
    expect(tile?.querySelector("img")).toBeNull();
  });
});
