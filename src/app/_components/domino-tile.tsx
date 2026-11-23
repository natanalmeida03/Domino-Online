import type { Tile } from "@/lib/game";

type DominoTileProps = {
  /** Peça a desenhar: a primeira metade fica em cima (em pé) ou à esquerda (deitada). */
  tile?: Tile;
  orientation?: "vertical" | "horizontal";
  /** Lado menor da peça, em pixels. O maior é o dobro. */
  size: number;
  /** Peça virada para baixo (a mão dos outros jogadores). */
  faceDown?: boolean;
  /** Rótulo para leitores de tela. Sem ele, a peça é decorativa (o rótulo fica no botão). */
  label?: string;
  className?: string;
};

// Posições das pintas numa metade de 50 × 50 (pedra em pé, de 50 × 100).
const L = 14;
const C = 25;
const R = 36;
const T = 13;
const B = 37;

const PIPS: Readonly<Record<number, readonly (readonly [number, number])[]>> = {
  0: [],
  1: [[C, C]],
  2: [
    [L, T],
    [R, B],
  ],
  3: [
    [L, T],
    [C, C],
    [R, B],
  ],
  4: [
    [L, T],
    [R, T],
    [L, B],
    [R, B],
  ],
  5: [
    [L, T],
    [R, T],
    [C, C],
    [L, B],
    [R, B],
  ],
  6: [
    [L, T],
    [L, C],
    [L, B],
    [R, T],
    [R, C],
    [R, B],
  ],
};

function Pips({ value, offsetY }: { value: number; offsetY: number }) {
  return (
    <>
      {(PIPS[value] ?? []).map(([x, y], index) => (
        <circle key={index} cx={x} cy={y + offsetY} r={4.6} fill="var(--color-ink)" />
      ))}
    </>
  );
}

/** Pedra de dominó em SVG, em pé ou deitada, com as pintas ou virada para baixo. */
export function DominoTile({
  tile,
  orientation = "vertical",
  size,
  faceDown = false,
  label,
  className = "",
}: DominoTileProps) {
  const horizontal = orientation === "horizontal";
  const width = horizontal ? size * 2 : size;
  const height = horizontal ? size : size * 2;
  // A pedra é desenhada em pé e girada 90° no sentido anti-horário quando deitada:
  // a metade de cima vai para a esquerda.
  const transform = horizontal ? "translate(0 50) rotate(-90)" : undefined;

  return (
    <svg
      viewBox={horizontal ? "0 0 100 50" : "0 0 50 100"}
      width={width}
      height={height}
      className={`block flex-none ${className}`}
      {...(label ? { role: "img", "aria-label": label } : { "aria-hidden": true })}
    >
      <g transform={transform}>
        {faceDown ? (
          <>
            <rect x="1" y="1" width="48" height="98" rx="7" fill="var(--color-pine)" stroke="var(--color-brass)" strokeWidth="2" />
            <rect x="7" y="7" width="36" height="86" rx="4" fill="none" stroke="var(--color-brass)" strokeOpacity="0.45" strokeWidth="1.5" />
            <circle cx="25" cy="50" r="4" fill="var(--color-brass)" fillOpacity="0.8" />
          </>
        ) : (
          <>
            <rect x="1" y="1" width="48" height="98" rx="7" fill="var(--color-paper)" stroke="var(--color-parchment-line)" strokeWidth="2" />
            <line x1="8" y1="50" x2="42" y2="50" stroke="var(--color-parchment-line)" strokeWidth="2.5" strokeLinecap="round" />
            {tile ? (
              <>
                <Pips value={tile[0]} offsetY={0} />
                <Pips value={tile[1]} offsetY={50} />
              </>
            ) : null}
            <circle cx="25" cy="50" r="2.4" fill="var(--color-brass)" />
          </>
        )}
      </g>
    </svg>
  );
}
