type AnchorRect = { top: number; bottom: number; right: number };
type Size = { width: number; height: number };

export type MenuPlacement = { top: number; left: number; side: "top" | "bottom" };

/** Distância entre o botão e o menu. */
const GAP = 4;
/** Margem mínima entre o menu e a borda da tela. */
const MARGIN = 8;

/**
 * Posição (em coordenadas da tela, para `position: fixed`) de um menu alinhado à direita
 * do botão que o abre. Abre embaixo quando cabe; senão, abre para cima. Se não couber em
 * nenhum dos lados, usa o lado com mais espaço e prende o menu dentro da tela.
 */
export function placeMenu(anchor: AnchorRect, menu: Size, viewport: Size): MenuPlacement {
  const spaceBelow = viewport.height - anchor.bottom - GAP - MARGIN;
  const spaceAbove = anchor.top - GAP - MARGIN;
  const side =
    menu.height <= spaceBelow || spaceBelow >= spaceAbove ? "bottom" : "top";

  const preferredTop = side === "bottom" ? anchor.bottom + GAP : anchor.top - GAP - menu.height;
  const top = clamp(preferredTop, MARGIN, viewport.height - MARGIN - menu.height);
  const left = clamp(anchor.right - menu.width, MARGIN, viewport.width - MARGIN - menu.width);

  return { top, left, side };
}

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(value, max));
}
