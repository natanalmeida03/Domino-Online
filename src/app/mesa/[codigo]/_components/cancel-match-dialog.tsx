"use client";

import { useId } from "react";
import type { CancelMode } from "@/app/_actions/cancel-match";
import { Modal } from "./modal";

type CancelMatchDialogProps = {
  open: boolean;
  onChoose: (mode: CancelMode) => void;
  onClose: () => void;
};

const optionClass =
  "flex flex-col gap-1 rounded-[12px] border px-4 py-3 text-left transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pine";

/**
 * Só para o anfitrião: cancela a partida em andamento, sem vencedor e sem W.O. Ele escolhe
 * entre voltar todos para a sala de espera ou encerrar a mesa; nada acontece sem a escolha.
 */
export function CancelMatchDialog({ open, onChoose, onClose }: CancelMatchDialogProps) {
  const id = useId();

  return (
    <Modal
      open={open}
      onClose={onClose}
      labelledBy={`${id}-title`}
      describedBy={`${id}-description`}
      className="mx-4 w-full max-w-[460px] rounded-[20px] bg-cream p-7"
    >
      <h2 id={`${id}-title`} className="font-wonk font-display text-[28px] leading-tight font-black text-pine">
        Cancelar a partida?
      </h2>
      <p id={`${id}-description`} className="mt-3 text-[15px] text-moss">
        A partida acaba agora, sem vencedor e sem W.O., e o placar dela é descartado.
      </p>
      <div className="mt-6 flex flex-col gap-3">
        <button
          type="button"
          onClick={() => onChoose("waiting")}
          className={`${optionClass} border-pine/25 bg-parchment text-pine hover:border-pine`}
        >
          <span className="text-[15px] font-bold">Cancelar e voltar para a sala de espera</span>
          <span className="text-[13px] text-moss">
            Todos voltam para a sala com os mesmos jogadores, duplas e regras.
          </span>
        </button>
        <button
          type="button"
          onClick={() => onChoose("close")}
          className={`${optionClass} border-danger-strong bg-danger-strong text-cream hover:brightness-110`}
        >
          <span className="text-[15px] font-bold">Cancelar a partida e encerrar a mesa</span>
          <span className="text-[13px] text-cream/85">A mesa é fechada para todos.</span>
        </button>
      </div>
      <div className="mt-6 flex justify-end">
        <button
          type="button"
          data-autofocus
          onClick={onClose}
          className="h-12 rounded-[9px] px-5 text-[14px] font-bold text-pine transition hover:bg-parchment focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pine"
        >
          Continuar jogando
        </button>
      </div>
    </Modal>
  );
}
