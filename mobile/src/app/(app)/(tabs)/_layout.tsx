import { AppTabs } from '@/components/app-tabs';
import { useSession } from '@/lib/session';

/** Zakładki zależą od roli (rola jest znana przed wejściem tutaj, więc pasek nie zmienia się w locie). */
export default function TabsLayout() {
  const { user } = useSession();
  return <AppTabs role={user!.role} />;
}
