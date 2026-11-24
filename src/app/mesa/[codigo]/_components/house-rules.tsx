"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { MinusIcon, PlusIcon } from "@/app/_components/icons";
import {
  clampTargetScore,
  TARGET_SCORE_MAX,
  TARGET_SCORE_MIN,
  type HouseRules as Rules,
  type TurnTime,
} from "@/lib/room/waiting-room";
import { OptionGroup, type Option } from "./option-group";

type HouseRulesProps = {
  rules: Rules;
  onChange: (rules: Rules) => void;
};

const TURN_TIME_OPTIONS: readonly Option<TurnTime>[] = [
  { value: 30, label: "30 s" },
  { value: 60, label: "60 s" },
  { value: null, label: "Livre" },
];

/** Espera entre o último clique no − / + e o envio dos pontos. */
const SCORE_DEBOUNCE_MS = 400;

const stepButton =
  "flex size-11 flex-none items-center justify-center rounded-md text-cream transition-colors enabled:hover:bg-felt-card disabled:opacity-35 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-mustard";

function RuleRow({ labelId, label, children }: { labelId: string; label: ReactNode; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <p id={labelId} className="text-[14px] font-medium text-cream-soft">
        {label}
      </p>
      {children}
    </div>
  );
}

/**
 * "Regras da casa" editáveis: pontos para vencer (− 4 +) e tempo por jogada. A partida é
 * sempre em duplas, então não há escolha de formato. Só o anfitrião vê este bloco; os demais
 * veem o resumo de `RulesSummary`.
 */
export function HouseRules({ rules, onChange }: HouseRulesProps) {
  const id = useId();
  // O número muda na hora a cada clique; só o valor final vai para o servidor.
  const [draft, setDraft] = useState<number | null>(null);
  const [seen, setSeen] = useState(rules.targetScore);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  if (rules.targetScore !== seen) {
    setSeen(rules.targetScore);
    if (draft === rules.targetScore) setDraft(null);
  }
  const score = draft ?? rules.targetScore;

  useEffect(() => () => clearTimeout(timer.current), []);

  function setScore(next: number) {
    const value = clampTargetScore(next);
    if (value === score) return;
    setDraft(value);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      if (value !== rules.targetScore) onChange({ ...rules, targetScore: value });
      else setDraft(null);
    }, SCORE_DEBOUNCE_MS);
  }

  return (
    <section aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`} className="text-[15px] font-semibold text-cream">
        Regras da casa
      </h2>

      <div className="mt-4 flex flex-col gap-5 rounded-2xl border border-cream/10 bg-ink/20 p-4">
        <RuleRow labelId={`${id}-score`} label="Pontos para vencer">
          <div
            role="group"
            aria-labelledby={`${id}-score`}
            className="flex h-11 items-center rounded-lg bg-field"
          >
            <button
              type="button"
              aria-label="Menos pontos"
              disabled={score <= TARGET_SCORE_MIN}
              onClick={() => setScore(score - 1)}
              className={stepButton}
            >
              <MinusIcon size={18} />
            </button>
            <output
              aria-live="polite"
              className="flex-1 text-center text-[15px] font-semibold text-cream tabular-nums"
            >
              {score} {score === 1 ? "ponto" : "pontos"}
            </output>
            <button
              type="button"
              aria-label="Mais pontos"
              disabled={score >= TARGET_SCORE_MAX}
              onClick={() => setScore(score + 1)}
              className={stepButton}
            >
              <PlusIcon size={18} />
            </button>
          </div>
        </RuleRow>

        <RuleRow labelId={`${id}-time`} label="Tempo por jogada">
          <OptionGroup
            labelledBy={`${id}-time`}
            value={rules.turnTime}
            options={TURN_TIME_OPTIONS}
            onChange={(turnTime) => onChange({ ...rules, turnTime })}
          />
        </RuleRow>
      </div>
    </section>
  );
}
