import { CircleCheck, CircleX, Lock, MapPin, MessageSquare, Phone, ShieldAlert, Smartphone, TriangleAlert } from "lucide-react";
import type { ReactNode } from "react";
import type { LessonSlug } from "@/data/academy";
import type { Locale } from "@/lib/types";

/** Иллюстрации уроков — интерфейсные макеты с пометками опасных мест. */
const L = {
  ru: {
    from: "От",
    subject: "Тема",
    phSubject: "Ваш аккаунт будет заблокирован!",
    phBody: "Подтвердите данные в течение 24 часов, иначе доступ будет закрыт.",
    phBtn: "Подтвердить",
    flagSender: "Чужой домен отправителя",
    flagUrgent: "Давление и срочность",
    fraudMsg: "Поздравляем! Вы выиграли 500 000 ₸. Для получения оплатите комиссию 2 000 ₸ по ссылке",
    flagPrize: "Приз за предоплату",
    weak: "Слабый",
    strong: "Надёжный",
    real: "Настоящий",
    fake: "Подделка",
    sticker: "Наклейка поверх кода",
    caller: "Служба безопасности банка",
    se1: "Здравствуйте! На вас оформляют кредит. Чтобы отменить, назовите код из SMS.",
    se2: "Код никому не сообщаю. Перезвоню в банк сам.",
    profile: "Публичный профиль",
    phone: "Телефон виден всем",
    geo: "Геолокация в постах",
    birthday: "Дата рождения",
    id: "Удостоверение личности",
    iin: "ИИН",
    hidden: "Скрывайте ИИН и номер документа",
  },
  kk: {
    from: "Кімнен",
    subject: "Тақырып",
    phSubject: "Аккаунтыңыз бұғатталады!",
    phBody: "Деректерді 24 сағат ішінде растаңыз, әйтпесе қолжетімділік жабылады.",
    phBtn: "Растау",
    flagSender: "Жіберушінің бөгде домені",
    flagUrgent: "Қысым және асығыстық",
    fraudMsg: "Құттықтаймыз! Сіз 500 000 ₸ ұтып алдыңыз. Алу үшін сілтеме арқылы 2 000 ₸ комиссия төлеңіз",
    flagPrize: "Алдын ала төлемге жүлде",
    weak: "Әлсіз",
    strong: "Сенімді",
    real: "Нағыз",
    fake: "Жалған",
    sticker: "Кодтың үстіндегі жапсырма",
    caller: "Банктің қауіпсіздік қызметі",
    se1: "Сәлеметсіз бе! Сіздің атыңызға несие рәсімделуде. Тоқтату үшін SMS-кодты айтыңыз.",
    se2: "Кодты ешкімге айтпаймын. Банкке өзім қоңырау шаламын.",
    profile: "Ашық профиль",
    phone: "Телефонды бәрі көреді",
    geo: "Жазбалардағы геолокация",
    birthday: "Туған күні",
    id: "Жеке куәлік",
    iin: "ЖСН",
    hidden: "ЖСН мен құжат нөмірін жасырыңыз",
  },
};

function Flag({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-danger/40 bg-danger/15 px-2 py-0.5 text-[11px] font-bold text-danger-ink">
      <TriangleAlert className="size-3" />
      {children}
    </span>
  );
}

function AddressBar({ url, ok, label }: { url: ReactNode; ok: boolean; label: string }) {
  return (
    <div className={`rounded-2xl border p-3 ${ok ? "border-safe/40 bg-safe/8" : "border-danger/40 bg-danger/8"}`}>
      <div className="mb-2 flex items-center gap-1.5 text-xs font-bold">
        {ok ? <CircleCheck className="size-4 text-safe-ink" /> : <CircleX className="size-4 text-danger-ink" />}
        <span className={ok ? "text-safe-ink" : "text-danger-ink"}>{label}</span>
      </div>
      <div className="flex items-center gap-2 rounded-xl bg-input px-3 py-2 font-mono text-sm text-fg">
        <Lock className="size-3.5 shrink-0 text-muted" />
        <span className="min-w-0 break-url">{url}</span>
      </div>
    </div>
  );
}

function PseudoQr() {
  // Декоративный узор (не настоящий QR-код).
  const cells = Array.from({ length: 121 }, (_, i) => ((i * 7919) % 13) % 3 === 0 || i % 5 === 0);
  const finder = (r: number, c: number) => (r < 3 && c < 3) || (r < 3 && c > 7) || (r > 7 && c < 3);
  return (
    <div className="grid grid-cols-11 gap-[3px] rounded-xl bg-white p-2.5" aria-hidden>
      {cells.map((on, i) => {
        const r = Math.floor(i / 11);
        const c = i % 11;
        return <span key={i} className={`aspect-square rounded-[2px] ${finder(r, c) || on ? "bg-[#071426]" : "bg-transparent"}`} />;
      })}
    </div>
  );
}

