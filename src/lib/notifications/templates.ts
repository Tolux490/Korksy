/**
 * Treść e-maili (SPEC.md "Powiadomienia"). Czysta funkcja: typ + kontekst → temat i treść.
 * Kontekst składa serwer (send.ts) z bazy; tu tylko słowa i linki.
 */
import { BRAND_NAME } from "@/lib/brand";
import { formatPLN } from "@/lib/money/split";
import { formatLessonTime } from "@/lib/time";
import { lessonsCount, plural } from "@/lib/plural";

export interface EmailContext {
  appUrl: string;
  recipientName: string;
  recipientIsTutor: boolean;
  lessonId?: string;
  startsAt?: string;
  subject?: string;
  tutorName?: string;
  studentName?: string;
  mode?: string;
  hours?: number;
  amount?: number;
  conversationId?: string;
  packageLeft?: number;
  packageValidUntil?: string;
  reason?: string;
  decision?: string;
  note?: string;
  /** stały termin: "wtorki 17:00" */
  standingWhen?: string;
  /** Płatność bezpośrednio u korepetytora (tryb bez płatności w aplikacji); amount = cena lekcji. */
  payDirect?: boolean;
}

export interface RenderedEmail {
  subject: string;
  text: string;
  html: string;
  /** Plik .ics w załączniku (potwierdzenie rezerwacji). */
  attachIcs?: boolean;
}

function lessonLine(c: EmailContext): string {
  const when = c.startsAt ? formatLessonTime(c.startsAt) : "";
  const who = c.recipientIsTutor ? c.studentName : c.tutorName;
  return [c.subject, when, who].filter(Boolean).join(" · ");
}

function lessonLink(c: EmailContext): string {
  return c.lessonId ? `${c.appUrl}/${c.recipientIsTutor ? "tutor" : "panel"}/lekcje/${c.lessonId}` : `${c.appUrl}/panel`;
}

function wrap(subject: string, paragraphs: string[], cta?: { label: string; href: string }): RenderedEmail {
  const text = [...paragraphs, cta ? `${cta.label}: ${cta.href}` : "", "", BRAND_NAME].filter((l) => l !== undefined).join("\n\n");
  const escape = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const html = `<!doctype html><html lang="pl"><body style="font-family:system-ui,sans-serif;line-height:1.5;color:#111;max-width:560px;margin:0 auto;padding:24px">
<p style="font-weight:700;font-size:18px;margin:0 0 16px">${BRAND_NAME}</p>
${paragraphs.map((p) => `<p>${escape(p)}</p>`).join("\n")}
${cta ? `<p><a href="${cta.href}" style="display:inline-block;background:#111;color:#fff;padding:10px 16px;border-radius:8px;text-decoration:none">${escape(cta.label)}</a></p>` : ""}
<p style="color:#777;font-size:12px;margin-top:32px">To wiadomość automatyczna, nie odpowiadaj na nią.</p>
</body></html>`;
  return { subject, text, html };
}

