// Файлы ленты отдаём только нашим страницам: сайт добавляет заголовок, а запросы без него vercel.json отправляет на правила сайта.
// Копировать это не запрещает, но простые выгрузки и чужие сайты отсекает.
// Свежие файлы лежат отдельно от сайта (/live/* → ветка data, см. .github/data.sh): машины обновляются без выкладки.
// Не ответили за 6 секунд или с ошибкой — берём копию, которая уехала вместе с сайтом.
const headers = { "x-dot": "avto" };
export async function pull(path: string): Promise<Response> {
  const stop = new AbortController(), timer = setTimeout(() => stop.abort(), 6000);
  try {
    const r = await fetch(`/live${path}`, { headers, signal: stop.signal });
    if (r.ok) return r;
  } catch { /* ниже — копия */ } finally { clearTimeout(timer); }
  return fetch(path, { headers });
}
