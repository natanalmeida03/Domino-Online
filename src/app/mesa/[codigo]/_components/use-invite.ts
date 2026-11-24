"use client";

import { useEffect, useRef, useState } from "react";
import { inviteUrl } from "@/lib/room/waiting-room";

type InviteTarget = "code" | "link";

export type InviteFeedback =
  | { status: "idle" }
  | { status: "done"; message: string }
  | { status: "error"; message: string };

export type Invite = {
  code: string;
  feedback: InviteFeedback;
  /** Copia o código da mesa. */
  copyCode: () => void;
  /** Abre o compartilhamento do aparelho com o link do convite; sem ele, copia o link. */
  share: () => void;
};

const FEEDBACK_MS = 2500;

const DONE_MESSAGE: Record<InviteTarget, string> = {
  code: "Código da mesa copiado.",
  link: "Link do convite copiado.",
};

async function copyText(text: string) {
  if (!navigator.clipboard?.writeText) throw new Error("Clipboard indisponível");
  await navigator.clipboard.writeText(text);
}

/** Copiar o código e compartilhar o convite, com o aviso do que aconteceu. */
export function useInvite(code: string): Invite {
  const [feedback, setFeedback] = useState<InviteFeedback>({ status: "idle" });
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => () => clearTimeout(timer.current), []);

  function show(next: InviteFeedback) {
    clearTimeout(timer.current);
    setFeedback(next);
    if (next.status === "done") {
      timer.current = setTimeout(() => setFeedback({ status: "idle" }), FEEDBACK_MS);
    }
  }

  async function copy(target: InviteTarget) {
    const text = target === "code" ? code : inviteUrl(window.location.origin, code);
    try {
      await copyText(text);
      show({ status: "done", message: DONE_MESSAGE[target] });
    } catch {
      // Mantém o texto à mostra para o jogador copiar na mão.
      const what = target === "code" ? "o código" : "o link";
      show({ status: "error", message: `Não deu para copiar. Copie ${what}: ${text}` });
    }
  }

  async function share() {
    const url = inviteUrl(window.location.origin, code);
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ title: "Dominó Online", text: "Vem jogar dominó comigo!", url });
        return;
      } catch (error) {
        // O jogador fechou a janela de compartilhar: não faz nada.
        if (error instanceof DOMException && error.name === "AbortError") return;
      }
    }
    await copy("link");
  }

  return { code, feedback, copyCode: () => void copy("code"), share: () => void share() };
}
