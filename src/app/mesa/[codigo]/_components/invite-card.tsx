import type { ReactNode } from "react";
import { IconButton } from "@/app/_components/icon-button";
import { CopyIcon, GlobeIcon, LockIcon, ShareIcon } from "@/app/_components/icons";
import type { Invite } from "./use-invite";

type InviteCardProps = {
  roomName: string;
  visibility: "public" | "private";
  invite: Invite;
  /** Conteúdo extra embaixo do nome da mesa (o resumo das regras, para quem não é anfitrião). */
  children?: ReactNode;
};

/** Nome da mesa e o bloco do código, com os botões de copiar e compartilhar o convite. */
export function InviteCard({ roomName, visibility, invite, children }: InviteCardProps) {
  const isPrivate = visibility === "private";
  const access = isPrivate
    ? "Sala privada: só entra quem tem o código."
    : "Sala pública: qualquer um pode entrar.";

  return (
    <section
      aria-labelledby="room-name"
      className="flex flex-col gap-6 lg:flex-row lg:items-start lg:justify-between"
    >
      <div className="min-w-0">
        <h1
          id="room-name"
          className="font-wonk font-display text-[clamp(2.25rem,9vw,3.25rem)] leading-[1.1] font-black break-words text-cream"
        >
          {roomName}
        </h1>
        {children}
      </div>

      <div className="lg:w-[340px] lg:shrink-0">
        <div className="flex items-center gap-3 rounded-2xl border border-cream/15 bg-ink/25 py-3 pr-3 pl-4">
          <div className="min-w-0 flex-1">
            <p
              id="room-code-label"
              className="flex items-center gap-1.5 text-[13px] font-semibold text-cream-soft"
              title={access}
            >
              {isPrivate ? <LockIcon size={15} /> : <GlobeIcon size={15} />}
              Código da mesa
              <span className="sr-only">. {access}</span>
            </p>
            <p
              aria-labelledby="room-code-label"
              className="mt-0.5 text-[30px] leading-tight font-bold tracking-[4px] text-cream"
            >
              {invite.code}
            </p>
          </div>
          <IconButton label="Copiar código" icon={<CopyIcon />} onClick={invite.copyCode} />
          <IconButton
            label="Compartilhar convite"
            icon={<ShareIcon />}
            onClick={invite.share}
            tone="primary"
          />
        </div>
        <p role="status" className="mt-2 min-h-5 text-[13px] font-medium text-ok empty:mt-0 empty:min-h-0">
          {invite.feedback.status === "done" ? invite.feedback.message : ""}
        </p>
        {invite.feedback.status === "error" ? (
          <p role="alert" className="mt-2 text-[13px] font-medium break-all text-danger">
            {invite.feedback.message}
          </p>
        ) : null}
      </div>
    </section>
  );
}
