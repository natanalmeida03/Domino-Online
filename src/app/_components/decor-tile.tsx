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
          width={imageWidth}
          height={imageHeight}
          unoptimized
          className="absolute top-0 -left-1 block max-w-none"
          style={{ width: imageWidth, height: imageHeight }}
        />
      </div>
    </div>
  );
}
