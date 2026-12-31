import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = { title: "dot.avto · админка", robots: { index: false, follow: false } };
export const viewport: Viewport = { width: "device-width", initialScale: 1 };
export default function Root({ children }: { children: React.ReactNode }) {
  return <html lang="ru"><body>{children}</body></html>;
}
