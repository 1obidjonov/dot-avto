// Точечная графика dot: вся графика — матрица точек.
import type { ReactElement } from "react";
// Карта: строки через пробел. '#' — точка fg, 'o' — акцентная acc, ':' — бледная (line), '.' — пусто, 'n' — шум (гаснет).

export const G = {
  // 7×7 — интерфейс
  car: ".......  ..###..  .#...#.  #######  #o###o#  #######  .#...#.",
  search: ".###...  #...#..  #...#..  #...#..  .###...  ....#..  .....#.",
  heart: ".##.##.  #######  #######  #######  .#####.  ..###..  ...#...",
  bell: "...#...  ..###..  .#####.  .#####.  .#####.  #######  ...o...",
  sliders: "..#....  #######  ..#....  .......  ....#..  #######  ....#..",
  sort: ".#.....  ###....  .#.....  .#...#.  .#...#.  ....###  .....#.",
  ext: "..#####  .....##  ....#.#  ...#..#  ..#....  .#.....  #......",
  share: "...#...  ..###..  .#.#.#.  ...#...  ...#...  #.....#  #######",
  cal: ".#...#.  #######  #.....#  #.#.#.#  #.....#  #.#.o.#  #######",
  gauge: ".......  ..###..  .#...#.  #....##  #...#.#  #..o..#  #.....#",
  engine: ".#.#.#.  .#.#.#.  #######  #.....#  #..o..#  #.....#  #######",
  gear: "...#...  .#####.  ##...##  .#.o.#.  ##...##  .#####.  ...#...",
  fuel: "####...  #..#.#.  #..#..#  ####..#  ####..#  ####.#.  ####...",
  drop: "...#...  ..###..  .#####.  #######  #######  .#####.  ..###..",
  color: "..###..  .###.#.  ####..#  ####..#  ####..#  .###.#.  ..###..",
  bars: "......#  ......#  ....#.#  ....#.#  ..#.#.#  ..#.#.#  #.#.#.#",
  pin: "..###..  .#...#.  .#.o.#.  .#...#.  ..#.#..  ...#...  .......",
  clock: "..###..  .#.#.#.  #..#..#  #..oo.#  #.....#  .#...#.  ..###..",
  check: ".......  ......#  .....#.  #...#..  .#.#...  ..#....  .......",
  lock: "..###..  .#...#.  .#...#.  #######  ###o###  #######  #######",
  user: "..###..  ..###..  ..###..  .......  .#####.  #######  #######",
  percent: "##....#  ##...#.  ....#..  ...#...  ..#....  .#...##  #....##",
  camera: "..###..  #######  #.....#  #..#..#  #.#.#.#  #..#..#  #######",
  drive: "##...##  ##...##  ...#...  .#####.  ...#...  ##...##  ##...##",
  doc: "#####..  #...##.  #.....#  #.###.#  #.....#  #.###.#  #######",
  trash: ".#####.  #######  .#...#.  .#.#.#.  .#.#.#.  .#...#.  ..###..",
  sun: "#..#..#  .......  ..###..  #.###.#  ..###..  .......  #..#..#",
  moon: "..###..  .##....  ##.....  ##.....  ##.....  .##...#  ..####.",
  list: "o.#####  .......  #.#####  .......  #.#####  .......  #.###..",
  tray: "...#...  ...#...  .#.#.#.  ..###..  ...#...  #.....#  #######",
  // 5×5 — меню, мелкие кнопки
  feed: "#.#.#  .....  #.#.#  .....  #.#.#",
  grid5: "##.##  ##.##  .....  ##.##  ##.##",
  rows5: "#.###  .....  #.###  .....  #.###",
  x: "#...#  .#.#.  ..#..  .#.#.  #...#",
  left: "..#..  .#...  #....  .#...  ..#..",
  right: "..#..  ...#.  ....#  ...#.  ..#..",
  down: ".....  #...#  .#.#.  ..#..  .....",
  plus: "..#..  ..#..  #####  ..#..  ..#..",
} as const;
export type GlyphName = keyof typeof G;

