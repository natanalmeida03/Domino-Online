import Link from "next/link";
import type { ButtonHTMLAttributes, ReactNode } from "react";

/** Aparência dos botões só com ícone: quadrado de 44 px, com borda discreta. */
const iconButtonBase =
  "inline-flex size-11 flex-none items-center justify-center rounded-xl border transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mustard disabled:opacity-50";

const TONES = {
  default: "border-cream/20 bg-ink/25 text-cream hover:border-mustard hover:text-mustard",
  danger: "border-cream/20 bg-ink/25 text-cream hover:border-danger hover:text-danger",
  primary: "border-mustard bg-mustard text-ink hover:brightness-105",
} as const;

export const iconButtonClass = `${iconButtonBase} ${TONES.default}`;

type IconButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "aria-label" | "children"> & {
  /** Nome do botão: vira o `aria-label` e a dica (`title`) ao passar o mouse. */
  label: string;
  icon: ReactNode;
  /** `danger`: ação destrutiva (realce vermelho); `primary`: ação principal (dourado cheio). */
  tone?: keyof typeof TONES;
};

/** Botão só com ícone, com nome acessível e dica ao passar o mouse. */
export function IconButton({
  label,
  icon,
  tone = "default",
  className = "",
  type = "button",
  ...props
}: IconButtonProps) {
  const look = `${iconButtonBase} ${TONES[tone]}`;
  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      className={`${look} ${className}`}
      {...props}
    >
      {icon}
    </button>
  );
}

/** Link só com ícone, com o mesmo visual do `IconButton`. */
export function IconLink({ href, label, icon }: { href: string; label: string; icon: ReactNode }) {
  return (
    <Link href={href} aria-label={label} title={label} className={iconButtonClass}>
      {icon}
    </Link>
  );
}
