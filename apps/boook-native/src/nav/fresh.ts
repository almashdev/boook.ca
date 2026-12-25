import { useEffect, useRef } from 'react';
import { useNavigation } from '@react-navigation/native';
import { onArrived } from '../uploads';

/** Loads a screen, and loads it again each time the person comes back to it: after paying, signing or answering on another screen, what it says must be the new state. The old words stay up meanwhile. */
export function useFresh(load: () => unknown): void {
  const nav = useNavigation(), now = useRef(load), first = useRef(true);
  useEffect(() => { now.current = load; first.current = true; Promise.resolve().then(load); }, [load]);
  // the focus of the first visit comes with the first load
  useEffect(() => nav.addListener('focus', () => { if (first.current) first.current = false; else now.current(); }), [nav]);
  // photos sent behind the person have arrived
  useEffect(() => onArrived(() => { if (nav.isFocused()) now.current(); }), [nav]);
}
