"use client";

import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent, type RefObject } from "react";
import type { CancelMode } from "@/app/_actions/cancel-match";
import type { SeatedPlayer } from "@/app/_actions/room-view";
import { DominoTile } from "@/app/_components/domino-tile";
import { IconButton } from "@/app/_components/icon-button";
import { CancelIcon, FlagIcon, PaletteIcon } from "@/app/_components/icons";
import { canPlay, getEnds, sameTile, seatsToPlay, teamOf, type Seat, type Side, type Tile } from "@/lib/game";
import {
  describeMove,
  multiplierLabel,
  passesSinceLastPlay,
  seatName,
  seatsAround,
  sidesFor,
  tileLabel,
  tileName,
  tilePips,
  type SeatPosition,
} from "@/lib/match/match-view";
import { dropIndex, moveItem, orderHand, parseHandOrder, sortHand } from "@/lib/match/hand-order";
import type { PlayerRound } from "@/lib/match/player-round";
import type { TileStyle } from "@/lib/appearance/appearance";
import type { QuickMessageId } from "@/lib/match/quick-messages";
import { BoardView } from "./board-view";
import { CancelMatchDialog } from "./cancel-match-dialog";
import { ConfirmDialog } from "./confirm-dialog";
import { QuickMessageMenu } from "./quick-message-menu";
import { Scoreboard } from "./scoreboard";
import { SeatPanel } from "./seat-panel";
import { useHandOrder } from "./use-hand-order";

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
  /** Jogadores com a mesa fechada, para o ícone de desconectado. */
  offlineIds?: ReadonlySet<string>;
  /** Abandona a partida (W.O.), depois de confirmar. Sem ele, o botão não aparece. */
  onAbandon?: () => void;
  /** Só para o anfitrião: cancela a partida, depois da escolha. Sem ele, o botão não aparece. */
  onCancelMatch?: (mode: CancelMode) => void;
  /** Manda uma mensagem rápida à mesa. Sem ele, o botão de mensagens não aparece. */
  onSendMessage?: (id: QuickMessageId) => void;
  /** Ainda no intervalo entre mensagens rápidas. */
  messageCoolingDown?: boolean;
  /** Texto do balão de cada jogador (por `userId`) que mandou uma mensagem há pouco. */
  messages?: Readonly<Record<string, string>>;
  /** Última mensagem rápida que chegou ("Nome: texto"), anunciada aos leitores de tela. */
  messageAnnouncement?: string;
};

/** Quantas jogadas aparecem no registro. */
const LOG_SIZE = 3;

/** Quantos pixels o dedo (ou o mouse) anda antes de virar arraste, e não toque. */
const DRAG_THRESHOLD = 6;

/** Lugar entre as peças da mão: antes ou depois da peça `index`. */
type HandSlot = { index: number; after: boolean };

type DropTarget = Side | "board" | HandSlot | null;

const isHandSlot = (target: DropTarget): target is HandSlot => typeof target === "object" && target !== null;

/** Antes ou depois da peça da mão, pela metade em que está o ponteiro. */
function slotOf(item: HTMLElement, x: number): HandSlot {
  const rect = item.getBoundingClientRect();
  return { index: Number(item.dataset.handIndex), after: x > rect.left + rect.width / 2 };
}

/** Peça da mão mais perto do ponteiro, quando ele está no vão entre elas. */
function nearestSlot(list: Element, x: number, y: number, dragged: Element | null): HandSlot | null {
  let best: { item: HTMLElement; distance: number } | null = null;
  for (const item of list.querySelectorAll<HTMLElement>("[data-hand-index]")) {
    if (dragged && item.contains(dragged)) continue;
    const rect = item.getBoundingClientRect();
    const distance = Math.hypot(x - (rect.left + rect.width / 2), y - (rect.top + rect.height / 2));
    if (!best || distance < best.distance) best = { item, distance };
  }
  return best ? slotOf(best.item, x) : null;
}

type DragState = {
  tile: Tile;
  pointerId: number;
  startX: number;
  startY: number;
  dx: number;
  dy: number;
  /** Já passou do limite: a peça segue o ponteiro. */
  active: boolean;
  over: DropTarget;
};

