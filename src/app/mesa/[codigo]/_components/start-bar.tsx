import type { StartStatus } from "@/lib/room/waiting-room";

type StartBarProps = {
  status: StartStatus;
  isHost: boolean;
  isReady: boolean;
  onToggleReady: () => void;
  onStart: () => void;
};

const focusRing =
  "focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cream";

/**
 * Rodapé: estado da mesa, "Estou pronto" (só quem não é anfitrião) e "Iniciar partida" (só
 * o anfitrião, para quem clicar em iniciar já é estar pronto).
 */
export function StartBar({ status, isHost, isReady, onToggleReady, onStart }: StartBarProps) {
  const reasonId = "start-reason";

  return (
    <section
      aria-label="Início da partida"
      className="flex flex-col gap-6 border-t border-felt-rule/50 pt-6 lg:flex-row lg:items-start lg:justify-between"
    >
      <div>
        <h2 className="font-wonk font-display text-[27px] leading-[1.25] font-black text-cream">
          {status.headline}
        </h2>
        <p className="mt-2.5 text-sm text-sage">{status.hint}</p>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
        {!isHost && (
          <button
            type="button"
            aria-pressed={isReady}
            onClick={onToggleReady}
            className={`h-[60px] shrink-0 rounded-[9px] border px-6 text-[17px] font-bold transition-colors sm:w-[200px] ${focusRing} ${
              isReady
                ? "border-mustard bg-mustard/15 text-mustard hover:bg-mustard/25"
                : "border-field-border-soft bg-field text-cream hover:border-mustard"
            }`}
          >
            {isReady ? "Não estou pronto" : "Estou pronto"}
          </button>
        )}

        <div className="flex flex-col sm:w-[300px]">
          {isHost && (
            <button
              type="button"
              onClick={onStart}
              disabled={!status.canStart}
              aria-describedby={reasonId}
              className={`h-[60px] rounded-[9px] text-[17px] font-bold transition ${focusRing} enabled:bg-mustard enabled:text-ink enabled:shadow-[0_5px_0_0_rgb(10_26_15/0.3)] enabled:hover:brightness-105 enabled:active:translate-y-[3px] enabled:active:shadow-[0_2px_0_0_rgb(10_26_15/0.3)] disabled:cursor-not-allowed disabled:bg-button-off disabled:text-button-off-text`}
            >
              Iniciar partida
            </button>
          )}
          <p
            id={reasonId}
            className={`text-center text-xs text-sage ${isHost ? "mt-3" : "sm:flex sm:h-[60px] sm:items-center sm:justify-center"}`}
          >
            {status.reason}
          </p>
        </div>
      </div>
    </section>
  );
}
