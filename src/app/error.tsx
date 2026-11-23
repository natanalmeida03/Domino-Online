"use client";

import { useEffect } from "react";
import { TableFrame } from "./_components/table-frame";
import { RoomMessage } from "./mesa/_components/room-message";

type ErrorPageProps = {
  error: Error & { digest?: string };
  retry: () => void;
};

export default function ErrorPage({ error, retry }: ErrorPageProps) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <TableFrame>
      <RoomMessage title="Algo deu errado.">
        <p className="text-[15px] text-sage">Não conseguimos abrir esta tela agora.</p>
        <button
          type="button"
          onClick={() => retry()}
          className="rounded-xl bg-mustard px-8 py-3 text-[15px] font-bold text-ink transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cream"
        >
          Tentar de novo
        </button>
      </RoomMessage>
    </TableFrame>
  );
}
