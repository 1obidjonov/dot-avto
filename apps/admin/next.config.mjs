// фото людей отдаёт dot ID
const dot = new URL(process.env.DOT_ID_URL || process.env.NEXT_PUBLIC_DOT_ID || "https://dot-id.vercel.app").origin;
const csp = "default-src 'self'; img-src 'self' data: https://c1.xinstatic.com https://cdn4.telesco.pe " + (process.env.SITE_ORIGINS ?? "").split(",")[0] + " " + dot + "; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'" + (process.env.NODE_ENV === "production" ? "" : " 'unsafe-eval'") + "; frame-ancestors 'none'; base-uri 'self'; form-action 'self'";
/** Расчёт цены, словари и дизайн общие с сайтом: apps/web (alias @). */
export default {
  htmlLimitedBots: /.*/, // заголовок страницы сразу в ответе, без досылки
  trailingSlash: true,
  poweredByHeader: false,
  experimental: { externalDir: true },
  outputFileTracingIncludes: { "/pub/og/[id]": ["./og/*"], "/pub/check": ["./bin/**/*"] }, // шрифты и знак для картинок к ссылкам; чтение присланных объявлений (scripts/engine.mjs)
  outputFileTracingRoot: new URL("../..", import.meta.url).pathname,
  redirects: async () => [{ source: "/price/:path*", destination: "/import/price/:path*", permanent: false }], // старый адрес
  headers: async () => [{ source: "/:path*", headers: [
    { key: "Content-Security-Policy", value: csp }, { key: "X-Frame-Options", value: "DENY" }, { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "Referrer-Policy", value: "no-referrer" }, { key: "X-Robots-Tag", value: "noindex, nofollow" } ] }],
};
