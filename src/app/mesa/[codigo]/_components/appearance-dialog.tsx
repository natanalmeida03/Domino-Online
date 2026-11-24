"use client";

import { useId, useState, type ReactNode } from "react";
import { DominoTile } from "@/app/_components/domino-tile";
import { TABLE_STYLES, TILE_STYLES, type Appearance } from "@/lib/appearance/appearance";
import { Modal } from "./modal";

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
      <span className="flex h-[150px] flex-col gap-2 rounded-[10px] border border-parchment-line bg-parchment-dark p-2.5 transition-colors peer-checked:border-2 peer-checked:border-brass peer-checked:bg-paper peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-pine hover:border-brass">
        <span className="flex flex-1 items-start justify-center">{children}</span>
        <span className="flex flex-col items-center gap-1 sm:flex-row sm:justify-between sm:px-1">
          <span className="text-[14px] font-semibold text-pine">{label}</span>
          {isCurrent && <span className="text-[13px] font-medium text-moss">Atual</span>}
        </span>
      </span>
    </label>
  );
}

/** Modal "Do seu jeito": estilo das peças e da mesa, salvo no navegador do jogador. */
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
            Escolha as peças e a mesa das suas partidas.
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
        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-[18px]">
          {TILE_STYLES.map((style) => (
            <StyleCard
              key={style.value}
              name={`${id}-tiles`}
              label={style.label}
              checked={draft.tiles === style.value}
              isCurrent={current.tiles === style.value}
              onSelect={() => setDraft({ ...draft, tiles: style.value })}
            >
              <DominoTile
                tile={[3, 5]}
                size={44}
                variant={style.value}
                className="mt-0.5 drop-shadow-[0_3px_2px_rgb(26_36_23/0.2)]"
              />
            </StyleCard>
          ))}
        </div>
      </fieldset>

      <fieldset className="mt-10 sm:mt-8">
        <legend className="text-[17px] font-bold text-pine">Estilo da mesa</legend>
        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-[18px]">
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
                data-table-preview={style.value}
                className="block h-[88px] w-full rounded-[9px] p-1.5"
                style={{ backgroundColor: style.rim }}
              >
                <span
                  className="block h-full rounded-[6px] p-1.5 shadow-[inset_0_2px_8px_rgb(0_0_0/0.18)]"
                  style={{ backgroundColor: style.surface }}
                >
                  <span
                    className={`block h-full rounded-[4px] border ${
                      style.value === "white"
                        ? "border-[rgb(40_52_43/0.15)]"
                        : "border-[rgb(216_200_160/0.35)]"
                    }`}
                  />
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
