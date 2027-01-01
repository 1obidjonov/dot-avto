"use client";
import { t } from "@/lib/i18n";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { type User, ApiError, accountsOn, api, callOf, startLogin, takeLogin } from "@/lib/account";
import { plural } from "@/lib/data";
import { deviceData, store, useStore } from "@/lib/store";
import { Glyph } from "../dots";

// Вход с dot ID. ?back= — сразу на страницу dot ID; без параметров — экран входа; с ?code&state — вернулись из dot: меняем код на сеанс,
// а если на устройстве уже есть личное — спрашиваем, переносить ли его в аккаунт.
type Step =
  | { s: "start" } | { s: "go" } | { s: "busy" }
  | { s: "ask"; token: string; user: User; back: string; n: NonNullable<ReturnType<typeof deviceData>> }
  | { s: "err"; why: string };

const ERR: Record<string, string> = {
  state: "Ссылка входа устарела или открыта в другом браузере. Начните вход ещё раз.",
  code: "Код входа истёк или уже использован. Начните вход ещё раз.",
  verify: "Почта в dot ID ещё не подтверждена. Войдите снова: пришлём код.",
  net: "Нет связи с сервером. Проверьте интернет и попробуйте ещё раз.",
};

export default function Login() {
  const router = useRouter();
  const me = useStore();
  const [step, setStep] = useState<Step>({ s: "start" });
  const once = useRef(false);

  const go = (replace = false) => {
    setStep({ s: "go" });
    const back = new URLSearchParams(location.search).get("back") || "/me/";
    startLogin(back, replace).catch(() => setStep({ s: "err", why: "Браузер не дал начать вход. Откройте сайт по https и попробуйте ещё раз." }));
  };
  useEffect(() => {
    if (once.current) return;
    once.current = true;
    const q = new URLSearchParams(location.search);
    const code = q.get("code");
    if (!code) {
      // Пришли по кнопке «Войти» (?back=) — сразу на общую страницу dot ID, без лишнего экрана.
      if (accountsOn && q.has("back") && !(me.acct && !me.acct.expired)) go(true);
      return;
    }
    history.replaceState(null, "", "/login/");
    const p = takeLogin(q.get("state") ?? "");
    if (!p) { setStep({ s: "err", why: ERR.state }); return; }
    setStep({ s: "busy" });
    api.redeem(code, p.verifier).then(
      ({ token, user, created }) => {
        const n = deviceData();
        const known = me.acct && me.acct.user.id === user.id;
        // новый аккаунт пуст: переносим без вопросов
        if (n && !known && !created) { setStep({ s: "ask", token, user, back: p.back, n }); return; }
        void store.signIn(token, user, created);
        router.replace(p.back);
      },
      (e) => setStep({ s: "err", why: ERR[e instanceof ApiError ? (e.status === 0 ? "net" : e.code) : "net"] ?? "Не получилось войти. Попробуйте ещё раз." }),
    );
  }, [me.acct, router]);

  const finish = (transfer: boolean) => {
    if (step.s !== "ask") return;
    void store.signIn(step.token, step.user, transfer);
    router.replace(step.back);
  };

  const head = (h: string) => <div className="page-h"><h1 className="display" style={{ fontSize: "clamp(34px, 5vw, 52px)" }}>{t(h)}</h1></div>;

  if (!accountsOn) return (
    <main className="wrap" style={{ maxWidth: 560 }}>
      {head("Вход")}
      <section className="blank">
        <Glyph name="user" s="xl" />
        <p className="title" style={{ margin: 0 }}>{t("Вход появится скоро")}</p>
        <p className="sm dim" style={{ margin: 0 }}>{t("Один dot ID для notes, browser, avto и forms. Пока избранное и поиски хранятся на этом устройстве.")}</p>
      </section>
    </main>
  );

  if (step.s === "ask") {
    const { n } = step;
    const parts = [n.fav && t("{n} {u} в избранном", { n: n.fav, u: plural(n.fav, "машина", "машины", "машин") }), n.searches && `${n.searches} ${plural(n.searches, "поиск", "поиска", "поисков")}`, n.recent && `${n.recent} ${plural(n.recent, "просмотренная", "просмотренные", "просмотренных")}`].filter(Boolean);
    return (
      <main className="wrap" style={{ maxWidth: 560 }}>
        {head("Вы вошли")}
        <section className="blank">
          <span className="lbl">{callOf(step.user) || step.user.email}</span>
          <p className="title" style={{ margin: 0 }}>{t("Перенести в аккаунт то, что на этом устройстве?")}</p>
          <p className="sm dim" style={{ margin: 0 }}>{parts.join(", ")}. {t("После переноса они будут на всех устройствах, где вы вошли.")}</p>
          <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
            <button className="btn" onClick={() => finish(true)}>{t("Перенести")}</button>
            <button className="btn ghost" onClick={() => finish(false)}>{t("Не переносить")}</button>
          </div>
          <p className="xs dim" style={{ margin: 0 }}>{t("Если не переносить, они останутся на этом устройстве и вернутся, когда вы выйдете из аккаунта.")}</p>
        </section>
      </main>
    );
  }

  if (me.acct && !me.acct.expired && step.s === "start") return (
    <main className="wrap" style={{ maxWidth: 560 }}>
      {head("Вход")}
      <section className="blank">
        <p className="title" style={{ margin: 0 }}>{t("Вы уже вошли как {e}", { e: callOf(me.acct.user) || me.acct.user.email })}</p>
        <Link href="/me/" className="btn">{t("Открыть профиль")}</Link>
      </section>
    </main>
  );

  const busy = step.s === "busy" || step.s === "go";
  return (
    <main className="wrap" style={{ maxWidth: 560 }}>
      {head("Вход")}
      <section className="blank">
        <p className="title" style={{ margin: 0 }}>{step.s === "busy" ? t("Входим…") : t("Войти с dot ID")}</p>
        <p className="sm dim" style={{ margin: 0 }}>{t("Один dot ID для notes, browser, avto и forms. dot.avto увидит вашу почту, а также имя, ник и фото, если вы их добавите. После входа можно подать объявление, а избранное и поиски будут на всех ваших устройствах.")}</p>
        {step.s === "err" && <p className="sm" style={{ margin: 0, color: "var(--acc)" }}>{t(step.why)}</p>}
        <button className="btn" disabled={busy} onClick={() => go()}>{busy ? t("Открываю dot ID…") : t("Войти с dot ID")}</button>
      </section>
    </main>
  );
}
