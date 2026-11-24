import { TEAM_COLORS } from "@/app/_components/team-colors";
import type { Team } from "@/lib/game";

type SeatPanelProps = {
  name: string;
  /** Dupla do jogador, que dá a cor do avatar. */
  team: Team;
  /** "nós" (a dupla de quem está vendo) ou "eles". */
  teamLabel: "nós" | "eles";
  tileCount: number;
  isTurn: boolean;
  /** Segundos que faltam na vez (só aparece na vez deste lugar). */
  secondsLeft: number | null;
  /** Segundos por jogada, para a barra do tempo; `null` no tempo livre. */
  turnTime: number | null;
  passed: boolean;
  /** O jogador está com a mesa fechada (Presence): a vez dele vai no automático. */
  disconnected?: boolean;
  /** Mostra as peças viradas (os outros jogadores); o próprio jogador já vê a mão. */
  showTiles?: boolean;
  /** Mensagem rápida que o jogador acabou de mandar, mostrada num balão. */
  message?: string;
  /** Lado do balão: embaixo do painel (assentos em volta) ou em cima (o próprio jogador). */
  messagePlacement?: "below" | "above";
  className?: string;
};

/**
 * Jogador em volta da mesa: nome, dupla, peças viradas, vez, tempo, aviso de "Passou" e o
 * ícone de desconectado, e o balão da última mensagem rápida do jogador.
 */
export function SeatPanel({
  name,
  team,
  teamLabel,
  tileCount,
  isTurn,
  secondsLeft,
  turnTime,
  passed,
  disconnected = false,
  showTiles = true,
  message,
  messagePlacement = "below",
  className = "",
}: SeatPanelProps) {
  const countLabel = `${tileCount} ${tileCount === 1 ? "peça" : "peças"}`;
  const timed = isTurn && secondsLeft !== null;
  const fraction = timed && turnTime ? Math.max(0, Math.min(1, secondsLeft / turnTime)) : null;

  return (
    <section
      // O texto do painel fica claro em qualquer mesa: o fundo é sempre escuro.
      aria-label={`${name}, ${teamLabel}: ${countLabel}${isTurn ? ", na vez" : ""}${passed ? ", passou" : ""}${disconnected ? ", desconectado" : ""}`}
      data-turn={isTurn || undefined}
      className={`relative flex min-w-0 flex-col gap-1.5 rounded-xl border px-2.5 py-2 text-cream transition sm:px-3 ${
        isTurn
          ? "border-mustard bg-ink/80 shadow-[0_0_0_3px_rgb(226_182_100/0.25)]"
          : "border-cream/15 bg-table-panel"
      } ${className}`}
    >
      {/* No celular, sem espaço para o avatar, a cor da dupla vira uma faixa na lateral. */}
      <span
        aria-hidden
        className={`absolute top-2 bottom-2 left-0 w-1 rounded-r-full sm:hidden ${TEAM_COLORS[team].bg}`}
      />
      <div aria-hidden className="flex min-w-0 items-center gap-2">
        <span
          className={`hidden size-7 flex-none place-items-center rounded-full font-display text-[14px] font-black text-ink sm:grid ${TEAM_COLORS[team].bg}`}
        >
          {name.charAt(0).toUpperCase()}
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex min-w-0 items-center gap-1">
            <span className={`truncate text-[14px] leading-tight font-semibold ${disconnected ? "opacity-60" : ""}`}>
              {name}
            </span>
            {disconnected ? (
              <svg
                data-testid="disconnected-icon"
                viewBox="0 0 16 16"
                className="size-3.5 flex-none text-danger"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
              >
                <title>Desconectado</title>
                {/* Sinal de rede cortado. */}
                <path d="M1.5 6a9.5 9.5 0 0 1 13 0M4 8.7a6 6 0 0 1 8 0M6.5 11.3a2.4 2.4 0 0 1 3 0" />
                <path d="M2 2l12 12" />
              </svg>
            ) : null}
          </span>
          <span className="block truncate text-[13px] leading-tight text-cream-soft">
            {teamLabel}
            <span className="hidden sm:inline"> · {countLabel}</span>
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
          // No celular o painel é estreito: a borda dourada já marca a vez.
          <span className="hidden flex-none text-[13px] font-semibold text-mustard sm:inline">na vez</span>
        ) : null}
      </div>

      {showTiles && tileCount > 0 ? (
        // Peças viradas, em miniatura: blocos lisos, que continuam legíveis nesse tamanho.
        <div aria-hidden className="flex flex-wrap gap-[3px]">
          {Array.from({ length: tileCount }, (_, index) => (
            <span key={index} className="h-3.5 w-[7px] rounded-[2px] bg-brass/80" />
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
          className="absolute -top-2.5 right-2 rounded-full bg-mustard px-2 py-0.5 text-[13px] font-bold text-ink shadow"
        >
          Passou
        </span>
      ) : null}

      {message ? (
        // O texto do balão é anunciado pela mesa (região ao vivo); aqui é só visual.
        <span
          aria-hidden
          data-testid="quick-message-bubble"
          className={`pointer-events-none absolute left-1/2 z-20 w-max max-w-[220px] -translate-x-1/2 motion-safe:animate-bubble-in rounded-2xl bg-cream px-3 py-1.5 text-center text-[14px] font-semibold text-ink shadow-[0_6px_18px_rgb(0_0_0/0.35)] ${
            messagePlacement === "below" ? "top-full mt-2.5" : "bottom-full mb-2.5"
          }`}
        >
          {message}
          <span
            className={`absolute left-1/2 size-2.5 -translate-x-1/2 rotate-45 bg-cream ${
              messagePlacement === "below" ? "-top-1" : "-bottom-1"
            }`}
          />
        </span>
      ) : null}
    </section>
  );
}
