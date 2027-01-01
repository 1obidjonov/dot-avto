import { Prices, carParams, meta } from "../view";
type P = { params: Promise<{ car: string }> };
export const dynamicParams = false;
export const generateStaticParams = carParams;
export const generateMetadata = async ({ params }: P) => meta("ru", await params);
export default async function Page({ params }: P) { return <Prices L="ru" {...await params} />; }
