import { ClockIcon, TrophyIcon } from "@/app/_components/icons";
import { describeRules, type HouseRules } from "@/lib/room/waiting-room";

/**
 * Regras da casa numa linha só, com ícones (troféu 4, relógio 30 s), para quem não é
 * anfitrião (só leitura). O texto completo fica para os leitores de tela.
 */
export function RulesSummary({ rules }: { rules: HouseRules }) {
  const [scoreText, timeText] = describeRules(rules);
  return (
    <section aria-labelledby="rules-summary-title" className="mt-3">
      <h2 id="rules-summary-title" className="sr-only">
        Regras da casa
      </h2>
      <ul className="flex flex-wrap items-center gap-x-5 gap-y-1 text-[16px] font-semibold text-cream">
        <li className="flex items-center gap-1.5" title={scoreText}>
          <TrophyIcon size={18} className="text-mustard" />
          <span aria-hidden>{rules.targetScore}</span>
          <span className="sr-only">{scoreText}</span>
        </li>
        <li className="flex items-center gap-1.5" title={timeText}>
          <ClockIcon size={18} className="text-mustard" />
          <span aria-hidden>{rules.turnTime === null ? "Livre" : `${rules.turnTime} s`}</span>
          <span className="sr-only">{timeText}</span>
        </li>
      </ul>
      <p className="mt-1 text-[13px] text-sage">Regras definidas pelo anfitrião.</p>
    </section>
  );
}
