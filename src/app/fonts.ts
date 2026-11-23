import { Fraunces, Inter } from "next/font/google";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

const fraunces = Fraunces({
  variable: "--font-fraunces",
  subsets: ["latin"],
  axes: ["SOFT", "WONK", "opsz"],
});

/** Classes das fontes do site, usadas no `<html>` do layout e da página de erro global. */
export const fontClasses = `${inter.variable} ${fraunces.variable}`;
