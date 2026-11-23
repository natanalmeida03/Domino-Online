import { TableFrame } from "./_components/table-frame";

export default function Loading() {
  return (
    <TableFrame>
      <p role="status" className="relative m-auto text-sm text-sage">
        Carregando...
      </p>
    </TableFrame>
  );
}
