import { useEffect } from 'react';
import { useNavigation } from '@react-navigation/native';
import { noSwipeBack } from '@almash/kit/native-app/hold-page';

/** For anything dragged sideways: from iOS 26 such a drag would go back and close the page (almash REQ-135). */
export function useStaysOpen() {
  const nav = useNavigation();
  useEffect(() => noSwipeBack(nav), [nav]);
}
