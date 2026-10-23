import type { ApiRole } from '@korki/api-types';
import { NativeTabs } from 'expo-router/native-tabs';

import { useColors } from '@/constants/theme';

import { tabLabels, tabVisible } from './tab-labels';

export function AppTabs({ role, unread }: { role: ApiRole; unread?: boolean }) {
  const c = useColors();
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
        {unread ? <NativeTabs.Trigger.Badge /> : null}
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="konto">
        <NativeTabs.Trigger.Label>{labels.konto}</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'person.crop.circle', selected: 'person.crop.circle.fill' }} md="person" />
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
