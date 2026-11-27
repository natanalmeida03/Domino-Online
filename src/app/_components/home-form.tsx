"use client";

import { useId, useState, useTransition, type FormEvent, type KeyboardEvent } from "react";
import { useRouter } from "next/navigation";
import { createRoom } from "@/app/_actions/create-room";
import { startGuestSession } from "@/app/_actions/guest-session";
import { joinRoom } from "@/app/_actions/join-room";
import { PLAYER_NAME_MAX_LENGTH, validatePlayerName } from "@/lib/player-name";
import { savePlayerName } from "@/lib/player-name-storage";
import { useSavedPlayerName } from "@/lib/use-saved-player-name";
import { isValidRoomCode, parseRoomCodeInput, ROOM_CODE_LENGTH } from "@/lib/room/room-code";

const EMPTY_CODE = "Digite o código da mesa para entrar.";
const INVALID_CODE = `O código tem ${ROOM_CODE_LENGTH} letras e números. Confira o convite.`;
const GENERIC_ERROR = "Não foi possível entrar agora. Tente de novo em instantes.";

type PendingAction = "create" | "join";

/** Deixa o campo em maiúsculas e, se colarem o link inteiro, fica só com o código. */
function formatCodeInput(raw: string): string {
  return raw.includes("/") ? parseRoomCodeInput(raw) : raw.toUpperCase();
}

/**
 * Formulário da tela inicial: o jogador informa o nome e cria uma mesa ou entra numa
 * mesa existente pelo código, sem passar por outra tela.
 */
export function HomeForm() {
  const router = useRouter();
  const nameId = useId();
  const nameErrorId = useId();
  const codeId = useId();
  const codeErrorId = useId();
  const savedName = useSavedPlayerName();
  // `null` enquanto o jogador não mexe no campo: até lá, vale o nome salvo no navegador.
  const [typedName, setName] = useState<string | null>(null);
  const name = typedName ?? savedName;
  const [code, setCode] = useState("");
  const [nameError, setNameError] = useState<string | null>(null);
  const [codeError, setCodeError] = useState<string | null>(null);
  const [pending, setPending] = useState<PendingAction | null>(null);
  const [isPending, startTransition] = useTransition();

  /** Abre a sessão anônima e guarda o nome; devolve o nome ou `null` se falhar. */
  async function openSession(validName: string): Promise<string | null> {
    const session = await startGuestSession(validName);
    if (!session.ok) {
      setNameError(session.error);
      return null;
    }
    savePlayerName(session.name);
    return session.name;
  }

  function run(action: PendingAction) {
    if (isPending) return;

    const nameResult = validatePlayerName(name);
    const roomCode = parseRoomCodeInput(code);
    let codeProblem: string | null = null;
    if (action === "join") {
      if (code.trim() === "") codeProblem = EMPTY_CODE;
      else if (!isValidRoomCode(roomCode)) codeProblem = INVALID_CODE;
    }

    setNameError(nameResult.ok ? null : nameResult.error);
    setCodeError(codeProblem);
    if (!nameResult.ok || codeProblem) return;

    setPending(action);
    startTransition(async () => {
      try {
        const savedName = await openSession(nameResult.name);
        if (!savedName) return;

        const room =
          action === "join" ? await joinRoom(roomCode, savedName) : await createRoom(savedName);
        if (room.ok) {
          router.push(`/mesa/${room.code}`);
          return;
        }

        const message = room.reason === "no-session" ? GENERIC_ERROR : room.error;
        if (action === "join") setCodeError(message);
        else setNameError(message);
      } finally {
        setPending(null);
      }
    });
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    run("create");
  }

  function handleCodeKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key !== "Enter") return;
    event.preventDefault();
    run("join");
  }

  const fieldClass =
    "w-full rounded-lg border border-field-border bg-field px-[15px] text-[15px] text-cream placeholder:text-sage transition-colors focus-visible:border-mustard focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mustard aria-invalid:border-danger";

  return (
    <form noValidate onSubmit={handleSubmit} className="flex w-full max-w-[340px] flex-col">
      <label htmlFor={nameId} className="text-[14px] font-medium text-cream">
        Seu nome
      </label>
      <input
        id={nameId}
        name="playerName"
        type="text"
        autoComplete="nickname"
        maxLength={PLAYER_NAME_MAX_LENGTH}
        placeholder="Como quer ser chamado?"
        value={name}
        onChange={(event) => {
          setName(event.target.value);
          if (nameError) setNameError(null);
        }}
        aria-invalid={nameError ? true : undefined}
        aria-describedby={nameError ? nameErrorId : undefined}
        className={`${fieldClass} mt-2.5 h-[50px]`}
      />
      {nameError && (
        <p id={nameErrorId} role="alert" className="mt-2 text-[13px] font-medium text-danger">
          {nameError}
        </p>
      )}

      <button
        type="submit"
        disabled={isPending}
        aria-busy={pending === "create" || undefined}
        className="mt-4 h-16 w-full rounded-[9px] bg-mustard text-[19px] font-bold text-ink shadow-[0_5px_0_0_rgb(10_26_15/0.3)] transition hover:brightness-105 active:translate-y-[3px] active:shadow-[0_2px_0_0_rgb(10_26_15/0.3)] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cream disabled:cursor-wait disabled:opacity-80"
      >
        {pending === "create" ? "Criando mesa..." : "Criar mesa"}
      </button>

      <div className="mt-6 flex items-center gap-4" aria-hidden>
        <span className="h-px flex-1 bg-divider/35" />
        <span className="text-[14px] font-medium text-cream">ou</span>
        <span className="h-px flex-1 bg-divider/35" />
      </div>

      <label htmlFor={codeId} className="mt-5 text-[14px] font-medium text-cream">
        Código da mesa
      </label>
      <div className="mt-2.5 flex gap-2.5">
        <input
          id={codeId}
          name="roomCode"
          type="text"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          placeholder="Digite o código"
          value={code}
          onChange={(event) => {
            setCode(formatCodeInput(event.target.value));
            if (codeError) setCodeError(null);
          }}
          onKeyDown={handleCodeKeyDown}
          aria-invalid={codeError ? true : undefined}
          aria-describedby={codeError ? codeErrorId : undefined}
          className={`${fieldClass} h-[50px] min-w-0 flex-1 font-bold tracking-[0.15em] uppercase placeholder:font-normal placeholder:tracking-normal placeholder:normal-case`}
        />
        <button
          type="button"
          onClick={() => run("join")}
          disabled={isPending}
          aria-busy={pending === "join" || undefined}
          className="h-[50px] shrink-0 rounded-lg border border-field-border px-4 text-[14px] font-semibold text-cream transition-colors hover:border-mustard hover:text-mustard focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mustard disabled:cursor-wait disabled:opacity-60"
        >
          {pending === "join" ? "Entrando..." : "Entrar na mesa"}
        </button>
      </div>
      {codeError && (
        <p id={codeErrorId} role="alert" className="mt-2 text-[13px] font-medium text-danger">
          {codeError}
        </p>
      )}
    </form>
  );
}
