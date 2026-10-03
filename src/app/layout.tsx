import type { Metadata } from "next";

import "./globals.css";

export const metadata: Metadata = {
  title: "SlimPlay — Painel",
  description: "Gerenciamento de servidores DNS parceiros e dispositivos do app OTT/IPTV.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
