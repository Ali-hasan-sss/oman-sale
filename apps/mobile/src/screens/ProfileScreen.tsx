import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import * as ImagePicker from 'expo-image-picker';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  View
} from 'react-native';

import { AppText } from '../components/AppText';
import { AppTextInput } from '../components/AppTextInput';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { AvatarWithBanBadge } from '../components/AvatarWithBanBadge';
import { UploadProgressBar, type UploadProgressStage } from '../components/UploadProgressBar';
import { UserTrustBadgePanel } from '../components/trust-badge/UserTrustBadgePanel';
import { VerifiedBadge } from '../components/VerifiedBadge';
import { KeyboardAwareScrollView } from '../components/KeyboardAwareScrollView';
import { ProfileSkeleton } from '../components/skeleton';
import { VerificationCodeInput } from '../components/VerificationCodeInput';
import { useScreenInsets } from '../hooks/use-screen-insets';
import { useI18n } from '../i18n';
import { rowDirection } from '../lib/layout-direction';
import { resolveDeviceMediaUrl } from '../lib/media-url';
import {
  changePasswordRequest,
  deleteAccountRequest,
  fetchCurrentUser,
  requestEmailChangeRequest,
  updateProfileRequest,
  verifyEmailChangeRequest
} from '../services/user.service';
import { MediaUploadCancelledError, uploadAdMedia } from '../services/media.service';
import { fetchPromotionCredits, type PromotionCredit } from '../services/promotions.service';
import { fetchMyStores, type OwnerStore } from '../services/stores.service';
import { useAuthStore } from '../stores';
import { colors, radius, shadow } from '../theme';
import type { User } from '../types';

type ProfileScreenProps = {
  onLogin: () => void;
  onManageStore: () => void;
  onCreateStore: () => void;
};

const HERO_GRADIENT: [string, string] = [colors.brand, '#0b5f42'];

const isSameUser = (a: User | undefined, b: User) =>
  Boolean(
    a &&
      a.id === b.id &&
      a.fullName === b.fullName &&
      a.email === b.email &&
      (a.phone ?? '') === (b.phone ?? '') &&
      (a.bio ?? '') === (b.bio ?? '') &&
      (a.avatar ?? '') === (b.avatar ?? '') &&
      Boolean(a.isBlocked) === Boolean(b.isBlocked) &&
      Boolean(a.isActive) === Boolean(b.isActive)
  );

function FieldLabel({ children, isRtl }: { children: string; isRtl: boolean }) {
  return <AppText style={[styles.fieldLabel, isRtl ? styles.rtl : styles.ltr]}>{children}</AppText>;
}

function MessageBanner({ tone, message }: { tone: 'success' | 'error'; message: string }) {
  return (
    <View style={[styles.messageBanner, tone === 'success' ? styles.messageSuccess : styles.messageError]}>
      <AppText style={[styles.messageText, tone === 'success' ? styles.messageTextSuccess : styles.messageTextError]}>
        {message}
      </AppText>
    </View>
  );
}

function SectionCard({ children, icon }: { children: ReactNode; icon: keyof typeof Ionicons.glyphMap }) {
  return (
    <View style={styles.card}>
      <View style={styles.cardIconWrap}>
        <Ionicons name={icon} size={22} color={colors.brandDark} />
      </View>
      {children}
    </View>
  );
}

