"use client";

import { useId, useState, useTransition, type FormEvent } from "react";
import { startGuestSession } from "@/app/_actions/guest-session";
import { PLAYER_NAME_MAX_LENGTH, validatePlayerName } from "@/lib/player-name";
import { savePlayerName } from "@/lib/player-name-storage";
import { useSavedPlayerName } from "@/lib/use-saved-player-name";

type GuestNameFormProps = {
  /** Texto do botão de envio. */
  submitLabel: string;
  /** Chamado com o nome já salvo na sessão anônima. */
  onReady: (name: string) => void;
};

/** Pede o nome do jogador e cria a sessão anônima, como a tela inicial. */
export function GuestNameForm({ submitLabel, onReady }: GuestNameFormProps) {
  const inputId = useId();
  const errorId = useId();
  const savedName = useSavedPlayerName();
  // `null` enquanto o jogador não mexe no campo: até lá, vale o nome salvo no navegador.
  const [typedName, setName] = useState<string | null>(null);
  const name = typedName ?? savedName;
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isPending) return;

    const result = validatePlayerName(name);
    if (!result.ok) {
      setError(result.error);
      return;
    }

    startTransition(async () => {
      const session = await startGuestSession(result.name);
      if (!session.ok) {
        setError(session.error);
        return;
      }
      savePlayerName(session.name);
      onReady(session.name);
    });
  }

  return (
    <form noValidate onSubmit={handleSubmit} className="flex w-full flex-col">
      <label htmlFor={inputId} className="text-[14px] font-medium text-cream">
        Seu nome
      </label>
      <input
        id={inputId}
        name="playerName"
        type="text"
        autoComplete="nickname"
        autoFocus
        maxLength={PLAYER_NAME_MAX_LENGTH}
        placeholder="Como quer ser chamado?"
        value={name}
        onChange={(event) => {
          setName(event.target.value);
          if (error) setError(null);
        }}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        className="mt-2.5 h-[50px] w-full rounded-lg border border-field-border bg-field px-[15px] text-[15px] text-cream placeholder:text-sage transition-colors focus-visible:border-mustard focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mustard aria-invalid:border-danger"
      />
      {error && (
        <p id={errorId} role="alert" className="mt-2 text-[13px] font-medium text-danger">
          {error}
        </p>
      )}
      <button
        type="submit"
        disabled={isPending}
        aria-busy={isPending || undefined}
        className="mt-4 h-14 w-full rounded-[9px] bg-mustard text-[17px] font-bold text-ink shadow-[0_5px_0_0_rgb(10_26_15/0.3)] transition hover:brightness-105 active:translate-y-[3px] active:shadow-[0_2px_0_0_rgb(10_26_15/0.3)] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cream disabled:cursor-wait disabled:opacity-80"
      >
        {isPending ? "Entrando..." : submitLabel}
      </button>
    </form>
  );
}
