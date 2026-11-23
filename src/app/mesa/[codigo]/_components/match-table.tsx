"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import type { SeatedPlayer } from "@/app/_actions/room-view";
import { DominoTile } from "@/app/_components/domino-tile";
import { canPlay, getEnds, sameTile, teamOf, type Seat, type Side, type Tile } from "@/lib/game";
import {
  describeMove,
  passesSinceLastPlay,
  seatName,
  seatsAround,
  sidesFor,
  tileLabel,
  tileName,
  type SeatPosition,
} from "@/lib/match/match-view";
import type { PlayerRound } from "@/lib/match/player-round";
import type { TileStyle } from "@/lib/appearance/appearance";
import { BoardView } from "./board-view";
import { Scoreboard } from "./scoreboard";
import { SeatPanel } from "./seat-panel";

type MatchTableProps = {
  data: PlayerRound;
  players: readonly SeatedPlayer[];
  viewerId: string;
  targetScore: number;
  /** Segundos que faltam na vez, ou `null` no tempo livre. */
  secondsLeft: number | null;
  /** Segundos por jogada, ou `null` no tempo livre. */
  turnTime?: number | null;
  /** Uma jogada do jogador está sendo enviada. */
  pending: boolean;
  error: string | null;
  onPlay: (tile: Tile, side: Side) => void;
  onPass: () => void;
  /** Estilo das pedras escolhido na aparência. */
  tileStyle?: TileStyle;
  /** Abre o diálogo de aparência. Sem ele, o botão não aparece. */
  onOpenAppearance?: () => void;
};

/** Quantas jogadas aparecem no registro. */
const LOG_SIZE = 3;

const focusRing =
  "outline-none focus-visible:ring-2 focus-visible:ring-mustard focus-visible:ring-offset-2 focus-visible:ring-offset-ink";

const AREA: Readonly<Record<Exclude<SeatPosition, "bottom">, string>> = {
  top: "[grid-area:top] self-start sm:justify-self-center sm:w-56",
  left: "[grid-area:left] self-start sm:self-center sm:w-40",
  right: "[grid-area:right] self-start sm:self-center sm:w-40",
};

/**
 * Mesa da rodada em andamento, no tema "mesa de bar": as peças jogadas no centro, o parceiro
 * em frente, os adversários dos lados e a mão do jogador embaixo, com as jogadas possíveis
 * destacadas. Com a peça na mão (arrastada ou à espera da ponta), a mesa mostra encaixes
 * tracejados onde ela pode entrar. Joga-se clicando na peça (e no encaixe, se ela couber nas
 * duas pontas), arrastando a peça para a mesa ou só pelo teclado.
 */
