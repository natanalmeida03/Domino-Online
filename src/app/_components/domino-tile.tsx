import Image from "next/image";
import type { Tile } from "@/lib/game";

type Orientation = "vertical" | "horizontal";

type DominoTileProps = {
  /** Peça a desenhar: a primeira metade fica em cima (em pé) ou à esquerda (deitada). */
  tile?: Tile;
  orientation?: Orientation;
  /** Lado menor da peça, em pixels. O maior é o dobro. */
  size: number;
  /** Peça virada para baixo (a mão dos outros jogadores). */
  faceDown?: boolean;
  /** Rótulo para leitores de tela. Sem ele, a peça é decorativa (o rótulo fica no botão). */
  label?: string;
  className?: string;
};

/** Pasta dos SVGs das 28 peças do estilo clássico, exportados do Figma (`menor-maior.svg`). */
export const CLASSIC_TILES_PATH = "/tiles/classica";

/**
 * SVG da peça e o giro para mostrá-la na orientação pedida. Os arquivos são em pé, com o
 * número menor em cima; girar -90° leva a metade de cima para a esquerda.
 */
export function tileImage(tile: Tile, orientation: Orientation): { src: string; rotate: number } {
  const [first, second] = tile;
  const low = Math.min(first, second);
  const high = Math.max(first, second);
  const flipped = first > second;
  const rotate = orientation === "horizontal" ? (flipped ? 90 : -90) : flipped ? 180 : 0;
  return { src: `${CLASSIC_TILES_PATH}/${low}-${high}.svg`, rotate };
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

/** Pedra de dominó do estilo clássico, em pé ou deitada, com as pintas ou virada para baixo. */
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
  const a11y = label ? { role: "img", "aria-label": label } : { "aria-hidden": true };
  const face = !faceDown && tile ? tileImage(tile, orientation) : null;

  return (
    <span
      {...a11y}
      data-tile={tile ? `${tile[0]}-${tile[1]}` : undefined}
      className={`relative block flex-none ${className}`}
      style={{ width, height }}
    >
      {/* A peça é desenhada em pé e girada: deitada, ocupa metade da largura e o dobro da altura. */}
      <span
        className="absolute block"
        style={
          horizontal
            ? { left: "25%", top: "-50%", width: "50%", height: "200%", rotate: `${face?.rotate ?? 90}deg` }
            : { inset: 0, rotate: face?.rotate ? `${face.rotate}deg` : undefined }
        }
      >
        {face ? (
          <Image src={face.src} alt="" width={64} height={128} unoptimized loading="eager" className="block size-full" draggable={false} />
        ) : (
          <TileBack />
        )}
      </span>
    </span>
  );
}
