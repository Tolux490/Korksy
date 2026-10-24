import { BellMenu } from "@/components/bell-menu";
import type { CurrentUser } from "@/lib/auth";
import { notificationFeed } from "@/lib/notifications/feed";
import { createClient } from "@/lib/supabase/server";
import { formatLessonTime } from "@/lib/time";

const SHOWN = 20;

/** Dzwonek w nagłówku strony: te same powiadomienia co w aplikacji (e-maile i pushe), z liczbą nieprzeczytanych. */
export async function NotificationBell({ user }: { user: CurrentUser }) {
  const { items, unread } = await notificationFeed(await createClient(), user);
  return (
    <BellMenu
      unread={unread}
      items={items.slice(0, SHOWN).map((n) => ({ id: n.id, title: n.title, when: formatLessonTime(n.createdAt), read: n.read, href: n.webPath }))}
    />
  );
}
