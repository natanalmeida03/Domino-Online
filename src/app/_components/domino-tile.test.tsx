import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { pipColor, TILE_STYLES } from "@/lib/appearance/appearance";
import { DominoTile, pipPositions } from "./domino-tile";

describe("pipPositions", () => {
  it("tem uma pinta para cada ponto, de 0 a 6", () => {
    for (let value = 0; value <= 6; value++) expect(pipPositions(value)).toHaveLength(value);
  });

  it("deixa as pintas dentro da metade da peça", () => {
    for (let value = 0; value <= 6; value++) {
      for (const [x, y] of pipPositions(value)) {
        expect(x).toBeGreaterThan(8);
        expect(x).toBeLessThan(56);
        expect(y).toBeGreaterThan(8);
        expect(y).toBeLessThan(56);
      }
    }
  });
});

function pipsOf(element: Element) {
  return element.querySelectorAll("[data-pip]");
}

describe("DominoTile", () => {
  it("desenha as pintas das duas metades, com rótulo", () => {
    render(<DominoTile tile={[6, 3]} size={20} label="Peça 6 e 3" />);
    const tile = screen.getByRole("img", { name: "Peça 6 e 3" });
    expect(pipsOf(tile)).toHaveLength(9);
    expect(tile).toHaveStyle({ width: "20px", height: "40px" });
  });

  it("põe a primeira metade em cima", () => {
    render(<DominoTile tile={[1, 0]} size={20} label="Peça 1 e 0" />);
    const [pip] = pipsOf(screen.getByRole("img", { name: "Peça 1 e 0" }));
    expect(pip).toHaveAttribute("cy", "32");
  });

  it("deita a peça com o dobro da largura", () => {
    render(<DominoTile tile={[0, 1]} size={20} orientation="horizontal" label="Peça 0 e 1" />);
    expect(screen.getByRole("img", { name: "Peça 0 e 1" })).toHaveStyle({ width: "40px", height: "20px" });
  });

  it.each(TILE_STYLES)("usa as cores da pedra $label", ({ value, palette }) => {
    render(<DominoTile tile={[2, 5]} size={20} variant={value} label="Peça 2 e 5" />);
    const tile = screen.getByRole("img", { name: "Peça 2 e 5" });
    expect(tile.querySelector("svg")).toHaveAttribute("data-variant", value);
    const pips = [...pipsOf(tile)].map((pip) => pip.getAttribute("fill"));
    expect(pips).toEqual([...Array(2).fill(pipColor(palette, 2)), ...Array(5).fill(pipColor(palette, 5))]);
  });

  it("a madeira tem gradiente e veios", () => {
    render(<DominoTile tile={[0, 0]} size={20} variant="wood" label="Carroça de branco" />);
    const tile = screen.getByRole("img", { name: "Carroça de branco" });
    expect(tile.querySelector("rect")?.getAttribute("fill")).toMatch(/^url\(#/);
    expect(tile.querySelectorAll("path[stroke-opacity]")).toHaveLength(5);
  });

  it.each(TILE_STYLES)("a pedra $label tem volume: brilho, chanfro e pino no meio", ({ value }) => {
    render(<DominoTile tile={[3, 4]} size={20} variant={value} label="Peça 3 e 4" />);
    const tile = screen.getByRole("img", { name: "Peça 3 e 4" });
    expect(tile.querySelector("[data-part='shine']")).not.toBeNull();
    expect(tile.querySelector("[data-part='bevel']")).not.toBeNull();
    expect(tile.querySelector("[data-part='pin']")).not.toBeNull();
  });

  it("cada peça usa ids próprios nos gradientes", () => {
    render(
      <>
        <DominoTile tile={[1, 1]} size={20} variant="wood" label="A" />
        <DominoTile tile={[2, 2]} size={20} variant="wood" label="B" />
      </>,
    );
    const ids = [...document.querySelectorAll("[id]")].map((node) => node.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("sem estilo, usa a clássica", () => {
    render(<DominoTile tile={[2, 5]} size={20} label="Peça 2 e 5" />);
    expect(screen.getByRole("img").querySelector("svg")).toHaveAttribute("data-variant", "classic");
  });

  it("virada para baixo não mostra as pintas e, sem rótulo, fica escondida", () => {
    const { container } = render(<DominoTile tile={[6, 6]} size={10} faceDown variant="blue" />);
    const tile = container.firstElementChild;
    expect(tile).toHaveAttribute("aria-hidden", "true");
    expect(tile?.querySelector("[data-variant]")).toBeNull();
  });
});
