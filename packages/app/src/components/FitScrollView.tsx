import { useEffect, useRef } from 'react';
import { ScrollView, type ScrollViewProps } from 'react-native';

type Props = Omit<ScrollViewProps, 'scrollEnabled'> & {
  /** Whether the content is taller than the space available, so it has to scroll. */
  scrolls: boolean;
};

/**
 * Scrolls only while its content does not fit. Android keeps the scroll position when the space
 * grows back (the keyboard closes, the device rotates), and a view that no longer scrolls would
 * leave its top out of reach. It returns to the top instead.
 */
export function FitScrollView({ scrolls, ...props }: Props) {
  const view = useRef<ScrollView>(null);
  useEffect(() => {
    if (!scrolls) view.current?.scrollTo({ x: 0, y: 0, animated: false });
  }, [scrolls]);
  return <ScrollView ref={view} scrollEnabled={scrolls} {...props} />;
}
