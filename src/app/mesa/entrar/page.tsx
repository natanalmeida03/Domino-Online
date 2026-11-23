import type { Metadata } from "next";
import { TableFrame } from "@/app/mesa/_components/table-frame";
import { JoinRoomScreen } from "./_components/join-room-screen";

export const metadata: Metadata = {
  title: "Entrar na mesa · Dominó Online",
  description: "Entre na mesa dos seus amigos com o código ou o link de convite.",
  robots: { index: false },
};

export default function JoinRoomPage() {
  return (
    <TableFrame>
      <JoinRoomScreen />
    </TableFrame>
  );
}
