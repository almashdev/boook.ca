import { useEffect, useRef, useState } from 'react';
import { AppState, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as SecureStore from 'expo-secure-store';
import type { BarItem } from '@almash/kit/native-app/bar';
import { ChatTalk } from '@almash/kit/native-app/ChatTalk';
import { CHAT_WORDS as W } from '@almash/kit/chat/visitor-state';
import { useVisitorChat } from '@almash/kit/chat/use-visitor-chat';
import { API_BASE } from '../kept-net';
import { CHAT_KEY as KEY, chatEnded } from '../session';
import { flows } from '../screens/Flows/flowsApi';
import { space, type } from '../theme';
import { Pressy, useTheme } from '../ui';

// The site's chat in the app: a button in the bar at the top, and the kit's talk in a panel. The same server answers (the quick
// answers, the website's AI, then a person from the staff Inbox). The secret of the conversation stays in this phone's keychain.
const keep = { get: () => SecureStore.getItemAsync(KEY), set: (t: string | null) => (t ? SecureStore.setItemAsync(KEY, t) : SecureStore.deleteItemAsync(KEY)) };

/** `on`: the chat is open for visitors. `button` gives the bar's button for the page in front; `panel` is the talk, over every screen. */
export function useSiteChat(on: boolean) {
  const { c, reduce } = useTheme(), { top, left, right } = useSafeAreaInsets();
  const [open, setOpen] = useState(false), [active, setActive] = useState(AppState.currentState === 'active'), page = useRef('/');
  useEffect(() => { const s = AppState.addEventListener('change', (a) => setActive(a === 'active')); return () => s.remove(); }, []);
  const post = async (b: Record<string, unknown>) => { if (chatEnded(b.token)) return { ok: false, error: 'not_found' };   // signed out: the talk starts empty
    const r = await flows.chat({ ...b, page: page.current }); return r.ok ? r.data : r.code === 'offline' ? null : { ok: false }; };
  const chat = useVisitorChat({ post, keep, vid: () => '', page: () => page.current, open, active: active && on, emailOnly: true });
  const button = (path: string | null): BarItem | null => (on ? { label: W.open, icon: 'chat', sf: 'message', badge: chat.unread || undefined, onPress: () => { page.current = path ?? '/'; setOpen(true); } } : null);
  const close = () => setOpen(false);
  const panel = (
    <Modal visible={open} transparent animationType={reduce ? 'none' : 'fade'} onRequestClose={close} supportedOrientations={['portrait', 'portrait-upside-down', 'landscape-left', 'landscape-right']} statusBarTranslucent>
      <View style={{ flex: 1, justifyContent: 'flex-end', paddingTop: top + space.m, paddingLeft: left, paddingRight: right, backgroundColor: 'rgba(0,0,0,0.5)' }}>
        <Pressable accessibilityLabel={W.close} style={StyleSheet.absoluteFill} onPress={close} />
        <View accessibilityViewIsModal style={{ flex: 1, maxHeight: 820, width: '100%', maxWidth: 680, alignSelf: 'center', backgroundColor: c.bg }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', paddingLeft: space.l, borderBottomWidth: 1, borderColor: c.line }}>
            <Text accessibilityRole="header" style={{ flex: 1, color: c.text, fontSize: type.h3, fontWeight: '700', paddingVertical: space.m }}>Chat with BOOOK</Text>
            <Pressy label={W.close} onPress={close}><Text style={{ color: c.text, fontSize: 15, fontWeight: '600', textDecorationLine: 'underline', paddingHorizontal: space.l, paddingVertical: space.m }}>{W.close}</Text></Pressy>
          </View>
          <ChatTalk chat={chat} site={API_BASE} onOpen={close} emailOnly />
        </View>
      </View>
    </Modal>
  );
  return { button, panel };
}
