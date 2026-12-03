import type { Metadata, Viewport } from "next";
import Link from "next/link";
import "./globals.css";
import { Brand } from "./ui";

export const metadata: Metadata = {
  title: "dot.avto — все машины Узбекистана в одном месте",
  description: "Объявления о продаже авто со всех площадок и Telegram-каналов Узбекистана. Цена относительно рынка, без дублей.",
  robots: { index: false, follow: false }, // демо закрыто от поиска
  referrer: "no-referrer", // фото с CDN Telegram грузим без Referer
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ru">
      <body>
        <div className="wrap">
          <header className="top">
            <Link href="/"><Brand /></Link>
            <span className="lbl">демо</span>
          </header>
          {children}
          <footer className="foot">
            <span className="lbl">© 2026 dot</span>
            <span className="lbl">Все машины. Одна лента.</span>
          </footer>
        </div>
      </body>
    </html>
  );
}
