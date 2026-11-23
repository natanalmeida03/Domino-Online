import Image from "next/image";
import type { CSSProperties } from "react";

type DecorTileProps = {
  /** SVG da pedra exportado do Figma (inclui a sombra). */
  src: string;
  /** Tamanho da pedra sem a sombra. */
  width: number;
  height: number;
  /** Tamanho do SVG (pedra + sombra). */
  imageWidth: number;
  imageHeight: number;
  rotate: number;
  className?: string;
  style?: CSSProperties;
};

/** Pedra de dominó decorativa, inclinada, espalhada pelo tampo. */
export function DecorTile({
  src,
  width,
  height,
  imageWidth,
  imageHeight,
  rotate,
  className = "",
  style,
}: DecorTileProps) {
  // O next/image compara os atributos width/height com o tamanho renderizado (sempre
  // inteiro). Com valor fracionário só em um dos lados, ele acusa que a proporção mudou.
  const svgWidth = Math.round(imageWidth);
  const svgHeight = Math.round(imageHeight);

  return (
    <div
      aria-hidden
      className={`pointer-events-none absolute flex items-center justify-center ${className}`}
      style={style}
    >
      <div className="relative flex-none" style={{ width, height, rotate: `${rotate}deg` }}>
        <Image
          src={src}
          alt=""
          width={svgWidth}
          height={svgHeight}
          unoptimized
          className="absolute top-0 -left-1 block max-w-none"
          style={{ width: svgWidth, height: svgHeight }}
        />
      </div>
    </div>
  );
}
