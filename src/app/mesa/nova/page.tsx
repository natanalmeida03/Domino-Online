import type { Metadata } from "next";
import { CreateRoomScreen } from "./_components/create-room-screen";
import { TableFrame } from "@/app/_components/table-frame";

export const metadata: Metadata = {
  title: "Criar mesa · Dominó Online",
  description: "Crie uma mesa privada e convide seus amigos com um código.",
  robots: { index: false },
};

export default function NewRoomPage() {
  return (
    <TableFrame>
      <CreateRoomScreen />
    </TableFrame>
  );
}
