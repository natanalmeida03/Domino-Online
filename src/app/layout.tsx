import type { Metadata, Viewport } from "next";
import { fontClasses } from "./fonts";
import "./globals.css";

export const metadata: Metadata = {
  title: "Dominó Online",
  description: "Cada um na sua tela. Todo mundo na mesma mesa.",
};

export const viewport: Viewport = {
  // Cor da moldura de madeira, para a barra do navegador no celular acompanhar a mesa.
  themeColor: "#231d13",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="pt-BR" className={`${fontClasses} h-full antialiased`}>
      <body className="flex min-h-full flex-col font-sans">{children}</body>
    </html>
  );
}
