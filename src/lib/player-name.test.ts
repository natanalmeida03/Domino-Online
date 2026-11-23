import { describe, expect, it } from "vitest";
import {
  PLAYER_NAME_MAX_LENGTH,
  PLAYER_NAME_MIN_LENGTH,
  validatePlayerName,
} from "./player-name";

describe("validatePlayerName", () => {
  it("aceita um nome válido e remove espaços das pontas", () => {
    expect(validatePlayerName("  Natan  ")).toEqual({ ok: true, name: "Natan" });
  });

  it("junta espaços repetidos no meio do nome", () => {
    expect(validatePlayerName("Seu   Zé")).toEqual({ ok: true, name: "Seu Zé" });
  });

  it("recusa nome vazio ou só com espaços", () => {
    expect(validatePlayerName("")).toEqual({
      ok: false,
      error: "Informe seu nome para jogar.",
    });
    expect(validatePlayerName("   ").ok).toBe(false);
  });

  it(`recusa nome com menos de ${PLAYER_NAME_MIN_LENGTH} caracteres`, () => {
    expect(validatePlayerName("A")).toEqual({
      ok: false,
      error: `O nome precisa ter pelo menos ${PLAYER_NAME_MIN_LENGTH} caracteres.`,
    });
  });

  it(`recusa nome com mais de ${PLAYER_NAME_MAX_LENGTH} caracteres`, () => {
    expect(validatePlayerName("a".repeat(PLAYER_NAME_MAX_LENGTH + 1))).toEqual({
      ok: false,
      error: `O nome pode ter no máximo ${PLAYER_NAME_MAX_LENGTH} caracteres.`,
    });
    expect(validatePlayerName("a".repeat(PLAYER_NAME_MAX_LENGTH)).ok).toBe(true);
  });

  it("recusa nome sem nenhuma letra ou número", () => {
    expect(validatePlayerName("--..")).toEqual({
      ok: false,
      error: "Use pelo menos uma letra ou número.",
    });
  });
});
