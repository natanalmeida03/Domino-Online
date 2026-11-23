"use client";

import { useId, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { PLAYER_NAME_MAX_LENGTH, validatePlayerName } from "@/lib/player-name";

export const PLAYER_NAME_STORAGE_KEY = "domino:player-name";

const ROUTES = {
  play: "/jogar",
  create: "/mesa/nova",
  join: "/mesa/entrar",
} as const;

type HomeAction = keyof typeof ROUTES;

function savePlayerName(name: string) {
  try {
    window.localStorage.setItem(PLAYER_NAME_STORAGE_KEY, name);
  } catch {
    // Sem acesso ao storage (aba anônima, bloqueio etc.): segue sem salvar.
  }
}

export function HomeForm() {
  const router = useRouter();
  const inputId = useId();
  const errorId = useId();
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);

  function go(action: HomeAction) {
    const result = validatePlayerName(name);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    savePlayerName(result.name);
    router.push(ROUTES[action]);
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    go("play");
  }

  const secondaryClass =
    "rounded-md py-1 text-center text-[15px] font-semibold text-cream transition-colors hover:text-mustard focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mustard";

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

      <button
        type="submit"
        className="mt-4 h-16 w-full rounded-[9px] bg-mustard text-[19px] font-bold text-ink shadow-[0_5px_0_0_rgb(10_26_15/0.3)] transition hover:brightness-105 active:translate-y-[3px] active:shadow-[0_2px_0_0_rgb(10_26_15/0.3)] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cream"
      >
        Jogar online
      </button>

      <div className="mt-[30px] flex items-center justify-center gap-4 sm:-mx-[35px] sm:gap-7">
        <button
          type="button"
          onClick={() => go("create")}
          className={`${secondaryClass} flex-1 sm:w-40 sm:flex-none`}
        >
          Criar mesa
        </button>
        <span aria-hidden className="h-[17px] w-px shrink-0 bg-divider/45" />
        <button
          type="button"
          onClick={() => go("join")}
          className={`${secondaryClass} flex-1 sm:w-[190px] sm:flex-none`}
        >
          Entrar com código
        </button>
      </div>
    </form>
  );
}
