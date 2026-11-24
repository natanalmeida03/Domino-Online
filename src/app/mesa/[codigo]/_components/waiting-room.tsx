"use client";

import { useRef, useState, type PointerEvent } from "react";
import { BOT_LEVEL_LABELS, BOT_LEVELS, DEFAULT_BOT_LEVEL, type BotLevel } from "@/lib/game/bot";
import {
  canAddBot,
  canChangeFormat,
  canMovePlayer,
  canRemovePlayer,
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

export type WaitingRoomProps = {
  room: WaitingRoomState;
  /** Jogador que está vendo a tela. */
  viewerId: string;
  onMovePlayer: (userId: string, team: Team) => void;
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
};

const MOVE_HINT_ID = "move-player-hint";

function teamLabel(team: Team, format: Rules["format"]) {
  return `${format === "pairs" ? "Time" : "Lado"} ${team + 1}`;
}

/** Tela da sala de espera (`/mesa/[codigo]` no estado `waiting`). */
export function WaitingRoom({
  room,
  viewerId,
  onMovePlayer,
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

  function moveTo(player: RoomPlayer, team: Team) {
    if (canDrop(player, team)) onMovePlayer(player.userId, team);
  }

  /** Time sob o ponteiro, ignorando o próprio cartão arrastado. */
  function teamAt(x: number, y: number, userId: string): Team | null {
    const card = cards.current.get(userId);
    const elements = document.elementsFromPoint?.(x, y) ?? [];
    for (const element of elements) {
      if (card?.contains(element)) continue;
      const slot = element.closest<HTMLElement>("[data-team]");
      if (slot) return Number(slot.dataset.team) as Team;
    }
    return null;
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
    });
  }

  function handleDragMove(event: PointerEvent<HTMLButtonElement>) {
    if (!drag) return;
    setDrag({
      ...drag,
      dx: event.clientX - drag.startX,
      dy: event.clientY - drag.startY,
      overTeam: teamAt(event.clientX, event.clientY, drag.userId),
    });
  }

  function handleDragEnd(player: RoomPlayer, event: PointerEvent<HTMLButtonElement>) {
    if (!drag) return;
    setDrag(null);
    if (event.type !== "pointerup") return;
    const team = teamAt(event.clientX, event.clientY, player.userId);
    if (team !== null) moveTo(player, team);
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
  const blockedFormats = (["pairs", "solo"] as const).filter(
    (format) => format !== rules.format && !canChangeFormat(players, format),
  );

  return (
    <div className="relative mx-auto flex w-full max-w-[1364px] flex-1 flex-col px-6 pt-6 pb-10 sm:px-11 sm:pt-9 sm:pb-[60px]">
      <RoomHeader onOpenAppearance={() => setAppearanceOpen(true)} onLeave={onLeave} />

      <div className="mx-auto mt-10 flex w-full max-w-[1108px] flex-1 flex-col lg:mt-[49px]">
        <InviteCard roomName={room.name} code={room.code} visibility={room.visibility} />

        <div className="mt-14 flex flex-col gap-16 lg:mt-[35px] lg:flex-row lg:justify-between lg:gap-10">
          <section aria-labelledby="players-title" className="lg:w-[560px]">
            <div className="flex items-baseline justify-between gap-4">
              <h2
                id="players-title"
                className="font-wonk font-display text-2xl leading-[1.25] font-black text-cream"
              >
                À mesa
              </h2>
              <p className="text-[13px] font-medium text-sage">
                {players.length} de {maxPlayersFor(rules.format)} jogadores
              </p>
            </div>

            <div className="mt-[34px] grid grid-cols-2 gap-3 sm:gap-5">
              {TEAMS.map((team) => {
                const teamPlayers = playersOfTeam(players, team);
                return (
                  <TeamSlot
                    key={team}
                    team={team}
                    label={teamLabel(team, rules.format)}
                    capacity={teamCapacity(rules.format)}
                    occupied={teamPlayers.length}
                    isDropTarget={
                      !!draggedPlayer && drag?.overTeam === team && canDrop(draggedPlayer, team)
                    }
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

            <p id={MOVE_HINT_ID} className="mt-7 text-[11px] text-sage">
              Arraste pelo puxador para mudar o time de um jogador.
              {isHost && onAddBot ? " Lugares vazios podem ser preenchidos com bots." : null}
              <span className="sr-only">
                {" "}
                No teclado, use as setas ou Enter no puxador, ou o menu de ações do jogador.
              </span>
            </p>
            <p aria-live="polite" role="status" className="sr-only">
              {announcement}
            </p>
          </section>

          <div className="lg:w-[440px]">
            {isHost ? (
              <HouseRules rules={rules} blockedFormats={blockedFormats} onChange={onRulesChange} />
            ) : (
              <RulesSummary rules={rules} />
            )}
          </div>
        </div>

        <div className="mt-14 lg:mt-[70px]">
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