const rows = (map: string) => map.trim().split(/\s+/);

/** Размеры глифов — одна шкала на весь продукт (сторона квадрата в px). Точка = сторона / (1,5·клеток − 0,5), зазор — половина точки:
 *  xs — крестик в чипе, sm — иконка в кнопке и строке, md — вкладки и плитки характеристик, lg — заметные действия, xl — пустые состояния. */
export const GS = { xs: 12, sm: 16, md: 20, lg: 28, xl: 56 } as const;
export type GlyphSize = keyof typeof GS;

/** Пиктограмма из точек: 7×7 (или 5×5 для стрелок и вида) вписывается в квадрат выбранного размера. */
export function Glyph({ name, s = "sm", className, title }: { name: GlyphName; s?: GlyphSize; className?: string; title?: string }) {
  const r = rows(G[name]);
  const n = Math.max(r.length, r[0].length);
  const size = GS[s] / (1.5 * n - 0.5), gap = size / 2, step = size + gap;
  const w = r[0].length * step - gap, h = r.length * step - gap;
  return (
    <svg className={`gl ${className ?? ""}`} width={w} height={h} viewBox={`0 0 ${w} ${h}`} role={title ? "img" : undefined}
      aria-hidden={title ? undefined : true} aria-label={title}>
      {r.flatMap((row, y) => [...row].map((ch, x) => ch === "." ? null : (
        <circle key={`${x}.${y}`} cx={x * step + size / 2} cy={y * step + size / 2} r={size / 2}
          className={ch === "o" ? "da" : ch === ":" ? "dg" : "df"} />
      )))}
    </svg>
  );
}

// Машина сбоку: из шума объявлений собирается одна машина, красная точка — фара.
const CAR = [
  "...........##########...........",
  ".........##....#.....##.........",
  "........#......#.......#........",
  ".......#.......#........#.......",
  "..######................######..",
  ".#............................#.",
  "#o....###..............###.....#",
  "#....#...#............#...#....#",
  ".###..###..##########..###..###.",
  ".....#...#............#...#.....",
  "......###..............###......",
];

/** Иллюстрация героя: бледная сетка, шум гаснет, загорается машина, затем красная фара. Детерминированная. */
export function HeroCar({ size = 9, gap = 5 }: { size?: number; gap?: number }) {
  const W = 40, H = 15, ox = 4, oy = 2;
  const step = size + gap;
  const cells: ReactElement[] = [];
  let seed = 7;
  const rnd = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const ch = CAR[y - oy]?.[x - ox] ?? ".";
    const r = rnd();
    const cls = ch === "#" ? "df hc" : ch === "o" ? "da hc ha" : r < 0.18 ? "dg hn" : "dg";
    const delay = ch === "#" ? 0.9 + (x - ox) * 0.025 : ch === "o" ? 1.9 : r * 0.6;
    cells.push(<circle key={`${x}.${y}`} cx={x * step + size / 2} cy={y * step + size / 2} r={size / 2} className={cls}
      style={{ animationDelay: `${delay.toFixed(2)}s` }} />);
  }
  const w = W * step - gap, h = H * step - gap;
  return <svg className="hero-car" viewBox={`0 0 ${w} ${h}`} aria-hidden>{cells}</svg>;
}

/** Силуэт машины из точек — спокойный, без анимации: заглушка для объявлений без фото. */
export function CarMark() {
  const size = 6, gap = 3.5, step = size + gap, W = 32, H = 11;
  const cells: ReactElement[] = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const ch = CAR[y]?.[x] ?? ".";
    if (ch !== ".") cells.push(<circle key={`${x}.${y}`} cx={x * step + size / 2} cy={y * step + size / 2} r={size / 2} className={ch === "o" ? "da" : "df"} />);
  }
  return <svg className="car-mark" viewBox={`0 0 ${W * step - gap} ${H * step - gap}`} aria-hidden>{cells}</svg>;
}

