import { DominoTile } from "@/app/_components/domino-tile";

type SeatPanelProps = {
  name: string;
  /** "nós" (a dupla do jogador) ou "eles". */
  teamLabel: "nós" | "eles";
  tileCount: number;
  isTurn: boolean;
  /** Segundos que faltam na vez (só aparece na vez deste lugar). */
  secondsLeft: number | null;
  /** Segundos por jogada, para a barra do tempo; `null` no tempo livre. */
  turnTime: number | null;
  passed: boolean;
  /** Mostra as peças viradas (os outros jogadores); o próprio jogador já vê a mão. */
  showTiles?: boolean;
  className?: string;
};

/** Jogador em volta da mesa: nome, dupla, peças viradas, vez, tempo e aviso de "Passou". */
export function SeatPanel({
  name,
  teamLabel,
  tileCount,
  isTurn,
  secondsLeft,
  turnTime,
  passed,
  showTiles = true,
  className = "",
}: SeatPanelProps) {
  const countLabel = `${tileCount} ${tileCount === 1 ? "peça" : "peças"}`;
  const timed = isTurn && secondsLeft !== null;
  const fraction = timed && turnTime ? Math.max(0, Math.min(1, secondsLeft / turnTime)) : null;

  return (
    <section
      // O texto do painel fica claro em qualquer mesa: o fundo é sempre escuro.
      aria-label={`${name}, ${teamLabel}: ${countLabel}${isTurn ? ", na vez" : ""}${passed ? ", passou" : ""}`}
      data-turn={isTurn || undefined}
      className={`relative flex min-w-0 flex-col gap-1.5 rounded-xl border px-2.5 py-2 text-cream transition sm:px-3 ${
        isTurn
          ? "border-mustard bg-ink/80 shadow-[0_0_0_3px_rgb(226_182_100/0.25)]"
          : "border-cream/15 bg-table-panel"
      } ${className}`}
    >
      <div aria-hidden className="flex min-w-0 items-center gap-2">
        <span
          className={`hidden size-7 flex-none place-items-center sm:grid rounded-full font-display text-[14px] font-black ${
            teamLabel === "nós" ? "bg-mustard text-ink" : "bg-cream/85 text-ink"
          }`}
        >
          {name.charAt(0).toUpperCase()}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[14px] leading-tight font-semibold">{name}</span>
          <span className="block truncate text-[11px] leading-tight text-sage">
            {teamLabel} · {countLabel}
          </span>
        </span>
        {timed ? (
          <span
            className={`flex-none font-mono text-[13px] font-bold tabular-nums ${
              secondsLeft <= 5 ? "animate-pulse text-danger" : "text-mustard"
            }`}
          >
            {secondsLeft}s
          </span>
        ) : isTurn ? (
          <span className="flex-none text-[11px] font-semibold text-mustard">na vez</span>
        ) : null}
      </div>

      {showTiles && tileCount > 0 ? (
        <div aria-hidden className="flex flex-wrap gap-0.5">
          {Array.from({ length: tileCount }, (_, index) => (
            <DominoTile key={index} faceDown size={7} />
          ))}
        </div>
      ) : null}

      {fraction !== null ? (
        <div aria-hidden className="h-1 overflow-hidden rounded-full bg-cream/15">
          <div
            className={`h-full rounded-full transition-[width] duration-1000 ease-linear ${
              secondsLeft !== null && secondsLeft <= 5 ? "bg-danger" : "bg-mustard"
            }`}
            style={{ width: `${fraction * 100}%` }}
          />
        </div>
      ) : null}

      {passed ? (
        <span
          aria-hidden
          className="absolute -top-2.5 right-2 rounded-full bg-mustard px-2 py-0.5 text-[11px] font-bold text-ink shadow"
        >
          Passou
        </span>
      ) : null}
    </section>
  );
}
