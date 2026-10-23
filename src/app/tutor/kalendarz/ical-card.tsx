import { CalendarFeedCard } from "@/components/calendar-feed-card";
import { regenerateIcalToken } from "./actions";

/** Lekcje korepetytora w jego kalendarzu (Google, Apple, Outlook). */
export function IcalCard({ url }: { url: string }) {
  return (
    <CalendarFeedCard
      url={url}
      title="Twoje lekcje w kalendarzu Google lub Apple"
      description="Lekcje z aplikacji pojawią się w Twoim kalendarzu i będą się aktualizować same: nowe rezerwacje, zmiany terminów i odwołania."
      regenerate={regenerateIcalToken}
    />
  );
}
