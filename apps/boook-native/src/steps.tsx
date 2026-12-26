import { useEffect, useRef } from 'react';
import { View } from 'react-native';
import { H2, P, useTheme, useToForm } from './ui';
import { space } from './theme';

// The head of a request asked in two short steps (REQ-140), the same words and bar as the website's.
export function StepHead({ at, title }: { at: number; title: string }) {
  const { c } = useTheme();
  // a press on Continue or Back leaves the reader at the foot of the last step: show the new one from its top
  const toForm = useToForm(), was = useRef(at);
  useEffect(() => { if (was.current !== at) { was.current = at; toForm(); } }, [at, toForm]);
  return (
    <View style={{ gap: space.s }}>
      <P quiet>{`Step ${at + 1} of 2`}</P>
      <View style={{ flexDirection: 'row', gap: 6 }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {[0, 1].map((i) => <View key={i} style={{ flex: 1, height: 6, borderRadius: 3, backgroundColor: i <= at ? '#C9A84C' : c.surface }} />)}
      </View>
      <H2>{title}</H2>
    </View>
  );
}
