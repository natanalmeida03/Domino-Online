"use client";

import Image from "next/image";
import { createPortal } from "react-dom";
import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
  type Ref,
} from "react";
import { BOT_LEVEL_LABELS } from "@/lib/game/bot";
import { CheckIcon } from "@/app/_components/icons";
import { TEAM_COLORS } from "@/app/_components/team-colors";
import { placeMenu, type MenuPlacement } from "./menu-position";
import type { RoomPlayer, Team } from "@/lib/room/waiting-room";

export type PlayerAction = {
  label: string;
  onSelect: () => void;
  tone?: "default" | "danger";
};

type PlayerCardProps = {
  player: RoomPlayer;
  /** Nome exibido ("Você" para o próprio jogador). */
  displayName: string;
  isHost: boolean;
  /** Pode arrastar o jogador para outro time. */
  canMove: boolean;
  /** id do texto com as instruções de arraste/teclado. */
  moveHintId?: string;
  /** Leva o jogador para um time pelo teclado (setas, Enter ou Espaço). */
  onKeyboardMove?: (team: Team) => void;
  /** Ações do menu do cartão (trocar de time, remover). */
  actions?: readonly PlayerAction[];
  onDragStart?: (event: PointerEvent<HTMLButtonElement>) => void;
  onDragMove?: (event: PointerEvent<HTMLButtonElement>) => void;
  onDragEnd?: (event: PointerEvent<HTMLButtonElement>) => void;
  isDragging?: boolean;
  /** Outro jogador está sendo arrastado sobre este cartão: soltar troca os dois. */
  isSwapTarget?: boolean;
  style?: CSSProperties;
  cardRef?: Ref<HTMLLIElement>;
};

const DOTS = Array.from({ length: 6 });

function HandleDots() {
  return (
    <span aria-hidden className="grid grid-cols-2 gap-[3px]">
      {DOTS.map((_, index) => (
        <Image key={index} src="/room/handle-dot.svg" alt="" width={3} height={3} unoptimized />
      ))}
    </span>
  );
}

