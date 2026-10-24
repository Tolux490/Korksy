import type { ApiRole } from '@korki/api-types';
import { NativeTabs } from 'expo-router/native-tabs';

import { useColors } from '@/constants/theme';
import { useBadges } from '@/lib/badges';

import { tabLabels, tabVisible } from './tab-labels';

export function AppTabs({ role }: { role: ApiRole }) {
  const c = useColors();
  const { badges } = useBadges();
  const count = (n: number) => (n > 9 ? '9+' : String(n));
  const labels = tabLabels(role);
  const visible = tabVisible(role);
  return (
    <NativeTabs backgroundColor={c.background} labelStyle={{ selected: { color: c.text } }}>
      <NativeTabs.Trigger name="index">
        <NativeTabs.Trigger.Label>{labels.index}</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'calendar', selected: 'calendar' }} md="calendar_today" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="szukaj" hidden={!visible.szukaj}>
        <NativeTabs.Trigger.Label>{labels.szukaj}</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="magnifyingglass" md="search" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="wiadomosci" hidden={!visible.wiadomosci}>
        <NativeTabs.Trigger.Label>{labels.wiadomosci}</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'bubble.left', selected: 'bubble.left.fill' }} md="chat" />
        <NativeTabs.Trigger.Badge hidden={!badges.messages}>{count(badges.messages)}</NativeTabs.Trigger.Badge>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="konto">
        <NativeTabs.Trigger.Label>{labels.konto}</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'person.crop.circle', selected: 'person.crop.circle.fill' }} md="person" />
        <NativeTabs.Trigger.Badge hidden={!badges.notifications}>{count(badges.notifications)}</NativeTabs.Trigger.Badge>
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
