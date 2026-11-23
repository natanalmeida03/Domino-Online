"use client";

import { useEffect, useRef, useState, type DragEvent } from "react";
import { DominoTile } from "@/app/_components/domino-tile";
import { getEnds, isDouble, type Board, type Side, type Tile } from "@/lib/game";
import { ghostCell, layoutBoard, type BoardCell } from "@/lib/match/board-layout";
import { tileName } from "@/lib/match/match-view";
import type { TileStyle } from "@/lib/appearance/appearance";

type BoardViewProps = {
  board: Board;
  /** Peça escolhida ou arrastada da mão, ou `null`. */
  tile: Tile | null;
  /** Pontas em que essa peça pode ser jogada. */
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

function allowDrop(event: DragEvent) {
  event.preventDefault();
  event.dataTransfer.dropEffect = "move";
}

/** Contorno tracejado do encaixe, mais forte com a peça arrastada em cima dele. */
function ghostClass(active: boolean) {
  return `rounded-[6px] border-2 border-dashed outline-none transition-colors ${
    active ? "border-mustard bg-mustard/35" : "border-mustard/80 bg-mustard/10 hover:bg-mustard/25"
  }`;
}

/**
 * Peças jogadas, em sequência, com os carroções atravessados e a fileira dobrando ao chegar
 * na borda. Com uma peça da mão escolhida ou arrastada, cada lugar onde ela pode entrar
 * aparece como um encaixe tracejado, no formato e na posição em que ela ficaria.
 */
export function BoardView({
  board,
  tile,
  targets,
  onPickSide,
  dragging,
  onDropTile,
  tileStyle = "classic",
}: BoardViewProps) {
  const [ref, width] = useWidth();
  const [over, setOver] = useState<Side | null>(null);
  const unit = unitFor(width);
  // Uma unidade de folga: a bucha atravessada na coluna da dobra passa meia unidade da borda.
  const units = Math.floor(width / unit) - 1;
  const layout = layoutBoard(board.tiles, units);
  const ends = getEnds(board);
  const ghosts = tile
    ? targets.flatMap((side) => {
        const cell = ghostCell(board.tiles, tile, side, units);
        return cell ? [{ side, cell }] : [];
      })
    : [];

  // Os encaixes podem sair um pouco da área da fileira; ela fica parada, sem pular para o lado.
  const place = (cell: BoardCell) => ({ left: cell.x * unit, top: cell.y * unit });

  // Na mesa vazia, o encaixe do meio recebe a peça (deitada, ou em pé se for bucha).
  const emptyTarget = board.tiles.length === 0 && tile !== null && targets.length > 0;
  const upright = emptyTarget && isDouble(tile);

  return (
    <div
      ref={ref}
      onDragOver={dragging ? allowDrop : undefined}
      onDrop={(event) => {
        event.preventDefault();
        setOver(null);
        onDropTile(null);
      }}
      className={`flex min-h-32 w-full min-w-0 items-center justify-center rounded-2xl transition ${
        dragging ? "bg-mustard/5" : ""
      }`}
    >
      {board.tiles.length === 0 ? (
        <div className="flex flex-col items-center gap-2 text-center text-[14px] text-table-muted">
          {emptyTarget ? (
            <button
              type="button"
              data-end="left"
              aria-hidden
              tabIndex={-1}
              title="Jogar aqui"
              onClick={() => onPickSide(targets[0])}
              onDragOver={allowDrop}
              onDragEnter={() => setOver("left")}
              onDragLeave={() => setOver(null)}
              className={`cursor-pointer ${ghostClass(over === "left")}`}
              style={{ width: unit * (upright ? 1 : 2), height: unit * (upright ? 2 : 1) }}
            />
          ) : (
            <div
              aria-hidden
              className="rounded-[6px] border-2 border-dashed border-table-text/25"
              style={{ width: unit * 2, height: unit }}
            />
          )}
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
              style={place(cell)}
            >
              <DominoTile
                tile={cell.tile}
                orientation={cell.orientation}
                size={unit}
                variant={tileStyle}
                label={tileName(board.tiles[cell.index])}
              />
            </div>
          ))}
          {ghosts.map(({ side, cell }) => (
            <button
              key={side}
              type="button"
              data-end={side}
              // Atalho para o mouse e para soltar a peça arrastada; no teclado e no leitor de
              // tela, a escolha da ponta fica nos botões abaixo da mão.
              aria-hidden
              tabIndex={-1}
              title={ends ? `Jogar na ponta do ${side === "left" ? ends[0] : ends[1]}` : undefined}
              onClick={() => onPickSide(side)}
              onDragOver={allowDrop}
              onDragEnter={() => setOver(side)}
              onDragLeave={() => setOver((current) => (current === side ? null : current))}
              onDrop={(event) => {
                event.preventDefault();
                event.stopPropagation();
                setOver(null);
                onDropTile(side);
              }}
              className={`absolute z-10 cursor-pointer ${ghostClass(over === side)}`}
              style={{ ...place(cell), width: cell.width * unit, height: cell.height * unit }}
            />
          ))}
        </div>
      )}
    </div>
  );
}
