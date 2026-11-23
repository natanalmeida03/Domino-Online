import { beforeEach, describe, expect, it, vi } from "vitest";

import { startGuestSession } from "./guest-session";

const auth = {
  getClaims: vi.fn(),
  updateUser: vi.fn(),
  signInAnonymously: vi.fn(),
};
const upsert = vi.fn();
const from = vi.fn(() => ({ upsert }));

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ auth }),
}));

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({ from }),
}));

describe("startGuestSession", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    auth.getClaims.mockResolvedValue({ data: null, error: null });
    auth.updateUser.mockResolvedValue({ data: {}, error: null });
    auth.signInAnonymously.mockResolvedValue({
      data: { user: { id: "novo-usuario" } },
      error: null,
    });
    upsert.mockResolvedValue({ error: null });
  });

  it("rejeita nome inválido sem chamar o Supabase", async () => {
    await expect(startGuestSession(" ")).resolves.toEqual({
      ok: false,
      error: "Informe seu nome para jogar.",
    });
    expect(auth.getClaims).not.toHaveBeenCalled();
    expect(from).not.toHaveBeenCalled();
  });

  it("sem sessão, entra como anônimo e cria o perfil com o nome normalizado", async () => {
    await expect(startGuestSession("  Natan   Almeida ")).resolves.toEqual({
      ok: true,
      name: "Natan Almeida",
      userId: "novo-usuario",
    });

    expect(auth.signInAnonymously).toHaveBeenCalledWith({
      options: { data: { display_name: "Natan Almeida" } },
    });
    expect(auth.updateUser).not.toHaveBeenCalled();
    expect(from).toHaveBeenCalledWith("profiles");
    expect(upsert).toHaveBeenCalledWith({ id: "novo-usuario", display_name: "Natan Almeida" });
  });

  it("com sessão existente, reaproveita o usuário e atualiza o nome", async () => {
    auth.getClaims.mockResolvedValue({ data: { claims: { sub: "usuario-1" } }, error: null });

    await expect(startGuestSession("Natan")).resolves.toEqual({
      ok: true,
      name: "Natan",
      userId: "usuario-1",
    });

    expect(auth.signInAnonymously).not.toHaveBeenCalled();
    expect(auth.updateUser).toHaveBeenCalledWith({ data: { display_name: "Natan" } });
    expect(upsert).toHaveBeenCalledWith({ id: "usuario-1", display_name: "Natan" });
  });

  it("retorna erro genérico quando o login anônimo falha", async () => {
    auth.signInAnonymously.mockResolvedValue({
      data: { user: null },
      error: new Error("Anonymous sign-ins are disabled"),
    });

    const result = await startGuestSession("Natan");

    expect(result.ok).toBe(false);
    expect(upsert).not.toHaveBeenCalled();
  });

  it("retorna erro genérico quando a gravação do perfil falha", async () => {
    upsert.mockResolvedValue({ error: { message: "falhou" } });

    const result = await startGuestSession("Natan");

    expect(result).toEqual({
      ok: false,
      error: "Não foi possível entrar agora. Tente de novo em instantes.",
    });
  });
});
