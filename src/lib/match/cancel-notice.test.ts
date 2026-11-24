import { describe, expect, it } from "vitest";

import { clearCancelNotice, hasCancelNotice, rememberCancelNotice } from "./cancel-notice";

function memoryStorage() {
  const items = new Map<string, string>();
  return {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
    removeItem: (key: string) => void items.delete(key),
  };
}

const throwing = {
  getItem: () => {
    throw new Error("bloqueado");
  },
  setItem: () => {
    throw new Error("bloqueado");
  },
  removeItem: () => {
    throw new Error("bloqueado");
  },
};

describe("aviso de partida cancelada", () => {
  it("guarda o aviso por mesa até ser apagado", () => {
    const storage = memoryStorage();
    expect(hasCancelNotice(storage, "mesa-1")).toBe(false);

    rememberCancelNotice(storage, "mesa-1");
    expect(hasCancelNotice(storage, "mesa-1")).toBe(true);
    expect(hasCancelNotice(storage, "mesa-2")).toBe(false);

    clearCancelNotice(storage, "mesa-1");
    expect(hasCancelNotice(storage, "mesa-1")).toBe(false);
  });

  it("sem armazenamento ou com ele bloqueado, não quebra e não mostra aviso", () => {
    expect(() => rememberCancelNotice(null, "mesa-1")).not.toThrow();
    expect(hasCancelNotice(null, "mesa-1")).toBe(false);
    expect(() => rememberCancelNotice(throwing, "mesa-1")).not.toThrow();
    expect(hasCancelNotice(throwing, "mesa-1")).toBe(false);
    expect(() => clearCancelNotice(throwing, "mesa-1")).not.toThrow();
  });
});