export function MatchTable({
  data,
  players,
  viewerId,
  targetScore,
  secondsLeft,
  turnTime = null,
  pending,
  error,
  onPlay,
  onPass,
  tileStyle = "classic",
  onOpenAppearance,
}: MatchTableProps) {
  const { match, round, hand, recentMoves } = data;
  const [choosing, setChoosing] = useState<Tile | null>(null);
  const [dragging, setDragging] = useState<Tile | null>(null);
  const firstSide = useRef<HTMLButtonElement>(null);
  const handList = useRef<HTMLUListElement>(null);

  const nameOf = (seat: Seat) => seatName(players, viewerId, seat);
  const viewerSeat = (players.find((p) => p.userId === viewerId)?.seat ?? 0) as Seat;
  const viewerTeam = teamOf(viewerSeat);
  const around = seatsAround(viewerSeat);
  const playing = round.status === "playing";
  const myTurn = playing && viewerSeat === round.currentSeat;
  const mustPass = myTurn && hand !== null && !canPlay(hand, round.board);
  const opening = round.board.openingTile;
  const passes = passesSinceLastPlay(recentMoves);
  const ends = getEnds(round.board);

  // A escolha da ponta só vale enquanto é a vez do jogador.
  const activeChoice = myTurn && !pending ? choosing : null;
  const choiceSides = activeChoice && hand ? sidesFor(hand, round.board, activeChoice) : [];
  const dragSides = dragging && hand ? sidesFor(hand, round.board, dragging) : [];
  // Peça "na mão" do jogador: a arrastada ou a que espera a escolha da ponta.
  const heldTile = dragging ?? activeChoice;
  const targets = dragging ? dragSides : choiceSides;

  useEffect(() => {
    if (activeChoice) firstSide.current?.focus();
  }, [activeChoice]);

  function choose(tile: Tile) {
    if (!hand || !myTurn || pending) return;
    const sides = sidesFor(hand, round.board, tile);
    if (sides.length === 1) {
      setChoosing(null);
      onPlay(tile, sides[0]);
    } else if (sides.length === 2) {
      setChoosing(activeChoice && sameTile(activeChoice, tile) ? null : tile);
    }
  }

  function play(tile: Tile, side: Side) {
    setChoosing(null);
    setDragging(null);
    onPlay(tile, side);
  }

  function dropOnBoard(side: Side | null) {
    const tile = dragging;
    setDragging(null);
    if (!tile || !hand || !myTurn || pending) return;
    const sides = sidesFor(hand, round.board, tile);
    if (side && sides.includes(side)) play(tile, side);
    else if (sides.length === 1) play(tile, sides[0]);
    else if (sides.length === 2) setChoosing(tile);
  }

  /** Setas para andar pelas peças da mão. */
  function moveFocus(event: KeyboardEvent<HTMLUListElement>) {
    const keys: Record<string, number> = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 };
    if (event.key === "Escape") {
      setChoosing(null);
      return;
    }
    const step = keys[event.key];
    if (!step || !handList.current) return;
    const buttons = [...handList.current.querySelectorAll<HTMLButtonElement>("button")];
    const current = buttons.indexOf(document.activeElement as HTMLButtonElement);
    if (current < 0) return;
    event.preventDefault();
    buttons[(current + step + buttons.length) % buttons.length].focus();
  }

  function seat(position: Exclude<SeatPosition, "bottom">) {
    const s = around[position];
    return (
      <SeatPanel
        key={position}
        name={nameOf(s)}
        teamLabel={teamOf(s) === viewerTeam ? "nós" : "eles"}
        tileCount={round.tileCounts[s] ?? 0}
        isTurn={playing && round.currentSeat === s}
        secondsLeft={secondsLeft}
        turnTime={turnTime}
        passed={passes.includes(s)}
        className={AREA[position]}
      />
    );
  }

  const turnText = myTurn ? "É a sua vez" : `Vez de ${nameOf(round.currentSeat)}`;
  const openingText =
    round.board.tiles.length === 0 && opening ? `, saindo com a ${tileName(opening).toLowerCase()}` : "";

  return (
    <div className="relative flex w-full min-w-0 flex-1 flex-col gap-3 px-4 py-5 text-table-text sm:gap-4 sm:px-8 sm:py-8">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h1 className="font-wonk font-display text-2xl leading-tight font-black">Rodada {round.number}</h1>
          <p role="status" className="text-[14px] text-table-muted">
            {turnText}
            {openingText}.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Scoreboard score={match.score} viewerTeam={viewerTeam} targetScore={targetScore} compact />
          {onOpenAppearance ? (
            <button
              type="button"
              onClick={onOpenAppearance}
              aria-haspopup="dialog"
              className={`h-9 rounded-lg border border-field-border-soft bg-field px-3 text-[13px] font-semibold text-cream transition-colors hover:border-mustard ${focusRing}`}
            >
              Aparência
            </button>
          ) : null}
        </div>
      </header>

      <p aria-live="polite" className="sr-only">
        {passes.length > 0 ? `${passes.map(nameOf).join(", ")} passou.` : ""}
      </p>

      <div className="grid min-w-0 flex-1 grid-cols-3 grid-rows-[auto_1fr] gap-2 [grid-template-areas:'left_top_right'_'board_board_board'] sm:grid-cols-[auto_minmax(0,1fr)_auto] sm:gap-4 sm:[grid-template-areas:'._top_.'_'left_board_right']">
        {seat("left")}
        {seat("top")}
        {seat("right")}

        <section aria-labelledby="board-title" className="flex min-w-0 flex-col gap-2 [grid-area:board]">
          <h2 id="board-title" className="sr-only">
            Mesa
          </h2>
          <div className="flex flex-1 items-center">
            <BoardView
              board={round.board}
              tile={myTurn && !pending ? heldTile : null}
              targets={myTurn && !pending ? targets : []}
              onPickSide={(side) => heldTile && play(heldTile, side)}
              dragging={dragging !== null}
              onDropTile={dropOnBoard}
              tileStyle={tileStyle}
            />
          </div>
          {recentMoves.length > 0 ? (
            <ol aria-label="Últimas jogadas" className="flex flex-col items-center gap-0.5 text-[12px] text-table-muted">
              {recentMoves.slice(0, LOG_SIZE).map((move, index) => (
                <li key={move.id} className={index === 0 ? "text-table-text" : "opacity-70"}>
                  {describeMove(move, nameOf(move.seat))}
                </li>
              ))}
            </ol>
          ) : null}
        </section>
      </div>

      <section aria-labelledby="hand-title" className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-3">
          <h2 id="hand-title" className="text-[13px] font-medium tracking-wide text-table-muted uppercase">
            Sua mão
          </h2>
          <SeatPanel
            name="Você"
            teamLabel="nós"
            tileCount={hand?.length ?? 0}
            isTurn={myTurn}
            secondsLeft={secondsLeft}
            turnTime={turnTime}
            passed={passes.includes(viewerSeat)}
            showTiles={false}
            className="w-44"
          />
        </div>

        {hand ? (
          <ul
            ref={handList}
            onKeyDown={moveFocus}
            aria-label={`${hand.length} ${hand.length === 1 ? "peça" : "peças"}`}
            className="flex flex-wrap justify-center gap-1.5 pt-2 sm:gap-2"
          >
            {hand.map((tile) => {
              const playable = myTurn && !pending && sidesFor(hand, round.board, tile).length > 0;
              const selected = activeChoice !== null && sameTile(activeChoice, tile);
              return (
                <li key={tileLabel(tile)}>
                  <button
                    type="button"
                    aria-label={tileName(tile)}
                    aria-disabled={!playable}
                    aria-pressed={selected}
                    title={playable ? undefined : "Não dá para jogar esta peça agora"}
                    draggable={playable}
                    onDragStart={(event) => {
                      event.dataTransfer.setData("text/plain", tileLabel(tile));
                      event.dataTransfer.effectAllowed = "move";
                      setDragging(tile);
                    }}
                    onDragEnd={() => setDragging(null)}
                    onClick={() => playable && choose(tile)}
                    className={`block rounded-[6px] transition ${focusRing} ${
                      playable
                        ? `cursor-pointer drop-shadow-[0_0_6px_rgb(226_182_100/0.7)] hover:-translate-y-2 ${
                            selected ? "-translate-y-3" : "-translate-y-1"
                          }`
                        : `cursor-not-allowed ${myTurn ? "opacity-45" : "opacity-80"}`
                    }`}
                  >
                    <DominoTile
                      tile={tile}
                      size={52}
                      variant={tileStyle}
                      className="h-[76px]! w-[38px]! sm:h-[104px]! sm:w-[52px]!"
                    />
                  </button>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="text-[15px] text-table-muted">Você não recebeu peças nesta rodada.</p>
        )}

        {activeChoice && choiceSides.length === 2 && ends ? (
          <div
            role="group"
            aria-label={`Onde jogar a ${tileName(activeChoice).toLowerCase()}`}
            onKeyDown={(event) => event.key === "Escape" && setChoosing(null)}
            className="flex flex-wrap gap-2"
          >
            {choiceSides.map((side, index) => (
              <button
                key={side}
                ref={index === 0 ? firstSide : undefined}
                type="button"
                onClick={() => play(activeChoice, side)}
                className={`h-11 flex-1 rounded-lg border border-table-accent bg-mustard/15 px-2 text-[14px] font-semibold whitespace-nowrap sm:text-[15px] text-table-accent hover:bg-mustard/25 ${focusRing}`}
              >
                Na ponta do {side === "left" ? ends[0] : ends[1]}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setChoosing(null)}
              className={`h-11 rounded-lg border border-table-text/25 px-3 text-[14px] text-table-text sm:text-[15px] hover:border-table-text/50 ${focusRing}`}
            >
              Cancelar
            </button>
          </div>
        ) : null}

        {mustPass ? (
          <button
            type="button"
            disabled={pending}
            onClick={onPass}
            className={`h-11 w-full rounded-lg border border-field-border-soft bg-field text-[15px] font-semibold text-cream transition hover:border-mustard disabled:cursor-wait disabled:opacity-60 disabled:hover:border-field-border-soft ${focusRing}`}
          >
            Passar a vez
          </button>
        ) : null}

        {error ? (
          <p role="alert" className="text-center text-[14px] text-table-accent">
            {error}
          </p>
        ) : null}
      </section>
    </div>
  );
}
