"use client";

import { useId, useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { createRoom } from "@/app/_actions/create-room";
import { startGuestSession } from "@/app/_actions/guest-session";
import { joinRoom } from "@/app/_actions/join-room";
import { PLAYER_NAME_MAX_LENGTH, validatePlayerName } from "@/lib/player-name";
import { savePlayerName } from "@/lib/player-name-storage";
import { isValidRoomCode, parseRoomCodeInput, ROOM_CODE_LENGTH } from "@/lib/room/room-code";

const ROUTES = {
  create: "/mesa/nova",
  join: "/mesa/entrar",
} as const;

type HomeAction = keyof typeof ROUTES;

const INVALID_CODE = `O código tem ${ROOM_CODE_LENGTH} letras e números. Confira o convite.`;
const GENERIC_ERROR = "Não foi possível entrar agora. Tente de novo em instantes.";

/** Deixa o campo em maiúsculas e, se colarem o link inteiro, fica só com o código. */
function formatCodeInput(raw: string): string {
  return raw.includes("/") ? parseRoomCodeInput(raw) : raw.toUpperCase();
}

/**
 * Formulário da tela inicial.
 *
 * Enquanto o "Jogar online" (fila pública) não existe, o botão principal usa o campo de
 * código: preenchido, entra na mesa; vazio, cria uma mesa nova. Assim dá para jogar sem
 * passar pelas telas de criar ou entrar.
 */
export function HomeForm() {
  const router = useRouter();
  const inputId = useId();
  const errorId = useId();
  const codeInputId = useId();
  const codeErrorId = useId();
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [codeError, setCodeError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  /** Abre a sessão anônima e guarda o nome; devolve o nome ou `null` se falhar. */
  async function openSession(validName: string): Promise<string | null> {
    const session = await startGuestSession(validName);
    if (!session.ok) {
      setError(session.error);
      return null;
    }
    savePlayerName(session.name);
    return session.name;
  }

  function go(action: HomeAction) {
    if (isPending) return;

    const result = validatePlayerName(name);
    if (!result.ok) {
      setError(result.error);
      return;
    }

    startTransition(async () => {
      if (!(await openSession(result.name))) return;
      router.push(ROUTES[action]);
    });
  }

  function play() {
    if (isPending) return;

    const result = validatePlayerName(name);
    const roomCode = parseRoomCodeInput(code);
    const hasCode = code.trim() !== "";
    const codeOk = !hasCode || isValidRoomCode(roomCode);

    if (!result.ok) setError(result.error);
    if (!codeOk) setCodeError(INVALID_CODE);
    if (!result.ok || !codeOk) return;

    startTransition(async () => {
      const savedName = await openSession(result.name);
      if (!savedName) return;

      const room = hasCode ? await joinRoom(roomCode, savedName) : await createRoom(savedName);
      if (room.ok) {
        router.push(`/mesa/${room.code}`);
        return;
      }

      const message = room.reason === "no-session" ? GENERIC_ERROR : room.error;
      if (hasCode) setCodeError(message);
      else setError(message);
    });
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    play();
  }

  const secondaryClass =
    "rounded-md py-1 text-center text-[15px] font-semibold text-cream transition-colors hover:text-mustard focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mustard disabled:cursor-wait disabled:opacity-60";

  return (
    <form noValidate onSubmit={handleSubmit} className="flex w-full max-w-[340px] flex-col">
      <label htmlFor={inputId} className="text-[13px] font-medium text-cream">
        Seu nome
      </label>
      <input
        id={inputId}
        name="playerName"
        type="text"
        autoComplete="nickname"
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

      <label htmlFor={codeInputId} className="mt-4 text-[13px] font-medium text-cream">
        Código da mesa <span className="font-normal text-sage">(opcional)</span>
      </label>
      <input
        id={codeInputId}
        name="roomCode"
        type="text"
        autoComplete="off"
        autoCapitalize="characters"
        spellCheck={false}
        placeholder="Vazio cria uma mesa nova"
        value={code}
        onChange={(event) => {
          setCode(formatCodeInput(event.target.value));
          if (codeError) setCodeError(null);
        }}
        aria-invalid={codeError ? true : undefined}
        aria-describedby={codeError ? codeErrorId : undefined}
        className="mt-2.5 h-[50px] w-full rounded-lg border border-field-border bg-field px-[15px] text-[15px] font-bold tracking-[0.2em] text-cream uppercase placeholder:font-normal placeholder:tracking-normal placeholder:text-sage placeholder:normal-case transition-colors focus-visible:border-mustard focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mustard aria-invalid:border-danger"
      />
      {codeError && (
        <p id={codeErrorId} role="alert" className="mt-2 text-[13px] font-medium text-danger">
          {codeError}
        </p>
      )}

      <button
        type="submit"
        disabled={isPending}
        aria-busy={isPending || undefined}
        className="mt-4 h-16 w-full rounded-[9px] bg-mustard text-[19px] font-bold text-ink shadow-[0_5px_0_0_rgb(10_26_15/0.3)] transition hover:brightness-105 active:translate-y-[3px] active:shadow-[0_2px_0_0_rgb(10_26_15/0.3)] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cream disabled:cursor-wait disabled:opacity-80"
      >
        {isPending ? "Entrando..." : "Jogar online"}
      </button>

      <div className="mt-[30px] flex items-center justify-center gap-4 sm:-mx-[35px] sm:gap-7">
        <button
          type="button"
          onClick={() => go("create")}
          disabled={isPending}
          className={`${secondaryClass} flex-1 sm:w-40 sm:flex-none`}
        >
          Criar mesa
        </button>
        <span aria-hidden className="h-[17px] w-px shrink-0 bg-divider/45" />
        <button
          type="button"
          onClick={() => go("join")}
          disabled={isPending}
          className={`${secondaryClass} flex-1 sm:w-[190px] sm:flex-none`}
        >
          Entrar com código
        </button>
      </div>
    </form>
  );
}
