import type { ReactNode } from "react";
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
};

/** Área de um time, com a ocupação e as vagas livres. */
export function TeamSlot({
  team,
  label,
  capacity,
  occupied,
  isDropTarget = false,
  children,
}: TeamSlotProps) {
  const headingId = `team-${team}-label`;
  const free = Math.max(0, capacity - occupied);

  return (
    <section
      aria-labelledby={headingId}
      data-team={team}
      className={`rounded-[10px] bg-field/40 px-2 pt-4 pb-4 transition-shadow sm:px-2.5 ${
        isDropTarget ? "ring-2 ring-mustard ring-offset-2 ring-offset-felt" : ""
      }`}
    >
      <div className="flex items-center justify-between px-1.5 text-[11px] sm:px-1.5">
        <h3 id={headingId} className="font-bold text-mustard uppercase">
          {label}
        </h3>
        <p className="font-medium text-sage">
          <span className="sr-only">Ocupação: </span>
          {occupied} / {capacity}
        </p>
      </div>

      <ul className="mt-5 flex flex-col gap-[11px]">
        {children}
        {Array.from({ length: free }, (_, index) => (
          <li
            key={`free-${index}`}
            className={`flex min-h-[74px] flex-col items-center justify-center gap-1.5 rounded-[7px] border border-dashed px-2 text-center text-sage transition-colors ${
              isDropTarget ? "border-mustard bg-mustard/10" : "border-slot-border"
            }`}
          >
            <span className="text-[15px] font-medium">Lugar livre</span>
            <span className="text-[10px]">Arraste um jogador para cá</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
