import type { ReactNode } from "react";

/**
 * Tampo verde das telas da mesa. No celular ele ocupa a tela inteira, sem moldura; no PC
 * fica sobre um fundo de madeira lisa, com uma borda só.
 */
export function TableFrame({ children }: { children: ReactNode }) {
  return (
    <main className="flex flex-1 sm:wood-frame sm:p-6">
      <div className="felt relative flex min-h-dvh min-w-0 flex-1 flex-col overflow-hidden sm:min-h-[calc(100dvh-48px)] sm:rounded-[32px] sm:border sm:border-rim-border/60 sm:shadow-[0_12px_40px_rgb(0_0_0/0.45)]">
        {children}
      </div>
    </main>
  );
}
