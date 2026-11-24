import { describeRules, type HouseRules } from "@/lib/room/waiting-room";

/** Resumo compacto das regras da casa, para quem não é anfitrião (só leitura). */
export function RulesSummary({ rules }: { rules: HouseRules }) {
  return (
    <section aria-labelledby="rules-summary-title">
      <h2 id="rules-summary-title" className="text-[13px] font-medium text-sage">
        Regras da casa
      </h2>
      <ul className="mt-3 flex flex-wrap gap-2">
        {describeRules(rules).map((rule) => (
          <li
            key={rule}
            className="rounded-full border border-field-border-soft bg-field px-3 py-1.5 text-xs font-semibold text-cream"
          >
            {rule}
          </li>
        ))}
      </ul>
      <p className="mt-3 text-[11px] text-sage">Definidas pelo anfitrião.</p>
    </section>
  );
}
