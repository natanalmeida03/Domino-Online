import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { JoinRoomScreen } from "./join-room-screen";

const push = vi.fn();
const joinRoom = vi.fn();
const startGuestSession = vi.fn();

vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));
vi.mock("@/app/_actions/join-room", () => ({
  joinRoom: (code: string, name?: string) => joinRoom(code, name),
}));
vi.mock("@/app/_actions/guest-session", () => ({
  startGuestSession: (name: string) => startGuestSession(name),
}));

function codeInput() {
  return screen.getByLabelText("Código da mesa") as HTMLInputElement;
}

describe("JoinRoomScreen", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    joinRoom.mockResolvedValue({ ok: true, code: "K7P4XM" });
  });

  it("deixa o código em maiúsculas enquanto digita", () => {
    render(<JoinRoomScreen />);
    fireEvent.change(codeInput(), { target: { value: "k7p4" } });
    expect(codeInput().value).toBe("K7P4");
  });

  it("fica só com o código quando colam o link inteiro", () => {
    render(<JoinRoomScreen />);
    fireEvent.change(codeInput(), { target: { value: "https://domino.app/mesa/k7p4xm" } });
    expect(codeInput().value).toBe("K7P4XM");
  });

  it("entra na mesa e leva para a sala de espera", async () => {
    render(<JoinRoomScreen />);
    fireEvent.change(codeInput(), { target: { value: "k7p4xm" } });
    fireEvent.click(screen.getByRole("button", { name: "Entrar" }));

    await waitFor(() => expect(push).toHaveBeenCalledWith("/mesa/K7P4XM"));
    expect(joinRoom).toHaveBeenCalledWith("K7P4XM", undefined);
  });

  it("avisa código incompleto sem chamar o servidor", () => {
    render(<JoinRoomScreen />);
    fireEvent.change(codeInput(), { target: { value: "K7P" } });
    fireEvent.click(screen.getByRole("button", { name: "Entrar" }));

    expect(screen.getByRole("alert")).toHaveTextContent("6 letras e números");
    expect(codeInput()).toHaveAttribute("aria-invalid", "true");
    expect(joinRoom).not.toHaveBeenCalled();
  });

  it("mostra o erro do servidor de forma acessível", async () => {
    joinRoom.mockResolvedValue({ ok: false, reason: "full", error: "Mesa cheia." });
    render(<JoinRoomScreen />);
    fireEvent.change(codeInput(), { target: { value: "K7P4XM" } });
    fireEvent.click(screen.getByRole("button", { name: "Entrar" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Mesa cheia.");
    expect(push).not.toHaveBeenCalled();
  });

  it("pede o nome quando não há sessão e tenta de novo depois", async () => {
    joinRoom.mockResolvedValueOnce({ ok: false, reason: "no-session" });
    startGuestSession.mockResolvedValue({ ok: true, name: "Lu", userId: "u1" });
    render(<JoinRoomScreen />);
    fireEvent.change(codeInput(), { target: { value: "K7P4XM" } });
    fireEvent.click(screen.getByRole("button", { name: "Entrar" }));

    fireEvent.change(await screen.findByLabelText("Seu nome"), { target: { value: "Lu" } });
    fireEvent.click(screen.getByRole("button", { name: "Entrar na mesa" }));

    await waitFor(() => expect(push).toHaveBeenCalledWith("/mesa/K7P4XM"));
    expect(joinRoom).toHaveBeenLastCalledWith("K7P4XM", "Lu");
  });
});
