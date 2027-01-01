import { Prices, carParams, meta } from "../../cena/view";
type P = { params: Promise<{ car: string }> };
export const dynamicParams = false;
export const generateStaticParams = carParams;
export const generateMetadata = async ({ params }: P) => meta("uz", await params);
export default async function Page({ params }: P) { return <Prices L="uz" {...await params} />; }
