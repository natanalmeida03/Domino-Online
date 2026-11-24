import { describe, expect, it } from "vitest";
import { placeMenu } from "./menu-position";

const viewport = { width: 375, height: 812 };
const menu = { width: 160, height: 180 };

function anchor(top: number, right = 360, height = 36) {
  return { top, bottom: top + height, right };
}

describe("placeMenu", () => {
  it("abre embaixo do botão quando cabe", () => {
    expect(placeMenu(anchor(100), menu, viewport)).toEqual({ top: 140, left: 200, side: "bottom" });
  });

  it("abre para cima quando não cabe embaixo", () => {
    expect(placeMenu(anchor(700), menu, viewport)).toEqual({ top: 516, left: 200, side: "top" });
  });

  it("fica embaixo, preso à tela, quando não cabe em nenhum dos lados e embaixo há mais espaço", () => {
    const tall = { width: 160, height: 500 };
    const placement = placeMenu(anchor(300), tall, { width: 375, height: 700 });
    expect(placement.side).toBe("bottom");
    expect(placement.top).toBe(192);
  });

  it("não deixa o menu sair pela esquerda da tela", () => {
    expect(placeMenu(anchor(100, 120), menu, viewport).left).toBe(8);
  });
});
