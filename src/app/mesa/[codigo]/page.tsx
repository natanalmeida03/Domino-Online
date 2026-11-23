import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { isValidRoomCode, normalizeRoomCode } from "@/lib/room/room-code";
import { WaitingRoomDemo } from "./_components/waiting-room-demo";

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

  return <WaitingRoomDemo code={code} />;
}

export default function RoomPage({ params }: PageProps<"/mesa/[codigo]">) {
  return (
    <main className="wood-frame flex flex-1 p-2 sm:p-7">
      {/* Acabamento da mesa */}
      <div className="flex min-w-0 flex-1 rounded-[28px] border-2 border-rim-border bg-rim p-1.5 sm:rounded-[44px] sm:p-2">
        {/* Tampo verde */}
        <div className="felt relative flex min-h-[calc(100dvh-36px)] min-w-0 flex-1 flex-col overflow-hidden rounded-[22px] sm:min-h-[calc(100dvh-76px)] sm:rounded-[34px]">
          <div
            aria-hidden
            className="pointer-events-none absolute inset-3 rounded-[16px] border border-felt-line sm:inset-[21px] sm:rounded-[24px]"
          />
          <Suspense
            fallback={
              <p role="status" className="relative m-auto text-sm text-sage">
                Abrindo a mesa...
              </p>
            }
          >
            <Room params={params} />
          </Suspense>
        </div>
      </div>
    </main>
  );
}