export function Illustration({ slug, locale }: { slug: LessonSlug; locale: Locale }) {
  const t = L[locale];
  switch (slug) {
    case "phishing":
      return (
        <div className="rounded-2xl border border-line bg-input/70 p-4 text-sm">
          <p className="text-muted">
            {t.from}: <b className="text-fg">Kaspi Bank</b> <span className="font-mono text-danger-ink">&lt;support@kaspi-security.top&gt;</span>
          </p>
          <p className="mt-1 text-muted">
            {t.subject}: <b className="text-fg">{t.phSubject}</b>
          </p>
          <p className="mt-3 text-fg-2">{t.phBody}</p>
          <span className="mt-3 inline-block rounded-xl bg-danger/80 px-4 py-2 font-bold text-white">{t.phBtn}</span>
          <div className="mt-3 flex flex-wrap gap-1.5">
            <Flag>{t.flagSender}</Flag>
            <Flag>{t.flagUrgent}</Flag>
          </div>
        </div>
      );
    case "fraud":
      return (
        <div className="mx-auto max-w-sm rounded-[28px] border border-line bg-input/70 p-4">
          <div className="mb-3 flex items-center gap-2 text-xs font-bold text-muted">
            <MessageSquare className="size-4" /> +7 7•• ••• •• 41
          </div>
          <div className="rounded-2xl rounded-tl-md bg-card p-3 text-sm text-fg">
            {t.fraudMsg} <span className="font-mono text-danger-ink underline">prize-kz.click/pay</span>
          </div>
          <div className="mt-3">
            <Flag>{t.flagPrize}</Flag>
          </div>
        </div>
      );
    case "passwords":
      return (
        <div className="space-y-3">
          {[
            { pw: "qwerty123", w: "18%", c: "var(--cq-danger)", label: t.weak },
            { pw: "Kokpar-Tulpar-Samsa-77!", w: "96%", c: "var(--cq-safe)", label: t.strong },
          ].map((x) => (
            <div key={x.pw} className="rounded-2xl border border-line bg-input/70 p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-sm text-fg break-url">{x.pw}</span>
                <span className="text-xs font-bold" style={{ color: x.c }}>
                  {x.label}
                </span>
              </div>
              <div className="mt-2 h-2 rounded-full bg-line-strong">
                <div className="h-2 rounded-full" style={{ width: x.w, background: x.c }} />
              </div>
            </div>
          ))}
        </div>
      );
    case "fake-sites":
      return (
        <div className="grid gap-3">
          <AddressBar ok label={t.real} url="https://kaspi.kz/shop" />
          <AddressBar
            ok={false}
            label={t.fake}
            url={
              <>
                https://<span className="text-muted">kaspi.kz.</span>
                <span className="rounded bg-danger/25 px-0.5 text-danger-ink">verify-login.top</span>/
              </>
            }
          />
        </div>
      );
    case "qr-codes":
      return (
        <div className="flex items-center justify-center gap-5">
          <div className="relative w-36">
            <PseudoQr />
            <div className="absolute -right-3 top-6 w-24 rotate-6 rounded-lg border-2 border-dashed border-danger bg-white p-1.5 shadow-xl">
              <PseudoQr />
            </div>
          </div>
          <div className="max-w-[10rem]">
            <Flag>{t.sticker}</Flag>
          </div>
        </div>
      );
    case "social-engineering":
      return (
        <div className="mx-auto max-w-sm space-y-2.5 rounded-[28px] border border-line bg-input/70 p-4 text-sm">
          <div className="flex items-center gap-2 text-xs font-bold text-muted">
            <Phone className="size-4" /> {t.caller}
          </div>
          <div className="rounded-2xl rounded-tl-md bg-danger/15 p-3 text-fg">{t.se1}</div>
          <div className="ml-auto max-w-[85%] rounded-2xl rounded-tr-md bg-safe/20 p-3 text-fg">{t.se2}</div>
        </div>
      );
    case "social-media":
      return (
        <div className="mx-auto max-w-sm rounded-[28px] border border-line bg-input/70 p-4">
          <div className="flex items-center gap-3">
            <span className="grid size-12 place-items-center rounded-full bg-accent-gradient text-lg font-extrabold text-on-accent">A</span>
            <div>
              <p className="font-bold text-fg">@aruzhan_2009</p>
              <p className="text-xs text-muted">{t.profile}</p>
            </div>
          </div>
          <ul className="mt-3 space-y-2 text-sm">
            {[
              { Icon: Smartphone, text: t.phone },
              { Icon: MapPin, text: t.geo },
              { Icon: ShieldAlert, text: t.birthday },
            ].map(({ Icon, text }) => (
              <li key={text} className="flex items-center justify-between rounded-xl bg-card px-3 py-2">
                <span className="flex items-center gap-2 text-fg-2">
                  <Icon className="size-4" />
                  {text}
                </span>
                <span className="h-5 w-9 rounded-full bg-danger/70 p-0.5">
                  <span className="ml-auto block size-4 rounded-full bg-white" />
                </span>
              </li>
            ))}
          </ul>
        </div>
      );
    case "personal-data":
      return (
        <div className="mx-auto max-w-sm rounded-2xl border border-line bg-gradient-to-br from-accent-2/20 to-accent/10 p-4">
          <p className="text-xs font-bold uppercase tracking-wider text-muted">{t.id}</p>
          <div className="mt-3 flex gap-3">
            <span className="h-16 w-12 rounded-lg bg-card" />
            <div className="flex-1 space-y-1.5 text-sm">
              <div className="h-2.5 w-3/4 rounded bg-line-strong" />
              <div className="h-2.5 w-1/2 rounded bg-line-strong" />
              <p className="font-mono text-fg">
                {t.iin}: <span className="text-safe-ink">•••••••• 1234</span>
              </p>
            </div>
          </div>
          <p className="mt-3 text-xs font-semibold text-safe-ink">{t.hidden}</p>
        </div>
      );
  }
}
