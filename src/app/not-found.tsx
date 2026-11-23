import type { Metadata } from "next";
import { TableFrame } from "./_components/table-frame";
import { RoomMessage } from "./mesa/_components/room-message";

export const metadata: Metadata = {
  title: "Página não encontrada · Dominó Online",
};

export default function NotFound() {
  return (
    <TableFrame>
      <RoomMessage title="Página não encontrada." role="status">
        <p className="text-[15px] text-sage">O endereço não existe ou a mesa já foi desfeita.</p>
      </RoomMessage>
    </TableFrame>
  );
}
