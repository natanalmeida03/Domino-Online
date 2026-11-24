"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { IconButton } from "@/app/_components/icon-button";
import { ChatIcon } from "@/app/_components/icons";
import { QUICK_MESSAGES, type QuickMessageId } from "@/lib/match/quick-messages";

type QuickMessageMenuProps = {
  onSend: (id: QuickMessageId) => void;
  /** Ainda no intervalo entre envios: as frases ficam desabilitadas por alguns segundos. */
  coolingDown?: boolean;
};

/** Botão de mensagens rápidas: abre a lista de frases pré-definidas para mandar à mesa. */
export function QuickMessageMenu({ onSend, coolingDown = false }: QuickMessageMenuProps) {
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const wrapperRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLUListElement>(null);

  useEffect(() => {
    if (!open) return;
    menuRef.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();

    function handlePointerDown(event: PointerEvent) {
      if (!wrapperRef.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, [open]);

  function close() {
    setOpen(false);
    wrapperRef.current?.querySelector<HTMLButtonElement>("button")?.focus();
  }

  function handleKeyDown(event: KeyboardEvent<HTMLUListElement>) {
    const items = Array.from(menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? []);
    const index = items.indexOf(document.activeElement as HTMLElement);
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      close();
    } else if (event.key === "ArrowDown") {
      event.preventDefault();
      items[(index + 1) % items.length]?.focus();
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      items[(index - 1 + items.length) % items.length]?.focus();
    } else if (event.key === "Tab") {
      setOpen(false);
    }
  }

  return (
    <div ref={wrapperRef} className="relative">
      <IconButton
        label="Mensagens"
        icon={<ChatIcon />}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => setOpen((value) => !value)}
      />
      {open ? (
        <ul
          ref={menuRef}
          id={menuId}
          role="menu"
          aria-label="Mensagens"
          onKeyDown={handleKeyDown}
          className="absolute top-full right-0 z-30 mt-1 w-max min-w-[200px] rounded-lg border border-field-border-soft bg-field p-1 shadow-[0_8px_24px_rgb(0_0_0/0.35)]"
        >
          {QUICK_MESSAGES.map((message) => (
            <li key={message.id} role="none">
              <button
                type="button"
                role="menuitem"
                tabIndex={-1}
                aria-disabled={coolingDown}
                onClick={() => {
                  if (coolingDown) return;
                  close();
                  onSend(message.id);
                }}
                className="block w-full rounded-md px-3 py-2 text-left text-[14px] font-medium text-cream transition-colors hover:bg-felt-card focus-visible:bg-felt-card focus-visible:outline-none aria-disabled:cursor-wait aria-disabled:opacity-50"
              >
                {message.text}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
