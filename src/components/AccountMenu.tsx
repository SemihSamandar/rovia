import { useState } from 'react';
import { useApp } from '../state/AppState';
import { useAuth } from '../state/Auth';
import { MenuSheet, type MenuItem } from './BottomSheet';
import { LanguageSheet } from './LanguageSheet';
import { IconButton } from './ui';

/** Köşedeki menü: ekranın kendi eylemleri, ardından dil ve çıkış. */
export function AccountMenu({ items = [] }: { items?: MenuItem[] }) {
  const { t } = useApp();
  const { signOut } = useAuth();
  const [open, setOpen] = useState<'menu' | 'lang' | null>(null);
  return (
    <>
      <IconButton name="more" label={t.menu} onPress={() => setOpen('menu')} />
      <MenuSheet
        visible={open === 'menu'}
        onClose={() => setOpen(null)}
        items={[
          ...items,
          // iOS bir sayfa kapanırken ikincisini açamıyor: kapanma bitene kadar bekle.
          { icon: 'globe', label: t.changeLang, onPress: () => setTimeout(() => setOpen('lang'), 400) },
          { icon: 'exit', label: t.signOut, onPress: signOut },
        ]}
      />
      <LanguageSheet visible={open === 'lang'} onClose={() => setOpen(null)} />
    </>
  );
}
