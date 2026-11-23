"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState, useTransition, type FormEvent } from "react";
import { joinRoom } from "@/app/_actions/join-room";
import { GuestNameForm } from "@/app/mesa/_components/guest-name-form";
import { readSavedName } from "@/lib/player-name-storage";
import { isValidRoomCode, parseRoomCodeInput, ROOM_CODE_LENGTH } from "@/lib/room/room-code";

const INVALID_CODE = `O código tem ${ROOM_CODE_LENGTH} letras e números. Confira o convite.`;

/** Deixa o campo em maiúsculas e, se colarem o link inteiro, fica só com o código. */
function formatCodeInput(raw: string): string {
  return raw.includes("/") ? parseRoomCodeInput(raw) : raw.toUpperCase();
}

/** Tela `/mesa/entrar`: digita (ou cola) o código e entra na mesa. */
export function JoinRoomScreen() {
  const router = useRouter();
  const inputId = useId();
  const errorId = useId();
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [needsName, setNeedsName] = useState(false);
  const [isPending, startTransition] = useTransition();

  function submit(rawCode: string, savedName?: string) {
    startTransition(async () => {
      const result = await joinRoom(rawCode, savedName);
      if (result.ok) {
        router.push(`/mesa/${result.code}`);
        return;
      }
      if (result.reason === "no-session") {
        setNeedsName(true);
        return;
      }
      setNeedsName(false);
      setError(result.error);
    });
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isPending) return;

    if (!isValidRoomCode(parseRoomCodeInput(code))) {
      setError(INVALID_CODE);
      return;
    }
    submit(code, readSavedName());
  }

  return (
    <div className="relative m-auto flex w-full max-w-[340px] flex-col px-6 py-12">
      <h1 className="font-wonk font-display text-[34px] leading-tight font-black text-cream">
        Entrar na mesa
      </h1>
      <p className="mt-3 text-[15px] text-sage">
        Digite o código de {ROOM_CODE_LENGTH} caracteres ou cole o link que você recebeu.
      </p>

      {needsName ? (
        <div className="mt-8">
          <p className="mb-5 text-[15px] text-cream">
            Mesa <span className="font-bold tracking-[0.2em]">{parseRoomCodeInput(code)}</span>.
            Antes de sentar, diga como quer ser chamado.
          </p>
          <GuestNameForm submitLabel="Entrar na mesa" onReady={(name) => submit(code, name)} />
        </div>
      ) : (
        <form noValidate onSubmit={handleSubmit} className="mt-8 flex flex-col">
          <label htmlFor={inputId} className="text-[13px] font-medium text-cream">
            Código da mesa
          </label>
          <input
            id={inputId}
            name="roomCode"
            type="text"
            inputMode="text"
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            autoFocus
            placeholder="Ex.: K7P4XM"
            value={code}
            onChange={(event) => {
              setCode(formatCodeInput(event.target.value));
              if (error) setError(null);
            }}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? errorId : undefined}
            className="mt-2.5 h-[56px] w-full rounded-lg border border-field-border bg-field px-[15px] text-center text-[22px] font-bold tracking-[0.3em] text-cream uppercase placeholder:text-[15px] placeholder:font-normal placeholder:tracking-normal placeholder:text-sage placeholder:normal-case transition-colors focus-visible:border-mustard focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mustard aria-invalid:border-danger"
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
            className="mt-4 h-16 w-full rounded-[9px] bg-mustard text-[19px] font-bold text-ink shadow-[0_5px_0_0_rgb(10_26_15/0.3)] transition hover:brightness-105 active:translate-y-[3px] active:shadow-[0_2px_0_0_rgb(10_26_15/0.3)] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cream disabled:cursor-wait disabled:opacity-80"
          >
            {isPending ? "Entrando..." : "Entrar"}
          </button>
        </form>
      )}

      <Link
        href="/"
        className="mt-8 self-center rounded text-[13px] font-medium text-cream transition-colors hover:text-mustard focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mustard"
      >
        Voltar ao início
      </Link>
    </div>
  );
}
