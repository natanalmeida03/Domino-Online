import { describe, expect, it } from "vitest";
import {
  DEFAULT_APPEARANCE,
  parseAppearance,
  pipColor,
  serializeAppearance,
  TABLE_STYLES,
  TILE_STYLES,
  tilePalette,
} from "./appearance";

describe("estilos", () => {
  it("tem 4 pedras e 4 mesas, na ordem do diálogo", () => {
    expect(TILE_STYLES.map((style) => style.label)).toEqual(["Clássica", "Escura", "Madeira", "Azul"]);
    expect(TABLE_STYLES.map((style) => style.label)).toEqual(["Verde", "Azul", "Madeira", "Branca"]);
  });

  it("acha as cores de cada pedra", () => {
    expect(tilePalette("classic").face).toBe("#FFF5DD");
    expect(tilePalette("dark").face).toBe("#242B2A");
  });

  it("na azul, cada número tem a sua cor; nas outras, a cor é uma só", () => {
    const blue = tilePalette("blue");
    expect([1, 2, 3, 4, 5, 6].map((value) => pipColor(blue, value))).toEqual([
      "#FFFFFF",
      "#FF922E",
      "#111111",
      "#4DCC63",
      "#FFE14A",
      "#FF4D4F",
    ]);
    expect(pipColor(tilePalette("wood"), 4)).toBe("#382315");
  });
});

describe("parseAppearance", () => {
  it("sem nada salvo, usa o padrão", () => {
    expect(parseAppearance(null)).toEqual(DEFAULT_APPEARANCE);
    expect(parseAppearance("")).toEqual(DEFAULT_APPEARANCE);
  });

  it("lê o que foi salvo", () => {
    const saved = { tiles: "blue", table: "white" } as const;
    expect(parseAppearance(serializeAppearance(saved))).toEqual(saved);
  });

  it("troca os nomes antigos das mesas pelos novos", () => {
    expect(parseAppearance('{"tiles":"dark","table":"boteco"}')).toEqual({ tiles: "dark", table: "green" });
    expect(parseAppearance('{"tiles":"wood","table":"night"}')).toEqual({ tiles: "wood", table: "blue" });
  });

  it("volta ao padrão campo a campo quando o valor é inválido", () => {
    expect(parseAppearance('{"tiles":"neon","table":"wood"}')).toEqual({ tiles: "classic", table: "wood" });
    expect(parseAppearance('{"tiles":"dark"}')).toEqual({ tiles: "dark", table: "green" });
    expect(parseAppearance("não é json")).toEqual(DEFAULT_APPEARANCE);
    expect(parseAppearance("null")).toEqual(DEFAULT_APPEARANCE);
  });
});
