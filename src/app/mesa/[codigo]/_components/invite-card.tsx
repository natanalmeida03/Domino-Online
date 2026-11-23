"use client";

import { useEffect, useRef, useState } from "react";
import { inviteUrl } from "@/lib/room/waiting-room";

type CopyState = "idle" | "copied" | "error";

type InviteCardProps = {
  roomName: string;
  code: string;
  visibility: "public" | "private";
};

const COPY_FEEDBACK_MS = 2500;

async function copyText(text: string) {
  if (!navigator.clipboard?.writeText) throw new Error("Clipboard indisponível");
  await navigator.clipboard.writeText(text);
}

/** Nome da mesa, código e o botão de copiar o convite. */
export function InviteCard({ roomName, code, visibility }: InviteCardProps) {
  const [copyState, setCopyState] = useState<CopyState>("idle");
  const [link, setLink] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => () => clearTimeout(timer.current), []);

  async function handleCopy() {
    clearTimeout(timer.current);
    const url = inviteUrl(window.location.origin, code);
    setLink(url);
    try {
      await copyText(url);
      setCopyState("copied");
      timer.current = setTimeout(() => setCopyState("idle"), COPY_FEEDBACK_MS);
    } catch {
      // Mantém o link à mostra para o jogador copiar na mão.
      setCopyState("error");
    }
  }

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
        <div className="mt-2.5 flex items-center justify-between gap-4">
          <p
            aria-labelledby="room-code-label"
            className="text-[28px] font-bold tracking-[3px] text-cream"
          >
            {code}
          </p>
          <button
            type="button"
            onClick={handleCopy}
            className="h-11 w-[159px] shrink-0 rounded-lg bg-mustard text-[13px] font-bold text-ink shadow-[0_3px_0_0_rgb(10_26_15/0.3)] transition hover:brightness-105 active:translate-y-[2px] active:shadow-[0_1px_0_0_rgb(10_26_15/0.3)] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cream"
          >
            {copyState === "copied" ? "Convite copiado!" : "Copiar convite"}
          </button>
        </div>
        <p className="mt-3 text-[11px] text-sage">
          {visibility === "private"
            ? "Sala privada · Só entra quem tem o código"
            : "Sala pública · Qualquer um pode entrar"}
        </p>
        <p role="status" className="sr-only">
          {copyState === "copied" && "Link do convite copiado."}
        </p>
        {copyState === "error" && (
          <p role="alert" className="mt-2 text-[12px] font-medium text-danger">
            Não deu para copiar. Copie o link: {link}
          </p>
        )}
      </div>
    </section>
  );
}
