import { useEffect, useRef, useState } from 'react';
import { FlatList, Image, Modal, Pressable, Text, View, useWindowDimensions, type FlatListInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon } from '../../Icon';
import type { IconName } from '../../icon-paths';
import { usePhotoBox } from './leads';
import { Button, Photo, photoSource, useTheme } from '../../ui';
import { HIT, space, type } from '../../theme';

/** Photos in a row, one at a time. Opening or folding the phone keeps the photo that was in view. */
function Pages({ urls, width, at, onAt, may, page }: { urls: string[]; width: number; at: number; onAt: (i: number) => void; may: (i: number, go: () => void, back: () => void) => void; page: (url: string, i: number) => React.ReactElement }) {
  const box = useRef<FlatListInstance>(null), now = useRef(at);
  useEffect(() => { if (width && now.current) box.current?.scrollToOffset({ offset: now.current * width, animated: false }); }, [width]);
  // photos that are gone left the row: the last one gives way to the one before it
  useEffect(() => { const last = Math.max(0, urls.length - 1); if (width && now.current > last) { now.current = last; onAt(last); box.current?.scrollToOffset({ offset: last * width, animated: false }); } }, [urls.length, width, onAt]);
  if (!width) return null;
  return <FlatList keyboardShouldPersistTaps="handled" ref={box} data={urls} extraData={width} horizontal pagingEnabled showsHorizontalScrollIndicator={false} keyExtractor={(u, i) => `${i}-${u}`} getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })} initialScrollIndex={at || undefined}
    onMomentumScrollEnd={(e) => { const i = Math.round(e.nativeEvent.contentOffset.x / width), was = now.current, to = (n: number) => { now.current = n; onAt(n); box.current?.scrollToOffset({ offset: n * width, animated: false }); };
      if (i !== was) may(i, () => to(i), () => to(was)); }} renderItem={({ item, index }) => page(item, index)} />;
}
/**
 * The photos of a page: swipe through them, press one to see it large. With none, a drawing says so.
 * A photo that is gone (a business took it off its website) leaves the row.
 * With `about` (the page of the place), the phone box asks for a number once after the free photos (REQ-123).
 */
export function PhotoGallery({ urls: given, alt, icon = 'building', empty = 'No photos yet.', inset = space.l, credit, onCredit, about }: { urls: string[]; alt: (i: number) => string; icon?: IconName; empty?: string; /** The space at the sides that the photos run into. */ inset?: number; /** whose photos they are */ credit?: string; /** opens the page they stand on */ onCredit?: () => void; about?: string }) {
  const [gone, setGone] = useState<string[]>([]), urls = given.filter((u) => !gone.includes(u));
  const { c } = useTheme(), win = useWindowDimensions(), edge = useSafeAreaInsets(), { ask, box } = usePhotoBox(urls.length, about);
  const [at, setAt] = useState(0), [width, setWidth] = useState(0), [big, setBig] = useState(false), [tall, setTall] = useState(0);
  if (!urls.length) return <View style={{ backgroundColor: c.surface, alignItems: 'center', padding: space.xl, gap: space.s }}><Icon name={icon} size={48} weight={1.4} color={c.accentInk} /><Text style={{ color: c.text, fontSize: type.body, textAlign: 'center' }}>{empty}</Text></View>;
  const show = () => setBig(true), press = (i: number) => ask(i, show), many = urls.length > 1;
  return (
    <View style={{ gap: space.s, marginHorizontal: -inset }} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      <Pages key={big ? 'under' : 'page'} urls={urls} width={width} at={at} onAt={setAt} may={ask} page={(u, i) => <Pressable accessibilityRole="button" accessibilityLabel={`See ${alt(i)} large`} onPress={() => press(i)} style={{ width, paddingHorizontal: inset }}><Photo uri={u} alt={alt(i)} ratio={3 / 2} onGone={() => setGone((x) => [...x, u])} /></Pressable>} />
      {many ? <Text accessibilityLiveRegion="polite" style={{ color: c.text2, textAlign: 'center' }}>{`Photo ${at + 1} of ${urls.length}`}</Text> : null}
      {credit && onCredit ? <Button title={credit} kind="quiet" onPress={onCredit} /> : null}
      <Modal visible={big} animationType="fade" onRequestClose={() => setBig(false)} supportedOrientations={['portrait', 'portrait-upside-down', 'landscape-left', 'landscape-right']} statusBarTranslucent>
        <View accessibilityViewIsModal style={{ flex: 1, backgroundColor: '#0A0A0A', paddingTop: edge.top, paddingBottom: edge.bottom }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingLeft: space.l }}>
            <Text style={{ color: '#FFFFFF', fontSize: type.body }}>{many ? `Photo ${at + 1} of ${urls.length}` : ''}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Close the photos" onPress={() => setBig(false)} style={{ width: HIT + space.s, height: HIT + space.s, alignItems: 'center', justifyContent: 'center' }}><Icon name="close" color="#FFFFFF" /></Pressable>
          </View>
          <View style={{ flex: 1 }} onLayout={(e) => setTall(e.nativeEvent.layout.height)}>{big && tall ? <Pages urls={urls} width={win.width} at={at} onAt={setAt} may={ask} page={(u, i) => <Image source={photoSource(u)} alt={alt(i)} accessibilityLabel={alt(i)} resizeMode="contain" style={{ width: win.width, height: tall }} />} /> : null}</View>
          {big ? box(() => setBig(false)) : null}
        </View>
      </Modal>
      {big ? null : box()}
    </View>
  );
}
