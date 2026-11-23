import type { Metadata } from "next";
import { CreateRoomScreen } from "./_components/create-room-screen";

export const metadata: Metadata = {
  title: "Criar mesa · Dominó Online",
  description: "Crie uma mesa privada e convide seus amigos com um código.",
  robots: { index: false },
};

export default function NewRoomPage() {
  return (
    <main className="wood-frame flex flex-1 p-2 sm:p-7">
      <div className="flex min-w-0 flex-1 rounded-[28px] border-2 border-rim-border bg-rim p-1.5 sm:rounded-[44px] sm:p-2">
        <div className="felt relative flex min-h-[calc(100dvh-36px)] min-w-0 flex-1 flex-col overflow-hidden rounded-[22px] sm:min-h-[calc(100dvh-76px)] sm:rounded-[34px]">
          <div
            aria-hidden
            className="pointer-events-none absolute inset-3 rounded-[16px] border border-felt-line sm:inset-[21px] sm:rounded-[24px]"
          />
          <CreateRoomScreen />
        </div>
      </div>
    </main>
  );
}
