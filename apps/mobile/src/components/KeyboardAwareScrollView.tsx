import {
  createContext,
  forwardRef,
  useContext,
  type ReactNode
} from 'react';
import {
  Platform,
  type NativeSyntheticEvent,
  type ScrollView as ScrollViewType,
  type ScrollViewProps,
  type StyleProp,
  type TargetedEvent,
  type ViewStyle
} from 'react-native';
import { KeyboardAwareScrollView as KCKeyboardAwareScrollView } from 'react-native-keyboard-controller';

type ScrollIntoViewHandler = (event: NativeSyntheticEvent<TargetedEvent>) => void;

const KeyboardAwareScrollContext = createContext<ScrollIntoViewHandler | null>(null);

/** @deprecated Library scrolls on focus/keyboard show; kept for AppTextInput compatibility. */
export function useKeyboardAwareScrollHandler() {
  return useContext(KeyboardAwareScrollContext);
}

type KeyboardAwareScrollViewProps = ScrollViewProps & {
  contentContainerStyle?: StyleProp<ViewStyle>;
  children?: ReactNode;
  /** Space between the focused field and the keyboard top edge. */
  focusScrollPadding?: number;
  /** Disable extra bottom inset when a fixed bottom composer handles lifting. */
  disableKeyboardInset?: boolean;
};

const noopScrollIntoView: ScrollIntoViewHandler = () => undefined;

/**
 * Form scroll view that lifts the focused input as soon as the keyboard opens
 * (not only after the first keystroke), via react-native-keyboard-controller.
 */
export const KeyboardAwareScrollView = forwardRef<ScrollViewType, KeyboardAwareScrollViewProps>(
  function KeyboardAwareScrollView(
    {
      contentContainerStyle,
      focusScrollPadding = 96,
      disableKeyboardInset = false,
      children,
      ...scrollProps
    },
    ref
  ) {
    return (
      <KeyboardAwareScrollContext.Provider value={noopScrollIntoView}>
        <KCKeyboardAwareScrollView
          ref={ref as never}
          bottomOffset={focusScrollPadding}
          extraKeyboardSpace={disableKeyboardInset ? 0 : 16}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
          contentContainerStyle={contentContainerStyle}
          {...scrollProps}
        >
          {children}
        </KCKeyboardAwareScrollView>
      </KeyboardAwareScrollContext.Provider>
    );
  }
);