/** Шкала из точек: n точек, закрашены первые `on`. Для позиции комплектации и т. п. */
export function DotScale({ on, n = 4, acc = false }: { on: number; n?: number; acc?: boolean }) {
  return (
    <span className="dscale" aria-label={`${on} из ${n}`}>
      {Array.from({ length: n }, (_, i) => <i key={i} className={i < on ? (acc && i === on - 1 ? "now" : "on") : ""} />)}
    </span>
  );
}

/** 24 точки: шкала от −30% до +30% к медиане, красная — эта машина. */
export function MarketBar({ diff }: { diff: number }) {
  const pos = Math.max(0, Math.min(23, Math.round(((diff + 0.3) / 0.6) * 23)));
  return (
    <div className="dotbar" aria-hidden>
      {Array.from({ length: 24 }, (_, i) => <i key={i} className={i === pos ? "now" : i === 11 || i === 12 ? "on" : ""} />)}
    </div>
  );
}

/** Гистограмма из точек: столбцы по `bins`, высота — до `rows` точек.
 * `sel` — диапазон столбцов, который закрашивается fg (остальные — line); `mark` — столбец, отмеченный красным. */
export function DotHisto({ bins, rows: R = 8, sel, mark, onPick }: {
  bins: number[]; rows?: number; sel?: [number, number]; mark?: number; onPick?: (i: number) => void;
}) {
  const max = Math.max(1, ...bins);
  return (
    <div className="histo" style={{ gridTemplateColumns: `repeat(${bins.length}, minmax(0, 1fr))` }}>
      {bins.map((v, i) => {
        const h = v ? Math.max(1, Math.round((v / max) * R)) : 0;
        const inSel = !sel || (i >= sel[0] && i <= sel[1]);
        const Cell = onPick ? "button" : "span";
        return (
          <Cell key={i} className={`hcol ${inSel ? "in" : ""} ${i === mark ? "mark" : ""}`} type={onPick ? "button" : undefined}
            onClick={onPick ? () => onPick(i) : undefined} aria-label={onPick ? `${v}` : undefined} tabIndex={onPick ? -1 : undefined}>
            {Array.from({ length: R }, (_, k) => <i key={k} className={R - k <= h ? "f" : ""} />)}
          </Cell>
        );
      })}
    </div>
  );
}

/** Индикатор загрузки: три точки, средняя — красная. */
export function DotLoader({ label = "Загружаю" }: { label?: string }) {
  return <span className="dload" role="status" aria-label={label}><i /><i /><i /></span>;
}

/** Знак «dot.avto» точечной матрицей 5×7: бледная сетка, буквы проявляются слева направо, точка — красная. */
const LETTERS: Record<string, string[]> = {
  d: ["....#", "....#", ".####", "#...#", "#...#", "#...#", ".####"],
  o: [".....", ".....", ".###.", "#...#", "#...#", "#...#", ".###."],
  t: [".#...", ".#...", "####.", ".#...", ".#...", ".#..#", "..##."],
  a: [".....", ".....", ".###.", "....#", ".####", "#...#", ".####"],
  v: [".....", ".....", "#...#", "#...#", "#...#", ".#.#.", "..#.."],
  ".": [".", ".", ".", ".", ".", ".", "o"],
};
export function DotWord({ text = "dot.avto" }: { text?: string }) {
  const cols: string[][] = [];
  [...text].forEach((ch, i) => {
    const g = LETTERS[ch];
    if (!g) return;
    if (i) cols.push(Array(7).fill("."));
    for (let x = 0; x < g[0].length; x++) cols.push(g.map((row) => row[x]));
  });
  const cells: ReactElement[] = [];
  cols.forEach((col, x) => col.forEach((ch, y) => {
    cells.push(<circle key={`${x}.${y}`} cx={x + 0.5} cy={y + 0.5} r={0.4} className={ch === "#" ? "df wd" : ch === "o" ? "da wd" : "dg"}
      style={ch === "." ? undefined : { animationDelay: `${(x * 0.018).toFixed(3)}s` }} />);
  }));
  return <svg className="dotword" viewBox={`0 0 ${cols.length} 7`} role="img" aria-label={text}>{cells}</svg>;
}
