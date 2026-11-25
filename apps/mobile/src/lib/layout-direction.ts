import { I18nManager, type FlexStyle, type TextStyle } from 'react-native';

/**
 * Native layout direction at bundle load. Do not call I18nManager.forceRTL at
 * runtime — it flips the JS flag without remounting layout and inverts the UI.
 */
const NATIVE_RTL = I18nManager.isRTL;

function matchesNative(isRtl: boolean) {
  return NATIVE_RTL === isRtl;
}

/**
 * Row direction relative to the frozen native RTL flag and the app locale.
 */
export function rowDirection(isRtl: boolean): Pick<FlexStyle, 'flexDirection'> {
  return { flexDirection: matchesNative(isRtl) ? 'row' : 'row-reverse' };
}

/**
 * When native RTL is on, RN mirrors textAlign left/right. Pass the opposite
 * value so the on-screen edge matches the visual intent.
 */
function toNativeTextAlign(visual: 'left' | 'right'): 'left' | 'right' {
  return NATIVE_RTL ? (visual === 'left' ? 'right' : 'left') : visual;
}

/**
 * Map requested alignment to a native textAlign for the app locale.
 */
export function resolveTextAlign(
  align: TextStyle['textAlign'] | undefined,
  isRtl: boolean
): TextStyle['textAlign'] {
  if (align === 'center' || align === 'justify' || align === 'auto') return align;

  let visual: 'left' | 'right';
  if (align === 'left') visual = 'left';
  else if (align === 'right') visual = 'right';
  else if (align === 'end') visual = isRtl ? 'left' : 'right';
  else visual = isRtl ? 'right' : 'left'; // default / start → locale start

  return toNativeTextAlign(visual);
}

export function textDirection(
  isRtl: boolean,
  align?: TextStyle['textAlign']
): Pick<TextStyle, 'textAlign' | 'writingDirection'> {
  return {
    textAlign: resolveTextAlign(align, isRtl),
    // Keep writing direction on the app locale; do not follow a stale native RTL flag.
    writingDirection: isRtl ? 'rtl' : 'ltr'
  };
}

/**
 * TextInput alignment for the app (or field) locale.
 * Unlike Text, TextInput does not reliably mirror left/right under I18nManager,
 * so we use physical left/right — never the flipped native values.
 */
export function inputTextDirection(
  isRtl: boolean,
  align?: TextStyle['textAlign']
): Pick<TextStyle, 'textAlign' | 'writingDirection'> {
  let textAlign: TextStyle['textAlign'];
  if (align === 'center' || align === 'justify' || align === 'auto') {
    textAlign = align;
  } else if (align === 'left' || align === 'right') {
    textAlign = align;
  } else if (align === 'end') {
    textAlign = isRtl ? 'left' : 'right';
  } else {
    textAlign = isRtl ? 'right' : 'left';
  }

  return {
    textAlign,
    writingDirection: isRtl ? 'rtl' : 'ltr'
  };
}

export function alignSelfStart(isRtl: boolean): Pick<FlexStyle, 'alignSelf'> {
  return { alignSelf: matchesNative(isRtl) ? 'flex-start' : 'flex-end' };
}

export function alignSelfEnd(isRtl: boolean): Pick<FlexStyle, 'alignSelf'> {
  return { alignSelf: matchesNative(isRtl) ? 'flex-end' : 'flex-start' };
}

export function itemsAlignStart(isRtl: boolean): Pick<FlexStyle, 'alignItems'> {
  return { alignItems: matchesNative(isRtl) ? 'flex-start' : 'flex-end' };
}

/** Physical start inset — `left`/`right` are not mirrored by I18nManager. */
export function insetStart(isRtl: boolean, value: number): { left?: number; right?: number } {
  return isRtl ? { right: value } : { left: value };
}

export function insetEnd(isRtl: boolean, value: number): { left?: number; right?: number } {
  return isRtl ? { left: value } : { right: value };
}

/** Horizontal lists that used row-reverse to fake locale direction need scrollToEnd. */
export function horizontalListNeedsAlignStart(isRtl: boolean) {
  return !matchesNative(isRtl);
}
