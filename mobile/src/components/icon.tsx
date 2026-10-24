import { SymbolView } from 'expo-symbols';
import type { ComponentProps } from 'react';
import type { ColorValue } from 'react-native';

type SymbolName = Extract<ComponentProps<typeof SymbolView>['name'], object>;

export interface IconName {
  /** SF Symbol (iPhone) */
  ios: SymbolName['ios'];
  /** Material Symbol (Android i podgląd w przeglądarce) */
  md: SymbolName['android'];
}

/** Ikona systemowa: SF Symbols na iPhonie, Material Symbols na Androidzie i w przeglądarce. */
export function Icon({ name, size = 22, color }: { name: IconName; size?: number; color: ColorValue }) {
  return <SymbolView name={{ ios: name.ios, android: name.md, web: name.md }} size={size} tintColor={color} />;
}
