// Адрес фото в данных: «url#x,y,w,h,ar@канал/пост:номер». До @ — кадр коллажа, после — исходный пост.
// «r» вместо кадра — обложка круглого видео: показываем кружком.
export type Box = [x: number, y: number, w: number, h: number, ar: number];
export function photoOf(src: string): { u: string; box: Box | null; round: boolean; post: string; n: number } {
  const [u, frag = ""] = src.split("#"), [b, at = ""] = frag.split("@"), [post, n] = at.split(":");
  const v = b && b !== "r" ? b.split(",").map(Number) : [];
  return { u, box: v.length === 5 && v[2] > 0 && v[3] > 0 && v[4] > 0 ? (v as Box) : null, round: b === "r", post, n: Number(n) || 0 };
}
