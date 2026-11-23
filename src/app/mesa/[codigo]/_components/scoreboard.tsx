import type { MatchScore, Team } from "@/lib/game";
import { scoreFor } from "@/lib/match/match-view";

type ScoreboardProps = {
  score: MatchScore;
  viewerTeam: Team;
  targetScore: number;
};

/** Placar da partida do ponto de vista do jogador: Nós × Eles. */
export function Scoreboard({ score, viewerTeam, targetScore }: ScoreboardProps) {
  const { us, them } = scoreFor(score, viewerTeam);
  return (
    <section
      aria-label={`Placar: nós ${us}, eles ${them}. Vence quem fizer ${targetScore}.`}
      className="flex items-center justify-center gap-4 rounded-lg border border-cream/15 bg-field/60 px-4 py-2 text-cream"
    >
      <span className="text-[13px] tracking-wide text-sage uppercase">Nós</span>
      <span className="font-display text-2xl font-black tabular-nums">
        {us} <span className="text-sage">×</span> {them}
      </span>
      <span className="text-[13px] tracking-wide text-sage uppercase">Eles</span>
      <span className="text-[12px] text-sage">· até {targetScore}</span>
    </section>
  );
}
