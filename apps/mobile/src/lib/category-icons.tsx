import { Ionicons } from '@expo/vector-icons';
import { Image, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { AppText } from '../components/AppText';
import { resolveDeviceMediaUrl } from './media-url';

/** Matches `categoryIconKeys` in apps/api/src/modules/categories/categories.validation.ts */
export const categoryIconKeys = [
  'anchor',
  'baby',
  'bag',
  'bike',
  'book',
  'box',
  'briefcase',
  'brush',
  'building',
  'calculator',
  'camera',
  'car',
  'cart',
  'coffee',
  'compass',
  'cog',
  'crown',
  'dumbbell',
  'fish',
  'flower',
  'gamepad',
  'gavel',
  'gem',
  'gift',
  'globe',
  'graduation',
  'hammer',
  'hardhat',
  'headphones',
  'heart',
  'home',
  'key',
  'laptop',
  'lightbulb',
  'map-pin',
  'megaphone',
  'mic',
  'money',
  'monitor',
  'music',
  'package',
  'palette',
  'paw',
  'pen',
  'pill',
  'plane',
  'printer',
  'recycle',
  'scissors',
  'search',
  'shield',
  'ship',
  'shirt',
  'smartphone',
  'sofa',
  'sparkles',
  'star',
  'store',
  'stethoscope',
  'sun',
  'tag',
  'tent',
  'ticket',
  'tree',
  'trophy',
  'truck',
  'tv',
  'users',
  'utensils',
  'video',
  'watch',
  'wifi',
  'wrench',
  'zap'
] as const;

export type CategoryIconKey = (typeof categoryIconKeys)[number];

const iconNameMap: Record<CategoryIconKey, keyof typeof Ionicons.glyphMap> = {
  anchor: 'boat-outline',
  baby: 'balloon-outline',
  bag: 'bag-outline',
  bike: 'bicycle-outline',
  book: 'book-outline',
  box: 'cube-outline',
  briefcase: 'briefcase-outline',
  brush: 'brush-outline',
  building: 'business-outline',
  calculator: 'calculator-outline',
  camera: 'camera-outline',
  car: 'car-sport-outline',
  cart: 'cart-outline',
  coffee: 'cafe-outline',
  compass: 'compass-outline',
  cog: 'settings-outline',
  crown: 'ribbon-outline',
  dumbbell: 'barbell-outline',
  fish: 'fish-outline',
  flower: 'flower-outline',
  gamepad: 'game-controller-outline',
  gavel: 'document-text-outline',
  gem: 'diamond-outline',
  gift: 'gift-outline',
  globe: 'globe-outline',
  graduation: 'school-outline',
  hammer: 'hammer-outline',
  hardhat: 'construct-outline',
  headphones: 'headset-outline',
  heart: 'heart-outline',
  home: 'home-outline',
  key: 'key-outline',
  laptop: 'laptop-outline',
  lightbulb: 'bulb-outline',
  'map-pin': 'location-outline',
  megaphone: 'megaphone-outline',
  mic: 'mic-outline',
  money: 'cash-outline',
  monitor: 'desktop-outline',
  music: 'musical-notes-outline',
  package: 'cube-outline',
  palette: 'color-palette-outline',
  paw: 'paw-outline',
  pen: 'pencil-outline',
  pill: 'medical-outline',
  plane: 'airplane-outline',
  printer: 'print-outline',
  recycle: 'refresh-outline',
  scissors: 'cut-outline',
  search: 'search-outline',
  shield: 'shield-outline',
  ship: 'boat-outline',
  shirt: 'shirt-outline',
  smartphone: 'phone-portrait-outline',
  sofa: 'bed-outline',
  sparkles: 'sparkles-outline',
  star: 'star-outline',
  store: 'storefront-outline',
  stethoscope: 'medkit-outline',
  sun: 'sunny-outline',
  tag: 'pricetag-outline',
  tent: 'bonfire-outline',
  ticket: 'ticket-outline',
  tree: 'leaf-outline',
  trophy: 'trophy-outline',
  truck: 'bus-outline',
  tv: 'tv-outline',
  users: 'people-outline',
  utensils: 'restaurant-outline',
  video: 'videocam-outline',
  watch: 'watch-outline',
  wifi: 'wifi-outline',
  wrench: 'construct-outline',
  zap: 'flash-outline'
};

export const isCategoryIconKey = (value?: string | null): value is CategoryIconKey =>
  Boolean(value && categoryIconKeys.includes(value as CategoryIconKey));

export const isCategoryEmojiIcon = (value?: string | null) =>
  Boolean(value && !isCategoryIconKey(value) && /\p{Extended_Pictographic}/u.test(value));

export const hasCategoryVisual = (category: { icon?: string | null; iconImageUrl?: string | null }) =>
  Boolean(category.iconImageUrl || category.icon);

type CategoryIconProps = {
  icon?: string | null;
  iconImageUrl?: string | null;
  size?: number;
  color?: string;
  /** Stretch the image to fill a square frame (home cards / chips). */
  frame?: boolean;
  style?: StyleProp<ViewStyle>;
};

export function CategoryIcon({
  icon,
  iconImageUrl,
  size = 28,
  color = '#087a50',
  frame = false,
  style
}: CategoryIconProps) {
  const imageUri = iconImageUrl ? resolveDeviceMediaUrl(iconImageUrl) || iconImageUrl : '';

  if (imageUri) {
    const radius = frame ? size * 0.22 : size * 0.15;
    return (
      <View style={[{ width: size, height: size, borderRadius: radius, overflow: 'hidden' }, style]}>
        <Image source={{ uri: imageUri }} style={styles.imageFill} resizeMode="cover" />
      </View>
    );
  }

  if (isCategoryEmojiIcon(icon)) {
    return (
      <View style={[{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }, style]}>
        <AppText style={[styles.emoji, { fontSize: size * 0.92, lineHeight: size * 1.05 }]}>{icon}</AppText>
      </View>
    );
  }

  const name = isCategoryIconKey(icon) ? iconNameMap[icon] : 'apps-outline';
  return (
    <View style={[{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }, style]}>
      <Ionicons name={name} size={size * 0.92} color={color} />
    </View>
  );
}

const styles = StyleSheet.create({
  emoji: {
    textAlign: 'center'
  },
  imageFill: {
    width: '100%',
    height: '100%'
  }
});