function PlayerMenu({ playerName, actions }: { playerName: string; actions: readonly PlayerAction[] }) {
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLUListElement>(null);
  const [placement, setPlacement] = useState<MenuPlacement | null>(null);

  // O menu vai para um portal no <body> com posição fixa: assim abre por cima dos outros
  // cartões e das áreas dos times, sem ficar preso no empilhamento do cartão.
  useLayoutEffect(() => {
    if (!open) return;
    function updatePlacement() {
      const button = buttonRef.current;
      const menu = menuRef.current;
      if (!button || !menu) return;
      setPlacement(
        placeMenu(
          button.getBoundingClientRect(),
          { width: menu.offsetWidth, height: menu.offsetHeight },
          { width: window.innerWidth, height: window.innerHeight },
        ),
      );
    }
    updatePlacement();
    window.addEventListener("resize", updatePlacement);
    window.addEventListener("scroll", updatePlacement, true);
    return () => {
      window.removeEventListener("resize", updatePlacement);
      window.removeEventListener("scroll", updatePlacement, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    menuRef.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus({ preventScroll: true });

    function handlePointerDown(event: globalThis.PointerEvent) {
      const target = event.target as Node;
      if (!menuRef.current?.contains(target) && !buttonRef.current?.contains(target)) {
        setOpen(false);
      }
    }
    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, [open]);

  function close() {
    setOpen(false);
    buttonRef.current?.focus();
  }

  function handleMenuKeyDown(event: KeyboardEvent<HTMLUListElement>) {
    const items = Array.from(
      menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [],
    );
    const index = items.indexOf(document.activeElement as HTMLElement);
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      close();
    } else if (event.key === "ArrowDown") {
      event.preventDefault();
      items[(index + 1) % items.length]?.focus();
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      items[(index - 1 + items.length) % items.length]?.focus();
    } else if (event.key === "Tab") {
      // O menu fica no fim do <body>: volta o foco ao botão para o Tab seguir do cartão.
      close();
    }
  }

  return (
    <div className="absolute top-1/2 right-1.5 -translate-y-1/2">
      <button
        ref={buttonRef}
        type="button"
        aria-label={`Ações para ${playerName}`}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => {
          // Ao abrir, o menu fica escondido até ser medido e posicionado.
          setPlacement(null);
          setOpen((value) => !value);
        }}
        className="flex size-9 items-center justify-center rounded-md text-lg leading-none text-sage transition-colors hover:bg-field hover:text-cream focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-mustard"
      >
        <span aria-hidden>⋯</span>
      </button>
      {open &&
        createPortal(
          <ul
            ref={menuRef}
            id={menuId}
            role="menu"
            aria-label={`Ações para ${playerName}`}
            data-side={placement?.side}
            onKeyDown={handleMenuKeyDown}
            style={
              placement
                ? { top: placement.top, left: placement.left }
                : { top: 0, left: 0, visibility: "hidden" }
            }
            className="fixed z-50 w-max min-w-[160px] rounded-lg border border-field-border-soft bg-field p-1 shadow-[0_8px_24px_rgb(0_0_0/0.35)]"
          >
            {actions.map((action) => (
              <li key={action.label} role="none">
                <button
                  type="button"
                  role="menuitem"
                  tabIndex={-1}
                  onClick={() => {
                    // Devolve o foco ao botão do menu antes da ação (ex.: abrir um modal).
                    close();
                    action.onSelect();
                  }}
                  className={`block w-full rounded-md px-3 py-2 text-left text-[13px] font-medium transition-colors hover:bg-felt-card focus-visible:bg-felt-card focus-visible:outline-none ${
                    action.tone === "danger" ? "text-danger" : "text-cream"
                  }`}
                >
                  {action.label}
                </button>
              </li>
            ))}
          </ul>,
          document.body,
        )}
    </div>
  );
}

/** Cartão do jogador na mesa: puxador, avatar na cor do time, nome, papel, conexão e "Pronto". */
export function PlayerCard({
  player,
  displayName,
  isHost,
  canMove,
  moveHintId,
  onKeyboardMove,
  actions = [],
  onDragStart,
  onDragMove,
  onDragEnd,
  isDragging = false,
  isSwapTarget = false,
  style,
  cardRef,
}: PlayerCardProps) {
  const status = player.isConnected ? "Conectado" : "Desconectado";
  const meta = player.botLevel
    ? `Bot · ${BOT_LEVEL_LABELS[player.botLevel]}`
    : isHost
      ? `Anfitrião · ${status}`
      : status;

  function handleKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (!onKeyboardMove) return;
    const other: Team = player.team === 0 ? 1 : 0;
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      onKeyboardMove(0);
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      onKeyboardMove(1);
    } else if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      onKeyboardMove(other);
    }
  }

  const color = TEAM_COLORS[player.team];

  return (
    <li
      ref={cardRef}
      data-player={player.userId}
      style={style}
      className={`relative flex min-h-16 items-center gap-2 rounded-xl bg-felt-card py-2 pl-1 sm:gap-2.5 ${
        actions.length > 0 ? "pr-10" : "pr-3"
      } ${
        isDragging
          ? "z-20 shadow-[0_12px_28px_rgb(0_0_0/0.4)] ring-2 ring-mustard"
          : isSwapTarget
            ? "ring-2 ring-mustard ring-offset-2 ring-offset-felt transition-shadow"
            : "transition-shadow"
      }`}
    >
      {canMove ? (
        <button
          type="button"
          aria-label={`Mudar ${displayName} de time`}
          aria-describedby={moveHintId}
          onKeyDown={handleKeyDown}
          onPointerDown={onDragStart}
          onPointerMove={onDragMove}
          onPointerUp={onDragEnd}
          onPointerCancel={onDragEnd}
          className={`flex h-10 w-6 shrink-0 touch-none items-center justify-center rounded focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-mustard ${
            isDragging ? "cursor-grabbing" : "cursor-grab"
          }`}
        >
          <HandleDots />
        </button>
      ) : (
        <span className="flex h-10 w-6 shrink-0 items-center justify-center opacity-40">
          <HandleDots />
        </span>
      )}

      <span
        aria-hidden
        className={`relative grid size-9 flex-none place-items-center rounded-full font-display text-[16px] font-black text-ink ${color.bg}`}
      >
        {displayName.charAt(0).toUpperCase()}
        {player.isReady ? (
          <span className="absolute -right-1 -bottom-1 grid size-[18px] place-items-center rounded-full bg-ok text-ink ring-2 ring-felt-card">
            <CheckIcon size={12} strokeWidth={3} />
          </span>
        ) : null}
      </span>

      <div className="min-w-0 flex-1">
        <p className="truncate text-[16px] leading-tight font-semibold text-cream">{displayName}</p>
        <p className="mt-0.5 truncate text-[13px] text-sage">{meta}</p>
        {player.isReady ? <span className="sr-only">Pronto</span> : null}
      </div>

      {isSwapTarget ? (
        <span className="shrink-0 rounded-full bg-mustard/15 px-2 py-0.5 text-[12px] font-semibold text-mustard">
          Trocar
        </span>
      ) : null}

      {actions.length > 0 && <PlayerMenu playerName={displayName} actions={actions} />}
    </li>
  );
}
