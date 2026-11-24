import type { ReactNode } from "react";
import type { TableStyle } from "@/lib/appearance/appearance";

/**
 * Tampo da mesa no estilo escolhido, por cima do feltro do `TableFrame`. As cores do que fica
 * sobre ele (`text-table-*`, `bg-table-*`) seguem o estilo pelo `data-table`.
 */
export function TableSurface({ table, children }: { table: TableStyle; children: ReactNode }) {
  return (
    <div data-table={table} className="contents">
      <div aria-hidden className="table-surface pointer-events-none absolute inset-0" />
      {children}
    </div>
  );
}
