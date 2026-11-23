/**
 * Aparência da partida escolhida por cada jogador: o estilo das pedras e o da mesa.
 * É só visual e fica no navegador de quem escolheu.
 */

export type TileStyle = "classic" | "dark" | "wood" | "blue";
export type TableStyle = "green" | "blue" | "wood" | "white";

export type Appearance = {
  tiles: TileStyle;
  table: TableStyle;
};

export const DEFAULT_APPEARANCE: Appearance = { tiles: "classic", table: "green" };

/** Chave do `localStorage` em que a escolha fica guardada. */
export const APPEARANCE_STORAGE_KEY = "domino:aparencia";

/**
 * Cores de uma pedra, tiradas dos conjuntos de 28 peças desenhados no Figma
 * ("Dominó · Escura", "Dominó · Madeira" e "Dominó · Azul colorida").
 */
export type TilePalette = {
  /** Cor da face; a madeira usa um gradiente de três cores, na diagonal. */
  face: string | readonly [string, string, string];
  /** Contorno da face, quando tem. */
  edge?: string;
  /** Linha do meio. */
  line: string;
  /** Cor das pintas: uma só, ou uma por número (índice 1 a 6). */
  pip: string | readonly string[];
  /** Contorno fino das pintas, quando tem. */
  pipEdge?: string;
  /** Veios verticais da madeira. */
  grain?: string;
};

export const TILE_STYLES: readonly { value: TileStyle; label: string; palette: TilePalette }[] = [
  {
    value: "classic",
    label: "Clássica",
    palette: { face: "#FFF5DD", line: "#C9BDA0", pip: "#28342B" },
  },
  {
    value: "dark",
    label: "Escura",
    palette: { face: "#242B2A", edge: "#67716C", line: "#67716C", pip: "#FFF5DD" },
  },
  {
    value: "wood",
    label: "Madeira",
    palette: { face: ["#C9945B", "#B57A43", "#D0A168"], line: "#704524", pip: "#382315", grain: "#704222" },
  },
  {
    value: "blue",
    label: "Azul",
    palette: {
      face: "#2466A8",
      edge: "#619AD0",
      line: "#91B9DB",
      // 1 branco, 2 laranja, 3 preto, 4 verde, 5 amarelo, 6 vermelho.
      pip: ["", "#FFFFFF", "#FF922E", "#111111", "#4DCC63", "#FFE14A", "#FF4D4F"],
      pipEdge: "#FFF5DD",
    },
  },
];

/** Cor das pintas de um número, no estilo dado. */
export function pipColor(palette: TilePalette, value: number): string {
  return typeof palette.pip === "string" ? palette.pip : palette.pip[value];
}

/** Cores da mesa usadas nas prévias do diálogo (a mesa de verdade usa o CSS de `globals.css`). */
export const TABLE_STYLES: readonly { value: TableStyle; label: string; surface: string; rim: string }[] = [
  { value: "green", label: "Verde", surface: "#28543f", rim: "#66482e" },
  { value: "blue", label: "Azul", surface: "#2b4a63", rim: "#66482e" },
  { value: "wood", label: "Madeira", surface: "#8a6038", rim: "#4a3222" },
  { value: "white", label: "Branca", surface: "#f1f2ee", rim: "#d5d8d1" },
];

/** Nomes antigos, de antes das 4 mesas, para não perder o que já estava salvo. */
const LEGACY_TABLES: Readonly<Record<string, TableStyle>> = { boteco: "green", night: "blue" };

function isTileStyle(value: unknown): value is TileStyle {
  return TILE_STYLES.some((style) => style.value === value);
}

function toTableStyle(value: unknown): TableStyle | null {
  if (typeof value !== "string") return null;
  if (TABLE_STYLES.some((style) => style.value === value)) return value as TableStyle;
  return LEGACY_TABLES[value] ?? null;
}

/**
 * Lê a aparência salva. O que estiver faltando, inválido ou corrompido volta para o padrão,
 * campo a campo.
 */
export function parseAppearance(raw: string | null | undefined): Appearance {
  if (!raw) return DEFAULT_APPEARANCE;
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return DEFAULT_APPEARANCE;
  }
  if (typeof data !== "object" || data === null) return DEFAULT_APPEARANCE;
  const { tiles, table } = data as Record<string, unknown>;
  return {
    tiles: isTileStyle(tiles) ? tiles : DEFAULT_APPEARANCE.tiles,
    table: toTableStyle(table) ?? DEFAULT_APPEARANCE.table,
  };
}

export function serializeAppearance(appearance: Appearance): string {
  return JSON.stringify({ tiles: appearance.tiles, table: appearance.table });
}

export function tilePalette(style: TileStyle): TilePalette {
  return (TILE_STYLES.find((item) => item.value === style) ?? TILE_STYLES[0]).palette;
}