export function renderEmail(type: string, c: EmailContext): RenderedEmail | null {
  const hello = `Cześć ${c.recipientName},`;
  const line = lessonLine(c);
  switch (type) {
    case "booking_confirmed":
      return {
        ...wrap(`Lekcja zarezerwowana: ${line}`, [hello, c.payDirect ? `Rezerwacja potwierdzona: ${line}. Za lekcję (${formatPLN(c.amount ?? 0)}) płacisz bezpośrednio korepetytorowi, ustalcie sposób na czacie.` : `Rezerwacja opłacona: ${line}.`, "W załączniku jest plik .ics. Kliknij go, żeby dodać lekcję do kalendarza."], {
          label: "Szczegóły lekcji",
          href: lessonLink(c),
        }),
        attachIcs: true,
      };
    case "booking_confirmed_tutor":
      return {
        ...wrap(`Nowa lekcja: ${line}`, c.payDirect ? [hello, `Masz nową lekcję: ${line}.`, `Uczeń płaci Ci bezpośrednio (${formatPLN(c.amount ?? 0)}), ustalcie sposób na czacie.`] : [hello, `Masz nową, opłaconą lekcję: ${line}.`, "Pieniądze trafią do Ciebie 48 h po lekcji."], {
          label: "Otwórz lekcję",
          href: lessonLink(c),
        }),
        attachIcs: true,
      };
    case "lesson_reminder":
      return wrap(`Przypomnienie: lekcja ${c.hours === 1 ? "za godzinę" : "jutro"}`, [hello, `Przypominamy o lekcji: ${line}.`, c.mode === "online" ? "Link do lekcji online pojawi się 10 minut przed startem." : ""].filter(Boolean), {
        label: "Szczegóły lekcji",
        href: lessonLink(c),
      });
    case "lesson_cancelled":
      return wrap(`Lekcja odwołana: ${line}`, [hello, `Lekcja ${line} została odwołana.`, c.recipientIsTutor ? "Termin wrócił do Twojego kalendarza." : c.payDirect ? "Termin jest znowu wolny w kalendarzu korepetytora." : "Jeśli należy Ci się zwrot, znajdziesz go na saldzie w aplikacji albo na koncie, zależnie od wybranej opcji."], {
        label: "Szczegóły",
        href: lessonLink(c),
      });
    case "lesson_rescheduled":
      return wrap(`Nowy termin lekcji: ${line}`, [hello, `Korepetytor zaakceptował zmianę terminu. Nowy termin: ${line}.`], { label: "Szczegóły lekcji", href: lessonLink(c) });
    case "lesson_late_cancelled":
      return wrap(`Późne odwołanie: ${line}`, [hello, `Uczeń odwołał lekcję ${line} po terminie bezpłatnego odwołania. Zgodnie z Twoimi zasadami lekcja jest płatna. Wypłata jak zwykle 48 h po planowanym końcu.`]);
    case "mark_lesson":
      return wrap(`Jak poszła lekcja? ${line}`, [hello, "Zaznacz, czy lekcja się odbyła, i dodaj krótką notatkę dla rodzica. Rodzice to doceniają, a Ty jesteś wyżej w wynikach wyszukiwania."], { label: "Oznacz lekcję", href: lessonLink(c) });
    case "lesson_note":
      return wrap(`Notatka z lekcji: ${line}`, [hello, `Korepetytor dodał notatkę z lekcji ${line}: temat, zadanie domowe i ocenę postępów.`], { label: "Zobacz notatkę", href: lessonLink(c) });
    case "review_request":
      return wrap(`Jak oceniasz lekcję z ${c.tutorName ?? "korepetytorem"}?`, [hello, `Twoja opinia o lekcji ${line} pomoże innym rodzicom wybrać korepetytora.`], { label: "Wystaw opinię", href: lessonLink(c) });
    case "payout_sent":
      return wrap(`Wypłata: ${formatPLN(c.amount ?? 0)}`, [hello, `Przelaliśmy ${formatPLN(c.amount ?? 0)} za lekcję ${line}. Pieniądze trafią na Twoje konto bankowe w zwykłym terminie wypłat Stripe.`], { label: "Finanse", href: `${c.appUrl}/tutor` });
    case "new_message":
      return wrap("Masz nową wiadomość", [hello, "Czeka na Ciebie nieprzeczytana wiadomość."], { label: "Przeczytaj", href: `${c.appUrl}/wiadomosci/${c.conversationId}` });
    case "package_ending":
      return wrap("Pakiet lekcji się kończy", [hello, `W pakiecie ${c.subject ? `(${c.subject}) ` : ""}${plural(c.packageLeft ?? 0, "została", "zostały", "zostało")} ${lessonsCount(c.packageLeft ?? 0)}, ważny do ${c.packageValidUntil ? formatLessonTime(c.packageValidUntil) : ""}. Za lekcje niewykorzystane do tego dnia oddamy pieniądze proporcjonalnie.`], { label: "Moje lekcje", href: `${c.appUrl}/panel` });
    case "series_payment_due":
      return wrap(`Opłać lekcję z serii: ${line}`, [hello, `Lekcja ${line} czeka na płatność (${formatPLN(c.amount ?? 0)}). Jeśli nie zapłacisz do 24 h przed lekcją, termin wróci do korepetytora.`], { label: "Opłać lekcję", href: lessonLink(c) });
    case "dispute_opened":
      return wrap(`Nowy spór: ${line}`, [hello, `Rodzic zgłosił problem z lekcją ${line} (${c.reason ?? ""}). Wypłata jest wstrzymana do decyzji.`], { label: "Otwórz spory", href: `${c.appUrl}/admin/spory` });
    case "verification_decision":
      return c.decision === "approved"
        ? wrap("Masz znaczek „Zweryfikowany”", [hello, "Sprawdziliśmy Twoje dokumenty. Znaczek widać już w wynikach wyszukiwania i na Twoim profilu."], {
            label: "Mój profil",
            href: `${c.appUrl}/tutor/profil`,
          })
        : wrap(
            c.decision === "needs_changes" ? "Weryfikacja: potrzebna poprawka" : "Weryfikacja odrzucona",
            [hello, `Uwagi zespołu: ${c.note ?? "brak"}`, "Możesz wgrać nowy dokument w dowolnej chwili."],
            { label: "Wgraj dokument", href: `${c.appUrl}/tutor/weryfikacja` },
          );
    case "moderation_warning":
      return wrap(`Wiadomość od zespołu ${BRAND_NAME}`, [
        hello,
        c.note ?? "Jedna z Twoich wiadomości naruszyła regulamin.",
        "Prosimy o kulturalny kontakt. Kolejne naruszenia regulaminu mogą skończyć się zawieszeniem konta.",
      ], { label: "Regulamin", href: `${c.appUrl}/regulamin` });
    case "standing_proposed":
      return wrap(`Propozycja stałego terminu: ${c.standingWhen ?? ""}`, [
        hello,
        `${c.tutorName ?? "Korepetytor"} proponuje stały termin${c.studentName ? ` dla ${c.studentName}` : ""}: ${c.standingWhen ?? ""}, co tydzień.`,
        "Potwierdź i zapłać za pierwszą lekcję. Kolejne opłacasz co tydzień, najpóźniej 24 h przed lekcją (albo automatycznie z karty).",
      ], { label: "Zobacz propozycję", href: `${c.appUrl}/stale-terminy` });
    case "standing_changed":
      return wrap(`Zmiana stałego terminu: ${c.standingWhen ?? ""}`, [
        hello,
        `Nowy stały termin: ${c.standingWhen ?? ""}. Nieopłacone lekcje przenieśliśmy, opłacone zostały bez zmian.`,
      ], { label: "Stałe terminy", href: `${c.appUrl}/stale-terminy` });
    case "standing_ended":
      return wrap("Koniec stałego terminu", [
        hello,
        `Stały termin ${c.standingWhen ?? ""} został zakończony. Opłacone lekcje odbędą się bez zmian.`,
      ], { label: "Stałe terminy", href: `${c.appUrl}/stale-terminy` });
    default:
      return null;
  }
}