export function ProfileScreen({ onLogin, onManageStore, onCreateStore }: ProfileScreenProps) {
  const { locale, t, isRtl } = useI18n();
  const { scrollTopPadding, scrollBottomPadding } = useScreenInsets();
  const scrollContentStyle = [styles.scrollContent, { paddingTop: scrollTopPadding, paddingBottom: scrollBottomPadding }];
  const user = useAuthStore((state) => state.user);
  const accessToken = useAuthStore((state) => state.accessToken);
  const setSession = useAuthStore((state) => state.setSession);
  const setTokens = useAuthStore((state) => state.setTokens);
  const logout = useAuthStore((state) => state.logout);

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [bio, setBio] = useState('');
  const [avatar, setAvatar] = useState<string | null>(null);
  const [coverUrl, setCoverUrl] = useState<string | null>(null);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [coverPreview, setCoverPreview] = useState<string | null>(null);
  const [avatarStage, setAvatarStage] = useState<UploadProgressStage>('idle');
  const [avatarProgress, setAvatarProgress] = useState(0);
  const [coverStage, setCoverStage] = useState<UploadProgressStage>('idle');
  const [coverProgress, setCoverProgress] = useState(0);
  const avatarSuccessTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const coverSuccessTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const avatarAbortRef = useRef<AbortController | null>(null);
  const coverAbortRef = useRef<AbortController | null>(null);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [emailVerificationCode, setEmailVerificationCode] = useState('');
  const [pendingEmailChange, setPendingEmailChange] = useState(false);

  const [isLoadingProfile, setIsLoadingProfile] = useState(true);
  const [hasLoadedProfile, setHasLoadedProfile] = useState(false);
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [isSavingPassword, setIsSavingPassword] = useState(false);
  const [isSavingEmail, setIsSavingEmail] = useState(false);

  const [profileMessage, setProfileMessage] = useState('');
  const [profileError, setProfileError] = useState('');
  const [passwordMessage, setPasswordMessage] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [emailMessage, setEmailMessage] = useState('');
  const [emailError, setEmailError] = useState('');
  const [ownerStore, setOwnerStore] = useState<OwnerStore | null>(null);
  const [freeCredits, setFreeCredits] = useState<PromotionCredit[]>([]);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [isDeletingAccount, setIsDeletingAccount] = useState(false);
  const [deleteAccountError, setDeleteAccountError] = useState('');

  const textAlign = isRtl ? styles.rtl : styles.ltr;

  const applyUser = useCallback((nextUser: User) => {
    setFullName(nextUser.fullName ?? '');
    setEmail(nextUser.email ?? '');
    setPhone(nextUser.phone ?? '');
    setBio(nextUser.bio ?? '');
    setAvatar(nextUser.avatar ?? null);
    setCoverUrl(nextUser.coverUrl ?? null);
    setAvatarPreview(null);
    setCoverPreview(null);
  }, []);

  const fetchedForUserIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (!user?.id || !accessToken) {
      setIsLoadingProfile(false);
      setHasLoadedProfile(false);
      fetchedForUserIdRef.current = null;
      return;
    }

    if (fetchedForUserIdRef.current === user.id) {
      return;
    }

    let cancelled = false;
    if (!hasLoadedProfile) {
      setIsLoadingProfile(true);
    }

    fetchCurrentUser()
      .then(async (freshUser) => {
        if (cancelled) return;
        applyUser(freshUser);

        const token = useAuthStore.getState().accessToken;
        const refreshToken = useAuthStore.getState().refreshToken;
        const cachedUser = useAuthStore.getState().user;
        if (token && refreshToken && !isSameUser(cachedUser, freshUser)) {
          await setSession({ user: freshUser, tokens: { accessToken: token, refreshToken } });
        }

        fetchedForUserIdRef.current = user.id;
        setHasLoadedProfile(true);
      })
      .catch(() => {
        if (cancelled) return;
        const cachedUser = useAuthStore.getState().user;
        if (cachedUser) applyUser(cachedUser);
        fetchedForUserIdRef.current = user.id;
        setHasLoadedProfile(true);
      })
      .finally(() => {
        if (!cancelled) setIsLoadingProfile(false);
      });

    return () => {
      cancelled = true;
    };
  }, [user?.id, accessToken, applyUser, setSession]);

  useEffect(() => {
    if (!accessToken) {
      setOwnerStore(null);
      return;
    }
    fetchMyStores()
      .then((stores) => setOwnerStore(stores[0] ?? null))
      .catch(() => setOwnerStore(null));
    fetchPromotionCredits()
      .then((credits) => setFreeCredits(credits.filter((credit) => credit.remaining > 0)))
      .catch(() => setFreeCredits([]));
  }, [accessToken, user?.id]);

  const pickAvatar = async () => {
    if (avatarStage === 'uploading' || avatarStage === 'processing') return;
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      Alert.alert(t.common.appName, locale === 'ar' ? 'يرجى السماح بالوصول للصور.' : 'Please allow photo library access.');
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.8
    });

    if (result.canceled || !result.assets[0]) return;

    const asset = result.assets[0];
    setProfileError('');
    if (avatarSuccessTimer.current) clearTimeout(avatarSuccessTimer.current);
    setAvatarPreview(asset.uri);
    setAvatarProgress(0);
    const controller = new AbortController();
    avatarAbortRef.current = controller;

    try {
      const media = await uploadAdMedia({
        uri: asset.uri,
        name: asset.fileName || `avatar-${Date.now()}.jpg`,
        mimeType: asset.mimeType || 'image/jpeg',
        size: asset.fileSize,
        kind: 'image',
        folder: 'profiles',
        signal: controller.signal,
        onStageChange: setAvatarStage,
        onProgress: setAvatarProgress
      });
      setAvatar(media.key);
      setAvatarStage('success');
      setAvatarProgress(1);
      avatarSuccessTimer.current = setTimeout(() => {
        setAvatarStage('idle');
        setAvatarProgress(0);
        setAvatarPreview(null);
      }, 1600);
    } catch (caught) {
      setAvatarPreview(null);
      setAvatarStage('idle');
      setAvatarProgress(0);
      if (!(caught instanceof MediaUploadCancelledError)) {
        setProfileError(t.profile.profileError);
      }
    } finally {
      avatarAbortRef.current = null;
    }
  };

  const pickCover = async () => {
    if (coverStage === 'uploading' || coverStage === 'processing') return;
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      Alert.alert(t.common.appName, locale === 'ar' ? 'يرجى السماح بالوصول للصور.' : 'Please allow photo library access.');
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [3, 1],
      quality: 0.8
    });

    if (result.canceled || !result.assets[0]) return;

    const asset = result.assets[0];
    setProfileError('');
    if (coverSuccessTimer.current) clearTimeout(coverSuccessTimer.current);
    setCoverPreview(asset.uri);
    setCoverProgress(0);
    const controller = new AbortController();
    coverAbortRef.current = controller;

    try {
      const media = await uploadAdMedia({
        uri: asset.uri,
        name: asset.fileName || `cover-${Date.now()}.jpg`,
        mimeType: asset.mimeType || 'image/jpeg',
        size: asset.fileSize,
        kind: 'image',
        folder: 'profiles',
        signal: controller.signal,
        onStageChange: setCoverStage,
        onProgress: setCoverProgress
      });
      setCoverUrl(media.key);
      setCoverStage('success');
      setCoverProgress(1);
      coverSuccessTimer.current = setTimeout(() => {
        setCoverStage('idle');
        setCoverProgress(0);
        setCoverPreview(null);
      }, 1600);
    } catch (caught) {
      setCoverPreview(null);
      setCoverStage('idle');
      setCoverProgress(0);
      if (!(caught instanceof MediaUploadCancelledError)) {
        setProfileError(t.profile.profileError);
      }
    } finally {
      coverAbortRef.current = null;
    }
  };

  const cancelAvatarUpload = () => {
    avatarAbortRef.current?.abort();
    avatarAbortRef.current = null;
    setAvatarPreview(null);
    setAvatarStage('idle');
    setAvatarProgress(0);
  };

  const cancelCoverUpload = () => {
    coverAbortRef.current?.abort();
    coverAbortRef.current = null;
    setCoverPreview(null);
    setCoverStage('idle');
    setCoverProgress(0);
  };

  const saveProfile = async () => {
    setProfileError('');
    setProfileMessage('');
    setIsSavingProfile(true);

    try {
      const updated = await updateProfileRequest({
        fullName: fullName.trim(),
        phone: phone.trim() || undefined,
        bio: bio.trim() || undefined,
        avatar,
        coverUrl
      });
      const token = useAuthStore.getState().accessToken;
      const refreshToken = useAuthStore.getState().refreshToken;
      if (token && refreshToken) {
        await setSession({ user: updated, tokens: { accessToken: token, refreshToken } });
      }
      applyUser(updated);
      setProfileMessage(t.profile.profileSaved);
    } catch {
      setProfileError(t.profile.profileError);
    } finally {
      setIsSavingProfile(false);
    }
  };

  const changePassword = async () => {
    setPasswordError('');
    setPasswordMessage('');
    setIsSavingPassword(true);

    try {
      const result = await changePasswordRequest(currentPassword, newPassword);
      if (result.tokens) {
        await setTokens(result.tokens);
      }
      setCurrentPassword('');
      setNewPassword('');
      setPasswordMessage(t.profile.passwordSaved);
    } catch {
      setPasswordError(t.profile.passwordError);
    } finally {
      setIsSavingPassword(false);
    }
  };

  const requestEmailChange = async () => {
    setEmailError('');
    setEmailMessage('');
    setIsSavingEmail(true);

    try {
      await requestEmailChangeRequest(newEmail.trim(), locale);
      setPendingEmailChange(true);
      setEmailVerificationCode('');
      setEmailMessage(t.profile.emailCodeSent);
    } catch {
      setEmailError(t.profile.emailChangeError);
    } finally {
      setIsSavingEmail(false);
    }
  };

  const verifyEmailChange = async () => {
    setEmailError('');
    setEmailMessage('');
    setIsSavingEmail(true);

    try {
      const session = await verifyEmailChangeRequest(newEmail.trim(), emailVerificationCode);
      await setSession(session);
      applyUser(session.user);
      setNewEmail('');
      setEmailVerificationCode('');
      setPendingEmailChange(false);
      setEmailMessage(t.profile.emailChanged);
    } catch {
      setEmailError(t.profile.emailVerifyError);
    } finally {
      setIsSavingEmail(false);
    }
  };

  const confirmDeleteAccount = async () => {
    setDeleteAccountError('');
    setIsDeletingAccount(true);
    try {
      await deleteAccountRequest();
      setDeleteConfirmOpen(false);
      await logout();
    } catch {
      setDeleteAccountError(t.profile.deleteAccountError);
    } finally {
      setIsDeletingAccount(false);
    }
  };

  if (!user) {
    return (
      <View style={[styles.guestWrap, { paddingTop: scrollTopPadding, paddingBottom: scrollBottomPadding }]}>
        <LinearGradient colors={HERO_GRADIENT} style={styles.guestHero}>
          <Ionicons name="person-circle-outline" size={72} color="rgba(255,255,255,0.9)" />
          <AppText style={styles.guestHeroTitle}>{t.common.profile}</AppText>
          <AppText style={styles.guestHeroSubtitle}>{t.common.loginRequiredHint}</AppText>
        </LinearGradient>
        <Pressable style={styles.guestButton} onPress={onLogin}>
          <AppText style={styles.guestButtonText}>{t.common.login}</AppText>
        </Pressable>
      </View>
    );
  }

  if (isLoadingProfile && !hasLoadedProfile) {
    return (
      <ScrollView contentContainerStyle={scrollContentStyle} showsVerticalScrollIndicator={false}>
        <ProfileSkeleton />
      </ScrollView>
    );
  }

  const avatarInitial = (fullName || user.fullName || '?').slice(0, 1).toUpperCase();

  return (
    <View style={styles.flex}>
    <KeyboardAwareScrollView
      style={styles.flex}
      contentContainerStyle={scrollContentStyle}
      showsVerticalScrollIndicator={false}
    >
        <LinearGradient colors={HERO_GRADIENT} style={styles.hero}>
          <AppText style={[styles.heroKicker, textAlign]}>Oman Sale</AppText>
          <AppText style={[styles.heroTitle, textAlign]}>{t.profile.title}</AppText>
          <AppText style={[styles.heroSubtitle, textAlign]}>{t.profile.subtitle}</AppText>
        </LinearGradient>

        {freeCredits.length > 0 ? (
          <View style={styles.card}>
            <AppText style={[styles.cardTitle, textAlign]}>{t.profile.freeAdsTitle}</AppText>
            <AppText style={[styles.avatarHint, textAlign]}>{t.profile.freeAdsHint}</AppText>
            {freeCredits.map((credit) => (
              <AppText key={credit.planId} style={[styles.freeCreditItem, textAlign]}>
                {t.profile.freeAdsItem
                  .replace('{count}', String(credit.remaining))
                  .replace('{plan}', locale === 'en' ? credit.nameEn : credit.nameAr)}
              </AppText>
            ))}
          </View>
        ) : null}

        <View style={styles.card}>
          <AppText style={[styles.cardTitle, textAlign]}>{t.profile.storeTitle}</AppText>
          <AppText style={[styles.avatarHint, textAlign]}>{t.profile.storeSubtitle}</AppText>
          <Pressable style={styles.primaryButton} onPress={ownerStore ? onManageStore : onCreateStore}>
            <AppText style={styles.primaryButtonText}>
              {ownerStore ? t.profile.manageStore : t.profile.createStore}
            </AppText>
          </Pressable>
        </View>

        <View style={styles.card}>
          <View style={[styles.titleWithBadge, rowDirection(isRtl)]}>
            <AppText style={[styles.cardTitle, styles.titleWithBadgeText, textAlign]} numberOfLines={1}>
              {t.profile.personalInfo}
            </AppText>
            {user?.trustBadgeApproved ? <VerifiedBadge size="md" /> : null}
          </View>

          <View style={styles.coverWrap}>
            {coverPreview || coverUrl ? (
              <Image
                source={{ uri: coverPreview || resolveDeviceMediaUrl(coverUrl) || coverUrl || undefined }}
                style={styles.coverImage}
              />
            ) : (
              <View style={styles.coverPlaceholder}>
                <Ionicons name="image-outline" size={28} color={colors.muted} />
              </View>
            )}
            <View style={[styles.coverActions, rowDirection(isRtl)]}>
              <Pressable
                style={styles.coverBtn}
                onPress={() => void pickCover()}
                disabled={coverStage === 'uploading' || coverStage === 'processing'}
              >
                <AppText style={styles.coverBtnText}>{t.profile.changeCover}</AppText>
              </Pressable>
              {coverUrl ? (
                <Pressable
                  style={styles.coverBtnGhost}
                  onPress={() => {
                    setCoverUrl(null);
                    setCoverPreview(null);
                  }}
                  disabled={coverStage === 'uploading' || coverStage === 'processing'}
                >
                  <AppText style={styles.coverBtnGhostText}>{t.profile.removeCover}</AppText>
                </Pressable>
              ) : null}
            </View>
          </View>
          {coverStage !== 'idle' ? (
            <View style={styles.avatarProgress}>
              <UploadProgressBar
                stage={coverStage}
                ratio={coverProgress}
                uploadingLabel={t.profile.uploading}
                processingLabel={t.profile.processing}
                cancelLabel={t.profile.cancelUpload}
                uploadedLabel={t.profile.uploaded}
                onCancel={coverStage === 'uploading' || coverStage === 'processing' ? cancelCoverUpload : undefined}
                compact
              />
            </View>
          ) : null}
          <AppText style={[styles.avatarHint, textAlign, { marginBottom: 12 }]}>{t.profile.coverHint}</AppText>

          <View style={[styles.avatarRow, rowDirection(isRtl)]}>
            <AvatarWithBanBadge
              uri={avatarPreview || (avatar ? resolveDeviceMediaUrl(avatar) || avatar : null)}
              fallbackLabel={avatarInitial}
              size={96}
              isBlocked={user?.isBlocked}
              badgeLabel={user?.isBlocked ? t.profile.accountBlocked : undefined}
            />

            <View style={styles.avatarActions}>
              <AppText style={[styles.avatarHint, textAlign]}>{t.profile.avatarHint}</AppText>
              <View style={[styles.avatarButtons, rowDirection(isRtl)]}>
                <Pressable
                  style={[styles.secondaryButton, rowDirection(isRtl)]}
                  onPress={() => void pickAvatar()}
                  disabled={avatarStage === 'uploading' || avatarStage === 'processing'}
                >
                  <Ionicons name="camera-outline" size={18} color={colors.brandDark} />
                  <AppText style={styles.secondaryButtonText}>{t.profile.changePhoto}</AppText>
                </Pressable>
                {avatar ? (
                  <Pressable
                    style={styles.ghostButton}
                    onPress={() => {
                      setAvatar(null);
                      setAvatarPreview(null);
                    }}
                    disabled={avatarStage === 'uploading' || avatarStage === 'processing'}
                  >
                    <AppText style={styles.ghostButtonText}>{t.profile.removePhoto}</AppText>
                  </Pressable>
                ) : null}
              </View>
              {avatarStage !== 'idle' ? (
                <View style={styles.avatarProgress}>
                  <UploadProgressBar
                    stage={avatarStage}
                    ratio={avatarProgress}
                    uploadingLabel={t.profile.uploading}
                    processingLabel={t.profile.processing}
                    cancelLabel={t.profile.cancelUpload}
                    uploadedLabel={t.profile.uploaded}
                    onCancel={avatarStage === 'uploading' || avatarStage === 'processing' ? cancelAvatarUpload : undefined}
                    compact
                  />
                </View>
              ) : null}
            </View>
          </View>

          <FieldLabel isRtl={isRtl}>{t.profile.fullName}</FieldLabel>
          <AppTextInput
            value={fullName}
            onChangeText={setFullName}
            style={styles.input}
            placeholderTextColor={colors.muted}
          />

          <FieldLabel isRtl={isRtl}>{t.profile.phone}</FieldLabel>
          <AppTextInput
            value={phone}
            onChangeText={setPhone}
            direction="ltr"
            style={styles.input}
            keyboardType="phone-pad"
            placeholderTextColor={colors.muted}
          />

          <FieldLabel isRtl={isRtl}>{t.profile.email}</FieldLabel>
          <AppTextInput
            value={email}
            editable={false}
            direction="ltr"
            style={[styles.input, styles.inputReadonly]}
          />
          <AppText style={[styles.fieldHint, textAlign]}>{t.profile.emailHint}</AppText>

          <FieldLabel isRtl={isRtl}>{t.profile.bio}</FieldLabel>
          <AppTextInput
            value={bio}
            onChangeText={setBio}
            style={[styles.input, styles.textArea]}
            multiline
            maxLength={500}
            placeholder={t.profile.bioPlaceholder}
            placeholderTextColor={colors.muted}
          />

          {profileError ? <MessageBanner tone="error" message={profileError} /> : null}
          {profileMessage ? <MessageBanner tone="success" message={profileMessage} /> : null}

          <Pressable
            style={[styles.primaryButton, isSavingProfile && styles.buttonDisabled]}
            onPress={saveProfile}
            disabled={isSavingProfile || !fullName.trim()}
          >
            {isSavingProfile ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <AppText style={styles.primaryButtonText}>{t.profile.saveProfile}</AppText>
            )}
          </Pressable>
        </View>

        <UserTrustBadgePanel />

        <SectionCard icon="lock-closed-outline">
          <AppText style={[styles.cardTitle, textAlign]}>{t.profile.passwordTitle}</AppText>

          <FieldLabel isRtl={isRtl}>{t.profile.currentPassword}</FieldLabel>
          <AppTextInput
            value={currentPassword}
            onChangeText={setCurrentPassword}
            secureTextEntry
            direction="ltr"
            style={styles.input}
            placeholderTextColor={colors.muted}
          />

          <FieldLabel isRtl={isRtl}>{t.profile.newPassword}</FieldLabel>
          <AppTextInput
            value={newPassword}
            onChangeText={setNewPassword}
            secureTextEntry
            direction="ltr"
            style={styles.input}
            placeholderTextColor={colors.muted}
          />

          {passwordError ? <MessageBanner tone="error" message={passwordError} /> : null}
          {passwordMessage ? <MessageBanner tone="success" message={passwordMessage} /> : null}

          <Pressable
            style={[styles.darkButton, isSavingPassword && styles.buttonDisabled]}
            onPress={changePassword}
            disabled={isSavingPassword || !currentPassword || newPassword.length < 8}
          >
            {isSavingPassword ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <AppText style={styles.primaryButtonText}>{t.profile.changePassword}</AppText>
            )}
          </Pressable>
        </SectionCard>

        <SectionCard icon="mail-outline">
          <AppText style={[styles.cardTitle, textAlign]}>{t.profile.emailChangeTitle}</AppText>

          <FieldLabel isRtl={isRtl}>{t.profile.newEmail}</FieldLabel>
          <AppTextInput
            value={newEmail}
            onChangeText={(value) => {
              setNewEmail(value);
              setPendingEmailChange(false);
              setEmailVerificationCode('');
            }}
            keyboardType="email-address"
            autoCapitalize="none"
            direction="ltr"
            style={styles.input}
            placeholderTextColor={colors.muted}
          />

          {pendingEmailChange ? (
            <>
              <FieldLabel isRtl={isRtl}>{t.profile.verificationCode}</FieldLabel>
              <VerificationCodeInput
                value={emailVerificationCode}
                onChange={setEmailVerificationCode}
                disabled={isSavingEmail}
                isRtl={isRtl}
              />
            </>
          ) : null}

          {emailError ? <MessageBanner tone="error" message={emailError} /> : null}
          {emailMessage ? <MessageBanner tone="success" message={emailMessage} /> : null}

          {pendingEmailChange ? (
            <Pressable
              style={[styles.primaryButton, (isSavingEmail || emailVerificationCode.length !== 6) && styles.buttonDisabled]}
              onPress={verifyEmailChange}
              disabled={isSavingEmail || emailVerificationCode.length !== 6}
            >
              {isSavingEmail ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <AppText style={styles.primaryButtonText}>{t.profile.verifyEmail}</AppText>
              )}
            </Pressable>
          ) : (
            <Pressable
              style={[styles.primaryButton, (isSavingEmail || !newEmail.trim()) && styles.buttonDisabled]}
              onPress={requestEmailChange}
              disabled={isSavingEmail || !newEmail.trim()}
            >
              {isSavingEmail ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <AppText style={styles.primaryButtonText}>{t.profile.requestEmailCode}</AppText>
              )}
            </Pressable>
          )}
        </SectionCard>

        <SectionCard icon="trash-outline">
          <AppText style={[styles.cardTitle, textAlign]}>{t.profile.deleteAccountTitle}</AppText>
          <AppText style={[styles.fieldHint, textAlign]}>{t.profile.deleteAccountHint}</AppText>
          {deleteAccountError ? <MessageBanner tone="error" message={deleteAccountError} /> : null}
          <Pressable
            style={[styles.dangerButton, isDeletingAccount && styles.buttonDisabled]}
            onPress={() => setDeleteConfirmOpen(true)}
            disabled={isDeletingAccount}
          >
            {isDeletingAccount ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <AppText style={styles.primaryButtonText}>{t.profile.deleteAccount}</AppText>
            )}
          </Pressable>
        </SectionCard>
    </KeyboardAwareScrollView>
    <ConfirmDialog
      visible={deleteConfirmOpen}
      title={t.profile.deleteAccountTitle}
      message={t.profile.deleteAccountMessage}
      confirmLabel={isDeletingAccount ? t.profile.deleting : t.profile.deleteAccountConfirm}
      cancelLabel={t.common.cancel}
      destructive
      onCancel={() => {
        if (!isDeletingAccount) setDeleteConfirmOpen(false);
      }}
      onConfirm={() => {
        if (!isDeletingAccount) void confirmDeleteAccount();
      }}
    />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1
  },
  scrollContent: {
    padding: 16,
    gap: 14
  },
  guestWrap: {
    flex: 1,
    padding: 16,
    justifyContent: 'center',
    gap: 16
  },
  guestHero: {
    borderRadius: radius.lg,
    padding: 28,
    alignItems: 'center',
    gap: 10,
    ...shadow
  },
  guestHeroTitle: {
    color: '#fff',
    fontSize: 26,
    fontWeight: '900'
  },
  guestHeroSubtitle: {
    color: 'rgba(255,255,255,0.88)',
    textAlign: 'center',
    lineHeight: 22,
    fontSize: 14
  },
  guestButton: {
    backgroundColor: colors.brand,
    borderRadius: radius.md,
    paddingVertical: 14,
    alignItems: 'center'
  },
  guestButtonText: {
    color: '#fff',
    fontWeight: '900',
    fontSize: 15
  },
  hero: {
    borderRadius: radius.lg,
    padding: 20,
    ...shadow
  },
  heroKicker: {
    color: 'rgba(255,255,255,0.85)',
    fontSize: 12,
    fontWeight: '800',
    marginBottom: 6
  },
  heroTitle: {
    color: '#fff',
    fontSize: 26,
    fontWeight: '900',
    marginBottom: 6
  },
  heroSubtitle: {
    color: 'rgba(255,255,255,0.9)',
    fontSize: 14,
    lineHeight: 20
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: 16,
    borderWidth: 1,
    borderColor: colors.line,
    ...shadow
  },
  cardIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: colors.brandSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10
  },
  freeCreditItem: {
    color: colors.ink,
    fontSize: 15,
    fontWeight: '800',
    lineHeight: 22,
    marginBottom: 8
  },
  cardTitle: {
    fontSize: 18,
    fontWeight: '900',
    color: colors.ink,
    marginBottom: 12
  },
  titleWithBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 12
  },
  titleWithBadgeText: {
    flex: 1,
    minWidth: 0,
    marginBottom: 0
  },
  titleWithBadgeRtl: {
    flexDirection: 'row-reverse'
  },
  avatarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    marginBottom: 16
  },
  avatarRowRtl: {
    flexDirection: 'row-reverse'
  },
  avatarWrap: {
    width: 96,
    height: 96,
    borderRadius: 48,
    overflow: 'hidden',
    borderWidth: 3,
    borderColor: colors.brandSoft,
    backgroundColor: colors.background
  },
  avatarImage: {
    width: '100%',
    height: '100%'
  },
  avatarFallback: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.brandSoft
  },
  avatarInitial: {
    fontSize: 36,
    fontWeight: '900',
    color: colors.brand
  },
  coverWrap: {
    height: 140,
    borderRadius: radius.lg,
    overflow: 'hidden',
    backgroundColor: '#eef2f7',
    marginBottom: 10
  },
  coverImage: { width: '100%', height: '100%' },
  coverPlaceholder: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  coverActions: {
    position: 'absolute',
    end: 10,
    bottom: 10,
    start: 10,
    flexWrap: 'wrap',
    justifyContent: 'flex-end',
    gap: 8
  },
  coverBtn: {
    flexShrink: 1,
    backgroundColor: 'rgba(255,255,255,0.95)',
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 8
  },
  coverBtnText: { color: colors.ink, fontWeight: '800', fontSize: 12 },
  coverBtnGhost: {
    flexShrink: 1,
    backgroundColor: 'rgba(15,23,42,0.7)',
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 8
  },
  coverBtnGhostText: { color: '#fff', fontWeight: '800', fontSize: 12 },
  avatarProgress: {
    marginTop: 10
  },
  avatarActions: {
    flex: 1
  },
  avatarHint: {
    color: colors.muted,
    fontSize: 13,
    lineHeight: 18,
    marginBottom: 10
  },
  avatarButtons: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8
  },
  avatarButtonsRtl: {
    flexDirection: 'row-reverse'
  },
  fieldLabel: {
    fontSize: 13,
    fontWeight: '800',
    color: colors.ink,
    marginBottom: 6,
    marginTop: 4
  },
  fieldHint: {
    color: colors.muted,
    fontSize: 12,
    lineHeight: 17,
    marginTop: 6,
    marginBottom: 4
  },
  input: {
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.md,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 10,
    fontSize: 15,
    color: colors.ink
  },
  inputReadonly: {
    backgroundColor: '#f1f5f9',
    color: colors.muted
  },
  textArea: {
    minHeight: 96,
    textAlignVertical: 'top'
  },
  ltrField: {
    textAlign: 'left',
    writingDirection: 'ltr'
  },
  primaryButton: {
    backgroundColor: colors.brand,
    borderRadius: radius.md,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 8
  },
  dangerButton: {
    backgroundColor: colors.danger,
    borderRadius: radius.md,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 8
  },
  darkButton: {
    backgroundColor: colors.ink,
    borderRadius: radius.md,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 8
  },
  secondaryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.brandSoft,
    borderRadius: radius.md,
    paddingHorizontal: 12,
    paddingVertical: 10
  },
  secondaryButtonText: {
    color: colors.brandDark,
    fontWeight: '800',
    fontSize: 13
  },
  ghostButton: {
    paddingHorizontal: 10,
    paddingVertical: 10
  },
  ghostButtonText: {
    color: colors.muted,
    fontWeight: '700',
    fontSize: 13
  },
  primaryButtonText: {
    color: '#fff',
    fontWeight: '900',
    fontSize: 15
  },
  buttonDisabled: {
    opacity: 0.7
  },
  messageBanner: {
    borderRadius: radius.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 8
  },
  messageSuccess: {
    backgroundColor: colors.brandSoft
  },
  messageError: {
    backgroundColor: '#fef2f2'
  },
  messageText: {
    fontSize: 13,
    fontWeight: '700',
    lineHeight: 18
  },
  messageTextSuccess: {
    color: colors.brandDark
  },
  messageTextError: {
    color: colors.danger
  },
  rtl: {
    textAlign: 'right'
  },
  ltr: {
    textAlign: 'left'
  },
  inputRtl: {
    textAlign: 'right'
  },
  inputLtr: {
    textAlign: 'left'
  }
});
