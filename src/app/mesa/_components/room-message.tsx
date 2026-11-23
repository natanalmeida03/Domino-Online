import Link from "next/link";
import type { ReactNode } from "react";

const linkClass =
  "rounded text-[13px] font-medium text-cream transition-colors hover:text-mustard focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mustard";

type RoomMessageProps = {
  title: string;
  children?: ReactNode;
  /** `alert` para erros (anunciado na hora pelo leitor de tela); `status` para avisos. */
  role?: "alert" | "status";
};

/** Aviso centralizado no tampo da mesa, com atalhos para o início e para outro código. */
export function RoomMessage({ title, children, role = "alert" }: RoomMessageProps) {
  return (
    <div className="relative m-auto flex max-w-[360px] flex-col items-center gap-5 px-6 text-center">
      <p role={role} className="font-wonk font-display text-2xl leading-tight font-black text-cream">
        {title}
      </p>
      {children}
      <div className="flex items-center gap-6">
        <Link href="/mesa/entrar" className={linkClass}>
          Entrar com outro código
        </Link>
        <Link href="/" className={linkClass}>
          Voltar ao início
        </Link>
      </div>
    </div>
  );
}
