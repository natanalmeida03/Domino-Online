import { useId } from "react";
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

/** Veios verticais da madeira, como no Figma. */
const GRAIN_X = [8, 18, 30, 43, 54];

/** Cor do pino de latão que fica no meio da peça, como nas pedras de verdade. */
const PIN = { fill: "#C9A24F", edge: "#6E4F1E", light: "#FFF1C9" };

/**
 * Prefixo dos ids dos gradientes de uma peça. Cada peça tem os seus, para nenhuma depender
 * de outra (uma peça escondida com `display: none` some com os gradientes que define).
 */
function useGradientIds() {
  const base = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  return {
    wood: `${base}-wood`,
    shine: `${base}-shine`,
    bevel: `${base}-bevel`,
    pip: `${base}-pip`,
  };
}

/**
 * Luz das peças: vem de cima à esquerda. A peça deitada é a mesma peça em pé girada -90°,
 * então os gradientes de luz giram +90° para a luz continuar vindo do mesmo lado.
 */
function lightTransform(horizontal: boolean) {
  return horizontal ? "rotate(90 0.5 0.5)" : undefined;
}

/**
 * Brilho e chanfro que dão volume à peça: um reflexo suave no alto da face, a borda clara
 * do lado da luz e escura do outro. Servem para a face e para o verso.
 */
function Lighting({ ids, horizontal, dark }: { ids: ReturnType<typeof useGradientIds>; horizontal: boolean; dark: boolean }) {
  const transform = lightTransform(horizontal);
  return (
    <>
      <defs>
        <radialGradient id={ids.shine} cx="0.35" cy="0.2" r="0.85" gradientTransform={transform}>
          <stop stopColor="#FFFFFF" stopOpacity={dark ? 0.16 : 0.42} />
          <stop offset="0.45" stopColor="#FFFFFF" stopOpacity="0" />
          <stop offset="1" stopColor="#000000" stopOpacity={dark ? 0.22 : 0.12} />
        </radialGradient>
        <linearGradient id={ids.bevel} x1="0" y1="0" x2="1" y2="1" gradientTransform={transform}>
          <stop stopColor="#FFFFFF" stopOpacity={dark ? 0.35 : 0.85} />
          <stop offset="0.5" stopColor="#FFFFFF" stopOpacity="0.1" />
          <stop offset="1" stopColor="#000000" stopOpacity={dark ? 0.45 : 0.22} />
        </linearGradient>
      </defs>
      <rect data-part="shine" x="0" y="0" width="64" height="128" rx="7.27" fill={`url(#${ids.shine})`} />
      <rect
        data-part="bevel"
        x="1.4"
        y="1.4"
        width="61.2"
        height="125.2"
        rx="6"
        fill="none"
        stroke={`url(#${ids.bevel})`}
        strokeWidth="1.6"
      />
    </>
  );
}

/** Pino de latão no meio da linha, com um ponto de luz. */
function Pin() {
  return (
    <g data-part="pin">
      <circle cx="32" cy="64" r="2.7" fill={PIN.fill} stroke={PIN.edge} strokeWidth="0.6" />
      <circle cx="31.2" cy="63.2" r="0.9" fill={PIN.light} opacity="0.85" />
    </g>
  );
}

/**
 * Face da peça, em pé (64 × 128), com a primeira metade em cima. Segue o desenho dos
 * conjuntos do Figma (contorno arredondado, linha do meio e pintas de raio 4) e ganha
 * volume: brilho, chanfro, linha entalhada, pintas fundas e o pino de latão no meio.
 */
function TileFace({ tile, variant, horizontal }: { tile: Tile; variant: TileStyle; horizontal: boolean }) {
  const ids = useGradientIds();
  const palette = tilePalette(variant);
  const gradient = typeof palette.face === "string" ? null : palette.face;
  const dark = variant === "dark" || variant === "blue";
  // Com contorno, a face encolhe meio pixel para o traço caber dentro da peça.
  const inset = palette.edge ? 0.5 : 0;
  return (
    <svg viewBox="0 0 64 128" fill="none" className="block size-full" aria-hidden data-variant={variant}>
      <defs>
        {gradient ? (
          <linearGradient id={ids.wood} x1="0" y1="0" x2="69.7" y2="12.2" gradientUnits="userSpaceOnUse">
            <stop stopColor={gradient[0]} />
            <stop offset="0.5" stopColor={gradient[1]} />
            <stop offset="1" stopColor={gradient[2]} />
          </linearGradient>
        ) : null}
        {/* Pinta funda: sombra na borda do lado da luz e um reflexo no fundo, do outro lado. */}
        <linearGradient id={ids.pip} x1="0" y1="0" x2="1" y2="1" gradientTransform={lightTransform(horizontal)}>
          <stop stopColor="#000000" stopOpacity="0.4" />
          <stop offset="0.55" stopColor="#000000" stopOpacity="0" />
          <stop offset="1" stopColor="#FFFFFF" stopOpacity="0.35" />
        </linearGradient>
      </defs>
      <rect
        x={inset}
        y={inset}
        width={64 - inset * 2}
        height={128 - inset * 2}
        rx={7.27 - inset}
        fill={gradient ? `url(#${ids.wood})` : (palette.face as string)}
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
      <Lighting ids={ids} horizontal={horizontal} dark={dark} />
      {/* Linha entalhada: o sulco na cor da linha e um fio de luz logo abaixo. */}
      <path d="M8.32 64H55.68" stroke={palette.line} strokeWidth="1.2" />
      <path d="M8.32 65.1H55.68" stroke="#FFFFFF" opacity={dark ? 0.18 : 0.5} strokeWidth="0.6" />
      {tile.map((value, half) =>
        pipPositions(value).map(([x, y], index) => (
          <g key={`${half}-${index}`}>
            <circle
              data-pip
              cx={x}
              cy={y + half * 64}
              r="4"
              fill={pipColor(palette, value)}
              stroke={palette.pipEdge}
              strokeOpacity={palette.pipEdge ? 0.8 : undefined}
              strokeWidth={palette.pipEdge ? 0.5 : undefined}
            />
            <circle cx={x} cy={y + half * 64} r="4" fill={`url(#${ids.pip})`} />
          </g>
        )),
      )}
      <Pin />
    </svg>
  );
}

/** Verso da peça, para a mão dos outros jogadores, com o mesmo volume da face. */
function TileBack({ horizontal }: { horizontal: boolean }) {
  const ids = useGradientIds();
  return (
    <svg viewBox="0 0 64 128" className="block size-full" aria-hidden>
      <rect x="1" y="1" width="62" height="126" rx="7" fill="var(--color-pine)" stroke="var(--color-brass)" strokeWidth="2" />
      <rect x="8" y="8" width="48" height="112" rx="4" fill="none" stroke="var(--color-brass)" strokeOpacity="0.45" strokeWidth="2" />
      <Lighting ids={ids} horizontal={horizontal} dark />
      <circle cx="32" cy="64" r="5" fill="var(--color-brass)" fillOpacity="0.8" />
      <circle cx="30.6" cy="62.6" r="1.6" fill={PIN.light} opacity="0.6" />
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
        {showFace ? <TileFace tile={tile} variant={variant} horizontal={horizontal} /> : <TileBack horizontal={horizontal} />}
      </span>
    </span>
  );
}
