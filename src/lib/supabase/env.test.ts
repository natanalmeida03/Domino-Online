import { afterEach, describe, expect, it, vi } from "vitest";

import { getSupabaseEnv } from "./env";

describe("getSupabaseEnv", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("retorna URL e chave quando as variáveis existem", () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://exemplo.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_teste");

    expect(getSupabaseEnv()).toEqual({
      url: "https://exemplo.supabase.co",
      publishableKey: "sb_publishable_teste",
    });
  });

  it("lança erro quando falta alguma variável", () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "");

    expect(() => getSupabaseEnv()).toThrow(/Variáveis do Supabase ausentes/);
  });
});
