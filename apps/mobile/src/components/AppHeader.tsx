import { Ionicons } from '@expo/vector-icons';
import { Image, Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { useI18n } from '../i18n';
import { insetEnd, rowDirection } from '../lib/layout-direction';
import { resolveDeviceMediaUrl } from '../lib/media-url';
import { colors, shadow } from '../theme';

/** Matches `assets/nav-logo.png` (84×104 @1x). */
export const NAV_LOGO_WIDTH = 48;
export const NAV_LOGO_HEIGHT = 60;
const ACTION_ICON_SIZE = 20;
const AVATAR_SIZE = 30;

type AppHeaderProps = {
  onMenuPress: () => void;
  onSearchPress: () => void;
  onNotificationsPress: () => void;
  onAccountPress: () => void;
  notificationUnreadCount?: number;
  userAvatar?: string | null;
  userName?: string | null;
  isAuthenticated?: boolean;
};

export function AppHeader({
  onMenuPress,
  onSearchPress,
  onNotificationsPress,
  onAccountPress,
  notificationUnreadCount = 0,
  userAvatar,
  userName,
  isAuthenticated = false
}: AppHeaderProps) {
  const { isRtl, t } = useI18n();
  const avatarUri = userAvatar ? resolveDeviceMediaUrl(userAvatar) || userAvatar : null;
  const initial = userName?.trim().slice(0, 1).toUpperCase();

  return (
    <View style={[styles.header, rowDirection(isRtl)]}>
      <View style={styles.brand}>
        <Image
          source={require('../../assets/nav-logo.png')}
          style={styles.logo}
          resizeMode="contain"
          {...(Platform.OS === 'android' ? { resizeMethod: 'resize' as const } : {})}
        />
      </View>
      <View style={styles.headerSpacer} />
      <View style={[styles.headerActions, rowDirection(isRtl)]}>
        <Pressable
          style={styles.iconHit}
          onPress={onSearchPress}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={t.common.search}
        >
          <Ionicons name="search" size={ACTION_ICON_SIZE} color={colors.ink} />
        </Pressable>
        <Pressable
          style={styles.iconHit}
          onPress={onNotificationsPress}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={t.common.notifications}
        >
          <Ionicons name="notifications-outline" size={ACTION_ICON_SIZE} color={colors.ink} />
          {notificationUnreadCount > 0 ? (
            <View style={[styles.badge, insetEnd(isRtl, -2)]}>
              <Text style={styles.badgeText}>{notificationUnreadCount > 9 ? '9+' : notificationUnreadCount}</Text>
            </View>
          ) : null}
        </Pressable>
        <Pressable
          style={styles.accountHit}
          onPress={onAccountPress}
          hitSlop={6}
          accessibilityRole="button"
          accessibilityLabel={isAuthenticated ? t.common.profile : t.common.login}
        >
          {isAuthenticated ? (
            <View style={styles.avatar}>
              {avatarUri ? (
                <Image source={{ uri: avatarUri }} style={styles.avatarImage} />
              ) : initial ? (
                <Text style={styles.avatarInitial}>{initial}</Text>
              ) : (
                <Ionicons name="person" size={16} color={colors.brand} />
              )}
            </View>
          ) : (
            <Ionicons name="person-circle-outline" size={26} color={colors.ink} />
          )}
        </Pressable>
        <Pressable
          style={styles.iconHit}
          onPress={onMenuPress}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Menu"
        >
          <Ionicons name="menu" size={22} color={colors.ink} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    alignItems: 'center',
    marginHorizontal: 14,
    marginTop: 8,
    marginBottom: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: colors.surface,
    borderRadius: 24,
    ...shadow
  },
  headerSpacer: {
    flex: 1
  },
  headerActions: {
    alignItems: 'center',
    gap: 10
  },
  brand: {
    alignItems: 'center',
    justifyContent: 'center',
    width: NAV_LOGO_WIDTH,
    height: NAV_LOGO_HEIGHT,
    marginHorizontal: 8
  },
  logo: {
    width: NAV_LOGO_WIDTH,
    height: NAV_LOGO_HEIGHT
  },
  iconHit: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center'
  },
  accountHit: {
    width: AVATAR_SIZE + 4,
    height: AVATAR_SIZE + 4,
    alignItems: 'center',
    justifyContent: 'center'
  },
  avatar: {
    width: AVATAR_SIZE,
    height: AVATAR_SIZE,
    borderRadius: AVATAR_SIZE / 2,
    backgroundColor: colors.brandSoft,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.line
  },
  avatarImage: {
    width: '100%',
    height: '100%'
  },
  avatarInitial: {
    color: colors.brandDark,
    fontSize: 13,
    fontWeight: '800'
  },
  badge: {
    position: 'absolute',
    top: 0,
    minWidth: 15,
    height: 15,
    borderRadius: 8,
    backgroundColor: '#dc2626',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3
  },
  badgeText: {
    color: '#fff',
    fontSize: 9,
    fontWeight: '800'
  }
});
