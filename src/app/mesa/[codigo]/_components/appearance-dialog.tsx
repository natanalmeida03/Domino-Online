"use client";

import Image from "next/image";
import { useId, useState, type ReactNode } from "react";
import { Modal } from "./modal";

export type TileStyle = "classic" | "dark" | "wood";
export type TableStyle = "boteco" | "wood" | "night";

export type Appearance = {
  tiles: TileStyle;
  table: TableStyle;
};

export const DEFAULT_APPEARANCE: Appearance = { tiles: "classic", table: "boteco" };

const TILE_STYLES: readonly { value: TileStyle; label: string; src: string }[] = [
  { value: "classic", label: "Clássica", src: "/room/tile-classic.svg" },
  { value: "dark", label: "Escura", src: "/room/tile-dark.svg" },
  { value: "wood", label: "Madeira", src: "/room/tile-wood.svg" },
];

const TABLE_STYLES: readonly { value: TableStyle; label: string; felt: string }[] = [
  { value: "boteco", label: "Boteco", felt: "#28543f" },
  { value: "wood", label: "Madeira", felt: "#795738" },
  { value: "night", label: "Noturna", felt: "#263b4c" },
];

type AppearanceDialogProps = {
  open: boolean;
  /** Aparência em uso agora (marcada como "Atual"). */
  current: Appearance;
  onClose: () => void;
  onApply: (appearance: Appearance) => void;
};

type StyleCardProps = {
  name: string;
  checked: boolean;
  isCurrent: boolean;
  label: string;
  onSelect: () => void;
  children: ReactNode;
};

function StyleCard({ name, checked, isCurrent, label, onSelect, children }: StyleCardProps) {
  return (
    <label className="relative block min-w-0 cursor-pointer">
      <input
        type="radio"
        name={name}
        checked={checked}
        onChange={onSelect}
        className="peer sr-only"
      />
      <span className="flex h-[164px] flex-col rounded-[10px] border border-parchment-line bg-parchment-dark p-2.5 transition-colors peer-checked:border-2 peer-checked:border-brass peer-checked:bg-paper peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-pine hover:border-brass sm:h-[150px]">
        <span className="flex flex-1 items-start justify-center">{children}</span>
        <span className="flex flex-col items-center gap-1 sm:flex-row sm:justify-between sm:px-1">
          <span className="text-[14px] font-semibold text-pine">{label}</span>
          {isCurrent && <span className="text-[10px] font-medium text-moss">Atual</span>}
        </span>
      </span>
    </label>
  );
}

/** Modal "Do seu jeito": estilo das peças e da mesa (por enquanto só visual). */
export function AppearanceDialog({ open, current, onClose, onApply }: AppearanceDialogProps) {
  const id = useId();
  const [draft, setDraft] = useState(current);

  // Recomeça do que está em uso sempre que o modal abre.
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setDraft(current);
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      labelledBy={`${id}-title`}
      describedBy={`${id}-description`}
      className="flex min-h-dvh w-full flex-col bg-cream px-6 py-10 sm:min-h-0 sm:max-w-[760px] sm:rounded-[20px] sm:px-10 sm:pt-9 sm:pb-8"
    >
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2
            id={`${id}-title`}
            className="font-wonk font-display text-[clamp(2rem,8vw,2.375rem)] leading-[1.2] font-black text-pine"
          >
            Do seu jeito
          </h2>
          <p id={`${id}-description`} className="mt-4 text-[15px] text-moss sm:mt-3">
            Escolha as peças e a mesa da sua próxima partida.
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar"
          className="flex h-10 w-12 shrink-0 items-center justify-center rounded-lg bg-parchment text-[27px] leading-none font-medium text-pine transition hover:brightness-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pine"
        >
          <span aria-hidden>×</span>
        </button>
      </div>

      <fieldset className="mt-10 sm:mt-7">
        <legend className="text-[17px] font-bold text-pine">Estilo das peças</legend>
        <div className="mt-5 grid grid-cols-3 gap-3 sm:gap-[22px]">
          {TILE_STYLES.map((style) => (
            <StyleCard
              key={style.value}
              name={`${id}-tiles`}
              label={style.label}
              checked={draft.tiles === style.value}
              isCurrent={current.tiles === style.value}
              onSelect={() => setDraft({ ...draft, tiles: style.value })}
            >
              <Image src={style.src} alt="" width={54} height={96} unoptimized className="mt-px" />
            </StyleCard>
          ))}
        </div>
      </fieldset>

      <fieldset className="mt-10 sm:mt-8">
        <legend className="text-[17px] font-bold text-pine">Estilo da mesa</legend>
        <div className="mt-5 grid grid-cols-3 gap-3 sm:gap-[22px]">
          {TABLE_STYLES.map((style) => (
            <StyleCard
              key={style.value}
              name={`${id}-table`}
              label={style.label}
              checked={draft.table === style.value}
              isCurrent={current.table === style.value}
              onSelect={() => setDraft({ ...draft, table: style.value })}
            >
              <span
                aria-hidden
                className="block h-[62px] w-full rounded-[9px] bg-[#66482e] p-1.5 sm:h-[89px]"
              >
                <span
                  className="block h-full rounded-[6px] p-1.5"
                  style={{ backgroundColor: style.felt }}
                >
                  <span className="block h-full rounded-[4px] border border-[rgb(216_200_160/0.35)]" />
                </span>
              </span>
            </StyleCard>
          ))}
        </div>
      </fieldset>

      <div className="mt-auto flex justify-end pt-10 sm:mt-0">
        <button
          type="button"
          onClick={() => onApply(draft)}
          className="h-14 w-full rounded-[9px] bg-pine text-[17px] font-bold text-cream transition hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pine sm:h-12 sm:w-[180px] sm:text-[14px]"
        >
          Concluir
        </button>
      </div>
    </Modal>
  );
}
