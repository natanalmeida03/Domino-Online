import type { SeatedPlayer } from "@/app/_actions/room-view";
import type { Team } from "@/lib/game";
import { seatName } from "@/lib/match/match-view";
import type { PlayerRound } from "@/lib/match/player-round";
import { RoundSummary } from "./round-summary";
import { Scoreboard } from "./scoreboard";

type MatchResultProps = {
  data: PlayerRound;
  players: readonly SeatedPlayer[];
  viewerId: string;
  viewerTeam: Team;
  targetScore: number;
  /** O jogador já pediu a revanche e espera os outros. */
  waitingRematch: boolean;
  pending: boolean;
  error: string | null;
  onPlayAgain: () => void;
  onLeave: () => void;
};

const focusRing =
  "outline-none focus-visible:ring-2 focus-visible:ring-mustard focus-visible:ring-offset-2 focus-visible:ring-offset-ink";

/**
 * Fim da partida: vitória ou derrota, o placar final, a última rodada e a revanche. No W.O.
 * (alguém abandonou), a mesa já foi encerrada: não há revanche, só a volta ao início.
 */
export function MatchResult({
  data,
  players,
  viewerId,
  viewerTeam,
  targetScore,
  waitingRematch,
  pending,
  error,
  onPlayAgain,
  onLeave,
}: MatchResultProps) {
  const won = data.match.winnerTeam === viewerTeam;
  const { forfeitSeat } = data.match;
  const forfeit = forfeitSeat !== null;
  const quitter = forfeit ? seatName(players, viewerId, forfeitSeat) : null;
  const subtitle = forfeit
    ? `${won ? "Vitória" : "Derrota"} por W.O.: ${quitter === "Você" ? "você" : quitter} abandonou a partida.`
    : won
      ? "Sua dupla venceu a partida."
      : "A outra dupla venceu a partida.";
  const lastRound = data.round.status === "finished" ? data.round : data.previousRound;

  return (
    // Na mesa branca o resultado ganha um cartão escuro (`bg-table-card`); nas outras, é transparente.
    <div className="relative m-auto flex w-full max-w-[460px] flex-col gap-6 rounded-[20px] bg-table-card px-6 py-8 text-cream">

      <header className="text-center">
        <h1 className="font-wonk font-display text-4xl leading-tight font-black">
          {won ? "Vitória!" : "Derrota"}
        </h1>
        <p className="mt-2 text-[15px] text-sage">{subtitle}</p>
      </header>

      <Scoreboard score={data.match.score} viewerTeam={viewerTeam} targetScore={targetScore} />

      {lastRound ? (
        <RoundSummary round={lastRound} players={players} viewerId={viewerId} viewerTeam={viewerTeam} />
      ) : null}

      <div className="flex flex-col gap-3 sm:flex-row">
        {forfeit ? null : (
          <button
            type="button"
            onClick={onPlayAgain}
            disabled={pending || waitingRematch}
            className={`h-[52px] w-full rounded-xl text-[16px] font-bold transition sm:w-auto sm:flex-1 ${focusRing} enabled:bg-mustard enabled:text-ink enabled:hover:brightness-105 disabled:cursor-not-allowed disabled:bg-button-off disabled:text-button-off-text`}
          >
            Jogar de novo
          </button>
        )}
        <button
          type="button"
          onClick={onLeave}
          disabled={pending}
          className={`h-[52px] w-full rounded-xl border border-cream/30 text-[16px] sm:w-auto sm:flex-1 font-semibold text-cream transition-colors hover:border-mustard ${focusRing}`}
        >
          {forfeit ? "Voltar ao início" : "Sair da mesa"}
        </button>
      </div>
      <p role="status" className="min-h-5 text-center text-[14px] text-sage">
        {forfeit
          ? "A mesa foi encerrada."
          : waitingRematch
            ? "Aguardando os outros jogadores pedirem a revanche..."
            : ""}
      </p>
      {error ? (
        <p role="alert" className="text-center text-[14px] text-mustard">
          {error}
        </p>
      ) : null}
    </div>
  );
}
