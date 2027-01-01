import type { Metadata } from "next";
const title = "Сколько стоит моя машина", description = "Цена вашей машины по объявлениям Узбекистана: модель, год и пробег. Без входа и номера телефона.";
export const metadata: Metadata = { title, description, robots: { index: true, follow: true }, openGraph: { title, description, images: ["https://dotavto.vercel.app/og.png"] }, alternates: { canonical: "https://dotavto.vercel.app/price/" } };
export default function L({ children }: { children: React.ReactNode }) { return children; }
