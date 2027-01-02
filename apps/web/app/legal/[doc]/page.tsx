import type { Metadata } from "next";
import { DOCS, type DocId, docOf } from "@/lib/legal";
import { LegalView } from "./view";

export const dynamicParams = false;
export const generateStaticParams = () => DOCS.map(([doc]) => ({ doc }));
export async function generateMetadata({ params }: { params: Promise<{ doc: DocId }> }): Promise<Metadata> { const d = docOf((await params).doc, "ru"); return { title: d.title, description: d.lead }; }
export default async function Legal({ params }: { params: Promise<{ doc: DocId }> }) { return <LegalView id={(await params).doc} />; }
