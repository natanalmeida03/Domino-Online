import type { MatchScore, Team } from "@/lib/game";
import { scoreFor } from "@/lib/match/match-view";

type ScoreboardProps = {
  score: MatchScore;
  viewerTeam: Team;
  targetScore: number;
  /** Versão menor, para o canto da mesa. */
  compact?: boolean;
};

/** Placar da partida do ponto de vista do jogador: Nós × Eles. */
export function Scoreboard({ score, viewerTeam, targetScore, compact = false }: ScoreboardProps) {
  const { us, them } = scoreFor(score, viewerTeam);
  return (
    <section
      aria-label={`Placar: nós ${us}, eles ${them}. Vence quem fizer ${targetScore}.`}
      className={`flex items-center justify-center rounded-lg border border-cream/15 text-cream ${
        compact ? "gap-2 bg-table-panel px-3 py-1" : "gap-4 bg-table-panel-strong px-4 py-2"
      }`}
    >
      <span className="text-[13px] tracking-wide text-sage uppercase">Nós</span>
      <span className={`font-display font-black tabular-nums ${compact ? "text-xl" : "text-2xl"}`}>
        {us} <span className="text-sage">×</span> {them}
      </span>
      <span className="text-[13px] tracking-wide text-sage uppercase">Eles</span>
      <span className="text-[12px] text-sage">· até {targetScore}</span>
    </section>
  );
}
