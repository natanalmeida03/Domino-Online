"use client";

import { useEffect, useRef, useState, type DragEvent } from "react";
import { DominoTile } from "@/app/_components/domino-tile";
import { getEnds, type Board, type Side } from "@/lib/game";
import { layoutBoard, type BoardCell, type BoardFlow } from "@/lib/match/board-layout";
import { tileName } from "@/lib/match/match-view";
import type { TileStyle } from "@/lib/appearance/appearance";

type BoardViewProps = {
  board: Board;
  /** Pontas em que a peça escolhida (ou arrastada) pode ser jogada. */
  targets: readonly Side[];
  onPickSide: (side: Side) => void;
  /** Uma peça da mão está sendo arrastada sobre a mesa. */
  dragging: boolean;
  /** Peça solta na mesa: numa ponta, ou em qualquer lugar (`null`). */
  onDropTile: (side: Side | null) => void;
  /** Estilo das pedras escolhido na aparência. */
  tileStyle?: TileStyle;
};

/** Largura usada antes da primeira medida (e nos testes, sem `ResizeObserver`). */
const FALLBACK_WIDTH = 320;

function useWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(FALLBACK_WIDTH);
  useEffect(() => {
    const element = ref.current;
    if (!element || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(([entry]) => {
      const next = Math.floor(entry.contentRect.width);
      if (next > 0) setWidth(next);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return [ref, width] as const;
}

/** Tamanho da unidade (lado menor da peça) para a largura da mesa. */
export function unitFor(width: number): number {
  return Math.max(14, Math.min(26, Math.floor(width / 17)));
}

/** Metade da peça que fica livre na ponta direita, conforme o sentido da fileira ali. */
const RIGHT_END_HALF = { right: "end", left: "start", down: "bottom" } as const satisfies Record<BoardFlow, string>;

function allowDrop(event: DragEvent) {
  event.preventDefault();
  event.dataTransfer.dropEffect = "move";
}

/**
 * Peças jogadas, em sequência, com os carroções atravessados e a fileira dobrando ao chegar
 * na borda. Quando a peça escolhida cabe nas duas pontas, as pontas viram botões.
 */
export function BoardView({
  board,
  targets,
  onPickSide,
  dragging,
  onDropTile,
  tileStyle = "classic",
}: BoardViewProps) {
  const [ref, width] = useWidth();
  const unit = unitFor(width);
  // Uma unidade de folga: a bucha atravessada na coluna da dobra passa meia unidade da borda.
  const layout = layoutBoard(board.tiles, Math.floor(width / unit) - 1);
  const ends = getEnds(board);
  const last = board.tiles.length - 1;

  function endButton(side: Side, half: "start" | "end" | "bottom" | "full") {
    if (!ends || !targets.includes(side)) return null;
    const value = side === "left" ? ends[0] : ends[1];
    const position = {
      full: "inset-0",
      start: "inset-y-0 left-0 w-1/2",
      end: "inset-y-0 right-0 w-1/2",
      bottom: "inset-x-0 bottom-0 h-1/2",
    }[half];
    return (
      <button
        key={side}
        type="button"
        data-end={side}
        // Atalho para o mouse e para soltar a peça arrastada; no teclado e no leitor de tela,
        // a escolha da ponta fica nos botões abaixo da mão.
        aria-hidden
        tabIndex={-1}
        title={`Jogar na ponta do ${value}`}
        onClick={() => onPickSide(side)}
        onDragOver={allowDrop}
        onDrop={(event) => {
          event.preventDefault();
          event.stopPropagation();
          onDropTile(side);
        }}
        className={`absolute ${position} z-10 animate-pulse rounded-[5px] bg-mustard/35 ring-2 ring-mustard outline-none focus-visible:animate-none focus-visible:bg-mustard/60 focus-visible:ring-4`}
      />
    );
  }

  function cellTargets(cell: BoardCell) {
    const buttons = [];
    const isLeftEnd = cell.index === 0;
    const isRightEnd = cell.index === last;
    if (cell.double) {
      if (isLeftEnd) buttons.push(endButton("left", "full"));
      else if (isRightEnd) buttons.push(endButton("right", "full"));
      return buttons;
    }
    // A ponta esquerda abre a primeira linha (sempre da esquerda para a direita).
    if (isLeftEnd) buttons.push(endButton("left", "start"));
    if (isRightEnd) buttons.push(endButton("right", RIGHT_END_HALF[cell.flow]));
    return buttons;
  }

  return (
    <div
      ref={ref}
      onDragOver={dragging ? allowDrop : undefined}
      onDrop={(event) => {
        event.preventDefault();
        onDropTile(null);
      }}
      className={`flex min-h-32 w-full min-w-0 items-center justify-center rounded-2xl transition ${
        dragging ? "bg-mustard/10 outline-2 outline-dashed outline-mustard/60" : ""
      }`}
    >
      {board.tiles.length === 0 ? (
        <div className="flex flex-col items-center gap-2 text-center text-[14px] text-table-muted">
          <div
            aria-hidden
            className="rounded-[6px] border-2 border-dashed border-table-text/25"
            style={{ width: unit * 2, height: unit }}
          />
          <p>
            {board.openingTile
              ? `Saída com a ${tileName(board.openingTile).toLowerCase()}`
              : "Mesa vazia: qualquer peça serve"}
          </p>
        </div>
      ) : (
        <div
          role="list"
          aria-label={`Mesa: ${board.tiles.length} ${board.tiles.length === 1 ? "peça" : "peças"}${
            ends ? `, pontas ${ends[0]} e ${ends[1]}` : ""
          }`}
          className="relative mx-auto"
          style={{ width: layout.width * unit, height: layout.height * unit }}
        >
          {layout.cells.map((cell) => (
            <div
              key={cell.index}
              role="listitem"
              className="absolute drop-shadow-[0_2px_1px_rgb(0_0_0/0.35)]"
              style={{ left: cell.x * unit, top: cell.y * unit }}
            >
              <DominoTile
                tile={cell.tile}
                orientation={cell.orientation}
                size={unit}
                variant={tileStyle}
                label={tileName(board.tiles[cell.index])}
              />
              {cellTargets(cell)}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
