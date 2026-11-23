import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { RoomMessage } from "@/app/mesa/_components/room-message";
import { TableFrame } from "@/app/mesa/_components/table-frame";
import { isValidRoomCode, normalizeRoomCode } from "@/lib/room/room-code";
import { JoinGate } from "./_components/join-gate";
import { WaitingRoomDemo } from "./_components/waiting-room-demo";
import { loadRoomAccess } from "./_lib/load-room-access";

export const metadata: Metadata = {
  title: "Sala de espera · Dominó Online",
  description: "Convide seus amigos e combine as regras da mesa.",
};

async function Room({ params }: { params: PageProps<"/mesa/[codigo]">["params"] }) {
  const { codigo } = await params;
  const code = normalizeRoomCode(codigo);
  if (!isValidRoomCode(code)) notFound();
  // Link digitado em minúsculas ou com espaços: leva para o endereço canônico.
  if (code !== codigo) redirect(`/mesa/${code}`);

  // A mesa depende da sessão e do banco: tudo daqui em diante roda só na requisição.
  await connection();
  const access = await loadRoomAccess(code);
  switch (access.kind) {
    case "not-found":
      return <RoomMessage title="Mesa não encontrada." />;
    case "closed":
      return <RoomMessage title="Esta mesa foi encerrada." />;
    case "outsider":
      return <JoinGate code={code} />;
    case "member":
      if (access.status === "playing") {
        return <RoomMessage role="status" title="A partida já começou." />;
      }
      return <WaitingRoomDemo code={code} />;
  }
}

export default function RoomPage({ params }: PageProps<"/mesa/[codigo]">) {
  return (
    <TableFrame>
      <Suspense
        fallback={
          <p role="status" className="relative m-auto text-sm text-sage">
            Abrindo a mesa...
          </p>
        }
      >
        <Room params={params} />
      </Suspense>
    </TableFrame>
  );
}
