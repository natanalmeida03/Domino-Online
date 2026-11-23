"use client";

import { useState } from "react";
import type { SeatedPlayer } from "@/app/_actions/room-view";
import { canPlay, teamOf, type Seat, type Side, type Tile } from "@/lib/game";
import { passesSinceLastPlay, seatName, sidesFor, tileLabel } from "@/lib/match/match-view";
import type { PlayerRound } from "@/lib/match/player-round";
import { Scoreboard } from "./scoreboard";

type MatchTableProps = {
  data: PlayerRound;
  players: readonly SeatedPlayer[];
  viewerId: string;
  targetScore: number;
  /** Segundos que faltam na vez, ou `null` no tempo livre. */
  secondsLeft: number | null;
  /** Uma jogada do jogador está sendo enviada. */
  pending: boolean;
  error: string | null;
  onPlay: (tile: Tile, side: Side) => void;
  onPass: () => void;
};

const focusRing =
  "outline-none focus-visible:ring-2 focus-visible:ring-mustard focus-visible:ring-offset-2 focus-visible:ring-offset-ink";

/**
 * Mesa da rodada em andamento: placar, de quem é a vez (com o tempo), as peças na mesa, quantas
 * peças cada um tem e a mão do jogador, com as jogadas possíveis destacadas. Provisória até a
 * mesa desenhada (#17).
 */
export function MatchTable({
  data,
  players,
  viewerId,
  targetScore,
  secondsLeft,
  pending,
  error,
  onPlay,
  onPass,
}: MatchTableProps) {
  const { match, round, hand, recentMoves } = data;
  const [choosing, setChoosing] = useState<Tile | null>(null);

  const nameOf = (seat: Seat) => seatName(players, viewerId, seat);
  const viewerSeat = players.find((p) => p.userId === viewerId)?.seat as Seat | undefined;
  const viewerTeam = teamOf(viewerSeat ?? 0);
  const myTurn = round.status === "playing" && viewerSeat === round.currentSeat;
  const mustPass = myTurn && hand !== null && !canPlay(hand, round.board);
  const opening = round.board.openingTile;
  const passes = passesSinceLastPlay(recentMoves);

  function choose(tile: Tile) {
    if (!hand) return;
    const sides = sidesFor(hand, round.board, tile);
    if (sides.length === 1) {
      setChoosing(null);
      onPlay(tile, sides[0]);
    } else if (sides.length === 2) {
      setChoosing(tile);
    }
  }

  return (
    <div className="relative m-auto flex w-full max-w-[460px] flex-col gap-6 px-6 py-8 text-cream">
      <Scoreboard score={match.score} viewerTeam={viewerTeam} targetScore={targetScore} />

      <header className="text-center">
        <h1 className="font-wonk font-display text-3xl leading-tight font-black">
          Rodada {round.number}
        </h1>
        <p role="status" className="mt-2 text-[15px] text-sage">
          {myTurn ? "É a sua vez" : `Vez de ${nameOf(round.currentSeat)}`}
          {round.board.tiles.length === 0 && opening ? `, saindo com o ${tileLabel(opening)}.` : "."}
          {secondsLeft !== null && round.status === "playing" ? (
            <span className={secondsLeft <= 5 ? "text-mustard" : undefined}> {secondsLeft}s</span>
          ) : null}
        </p>
        <p aria-live="polite" className="mt-1 min-h-5 text-[14px] text-mustard">
          {passes.length > 0 ? `${passes.map(nameOf).join(", ")} passou.` : ""}
        </p>
      </header>

      <section aria-labelledby="board-title">
        <h2 id="board-title" className="text-[13px] font-medium tracking-wide text-sage uppercase">
          Mesa
        </h2>
        {round.board.tiles.length === 0 ? (
          <p className="mt-2 text-[15px] text-sage">Nenhuma peça na mesa ainda.</p>
        ) : (
          <ol className="mt-2 flex flex-wrap gap-1" aria-label={`${round.board.tiles.length} peças na mesa`}>
            {round.board.tiles.map((tile, index) => (
              <li
                key={index}
                className="rounded border border-cream/30 bg-cream/90 px-2 py-1 font-mono text-[14px] font-bold text-ink"
              >
                {tileLabel(tile)}
              </li>
            ))}
          </ol>
        )}
      </section>

      <section aria-labelledby="players-title">
        <h2 id="players-title" className="text-[13px] font-medium tracking-wide text-sage uppercase">
          Jogadores
        </h2>
        <ul className="mt-2 divide-y divide-cream/10 rounded-lg border border-cream/15 bg-field/60">
          {([0, 1, 2, 3] as const).map((seat) => (
            <li key={seat} className="flex items-center justify-between px-4 py-2 text-[15px]">
              <span>
                {nameOf(seat)}{" "}
                <span className="text-sage">· {teamOf(seat) === viewerTeam ? "nós" : "eles"}</span>
              </span>
              <span>
                {round.tileCounts[seat] ?? 0} {round.tileCounts[seat] === 1 ? "peça" : "peças"}
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="hand-title">
        <h2 id="hand-title" className="text-[13px] font-medium tracking-wide text-sage uppercase">
          Sua mão
        </h2>
        {hand ? (
          <ul className="mt-2 flex flex-wrap gap-2" aria-label={`${hand.length} peças`}>
            {hand.map((tile) => {
              const playable = myTurn && sidesFor(hand, round.board, tile).length > 0;
              return (
                <li key={tileLabel(tile)}>
                  <button
                    type="button"
                    disabled={!playable || pending}
                    onClick={() => choose(tile)}
                    aria-label={playable ? `Jogar ${tileLabel(tile)}` : tileLabel(tile)}
                    className={`rounded-md border px-3 py-2 font-mono text-[15px] font-bold transition ${focusRing} ${
                      playable
                        ? "border-mustard bg-cream text-ink shadow-[0_3px_0_0_rgb(10_26_15/0.3)] hover:brightness-105"
                        : "border-cream/30 bg-cream/60 text-ink/70"
                    }`}
                  >
                    {tileLabel(tile)}
                  </button>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="mt-2 text-[15px] text-sage">Você não recebeu peças nesta rodada.</p>
        )}

        {choosing && myTurn ? (
          <div className="mt-3 flex gap-2" role="group" aria-label={`Onde jogar o ${tileLabel(choosing)}`}>
            {(["left", "right"] as const).map((side) => (
              <button
                key={side}
                type="button"
                disabled={pending}
                onClick={() => {
                  setChoosing(null);
                  onPlay(choosing, side);
                }}
                className={`h-11 flex-1 rounded-lg border border-mustard bg-mustard/15 text-[15px] font-semibold text-mustard hover:bg-mustard/25 ${focusRing}`}
              >
                {side === "left" ? "Na ponta esquerda" : "Na ponta direita"}
              </button>
            ))}
          </div>
        ) : null}

        {mustPass ? (
          <button
            type="button"
            disabled={pending}
            onClick={onPass}
            className={`mt-3 h-11 w-full rounded-lg border border-field-border-soft bg-field text-[15px] font-semibold text-cream hover:border-mustard ${focusRing}`}
          >
            Passar a vez
          </button>
        ) : null}

        {error ? (
          <p role="alert" className="mt-3 text-[14px] text-mustard">
            {error}
          </p>
        ) : null}
      </section>
    </div>
  );
}
