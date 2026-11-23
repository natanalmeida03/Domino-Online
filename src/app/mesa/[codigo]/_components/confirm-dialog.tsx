"use client";

import { useId } from "react";
import { Modal } from "./modal";

type ConfirmDialogProps = {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
};

/** Pede confirmação antes de uma ação destrutiva (ex.: remover jogador). */
export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const id = useId();

  return (
    <Modal
      open={open}
      onClose={onCancel}
      labelledBy={`${id}-title`}
      describedBy={`${id}-description`}
      className="mx-4 w-full max-w-[420px] rounded-[20px] bg-cream p-7"
    >
      <h2 id={`${id}-title`} className="font-wonk font-display text-[28px] leading-tight font-black text-pine">
        {title}
      </h2>
      <p id={`${id}-description`} className="mt-3 text-[15px] text-moss">
        {description}
      </p>
      <div className="mt-7 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <button
          type="button"
          data-autofocus
          onClick={onCancel}
          className="h-12 rounded-[9px] bg-parchment px-5 text-[14px] font-bold text-pine transition hover:brightness-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pine"
        >
          Cancelar
        </button>
        <button
          type="button"
          onClick={onConfirm}
          className="h-12 rounded-[9px] bg-danger-strong px-5 text-[14px] font-bold text-cream transition hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pine"
        >
          {confirmLabel}
        </button>
      </div>
    </Modal>
  );
}
