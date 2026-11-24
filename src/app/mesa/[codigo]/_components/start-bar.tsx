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

const primary = `h-14 w-full rounded-xl text-[17px] font-bold transition lg:w-[260px] ${focusRing} enabled:bg-mustard enabled:text-ink enabled:shadow-[0_4px_0_0_rgb(10_26_15/0.3)] enabled:hover:brightness-105 enabled:active:translate-y-[2px] enabled:active:shadow-[0_2px_0_0_rgb(10_26_15/0.3)] disabled:cursor-not-allowed disabled:bg-button-off disabled:text-button-off-text`;

const secondary = `h-14 w-full rounded-xl border border-cream/30 text-[17px] font-semibold text-cream transition-colors hover:border-mustard hover:text-mustard lg:w-[260px] ${focusRing}`;

/**
 * Ação da sala de espera: "Estou pronto" (quem não é anfitrião) ou "Iniciar partida" (o
 * anfitrião, para quem clicar em iniciar já é estar pronto), com uma linha de status. No
 * celular fica presa embaixo da tela; no PC, no rodapé, com o botão à direita.
 */
export function StartBar({ status, isHost, isReady, onToggleReady, onStart }: StartBarProps) {
  const reasonId = "start-reason";

  return (
    <section
      aria-label="Início da partida"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-cream/10 bg-felt/95 px-4 pt-3 pb-[max(12px,env(safe-area-inset-bottom))] backdrop-blur lg:static lg:flex lg:items-center lg:justify-between lg:gap-6 lg:bg-transparent lg:px-0 lg:pt-6 lg:pb-0 lg:backdrop-blur-none"
    >
      <div className="hidden lg:block">
        <h2 className="text-[17px] font-semibold text-cream">{status.headline}</h2>
      </div>

      <div className="flex flex-col items-center gap-2 lg:items-end">
        {isHost ? (
          <button
            type="button"
            onClick={onStart}
            disabled={!status.canStart}
            aria-describedby={reasonId}
            className={primary}
          >
            Iniciar partida
          </button>
        ) : (
          <button
            type="button"
            aria-pressed={isReady}
            onClick={onToggleReady}
            aria-describedby={reasonId}
            className={isReady ? secondary : primary}
          >
            {isReady ? "Não estou pronto" : "Estou pronto"}
          </button>
        )}
        <p id={reasonId} className="text-center text-[13px] text-cream-soft lg:text-right">
          {status.reason}
        </p>
      </div>
    </section>
  );
}
