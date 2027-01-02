import type { Metadata, Viewport } from "next";
import "./globals.css";
import { Shell } from "./shell";

export const metadata: Metadata = {
  title: { default: "dot.avto — все машины Узбекистана в одной ленте", template: "%s · dot.avto" },
  description: "Объявления о продаже авто из Telegram-каналов, групп и сайтов Узбекистана. Одна машина — одна карточка, цена относительно рынка.",
  metadataBase: new URL("https://dotavto.vercel.app"),
  openGraph: { siteName: "dot.avto", images: ["/og.png"] },
  robots: { index: false, follow: false }, // демо закрыто от поиска
  referrer: "no-referrer", // фото с CDN Telegram грузим без Referer
};
export const viewport: Viewport = {
  width: "device-width", initialScale: 1, viewportFit: "cover",
  themeColor: [{ media: "(prefers-color-scheme: light)", color: "#ffffff" }, { media: "(prefers-color-scheme: dark)", color: "#000000" }],
};

// тема из настроек ставится до первой отрисовки — без вспышки
const THEME = `try{if(localStorage.getItem("dotavto.lang")==="uz"){document.documentElement.setAttribute("data-l","uz");setTimeout(function(){document.documentElement.classList.add("l-ok")},1500)}}catch(e){}try{var t=JSON.parse(localStorage.getItem("dotavto.v1")||"{}").settings;t&&t.theme&&t.theme!=="system"&&document.documentElement.setAttribute("data-theme",t.theme)}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ru" suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: THEME }} /></head>
      <body><Shell>{children}</Shell></body>
    </html>
  );
}
