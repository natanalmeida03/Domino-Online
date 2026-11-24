"use client";

import { useRef, useState, type PointerEvent } from "react";
import { BOT_LEVEL_LABELS, BOT_LEVELS, DEFAULT_BOT_LEVEL, type BotLevel } from "@/lib/game/bot";
import {
  canAddBot,
  canMovePlayer,
  canRemovePlayer,
  canSwapPlayers,
  describePlayerChanges,
  getStartStatus,
  hasFreeSeat,
  maxPlayersFor,
  playersOfTeam,
  TEAMS,
  teamCapacity,
  type HouseRules as Rules,
  type RoomPlayer,
  type Team,
  type WaitingRoomState,
} from "@/lib/room/waiting-room";
import { useAppearance } from "@/app/_components/use-appearance";
import { AppearanceDialog } from "./appearance-dialog";
import { ConfirmDialog } from "./confirm-dialog";
import { HouseRules } from "./house-rules";
import { InviteCard } from "./invite-card";
import { PlayerCard, type PlayerAction } from "./player-card";
import { RoomHeader } from "./room-header";
import { RulesSummary } from "./rules-summary";
import { StartBar } from "./start-bar";
import { TeamSlot } from "./team-slot";
import { useInvite } from "./use-invite";

export type WaitingRoomProps = {
  room: WaitingRoomState;
  /** Jogador que está vendo a tela. */
  viewerId: string;
  onMovePlayer: (userId: string, team: Team) => void;
  /** O anfitrião troca dois jogadores de times diferentes de lugar. */
  onSwapPlayers?: (userId: string, otherId: string) => void;
  onRemovePlayer: (userId: string) => void;
  onToggleReady: () => void;
  onRulesChange: (rules: Rules) => void;
  onStart: () => void;
  onLeave: () => void;
  /** O anfitrião coloca um bot no lugar livre do time. */
  onAddBot?: (team: Team, level: BotLevel) => void;
  /** O anfitrião muda o nível de um bot (pela chave do bot). */
  onSetBotLevel?: (userId: string, level: BotLevel) => void;
};

type DragState = {
  userId: string;
  startX: number;
  startY: number;
  dx: number;
  dy: number;
  overTeam: Team | null;
  /** Cartão de outro jogador sob o ponteiro. */
  overPlayerId: string | null;
};

/** O que acontece ao soltar um jogador: troca com outro ou vai para a vaga livre. */
type Drop = { kind: "swap"; otherId: string } | { kind: "move"; team: Team };

type DropPoint = { team: Team | null; playerId: string | null };

const MOVE_HINT_ID = "move-player-hint";

function teamLabel(team: Team, format: Rules["format"]) {
  return `${format === "pairs" ? "Time" : "Lado"} ${team + 1}`;
}

