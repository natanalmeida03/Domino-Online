"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { joinRoom } from "@/app/_actions/join-room";
import { GuestNameForm } from "@/app/mesa/_components/guest-name-form";
import { RoomMessage } from "@/app/mesa/_components/room-message";
import { readSavedName } from "@/lib/player-name-storage";

type GateState =
  | { step: "joining"; name?: string }
  | { step: "ask-name" }
  | { step: "error"; error: string };

/**
 * Quem abre o link de uma mesa em que ainda não está entra automaticamente. Sem sessão
 * nem nome salvo, pede o nome antes. Ao entrar, recarrega a página para mostrar a mesa.
 */
export function JoinGate({ code }: { code: string }) {
  const router = useRouter();
  const [state, setState] = useState<GateState>({ step: "joining" });
  // Evita entrar duas vezes quando o efeito roda de novo (Strict Mode em desenvolvimento).
  const sent = useRef<GateState | null>(null);

  useEffect(() => {
    if (state.step !== "joining" || sent.current === state) return;
    sent.current = state;

    joinRoom(code, state.name ?? readSavedName()).then((result) => {
      if (result.ok) router.refresh();
      else if (result.reason === "no-session") setState({ step: "ask-name" });
      else setState({ step: "error", error: result.error });
    });
  }, [code, router, state]);

  if (state.step === "error") return <RoomMessage title={state.error} />;

  if (state.step === "ask-name") {
    return (
      <div className="relative m-auto flex w-full max-w-[340px] flex-col px-6 py-12">
        <h1 className="font-wonk font-display text-[30px] leading-tight font-black text-cream">
          Você foi convidado!
        </h1>
        <p className="mt-3 mb-8 text-[15px] text-sage">
          Mesa <span className="font-bold tracking-[0.2em] text-cream">{code}</span>. Antes de
          sentar, diga como quer ser chamado.
        </p>
        <GuestNameForm
          submitLabel="Entrar na mesa"
          onReady={(name) => setState({ step: "joining", name })}
        />
      </div>
    );
  }

  return (
    <p role="status" className="relative m-auto text-sm text-sage">
      Entrando na mesa...
    </p>
  );
}
