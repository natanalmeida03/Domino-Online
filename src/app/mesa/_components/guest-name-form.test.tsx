import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PLAYER_NAME_STORAGE_KEY } from "@/lib/player-name";
import { GuestNameForm } from "./guest-name-form";

const startGuestSession = vi.fn();

vi.mock("@/app/_actions/guest-session", () => ({
  startGuestSession: (name: string) => startGuestSession(name),
}));

describe("GuestNameForm", () => {
  beforeEach(() => {
    startGuestSession.mockReset();
    startGuestSession.mockImplementation(async (name: string) => ({ ok: true, name }));
    window.localStorage.clear();
  });

  it("começa vazio quando não há nome salvo", () => {
    render(<GuestNameForm submitLabel="Entrar" onReady={() => {}} />);
    expect(screen.getByLabelText("Seu nome")).toHaveValue("");
  });

  it("preenche o nome salvo e o usa ao entrar", async () => {
    window.localStorage.setItem(PLAYER_NAME_STORAGE_KEY, "Natan");
    const onReady = vi.fn();
    render(<GuestNameForm submitLabel="Entrar" onReady={onReady} />);

    expect(screen.getByLabelText("Seu nome")).toHaveValue("Natan");
    fireEvent.click(screen.getByRole("button", { name: "Entrar" }));

    await waitFor(() => expect(onReady).toHaveBeenCalledWith("Natan"));
    expect(startGuestSession).toHaveBeenCalledWith("Natan");
  });

  it("guarda o nome novo quando o jogador troca", async () => {
    window.localStorage.setItem(PLAYER_NAME_STORAGE_KEY, "Natan");
    const onReady = vi.fn();
    render(<GuestNameForm submitLabel="Entrar" onReady={onReady} />);

    fireEvent.change(screen.getByLabelText("Seu nome"), { target: { value: "Maria" } });
    fireEvent.click(screen.getByRole("button", { name: "Entrar" }));

    await waitFor(() => expect(onReady).toHaveBeenCalledWith("Maria"));
    expect(window.localStorage.getItem(PLAYER_NAME_STORAGE_KEY)).toBe("Maria");
  });
});