/** Tela da sala de espera (`/mesa/[codigo]` no estado `waiting`). */
export function WaitingRoom({
  room,
  viewerId,
  onMovePlayer,
  onSwapPlayers,
  onRemovePlayer,
  onToggleReady,
  onRulesChange,
  onStart,
  onLeave,
  onAddBot,
  onSetBotLevel,
}: WaitingRoomProps) {
  const { players, rules } = room;
  const isHost = viewerId === room.hostId;
  const viewer = players.find((player) => player.userId === viewerId);
  const status = getStartStatus(room, viewerId);
  const invite = useInvite(room.code);

  const [appearanceOpen, setAppearanceOpen] = useState(false);
  // Salva no navegador: a partida usa a mesma escolha.
  const [appearance, setAppearance] = useAppearance();
  const [pendingRemoval, setPendingRemoval] = useState<RoomPlayer | null>(null);
  const [drag, setDrag] = useState<DragState | null>(null);
  const cards = useRef(new Map<string, HTMLLIElement>());

  // Anuncia (aria-live) quem entrou, saiu, trocou de time ou ficou pronto.
  const [previousPlayers, setPreviousPlayers] = useState(players);
  const [announcement, setAnnouncement] = useState("");
  if (previousPlayers !== players) {
    setPreviousPlayers(players);
    const changes = describePlayerChanges(previousPlayers, players, viewerId);
    if (changes.length > 0) setAnnouncement(changes.join(" "));
  }

  function nameOf(player: RoomPlayer) {
    return player.userId === viewerId ? "Você" : player.name;
  }

  function canDrop(player: RoomPlayer, team: Team) {
    return player.team !== team && hasFreeSeat(players, team, rules.format);
  }

  function canSwap(player: RoomPlayer, other: RoomPlayer) {
    return !!onSwapPlayers && canSwapPlayers(room, viewerId, player.userId, other.userId);
  }

  function moveTo(player: RoomPlayer, team: Team) {
    if (canDrop(player, team)) onMovePlayer(player.userId, team);
  }

  function swapWith(player: RoomPlayer, other: RoomPlayer) {
    if (canSwap(player, other)) onSwapPlayers?.(player.userId, other.userId);
  }

  /**
   * Resultado de soltar o jogador no ponto: em cima de outro jogador, troca os dois (só o
   * anfitrião); senão, vai para a vaga livre do time.
   */
  function dropFor(player: RoomPlayer, point: DropPoint): Drop | null {
    const other = point.playerId ? players.find((p) => p.userId === point.playerId) : undefined;
    if (other && canSwap(player, other)) return { kind: "swap", otherId: other.userId };
    if (point.team !== null && canDrop(player, point.team)) return { kind: "move", team: point.team };
    return null;
  }

  /** Cartão e time sob o ponteiro, ignorando o próprio cartão arrastado. */
  function dropPointAt(x: number, y: number, userId: string): DropPoint {
    const card = cards.current.get(userId);
    const elements = document.elementsFromPoint?.(x, y) ?? [];
    let playerId: string | null = null;
    for (const element of elements) {
      if (card?.contains(element)) continue;
      playerId ??= element.closest<HTMLElement>("[data-player]")?.dataset.player ?? null;
      const slot = element.closest<HTMLElement>("[data-team]");
      if (slot) return { team: Number(slot.dataset.team) as Team, playerId };
    }
    return { team: null, playerId };
  }

  function handleDragStart(player: RoomPlayer, event: PointerEvent<HTMLButtonElement>) {
    if (event.button !== 0) return;
    event.currentTarget.setPointerCapture?.(event.pointerId);
    setDrag({
      userId: player.userId,
      startX: event.clientX,
      startY: event.clientY,
      dx: 0,
      dy: 0,
      overTeam: player.team,
      overPlayerId: null,
    });
  }

  function handleDragMove(event: PointerEvent<HTMLButtonElement>) {
    if (!drag) return;
    const point = dropPointAt(event.clientX, event.clientY, drag.userId);
    setDrag({
      ...drag,
      dx: event.clientX - drag.startX,
      dy: event.clientY - drag.startY,
      overTeam: point.team,
      overPlayerId: point.playerId,
    });
  }

  function handleDragEnd(player: RoomPlayer, event: PointerEvent<HTMLButtonElement>) {
    if (!drag) return;
    setDrag(null);
    if (event.type !== "pointerup") return;
    const drop = dropFor(player, dropPointAt(event.clientX, event.clientY, player.userId));
    if (drop?.kind === "swap") onSwapPlayers?.(player.userId, drop.otherId);
    else if (drop?.kind === "move") onMovePlayer(player.userId, drop.team);
  }

  function actionsFor(player: RoomPlayer): PlayerAction[] {
    const actions: PlayerAction[] = [];
    const other: Team = player.team === 0 ? 1 : 0;
    if (canMovePlayer(room, viewerId, player.userId) && canDrop(player, other)) {
      actions.push({
        label: `Mover para o ${teamLabel(other, rules.format).toLowerCase()}`,
        onSelect: () => moveTo(player, other),
      });
    }
    for (const target of playersOfTeam(players, other)) {
      if (!canSwap(player, target)) continue;
      actions.push({
        label: `Trocar de lugar com ${nameOf(target)}`,
        onSelect: () => swapWith(player, target),
      });
    }
    const botLevel = player.botLevel;
    if (botLevel && isHost && onSetBotLevel) {
      for (const level of BOT_LEVELS) {
        if (level === botLevel) continue;
        actions.push({
          label: `Nível ${BOT_LEVEL_LABELS[level].toLowerCase()}`,
          onSelect: () => onSetBotLevel(player.userId, level),
        });
      }
    }
    if (canRemovePlayer(room, viewerId, player.userId)) {
      actions.push({
        label: botLevel ? "Remover bot" : "Remover da mesa",
        tone: "danger",
        // Bot sai na hora: dá para colocar outro com um clique.
        onSelect: () => (botLevel ? onRemovePlayer(player.userId) : setPendingRemoval(player)),
      });
    }
    return actions;
  }

  const draggedPlayer = drag ? players.find((player) => player.userId === drag.userId) : undefined;
  const drop =
    draggedPlayer && drag
      ? dropFor(draggedPlayer, { team: drag.overTeam, playerId: drag.overPlayerId })
      : null;

  return (
    <div className="relative mx-auto flex w-full max-w-[1200px] flex-1 flex-col px-5 pt-5 pb-40 sm:px-10 sm:pt-8 lg:pb-10">
      <RoomHeader onOpenAppearance={() => setAppearanceOpen(true)} onLeave={onLeave} />

      <div className="mx-auto mt-8 flex w-full max-w-[1040px] flex-1 flex-col lg:mt-10">
        <InviteCard roomName={room.name} visibility={room.visibility} invite={invite}>
          {isHost ? null : <RulesSummary rules={rules} />}
        </InviteCard>

        <div className="mt-10 flex flex-col gap-10 lg:mb-12 lg:flex-row lg:justify-between lg:gap-14">
          <section aria-labelledby="players-title" className="min-w-0 lg:flex-1">
            <div className="flex items-baseline justify-between gap-4">
              <h2 id="players-title" className="text-[15px] font-semibold text-cream">
                À mesa
              </h2>
              <p className="text-[14px] font-medium text-cream-soft">
                {players.length} de {maxPlayersFor(rules.format)} jogadores
              </p>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4">
              {TEAMS.map((team) => {
                const teamPlayers = playersOfTeam(players, team);
                return (
                  <TeamSlot
                    key={team}
                    team={team}
                    label={teamLabel(team, rules.format)}
                    capacity={teamCapacity(rules.format)}
                    occupied={teamPlayers.length}
                    isDropTarget={drop?.kind === "move" && drop.team === team}
                    onInvite={invite.share}
                    onAddBot={
                      onAddBot && canAddBot(room, viewerId, team)
                        ? () => onAddBot(team, DEFAULT_BOT_LEVEL)
                        : undefined
                    }
                  >
                    {teamPlayers.map((player) => {
                      const movable = canMovePlayer(room, viewerId, player.userId);
                      const isDragging = drag?.userId === player.userId;
                      return (
                        <PlayerCard
                          key={player.userId}
                          player={player}
                          displayName={nameOf(player)}
                          isHost={player.userId === room.hostId}
                          canMove={movable}
                          moveHintId={MOVE_HINT_ID}
                          onKeyboardMove={(target) => moveTo(player, target)}
                          actions={actionsFor(player)}
                          onDragStart={(event) => handleDragStart(player, event)}
                          onDragMove={handleDragMove}
                          onDragEnd={(event) => handleDragEnd(player, event)}
                          isDragging={isDragging}
                          isSwapTarget={drop?.kind === "swap" && drop.otherId === player.userId}
                          style={
                            isDragging && drag
                              ? { transform: `translate(${drag.dx}px, ${drag.dy}px)` }
                              : undefined
                          }
                          cardRef={(element) => {
                            if (element) cards.current.set(player.userId, element);
                            else cards.current.delete(player.userId);
                          }}
                        />
                      );
                    })}
                  </TeamSlot>
                );
              })}
            </div>

            <p id={MOVE_HINT_ID} className="mt-4 text-[13px] text-sage">
              Arraste pelo puxador para mudar o time de um jogador.
              {isHost && onSwapPlayers ? " Solte em cima de outro jogador para trocar os dois." : null}
              <span className="sr-only">
                {" "}
                No teclado, use as setas ou Enter no puxador, ou o menu de ações do jogador.
              </span>
            </p>
            <p aria-live="polite" role="status" className="sr-only">
              {announcement}
            </p>
          </section>

          {isHost ? (
            <div className="lg:w-[400px] lg:shrink-0">
              <HouseRules rules={rules} onChange={onRulesChange} />
            </div>
          ) : null}
        </div>

        <div className="lg:mt-auto lg:border-t lg:border-cream/10 lg:pt-2">
          <StartBar
            status={status}
            isHost={isHost}
            isReady={viewer?.isReady ?? false}
            onToggleReady={onToggleReady}
            onStart={onStart}
          />
        </div>
      </div>

      <AppearanceDialog
        open={appearanceOpen}
        current={appearance}
        onClose={() => setAppearanceOpen(false)}
        onApply={(next) => {
          setAppearance(next);
          setAppearanceOpen(false);
        }}
      />

      <ConfirmDialog
        open={pendingRemoval !== null}
        title={pendingRemoval ? `Remover ${pendingRemoval.name}?` : ""}
        description="O jogador sai da mesa e só volta se entrar de novo com o código."
        confirmLabel="Remover"
        onCancel={() => setPendingRemoval(null)}
        onConfirm={() => {
          if (pendingRemoval) onRemovePlayer(pendingRemoval.userId);
          setPendingRemoval(null);
        }}
      />
    </div>
  );
}
