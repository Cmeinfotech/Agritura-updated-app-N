import {useCallback, useRef} from 'react';
import type {NativeSyntheticEvent, ScrollView, TextInputFocusEventData} from 'react-native';

type ScrollResponder = {
  scrollResponderScrollNativeHandleToKeyboard?: (
    nodeHandle: number,
    additionalOffset?: number,
    preventNegativeScrollOffset?: boolean
  ) => void;
};

export function useKeyboardAwareScroll(extraOffset: number = 48) {
  const scrollRef = useRef<ScrollView | null>(null);

  const scrollToFocusedInput = useCallback(
    (event: NativeSyntheticEvent<TextInputFocusEventData>) => {
      const target = event.target;
      const responder = scrollRef.current?.getScrollResponder?.() as ScrollResponder | undefined;

      if (typeof target !== 'number' || !responder?.scrollResponderScrollNativeHandleToKeyboard) {
        return;
      }

      requestAnimationFrame(() => {
        responder.scrollResponderScrollNativeHandleToKeyboard?.(target, extraOffset, true);
      });
    },
    [extraOffset]
  );

  return {scrollRef, scrollToFocusedInput};
}
