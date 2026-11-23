"use client";

import { useId, useState, type ReactNode } from "react";
import {
  clampTargetScore,
  maxPlayersFor,
  TARGET_SCORE_MAX,
  TARGET_SCORE_MIN,
  type GameFormat,
  type HouseRules as Rules,
  type TurnTime,
} from "@/lib/room/waiting-room";
import { OptionGroup, type Option } from "./option-group";

type HouseRulesProps = {
  rules: Rules;
  /** Só o anfitrião altera as regras. */
  editable: boolean;
  /** Formatos em que os jogadores sentados não cabem. */
  blockedFormats?: readonly GameFormat[];
  onChange: (rules: Rules) => void;
};

const TURN_TIME_OPTIONS: readonly Option<TurnTime>[] = [
  { value: 30, label: "30 s" },
  { value: 60, label: "60 s" },
  { value: null, label: "Livre" },
];

function RuleRow({
  labelId,
  hintId,
  label,
  hint,
  children,
}: {
  labelId: string;
  hintId: string;
  label: ReactNode;
  hint: string;
  children: ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-4">
      <div className="min-w-0">
        <p id={labelId} className="text-[14px] font-medium text-cream">
          {label}
        </p>
        <p id={hintId} className="mt-1.5 text-[11px] text-sage">
          {hint}
        </p>
      </div>
      <div className="w-[170px] shrink-0 sm:w-[258px]">{children}</div>
    </div>
  );
}

/** "Regras da casa": formato, pontos para vencer e tempo por jogada. */
export function HouseRules({ rules, editable, blockedFormats = [], onChange }: HouseRulesProps) {
  const id = useId();
  const [scoreDraft, setScoreDraft] = useState<string | null>(null);

  const formatOptions: Option<GameFormat>[] = [
    { value: "pairs", label: "Em duplas" },
    {
      value: "solo",
      label: "Individual",
      disabled: blockedFormats.includes("solo"),
      title: blockedFormats.includes("solo")
        ? "Para jogar individual, deixe no máximo 1 jogador em cada time."
        : undefined,
    },
  ];

  function commitScore(raw: string) {
    setScoreDraft(null);
    const score = clampTargetScore(Number(raw));
    if (score !== rules.targetScore) onChange({ ...rules, targetScore: score });
  }

  return (
    <section aria-labelledby={`${id}-title`}>
      <h2
        id={`${id}-title`}
        className="font-wonk font-display text-2xl leading-[1.25] font-black text-cream"
      >
        Regras da casa
      </h2>

      <div className="mt-10 flex flex-col gap-[51px]">
        <RuleRow
          labelId={`${id}-format`}
          hintId={`${id}-format-hint`}
          label="Formato"
          hint={`${maxPlayersFor(rules.format)} jogadores`}
        >
          <OptionGroup
            labelledBy={`${id}-format`}
            describedBy={`${id}-format-hint`}
            value={rules.format}
            options={formatOptions}
            disabled={!editable}
            onChange={(format) => onChange({ ...rules, format })}
          />
        </RuleRow>

        <RuleRow
          labelId={`${id}-score`}
          hintId={`${id}-score-hint`}
          label={<label htmlFor={`${id}-score-input`}>Pontos para vencer</label>}
          hint="Escolha a quantidade"
        >
          <div className="flex h-11 items-center rounded-lg border border-field-border bg-field pr-[21px] pl-4 transition-colors focus-within:border-mustard focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-mustard">
            <input
              id={`${id}-score-input`}
              type="number"
              inputMode="numeric"
              min={TARGET_SCORE_MIN}
              max={TARGET_SCORE_MAX}
              step={1}
              readOnly={!editable}
              aria-describedby={`${id}-score-hint`}
              value={scoreDraft ?? String(rules.targetScore)}
              onChange={(event) => setScoreDraft(event.target.value)}
              onBlur={(event) => commitScore(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") commitScore(event.currentTarget.value);
              }}
              className="w-full min-w-0 [appearance:textfield] bg-transparent text-[21px] font-semibold text-cream outline-none read-only:cursor-default [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
            />
            <span aria-hidden className="shrink-0 text-xs text-sage">
              pontos
            </span>
          </div>
        </RuleRow>

        <RuleRow
          labelId={`${id}-time`}
          hintId={`${id}-time-hint`}
          label="Tempo por jogada"
          hint="A cada turno"
        >
          <OptionGroup
            labelledBy={`${id}-time`}
            describedBy={`${id}-time-hint`}
            value={rules.turnTime}
            options={TURN_TIME_OPTIONS}
            disabled={!editable}
            onChange={(turnTime) => onChange({ ...rules, turnTime })}
          />
        </RuleRow>
      </div>

      {!editable && (
        <p className="mt-[35px] text-[11px] text-sage">Só o anfitrião pode alterar as regras.</p>
      )}
    </section>
  );
}
