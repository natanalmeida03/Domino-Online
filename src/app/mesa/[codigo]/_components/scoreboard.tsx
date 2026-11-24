import { TEAM_COLORS } from "@/app/_components/team-colors";
import type { MatchScore, Team } from "@/lib/game";
import { scoreFor } from "@/lib/match/match-view";

type ScoreboardProps = {
  score: MatchScore;
  viewerTeam: Team;
  targetScore: number;
  /** Versão menor, para o canto da mesa. */
  compact?: boolean;
};

/** Placar da partida do ponto de vista do jogador: Nós × Eles, cada lado na cor da dupla. */
export function Scoreboard({ score, viewerTeam, targetScore, compact = false }: ScoreboardProps) {
  const { us, them } = scoreFor(score, viewerTeam);
  const ours = TEAM_COLORS[viewerTeam].text;
  const theirs = TEAM_COLORS[viewerTeam === 0 ? 1 : 0].text;
  return (
    <section
      aria-label={`Placar: nós ${us}, eles ${them}. Vence quem fizer ${targetScore}.`}
      className={`flex flex-none items-center justify-center rounded-xl whitespace-nowrap border border-cream/15 text-cream ${
        compact ? "h-11 gap-1.5 bg-table-panel px-2.5 sm:gap-2 sm:px-3" : "gap-4 bg-table-panel-strong px-4 py-2"
      }`}
    >
      <span className={`text-[13px] font-bold tracking-wide uppercase ${ours}`}>Nós</span>
      <span className={`font-display font-black tabular-nums ${compact ? "text-xl" : "text-3xl"}`}>
        <span className={ours}>{us}</span> <span className="text-sage">×</span>{" "}
        <span className={theirs}>{them}</span>
      </span>
      <span className={`text-[13px] font-bold tracking-wide uppercase ${theirs}`}>Eles</span>
      <span className="text-[13px] text-cream-soft">· até {targetScore}</span>
    </section>
  );
}
