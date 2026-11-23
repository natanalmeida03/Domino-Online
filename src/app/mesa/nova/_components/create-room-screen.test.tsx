import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PLAYER_NAME_STORAGE_KEY } from "@/lib/player-name";
import { CreateRoomScreen } from "./create-room-screen";

const replace = vi.fn();
const createRoom = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace, push: vi.fn() }),
}));

vi.mock("@/app/_actions/create-room", () => ({
  createRoom: (name?: string) => createRoom(name),
}));

describe("CreateRoomScreen", () => {
  beforeEach(() => {
    replace.mockReset();
    createRoom.mockReset();
    window.localStorage.clear();
  });

  it("cria a mesa com o nome salvo e abre a sala de espera", async () => {
    window.localStorage.setItem(PLAYER_NAME_STORAGE_KEY, "Natan");
    createRoom.mockResolvedValue({ ok: true, code: "K7P4XM" });

    render(<CreateRoomScreen />);

    expect(screen.getByRole("status")).toHaveTextContent("Criando a mesa...");
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/mesa/K7P4XM"));
    expect(createRoom).toHaveBeenCalledTimes(1);
    expect(createRoom).toHaveBeenCalledWith("Natan");
  });

  it("volta para o início quando não há sessão nem nome", async () => {
    createRoom.mockResolvedValue({ ok: false, reason: "no-session" });

    render(<CreateRoomScreen />);

    await waitFor(() => expect(replace).toHaveBeenCalledWith("/"));
    expect(createRoom).toHaveBeenCalledWith(undefined);
  });

  it("mostra o erro e deixa tentar de novo", async () => {
    createRoom
      .mockResolvedValueOnce({ ok: false, reason: "error", error: "Não deu para criar." })
      .mockResolvedValueOnce({ ok: true, code: "ABC234" });

    render(<CreateRoomScreen />);

    expect(await screen.findByRole("alert")).toHaveTextContent("Não deu para criar.");
    expect(screen.getByRole("link", { name: "Voltar ao início" })).toHaveAttribute("href", "/");

    fireEvent.click(screen.getByRole("button", { name: "Tentar de novo" }));

    await waitFor(() => expect(replace).toHaveBeenCalledWith("/mesa/ABC234"));
    expect(createRoom).toHaveBeenCalledTimes(2);
  });
});
