import type { Metadata } from "next";
// до запуска раздел закрыт от поисковиков; при открытии строку robots убрать
export const metadata: Metadata = { robots: { index: false }, title: "Машины из Китая под заказ", description: "Подержанные машины из Китая с ценой под ключ в Ташкенте: машина, доставка, растаможка." };
export default function L({ children }: { children: React.ReactNode }) { return children; }
