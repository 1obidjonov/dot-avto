import { Prices, meta, yearParams } from "../../view";
type P = { params: Promise<{ car: string; year: string }> };
export const dynamicParams = false;
export const generateStaticParams = yearParams;
export const generateMetadata = async ({ params }: P) => meta("ru", await params);
export default async function Page({ params }: P) { return <Prices L="ru" {...await params} />; }
