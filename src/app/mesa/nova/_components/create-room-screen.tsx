"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { createRoom } from "@/app/_actions/create-room";
import { PLAYER_NAME_STORAGE_KEY } from "@/lib/player-name";

function readSavedName(): string | undefined {
  try {
    return window.localStorage.getItem(PLAYER_NAME_STORAGE_KEY) ?? undefined;
  } catch {
    return undefined;
  }
}

/**
 * Cria a mesa assim que a tela abre e leva o jogador para a sala de espera.
 * Sem sessão nem nome salvo, volta para a tela inicial para o jogador se identificar.
 */
export function CreateRoomScreen() {
  const router = useRouter();
  const [attempt, setAttempt] = useState(0);
  const [error, setError] = useState<string | null>(null);
  // Última tentativa já enviada: evita criar duas mesas quando o efeito roda duas vezes
  // (Strict Mode em desenvolvimento).
  const sentAttempt = useRef<number | null>(null);

  useEffect(() => {
    if (sentAttempt.current === attempt) return;
    sentAttempt.current = attempt;

    createRoom(readSavedName()).then((result) => {
      if (result.ok) router.replace(`/mesa/${result.code}`);
      else if (result.reason === "no-session") router.replace("/");
      else setError(result.error);
    });
  }, [attempt, router]);

  if (!error) {
    return (
      <p role="status" className="relative m-auto text-sm text-sage">
        Criando a mesa...
      </p>
    );
  }

  return (
    <div className="relative m-auto flex max-w-[340px] flex-col items-center gap-5 px-6 text-center">
      <p role="alert" className="text-[15px] font-medium text-cream">
        {error}
      </p>
      <button
        type="button"
        onClick={() => {
          setError(null);
          setAttempt((current) => current + 1);
        }}
        className="h-12 w-full rounded-[9px] bg-mustard text-[15px] font-bold text-ink shadow-[0_4px_0_0_rgb(10_26_15/0.3)] transition hover:brightness-105 active:translate-y-[2px] active:shadow-[0_2px_0_0_rgb(10_26_15/0.3)] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cream"
      >
        Tentar de novo
      </button>
      <Link
        href="/"
        className="rounded text-[13px] font-medium text-cream transition-colors hover:text-mustard focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mustard"
      >
        Voltar ao início
      </Link>
    </div>
  );
}
