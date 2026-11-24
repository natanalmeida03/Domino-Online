import { IconButton } from "@/app/_components/icon-button";
import { LeaveIcon, PaletteIcon } from "@/app/_components/icons";

type RoomHeaderProps = {
  onOpenAppearance: () => void;
  onLeave: () => void;
};

/** Logo à esquerda; à direita, os ícones de aparência da mesa e de sair. */
export function RoomHeader({ onOpenAppearance, onLeave }: RoomHeaderProps) {
  return (
    <header className="flex items-center justify-between gap-4">
      <p className="flex items-baseline gap-2 text-cream" aria-label="Dominó Online">
        <span className="font-wonk font-display text-[30px] leading-none font-black">dominó</span>
        <span className="text-[13px] font-bold">ONLINE</span>
      </p>

      <div className="flex items-center gap-2">
        <IconButton
          label="Aparência da mesa"
          icon={<PaletteIcon />}
          onClick={onOpenAppearance}
          aria-haspopup="dialog"
        />
        <IconButton label="Sair da mesa" icon={<LeaveIcon />} onClick={onLeave} tone="danger" />
      </div>
    </header>
  );
}