/** Encaixe, mesa ou lugar na mão sob o ponteiro, ignorando a própria peça arrastada. */
function dropTargetAt(x: number, y: number, dragged: Element | null): DropTarget {
  const elements = document.elementsFromPoint?.(x, y) ?? [];
  for (const element of elements) {
    if (dragged?.contains(element)) continue;
    const slot = element.closest<HTMLElement>("[data-end]");
    if (slot) return slot.dataset.end as Side;
    if (element.closest("[data-board]")) return "board";
    const item = element.closest<HTMLElement>("[data-hand-index]");
    if (item) return slotOf(item, x);
    const list = element.closest("[data-hand]");
    if (list) return nearestSlot(list, x, y, dragged);
  }
  return null;
}

const focusRing =
  "outline-none focus-visible:ring-2 focus-visible:ring-mustard focus-visible:ring-offset-2 focus-visible:ring-offset-ink";

const AREA: Readonly<Record<Exclude<SeatPosition, "bottom">, string>> = {
  top: "[grid-area:top] self-start sm:justify-self-center sm:w-56",
  left: "[grid-area:left] self-start sm:self-center sm:w-52",
  right: "[grid-area:right] self-start sm:self-center sm:w-52",
};

/**
 * Mesa da rodada em andamento, no tema "mesa de bar": as peças jogadas no centro, o parceiro
 * em frente, os adversários dos lados e a mão do jogador embaixo, com as jogadas possíveis
 * destacadas. Com a peça na mão (arrastada ou à espera da ponta), a mesa mostra encaixes
 * tracejados onde ela pode entrar. Joga-se clicando na peça (e no encaixe, se ela couber nas
 * duas pontas), arrastando a peça para a mesa ou só pelo teclado. Soltar a peça entre as outras
 * da mão (ou Shift com as setas) muda a ordem dela, só neste navegador.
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
  offlineIds,
  onAbandon,
  onCancelMatch,
  onSendMessage,
  messageCoolingDown = false,
  messages = {},
  messageAnnouncement = "",
}: MatchTableProps) {
  const { match, round, hand, recentMoves } = data;
  const [choosing, setChoosing] = useState<Tile | null>(null);
  const [drag, setDrag] = useState<DragState | null>(null);
  const [confirmAbandon, setConfirmAbandon] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const firstSide = useRef<HTMLButtonElement>(null);
  const handList = useRef<HTMLUListElement>(null);
  // Depois de soltar a peça arrastada, o navegador ainda dispara um clique nela: ignora.
  const skipClick = useRef(false);
  const dragging = drag?.active ? drag.tile : null;
  const [savedOrder, saveOrder] = useHandOrder(round.id);
  // A mão na ordem escolhida pelo jogador; `hand` segue na ordem do servidor para as regras.
  const tiles = useMemo(() => (hand ? orderHand(hand, parseHandOrder(savedOrder)) : null), [hand, savedOrder]);
  const [orderAnnouncement, setOrderAnnouncement] = useState("");
  // Peça a focar de novo depois de mudar de lugar pelo teclado (o React move o nó e o foco se perde).
  const refocus = useRef<string | null>(null);

  const nameOf = (seat: Seat) => seatName(players, viewerId, seat);
  const viewerSeat = (players.find((p) => p.userId === viewerId)?.seat ?? 0) as Seat;
  const viewerTeam = teamOf(viewerSeat);
  const around = seatsAround(viewerSeat);
  const playing = round.status === "playing";
  // Na saída livre (depois de uma batida), qualquer um dos dois da dupla vencedora pode sair.
  const turnSeats = playing ? seatsToPlay(round) : [];
  const myTurn = turnSeats.includes(viewerSeat);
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
  // A mesa só reage à peça arrastada se ela puder ser jogada agora.
  const canDropOnBoard = myTurn && !pending && dragSides.length > 0;
  const over = drag?.active ? drag.over : null;
  const boardOver = canDropOnBoard && !isHandSlot(over) ? over : null;
  const handOver = isHandSlot(over) ? over : null;

  useEffect(() => {
    if (activeChoice) firstSide.current?.focus();
  }, [activeChoice]);

  useEffect(() => {
    if (!refocus.current || !handList.current) return;
    handList.current.querySelector<HTMLButtonElement>(`[data-tile="${refocus.current}"]`)?.focus();
    refocus.current = null;
  }, [tiles]);

  /** Muda a peça `from` da mão para a posição `to` e anuncia aos leitores de tela. */
  function reorder(from: number, to: number) {
    if (!tiles || from === to || to < 0 || to >= tiles.length) return;
    saveOrder(moveItem(tiles, from, to));
    setOrderAnnouncement(`${tileName(tiles[from])} na posição ${to + 1} de ${tiles.length}.`);
  }

  function organize() {
    if (!tiles) return;
    saveOrder(sortHand(tiles));
    setOrderAnnouncement("Mão organizada: buchas juntas e as outras peças pelo número.");
  }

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
    setDrag(null);
    onPlay(tile, side);
  }

  /** Peça solta na mesa: numa ponta, ou em qualquer lugar dela (`null`). */
  function dropOnBoard(tile: Tile, side: Side | null) {
    if (!hand || !myTurn || pending) return;
    const sides = sidesFor(hand, round.board, tile);
    if (side && sides.includes(side)) play(tile, side);
    else if (sides.length === 1) play(tile, sides[0]);
    else if (sides.length === 2) setChoosing(tile);
  }

  function handlePointerDown(tile: Tile, event: PointerEvent<HTMLButtonElement>) {
    if (event.button !== 0 || drag) return;
    // Segura o ponteiro: os movimentos chegam aqui mesmo com o dedo fora da peça.
    event.currentTarget.setPointerCapture?.(event.pointerId);
    setDrag({
      tile,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      dx: 0,
      dy: 0,
      active: false,
      over: null,
    });
  }

  function handlePointerMove(event: PointerEvent<HTMLButtonElement>) {
    if (!drag || event.pointerId !== drag.pointerId) return;
    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;
    const active = drag.active || Math.hypot(dx, dy) > DRAG_THRESHOLD;
    setDrag({
      ...drag,
      dx,
      dy,
      active,
      over: active ? dropTargetAt(event.clientX, event.clientY, event.currentTarget) : null,
    });
  }

  function handlePointerEnd(event: PointerEvent<HTMLButtonElement>) {
    if (!drag || event.pointerId !== drag.pointerId) return;
    setDrag(null);
    if (!drag.active) return;
    skipClick.current = true;
    if (event.type !== "pointerup") return;
    const target = dropTargetAt(event.clientX, event.clientY, event.currentTarget);
    if (isHandSlot(target)) {
      const from = tiles?.findIndex((tile) => sameTile(tile, drag.tile)) ?? -1;
      if (from >= 0) reorder(from, dropIndex(from, target.index, target.after));
    } else if (target !== null) {
      dropOnBoard(drag.tile, target === "board" ? null : target);
    }
  }

  /** Setas para andar pelas peças da mão; com Shift, a peça focada muda de lugar. */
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
    if (event.shiftKey) {
      refocus.current = buttons[current].dataset.tile ?? null;
      reorder(current, current + step);
      return;
    }
    buttons[(current + step + buttons.length) % buttons.length].focus();
  }

  function sideButton(
    tile: Tile,
    side: Side,
    [left, right]: readonly [number, number],
    ref?: RefObject<HTMLButtonElement | null>,
  ) {
    return (
      <button
        key={side}
        ref={ref}
        type="button"
        onClick={() => play(tile, side)}
        className={`h-11 flex-1 rounded-lg border border-table-accent bg-mustard/15 px-2 text-[14px] font-semibold whitespace-nowrap sm:text-[15px] text-table-accent hover:bg-mustard/25 ${focusRing}`}
      >
        Na ponta do {side === "left" ? left : right}
      </button>
    );
  }

  function isOffline(s: Seat) {
    const player = players.find((p) => p.seat === s);
    return player !== undefined && (offlineIds?.has(player.userId) ?? false);
  }

  function messageOf(s: Seat) {
    const player = players.find((p) => p.seat === s);
    return player ? messages[player.userId] : undefined;
  }

  function seat(position: Exclude<SeatPosition, "bottom">) {
    const s = around[position];
    return (
      <SeatPanel
        key={position}
        name={nameOf(s)}
        team={teamOf(s)}
        teamLabel={teamOf(s) === viewerTeam ? "nós" : "eles"}
        tileCount={round.tileCounts[s] ?? 0}
        isTurn={turnSeats.includes(s)}
        secondsLeft={secondsLeft}
        turnTime={turnTime}
        passed={passes.includes(s)}
        disconnected={isOffline(s)}
        message={messageOf(s)}
        className={AREA[position]}
      />
    );
  }

  const turnText =
    turnSeats.length > 1
      ? myTurn
        ? `Você ou ${nameOf(turnSeats.find((s) => s !== viewerSeat) ?? round.currentSeat)} pode sair`
        : `${nameOf(turnSeats[0])} ou ${nameOf(turnSeats[1])} pode sair`
      : myTurn
        ? "É a sua vez"
        : `Vez de ${nameOf(round.currentSeat)}`;
  const openingText =
    round.board.tiles.length === 0 && opening ? `, saindo com a ${tileName(opening).toLowerCase()}` : "";

  return (
    <div className="relative flex w-full min-w-0 flex-1 flex-col gap-3 px-4 py-5 text-table-text sm:gap-4 sm:px-8 sm:py-8">
      <header className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <h1 className="font-wonk font-display text-2xl leading-tight font-black">Rodada {round.number}</h1>
            {/* Depois de trancados seguidos a rodada vale mais (2x, 4x...). */}
            {round.multiplier > 1 ? (
              <span className="rounded-full bg-mustard px-2.5 py-0.5 text-[13px] font-bold text-ink">
                Esta rodada vale {multiplierLabel(round.multiplier)}
              </span>
            ) : null}
          </div>
          <p role="status" className="text-[14px] text-table-muted">
            {turnText}
            {openingText}.
          </p>
        </div>
        {/* Em telas bem estreitas, os botões descem para baixo do placar em vez de espremê-lo. */}
        <div className="flex flex-wrap items-center justify-end gap-1.5 sm:gap-2">
          <Scoreboard score={match.score} viewerTeam={viewerTeam} targetScore={targetScore} compact />
          {onSendMessage ? (
            <QuickMessageMenu onSend={onSendMessage} coolingDown={messageCoolingDown} />
          ) : null}
          {onOpenAppearance ? (
            <IconButton
              label="Aparência"
              icon={<PaletteIcon />}
              onClick={onOpenAppearance}
              aria-haspopup="dialog"
            />
          ) : null}
          {onCancelMatch ? (
            <IconButton
              label="Cancelar partida"
              icon={<CancelIcon />}
              tone="danger"
              onClick={() => setConfirmCancel(true)}
              aria-haspopup="dialog"
            />
          ) : null}
          {onAbandon ? (
            <IconButton
              label="Abandonar"
              icon={<FlagIcon />}
              tone="danger"
              onClick={() => setConfirmAbandon(true)}
              aria-haspopup="dialog"
            />
          ) : null}
        </div>
      </header>

      <p aria-live="polite" className="sr-only">
        {passes.length > 0 ? `${passes.map(nameOf).join(", ")} passou.` : ""}
      </p>
      <p aria-live="polite" className="sr-only">
        {messageAnnouncement}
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
              dragging={canDropOnBoard}
              over={boardOver}
              tileStyle={tileStyle}
            />
          </div>
          {recentMoves.length > 0 ? (
            <ol aria-label="Últimas jogadas" className="flex flex-col items-center gap-0.5 text-[13px] text-table-muted">
              {recentMoves.slice(0, LOG_SIZE).map((move, index) => {
                const line = describeMove(move, nameOf(move.seat), viewerSeat);
                return (
                  <li
                    key={move.id}
                    data-partner={line.partner || undefined}
                    className={`flex items-center gap-1.5 ${index === 0 ? "text-table-text" : "opacity-70"} ${
                      line.partner ? "font-bold" : ""
                    }`}
                  >
                    {line.text}
                    {line.tile ? (
                      <DominoTile
                        tile={line.tile}
                        orientation="horizontal"
                        size={11}
                        variant={tileStyle}
                        label={tilePips(line.tile)}
                      />
                    ) : null}
                  </li>
                );
              })}
            </ol>
          ) : null}
        </section>
      </div>

      <section aria-labelledby="hand-title" className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <h2 id="hand-title" className="text-[14px] font-semibold text-table-text">
              Sua mão
            </h2>
            {tiles && tiles.length > 1 ? (
              <button
                type="button"
                onClick={organize}
                title="Buchas juntas e as outras peças pelo número"
                className={`h-8 rounded-md border border-table-text/25 px-2.5 text-[13px] text-table-text transition hover:border-table-text/50 ${focusRing}`}
              >
                Organizar
              </button>
            ) : null}
          </div>
          <SeatPanel
            name="Você"
            team={viewerTeam}
            teamLabel="nós"
            tileCount={hand?.length ?? 0}
            isTurn={myTurn}
            secondsLeft={secondsLeft}
            turnTime={turnTime}
            passed={passes.includes(viewerSeat)}
            showTiles={false}
            message={messages[viewerId]}
            messagePlacement="above"
            className="w-44 sm:w-60"
          />
        </div>

        <p id="hand-hint" className="sr-only">
          Para mudar a ordem, arraste a peça entre as outras ou use Shift com as setas.
        </p>
        <p aria-live="polite" className="sr-only">
          {orderAnnouncement}
        </p>

        {hand && tiles ? (
          <ul
            ref={handList}
            data-hand
            onKeyDown={moveFocus}
            aria-label={`${hand.length} ${hand.length === 1 ? "peça" : "peças"}`}
            aria-describedby="hand-hint"
            // Sem seleção de texto nem menu de toque longo ao segurar as peças no celular.
            className="flex flex-wrap justify-center gap-1.5 pt-2 select-none [-webkit-touch-callout:none] sm:gap-2"
          >
            {tiles.map((tile, index) => {
              const playable = myTurn && !pending && sidesFor(hand, round.board, tile).length > 0;
              const selected = activeChoice !== null && sameTile(activeChoice, tile);
              const held = drag !== null && drag.active && sameTile(drag.tile, tile);
              const marker = !held && handOver?.index === index ? (handOver.after ? "after" : "before") : null;
              return (
                <li key={tileLabel(tile)} data-hand-index={index} className="relative">
                  {/* Onde a peça arrastada vai entrar na mão. */}
                  {marker ? (
                    <span
                      aria-hidden
                      className={`absolute top-1 bottom-0 z-10 w-1 rounded-full bg-mustard ${
                        marker === "after" ? "-right-[5px]" : "-left-[5px]"
                      }`}
                    />
                  ) : null}
                  <button
                    type="button"
                    data-tile={tileLabel(tile)}
                    aria-label={tileName(tile)}
                    aria-disabled={!playable}
                    aria-pressed={selected}
                    title={playable ? undefined : "Não dá para jogar esta peça agora"}
                    // Toda peça pode ser arrastada para mudar de lugar na mão; só as jogáveis entram na mesa.
                    onPointerDown={(event) => handlePointerDown(tile, event)}
                    onPointerMove={handlePointerMove}
                    onPointerUp={handlePointerEnd}
                    onPointerCancel={handlePointerEnd}
                    onClick={() => {
                      if (skipClick.current) {
                        skipClick.current = false;
                        return;
                      }
                      if (playable) choose(tile);
                    }}
                    style={
                      held
                        ? { transform: `translate(${drag.dx}px, ${drag.dy}px)`, transition: "none" }
                        : undefined
                    }
                    // `touch-none`: o dedo arrasta a peça em vez de rolar a página.
                    className={`block cursor-grab touch-none rounded-[6px] transition ${focusRing} ${
                      playable
                        ? `drop-shadow-[0_0_6px_rgb(226_182_100/0.7)] hover:-translate-y-2 ${
                            selected ? "-translate-y-3" : "-translate-y-1"
                          }`
                        : myTurn
                          ? "opacity-45"
                          : "opacity-80"
                    } ${held ? "relative z-20 cursor-grabbing" : ""}`}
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
            {/* Uma ponta de cada lado e o "Cancelar" no meio, longe dos dois. */}
            {sideButton(activeChoice, choiceSides[0], ends, firstSide)}
            <button
              type="button"
              onClick={() => setChoosing(null)}
              className={`h-11 rounded-lg border border-table-text/25 px-3 text-[14px] text-table-text sm:text-[15px] hover:border-table-text/50 ${focusRing}`}
            >
              Cancelar
            </button>
            {sideButton(activeChoice, choiceSides[1], ends)}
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

      {onAbandon ? (
        <ConfirmDialog
          open={confirmAbandon}
          title="Abandonar a partida?"
          description="Sua dupla perde por W.O. e a mesa é encerrada para todos."
          confirmLabel="Abandonar"
          onCancel={() => setConfirmAbandon(false)}
          onConfirm={() => {
            setConfirmAbandon(false);
            onAbandon();
          }}
        />
      ) : null}

      {onCancelMatch ? (
        <CancelMatchDialog
          open={confirmCancel}
          onClose={() => setConfirmCancel(false)}
          onChoose={(mode) => {
            setConfirmCancel(false);
            onCancelMatch(mode);
          }}
        />
      ) : null}
    </div>
  );
}
