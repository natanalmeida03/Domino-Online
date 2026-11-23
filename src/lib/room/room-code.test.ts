import { describe, expect, it } from "vitest";

import {
  generateRoomCode,
  isValidRoomCode,
  normalizeRoomCode,
  parseRoomCodeInput,
  ROOM_CODE_ALPHABET,
  ROOM_CODE_LENGTH,
} from "./room-code";

/** Fonte aleatória que devolve os valores dados, em ordem. */
function sequence(...values: number[]) {
  let i = 0;
  return () => values[i++ % values.length];
}

describe("ROOM_CODE_ALPHABET", () => {
  it("não tem caracteres que se confundem nem repetidos", () => {
    for (const char of "0O1I") expect(ROOM_CODE_ALPHABET).not.toContain(char);
    expect(new Set(ROOM_CODE_ALPHABET).size).toBe(ROOM_CODE_ALPHABET.length);
  });
});

describe("generateRoomCode", () => {
  it("gera 6 caracteres do alfabeto, no formato aceito pelo banco", () => {
    for (let i = 0; i < 200; i++) {
      const code = generateRoomCode();
      expect(code).toHaveLength(ROOM_CODE_LENGTH);
      expect(code).toMatch(/^[A-Z0-9]{6}$/);
      expect(isValidRoomCode(code)).toBe(true);
    }
  });

  it("usa a fonte aleatória recebida", () => {
    expect(generateRoomCode(sequence(0))).toBe("AAAAAA");
    expect(generateRoomCode(sequence(0.999999))).toBe("999999");
    expect(generateRoomCode(sequence(0, 0.5, 0.999999))).toBe("AS9AS9");
  });

  it("não sai do alfabeto mesmo se a fonte devolver 1", () => {
    expect(generateRoomCode(sequence(1))).toBe("999999");
  });

  it("varia entre chamadas", () => {
    const codes = new Set(Array.from({ length: 100 }, () => generateRoomCode()));
    expect(codes.size).toBeGreaterThan(95);
  });
});

describe("normalizeRoomCode", () => {
  it("tira espaços e hífens e passa para maiúsculas", () => {
    expect(normalizeRoomCode(" k7p 4x-2m ")).toBe("K7P4X2M");
    expect(normalizeRoomCode("abc234")).toBe("ABC234");
  });
});

describe("isValidRoomCode", () => {
  it.each(["ABC234", "ZZZZZZ", "K7P4XM"])("aceita %s", (code) => {
    expect(isValidRoomCode(code)).toBe(true);
  });

  it.each(["", "ABC23", "ABC2345", "abc234", "ABC10O", "ABCDEI", "ABC 23", "NOVA"])(
    "recusa %j",
    (code) => {
      expect(isValidRoomCode(code)).toBe(false);
    },
  );
});

describe("parseRoomCodeInput", () => {
  it("normaliza o código digitado", () => {
    expect(parseRoomCodeInput(" k7p-4xm ")).toBe("K7P4XM");
  });

  it.each([
    "https://domino.exemplo.com/mesa/K7P4XM",
    "http://localhost:3000/mesa/k7p4xm?origem=zap#topo",
    "domino.exemplo.com/mesa/K7P4XM/",
    "Bora jogar? https://domino.exemplo.com/mesa/K7P4XM",
  ])("extrai o código do link %j", (link) => {
    expect(parseRoomCodeInput(link)).toBe("K7P4XM");
  });
});
