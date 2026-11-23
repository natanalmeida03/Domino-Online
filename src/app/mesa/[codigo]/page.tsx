import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { getRoomView } from "@/app/_actions/waiting-room";
import { RoomMessage } from "@/app/mesa/_components/room-message";
import { TableFrame } from "@/app/mesa/_components/table-frame";
import { isValidRoomCode, normalizeRoomCode } from "@/lib/room/room-code";
import { JoinGate } from "./_components/join-gate";
import { LiveMatch } from "./_components/live-match";
import { LiveWaitingRoom } from "./_components/live-waiting-room";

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
  const view = await getRoomView(code);
  switch (view.kind) {
    case "not-found":
      return <RoomMessage title="Mesa não encontrada." />;
    case "closed":
      return <RoomMessage title="Esta mesa foi encerrada." />;
    case "playing":
      return <LiveMatch key={view.viewerId} code={code} view={view} />;
    case "outsider":
      return <JoinGate code={code} />;
    case "waiting":
      return <LiveWaitingRoom key={view.viewerId} code={code} initialView={view} />;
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
