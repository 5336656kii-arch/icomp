import type { Metadata } from "next";
import { STORE_NAME } from "@/components/brand-logo";
import "./globals.css";

export const metadata: Metadata = {
  title: `${STORE_NAME} — Kassa va Ombor`,
  description: `${STORE_NAME} 2 filialli kompyuter do'koni uchun POS kassa va ombor tizimi`,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="uz" className="h-full antialiased">
      <body className="min-h-full bg-white text-slate-900 font-sans">
        {children}
      </body>
    </html>
  );
}
