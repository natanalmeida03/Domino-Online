"use client";

import { useId } from "react";

export type Option<T> = {
  value: T;
  label: string;
  disabled?: boolean;
  /** Explica por que a opção está desabilitada. */
  title?: string;
};

type OptionGroupProps<T> = {
  /** id do rótulo visível do grupo. */
  labelledBy: string;
  describedBy?: string;
  value: T;
  options: readonly Option<T>[];
  onChange: (value: T) => void;
  /** Somente leitura: mostra a escolha, mas não deixa alterar. */
  disabled?: boolean;
  className?: string;
};

/** Seletor segmentado ("30 s | 60 s | Livre"), feito com rádios nativos. */
export function OptionGroup<T>({
  labelledBy,
  describedBy,
  value,
  options,
  onChange,
  disabled = false,
  className = "",
}: OptionGroupProps<T>) {
  const name = useId();

  return (
    <div
      role="radiogroup"
      aria-labelledby={labelledBy}
      aria-describedby={describedBy}
      aria-disabled={disabled || undefined}
      className={`flex h-11 rounded-lg bg-field p-[3px] ${className}`}
    >
      {options.map((option, index) => (
        <label key={index} className="relative flex min-w-0 flex-1" title={option.title}>
          <input
            type="radio"
            name={name}
            value={index}
            checked={option.value === value}
            disabled={disabled || option.disabled}
            onChange={() => {
              if (!disabled && !option.disabled) onChange(option.value);
            }}
            className="peer sr-only"
          />
          <span className="flex flex-1 cursor-pointer items-center justify-center rounded-md px-2 text-center text-[14px] font-medium text-cream-soft transition-colors peer-checked:bg-mustard peer-checked:font-bold peer-checked:text-ink peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-mustard peer-disabled:cursor-default peer-[:disabled:not(:checked)]:opacity-50 peer-[:enabled:not(:checked)]:hover:text-cream">
            {option.label}
          </span>
        </label>
      ))}
    </div>
  );
}
