import type { Metadata } from "next";

import { resolveAppUrl } from "@/lib/site";

import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(resolveAppUrl()),
  title: "Azonix — Painel",
  icons: { icon: "/azonix-logo.png" },
  description: "Gerenciamento de servidores DNS parceiros e dispositivos do app OTT/IPTV.",
  alternates: {
    canonical: "/",
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
