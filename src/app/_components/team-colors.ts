import type { Team } from "@/lib/game";

/**
 * Cor fixa de cada dupla, igual para todos os jogadores: o time 1 é dourado e o time 2,
 * terracota. As classes ficam escritas por inteiro para o Tailwind encontrar.
 */
export const TEAM_COLORS: Readonly<Record<Team, { text: string; bg: string; border: string }>> = {
  0: { text: "text-team-a", bg: "bg-team-a", border: "border-team-a" },
  1: { text: "text-team-b", bg: "bg-team-b", border: "border-team-b" },
};
