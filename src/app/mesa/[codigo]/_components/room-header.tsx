type RoomHeaderProps = {
  onOpenAppearance: () => void;
  onLeave: () => void;
};

const focusRing =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mustard";

/** Logo, botão "Aparência da mesa" e "Sair da mesa". */
export function RoomHeader({ onOpenAppearance, onLeave }: RoomHeaderProps) {
  return (
    <header className="grid grid-cols-[1fr_auto] items-center gap-x-6 gap-y-5 sm:flex">
      <p className="flex items-baseline gap-2 text-cream sm:mr-auto" aria-label="Dominó Online">
        <span className="font-wonk font-display text-[32px] leading-none font-black">dominó</span>
        <span className="text-[10px] font-bold">ONLINE</span>
      </p>

      <button
        type="button"
        onClick={onOpenAppearance}
        aria-haspopup="dialog"
        className={`col-span-2 row-start-2 h-[42px] rounded-lg border border-field-border-soft bg-field px-5 text-[13px] font-semibold text-cream transition-colors hover:border-mustard sm:w-[196px] ${focusRing}`}
      >
        Aparência da mesa
      </button>

      <button
        type="button"
        onClick={onLeave}
        className={`rounded text-[13px] font-medium text-cream transition-colors hover:text-mustard sm:ml-[66px] ${focusRing}`}
      >
        Sair da mesa
      </button>
    </header>
  );
}
