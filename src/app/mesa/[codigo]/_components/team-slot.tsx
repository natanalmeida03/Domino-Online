import type { ReactNode } from "react";
import { PlusIcon } from "@/app/_components/icons";
import { TEAM_COLORS } from "@/app/_components/team-colors";
import type { Team } from "@/lib/room/waiting-room";

type TeamSlotProps = {
  team: Team;
  label: string;
  capacity: number;
  occupied: number;
  /** Um jogador está sendo arrastado sobre este time e pode ser solto aqui. */
  isDropTarget?: boolean;
  /** Cartões dos jogadores (`<li>`). */
  children: ReactNode;
  /** Compartilha o convite para alguém ocupar o lugar livre. */
  onInvite?: () => void;
  /** Coloca um bot no lugar livre (só o anfitrião recebe). */
  onAddBot?: () => void;
};

const chip =
  "inline-flex h-9 items-center gap-1 rounded-full border px-3 text-[13px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-mustard";

/** Área de um time, na cor da dupla, com a ocupação e as vagas livres. */
export function TeamSlot({
  team,
  label,
  capacity,
  occupied,
  isDropTarget = false,
  children,
  onInvite,
  onAddBot,
}: TeamSlotProps) {
  const headingId = `team-${team}-label`;
  const free = Math.max(0, capacity - occupied);
  const color = TEAM_COLORS[team];

  return (
    <section
      aria-labelledby={headingId}
      data-team={team}
      className={`rounded-2xl border-t-[3px] bg-ink/20 px-2.5 pt-3 pb-2.5 transition-shadow ${color.border} ${
        isDropTarget ? "ring-2 ring-mustard ring-offset-2 ring-offset-felt" : ""
      }`}
    >
      <div className="flex items-center justify-between px-1.5 text-[13px]">
        <h3 id={headingId} className={`font-bold tracking-wide uppercase ${color.text}`}>
          {label}
        </h3>
        <p className="font-medium text-cream-soft">
          <span className="sr-only">Ocupação: </span>
          {occupied} / {capacity}
        </p>
      </div>

      <ul className="mt-3 flex flex-col gap-2">
        {children}
        {Array.from({ length: free }, (_, index) => (
          <li
            key={`free-${index}`}
            className={`flex min-h-16 flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 transition-colors ${
              isDropTarget ? "border-mustard bg-mustard/10" : "border-cream/10"
            }`}
          >
            <span className="text-[14px] text-sage">
              {isDropTarget ? "Solte aqui" : "Lugar livre"}
            </span>
            <span className="flex gap-1.5">
              {onInvite ? (
                <button
                  type="button"
                  onClick={onInvite}
                  aria-label="Convidar jogador"
                  className={`${chip} border-cream/20 text-cream hover:border-mustard hover:text-mustard`}
                >
                  <PlusIcon size={14} />
                  Convidar
                </button>
              ) : null}
              {onAddBot ? (
                <button
                  type="button"
                  onClick={onAddBot}
                  aria-label={`Adicionar bot ao ${label.toLowerCase()}`}
                  className={`${chip} border-mustard/60 text-mustard hover:bg-mustard/15`}
                >
                  <PlusIcon size={14} />
                  Bot
                </button>
              ) : null}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
