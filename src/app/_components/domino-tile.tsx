import type { Tile } from "@/lib/game";
import { pipColor, tilePalette, type TileStyle } from "@/lib/appearance/appearance";

type Orientation = "vertical" | "horizontal";

type DominoTileProps = {
  /** Peça a desenhar: a primeira metade fica em cima (em pé) ou à esquerda (deitada). */
  tile?: Tile;
  orientation?: Orientation;
  /** Lado menor da peça, em pixels. O maior é o dobro. */
  size: number;
  /** Estilo da pedra escolhido na aparência. */
  variant?: TileStyle;
  /** Peça virada para baixo (a mão dos outros jogadores). */
  faceDown?: boolean;
  /** Rótulo para leitores de tela. Sem ele, a peça é decorativa (o rótulo fica no botão). */
  label?: string;
  className?: string;
};

/** Colunas e linhas das pintas dentro de uma metade da peça (64 × 64). */
const LEFT = 17.92;
const CENTER = 32;
const RIGHT = 46.08;
const TOP = 17.92;
const BOTTOM = 46.08;

/** Posição `[x, y]` de cada pinta numa metade da peça (64 × 64), de 0 a 6 pintas. */
export function pipPositions(value: number): [number, number][] {
  switch (value) {
    case 1:
      return [[CENTER, CENTER]];
    case 2:
      return [[LEFT, TOP], [RIGHT, BOTTOM]];
    case 3:
      return [[LEFT, TOP], [CENTER, CENTER], [RIGHT, BOTTOM]];
    case 4:
      return [[LEFT, TOP], [RIGHT, TOP], [LEFT, BOTTOM], [RIGHT, BOTTOM]];
    case 5:
      return [[LEFT, TOP], [RIGHT, TOP], [CENTER, CENTER], [LEFT, BOTTOM], [RIGHT, BOTTOM]];
    case 6:
      return [[LEFT, 16], [RIGHT, 16], [LEFT, 32], [RIGHT, 32], [LEFT, 48], [RIGHT, 48]];
    default:
      return [];
  }
}

/** Gradiente da madeira. O id se repete em cada peça, mas a definição é sempre a mesma. */
const WOOD_GRADIENT_ID = "domino-tile-wood";

/** Veios verticais da madeira, como no Figma. */
const GRAIN_X = [8, 18, 30, 43, 54];

/**
 * Face da peça, em pé (64 × 128), com a primeira metade em cima. Segue o desenho dos
 * conjuntos do Figma: mesmo contorno arredondado, linha do meio e pintas de raio 4.
 */
function TileFace({ tile, variant }: { tile: Tile; variant: TileStyle }) {
  const palette = tilePalette(variant);
  const gradient = typeof palette.face === "string" ? null : palette.face;
  // Com contorno, a face encolhe meio pixel para o traço caber dentro da peça.
  const inset = palette.edge ? 0.5 : 0;
  return (
    <svg viewBox="0 0 64 128" fill="none" className="block size-full" aria-hidden data-variant={variant}>
      {gradient ? (
        <defs>
          <linearGradient id={WOOD_GRADIENT_ID} x1="0" y1="0" x2="69.7" y2="12.2" gradientUnits="userSpaceOnUse">
            <stop stopColor={gradient[0]} />
            <stop offset="0.5" stopColor={gradient[1]} />
            <stop offset="1" stopColor={gradient[2]} />
          </linearGradient>
        </defs>
      ) : null}
      <rect
        x={inset}
        y={inset}
        width={64 - inset * 2}
        height={128 - inset * 2}
        rx={7.27 - inset}
        fill={gradient ? `url(#${WOOD_GRADIENT_ID})` : (palette.face as string)}
        stroke={palette.edge}
      />
      {palette.grain
        ? GRAIN_X.map((x) => (
            <path
              key={x}
              d={`M${x} 0C${x + 3} 32 ${x - 3} 48 ${x} 64C${x + 3} 80 ${x + 3} 100 ${x} 128`}
              stroke={palette.grain}
              strokeOpacity="0.16"
              strokeWidth="0.8"
            />
          ))
        : null}
      <path d="M8.32 64H55.68" stroke={palette.line} />
      {tile.map((value, half) =>
        pipPositions(value).map(([x, y], index) => (
          <circle
            key={`${half}-${index}`}
            cx={x}
            cy={y + half * 64}
            r="4"
            fill={pipColor(palette, value)}
            stroke={palette.pipEdge}
            strokeOpacity={palette.pipEdge ? 0.8 : undefined}
            strokeWidth={palette.pipEdge ? 0.5 : undefined}
          />
        )),
      )}
    </svg>
  );
}

/** Verso da peça, para a mão dos outros jogadores. */
function TileBack() {
  return (
    <svg viewBox="0 0 64 128" className="block size-full" aria-hidden>
      <rect x="1" y="1" width="62" height="126" rx="7" fill="var(--color-pine)" stroke="var(--color-brass)" strokeWidth="2" />
      <rect x="8" y="8" width="48" height="112" rx="4" fill="none" stroke="var(--color-brass)" strokeOpacity="0.45" strokeWidth="2" />
      <circle cx="32" cy="64" r="5" fill="var(--color-brass)" fillOpacity="0.8" />
    </svg>
  );
}

/** Pedra de dominó, em pé ou deitada, com as pintas no estilo escolhido ou virada para baixo. */
export function DominoTile({
  tile,
  orientation = "vertical",
  size,
  variant = "classic",
  faceDown = false,
  label,
  className = "",
}: DominoTileProps) {
  const horizontal = orientation === "horizontal";
  const width = horizontal ? size * 2 : size;
  const height = horizontal ? size : size * 2;
  const a11y = label ? { role: "img", "aria-label": label } : { "aria-hidden": true };
  const showFace = !faceDown && tile;

  return (
    <span
      {...a11y}
      data-tile={tile ? `${tile[0]}-${tile[1]}` : undefined}
      className={`relative block flex-none ${className}`}
      style={{ width, height }}
    >
      {/* A peça é desenhada em pé; deitada, gira -90° e a metade de cima vai para a esquerda. */}
      <span
        className="absolute block"
        style={
          horizontal
            ? { left: "25%", top: "-50%", width: "50%", height: "200%", rotate: "-90deg" }
            : { inset: 0 }
        }
      >
        {showFace ? <TileFace tile={tile} variant={variant} /> : <TileBack />}
      </span>
    </span>
  );
}
