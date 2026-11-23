"use client";

import { useEffect } from "react";
import { TableFrame } from "./_components/table-frame";
import { fontClasses } from "./fonts";
import "./globals.css";

type GlobalErrorProps = {
  error: Error & { digest?: string };
  retry: () => void;
};

/** Substitui o layout raiz quando ele mesmo falha, por isso traz o próprio `<html>`. */
export default function GlobalError({ error, retry }: GlobalErrorProps) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <html lang="pt-BR" className={`${fontClasses} h-full antialiased`}>
      <body className="flex min-h-full flex-col font-sans">
        <title>Algo deu errado · Dominó Online</title>
        <TableFrame>
          <div className="relative m-auto flex max-w-[360px] flex-col items-center gap-5 px-6 text-center">
            <p role="alert" className="font-wonk font-display text-2xl leading-tight font-black text-cream">
              Algo deu errado.
            </p>
            <p className="text-[15px] text-sage">O Dominó Online não abriu. Tente de novo em instantes.</p>
            <button
              type="button"
              onClick={() => retry()}
              className="rounded-xl bg-mustard px-8 py-3 text-[15px] font-bold text-ink transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cream"
            >
              Tentar de novo
            </button>
          </div>
        </TableFrame>
      </body>
    </html>
  );
}
