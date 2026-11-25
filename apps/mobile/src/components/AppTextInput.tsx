import { forwardRef } from 'react';
import {
  Platform,
  StyleSheet,
  TextInput,
  type NativeSyntheticEvent,
  type TargetedEvent,
  type TextInputProps,
  type TextStyle
} from 'react-native';

import { useKeyboardAwareScrollHandler } from './KeyboardAwareScrollView';
import { useI18n } from '../i18n';
import { fontFamilyForLocale } from '../fonts';
import { inputTextDirection } from '../lib/layout-direction';
import { colors } from '../theme';

export type AppTextInputProps = TextInputProps & {
  /** Text/layout direction. Defaults to the active app locale. */
  direction?: 'rtl' | 'ltr' | 'auto';
};

export const AppTextInput = forwardRef<TextInput, AppTextInputProps>(function AppTextInput(
  { style, placeholderTextColor, onFocus, direction = 'auto', textAlign: _textAlignProp, ...rest },
  ref
) {
  const scrollIntoView = useKeyboardAwareScrollHandler();
  const { locale, isRtl } = useI18n();
  const rtl = direction === 'auto' ? isRtl : direction === 'rtl';
  const flat = StyleSheet.flatten(style) as TextStyle | undefined;
  const directionStyle = inputTextDirection(rtl);
  // Single style object so Android applies textAlign/writingDirection reliably.
  const resolvedStyle: TextStyle = {
    color: colors.ink,
    ...(flat ?? {}),
    fontFamily: flat?.fontFamily ?? fontFamilyForLocale(locale, flat?.fontWeight),
    fontWeight: flat?.fontFamily ? flat.fontWeight : 'normal',
    ...directionStyle
  };

  const handleFocus = (event: NativeSyntheticEvent<TargetedEvent>) => {
    scrollIntoView?.(event);
    onFocus?.(event);
  };

  return (
    <TextInput
      ref={ref}
      placeholderTextColor={placeholderTextColor ?? colors.muted}
      keyboardAppearance="light"
      onFocus={handleFocus}
      {...(Platform.OS === 'android' ? { importantForAutofill: 'noExcludeDescendants' as const } : {})}
      {...rest}
      style={resolvedStyle}
      // After rest: Android often honors the prop more reliably than style alone.
      textAlign={directionStyle.textAlign === 'center' ? 'center' : rtl ? 'right' : 'left'}
    />
  );
});
