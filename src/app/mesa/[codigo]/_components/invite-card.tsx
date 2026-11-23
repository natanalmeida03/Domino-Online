"use client";

import { useEffect, useRef, useState } from "react";
import { inviteUrl } from "@/lib/room/waiting-room";

type CopyTarget = "code" | "link";

type CopyState =
  | { status: "idle" }
  | { status: "copied"; target: CopyTarget }
  | { status: "error"; target: CopyTarget; text: string };

type InviteCardProps = {
  roomName: string;
  code: string;
  visibility: "public" | "private";
};

const COPY_FEEDBACK_MS = 2500;

const COPIED_MESSAGE: Record<CopyTarget, string> = {
  code: "Código da mesa copiado.",
  link: "Link do convite copiado.",
};

async function copyText(text: string) {
  if (!navigator.clipboard?.writeText) throw new Error("Clipboard indisponível");
  await navigator.clipboard.writeText(text);
}

const buttonBase =
  "h-11 shrink-0 rounded-lg text-[13px] font-bold transition focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cream";

/** Nome da mesa, código e os botões de copiar o código e o link do convite. */
export function InviteCard({ roomName, code, visibility }: InviteCardProps) {
  const [copy, setCopy] = useState<CopyState>({ status: "idle" });
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => () => clearTimeout(timer.current), []);

  async function handleCopy(target: CopyTarget) {
    clearTimeout(timer.current);
    const text = target === "code" ? code : inviteUrl(window.location.origin, code);
    try {
      await copyText(text);
      setCopy({ status: "copied", target });
      timer.current = setTimeout(() => setCopy({ status: "idle" }), COPY_FEEDBACK_MS);
    } catch {
      // Mantém o texto à mostra para o jogador copiar na mão.
      setCopy({ status: "error", target, text });
    }
  }

  const copied = (target: CopyTarget) => copy.status === "copied" && copy.target === target;

  return (
    <section
      aria-labelledby="room-name"
      className="flex flex-col gap-8 lg:flex-row lg:items-start lg:justify-between"
    >
      <div className="min-w-0">
        <h1
          id="room-name"
          className="font-wonk font-display text-[clamp(2.5rem,9vw,3.375rem)] leading-[1.1] font-black break-words text-cream"
        >
          {roomName}
        </h1>
        <p className="mt-4 text-base text-sage">Convide seus amigos e combine as regras.</p>
      </div>

      <div className="lg:w-[314px] lg:shrink-0">
        <p id="room-code-label" className="text-[10px] font-semibold text-sage uppercase">
          Código da mesa
        </p>
        <p
          aria-labelledby="room-code-label"
          className="mt-2.5 text-[28px] font-bold tracking-[3px] text-cream"
        >
          {code}
        </p>
        <div className="mt-3 flex gap-3">
          <button
            type="button"
            onClick={() => handleCopy("code")}
            className={`${buttonBase} flex-1 border border-field-border-soft bg-field text-cream hover:border-mustard`}
          >
            {copied("code") ? "Código copiado!" : "Copiar código"}
          </button>
          <button
            type="button"
            onClick={() => handleCopy("link")}
            className={`${buttonBase} flex-1 bg-mustard text-ink shadow-[0_3px_0_0_rgb(10_26_15/0.3)] hover:brightness-105 active:translate-y-[2px] active:shadow-[0_1px_0_0_rgb(10_26_15/0.3)]`}
          >
            {copied("link") ? "Link copiado!" : "Copiar link"}
          </button>
        </div>
        <p className="mt-3 text-[11px] text-sage">
          {visibility === "private"
            ? "Sala privada · Só entra quem tem o código"
            : "Sala pública · Qualquer um pode entrar"}
        </p>
        <p role="status" className="sr-only">
          {copy.status === "copied" && COPIED_MESSAGE[copy.target]}
        </p>
        {copy.status === "error" && (
          <p role="alert" className="mt-2 text-[12px] font-medium break-all text-danger">
            Não deu para copiar. Copie {copy.target === "code" ? "o código" : "o link"}: {copy.text}
          </p>
        )}
      </div>
    </section>
  );
}
