import type { SeatedPlayer } from "@/app/_actions/room-view";
import { nextRoundMultiplier, teamOf, type Seat, type Team } from "@/lib/game";
import {
  describeRoundEnd,
  multiplierLabel,
  pointsLabel,
  seatName,
  tileLabel,
} from "@/lib/match/match-view";
import type { PublicRound } from "@/lib/match/player-round";

type RoundSummaryProps = {
  round: PublicRound;
  players: readonly SeatedPlayer[];
  viewerId: string;
  viewerTeam: Team;
  /** id do título, para quem usa o resumo dentro de um modal. */
  titleId?: string;
};

/** Como a rodada pontuou: quem ganhou e quanto, ou, no trancado, quanto vale a próxima. */
function describeResult(round: PublicRound, viewerTeam: Team): string {
  if (round.endReason === "blocked" || round.winnerTeam === null) {
    const next = nextRoundMultiplier("blocked", round.multiplier);
    return `Ninguém pontuou. A próxima vale ${multiplierLabel(next)}.`;
  }
  const points = pointsLabel(round.points);
  const worth = round.multiplier > 1 ? ` (rodada valendo ${multiplierLabel(round.multiplier)})` : "";
  return round.winnerTeam === viewerTeam
    ? `Nós ganhamos ${points}${worth}.`
    : `Eles ganharam ${points}${worth}.`;
}

/** Resumo da rodada encerrada: como terminou, quem pontuou e as peças que sobraram. */
export function RoundSummary({ round, players, viewerId, viewerTeam, titleId }: RoundSummaryProps) {
  const winner = describeResult(round, viewerTeam);
  const winnerName =
    round.endReason === "domino" && round.winnerSeat !== null
      ? seatName(players, viewerId, round.winnerSeat)
      : null;

  return (
    <section aria-labelledby={titleId} className="flex flex-col gap-4 text-cream">
      <header className="text-center">
        <p className="text-[13px] font-semibold tracking-wide text-cream-soft uppercase">Fim da rodada {round.number}</p>
        <h2 id={titleId} className="mt-1 text-[18px] leading-tight font-semibold">
          {describeRoundEnd(round)}
        </h2>
        <p className="mt-1 text-[15px] text-sage">
          {winnerName ? `${winnerName === "Você" ? "Você bateu" : `${winnerName} bateu`}. ` : ""}
          {winner}
        </p>
      </header>

      {round.finalHands ? (
        <ul aria-label="Peças que sobraram" className="divide-y divide-cream/10 rounded-lg border border-cream/15 bg-table-panel-strong">
          {round.finalHands.map((tiles, index) => {
            const seat = index as Seat;
            return (
              <li key={seat} className="flex items-center justify-between gap-3 px-4 py-2 text-[15px]">
                <span>
                  {seatName(players, viewerId, seat)}{" "}
                  <span className="text-sage">· {teamOf(seat) === viewerTeam ? "nós" : "eles"}</span>
                </span>
                <span className="font-mono text-[14px]">
                  {tiles.length === 0 ? "sem peças" : tiles.map(tileLabel).join(" ")}
                </span>
              </li>
            );
          })}
        </ul>
      ) : null}
    </section>
  );
}
