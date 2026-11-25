'use client';

import { Camera, Lock, Mail, Save, Store, User, X } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ChangeEvent, FormEvent, ReactNode, useEffect, useRef, useState } from 'react';

import { VerificationCodeInput } from '@/components/auth/verification-code-input';
import { SiteFooter } from '@/components/home/site-footer';
import { UploadProgress } from '@/components/media/upload-progress';
import { SiteHeaderSearch, UserSiteHeader } from '@/components/navigation/user-site-header';
import { AvatarWithBanBadge } from '@/components/ui/avatar-with-ban-badge';
import { PhoneInput } from '@/components/ui/phone-input';
import { PasswordInput } from '@/components/ui/password-input';
import { UserTrustBadgePanel } from '@/components/trust-badge/user-trust-badge-panel';
import { VerifiedBadge } from '@/components/trust-badge/verified-badge';
import { api } from '@/lib/api';
import { isAxiosError } from 'axios';
import { registerMediaPreviewUrl, resolveMediaUrl } from '@/lib/media-url';
import {
  MediaUploadCancelledError,
  abortActiveMediaCompression,
  uploadMediaFile
} from '@/lib/media-upload';
import { useI18n, getAuthMessages } from '@/lib/i18n';
import { isValidPhoneE164 } from '@/lib/phone/phone-utils';
import { getStoredUser, getUserAccessToken, saveUser, saveUserSession, saveUserTokens, type UserAuthSession, type UserAuthUser } from '@/lib/user-auth';
import { useAuthStore } from '@/store/auth-store';

type ProfileMessages = {
  title: string;
  subtitle: string;
  personalInfo: string;
  avatarHint: string;
  changePhoto: string;
  removePhoto: string;
  changeCover: string;
  removeCover: string;
  coverHint: string;
  compressing: string;
  uploading: string;
  processing: string;
  cancelUpload: string;
  uploaded: string;
  fullName: string;
  email: string;
  emailHint: string;
  phone: string;
  bio: string;
  bioPlaceholder: string;
  saveProfile: string;
  saving: string;
  passwordTitle: string;
  currentPassword: string;
  newPassword: string;
  changePassword: string;
  profileSaved: string;
  passwordSaved: string;
  profileError: string;
  passwordError: string;
  emailChangeTitle: string;
  newEmail: string;
  requestEmailCode: string;
  verifyEmail: string;
  verificationCode: string;
  emailCodeSent: string;
  emailChanged: string;
  emailChangeError: string;
  emailVerifyError: string;
  storeTitle: string;
  storeSubtitle: string;
  manageStore: string;
  createStore: string;
  storeActive: string;
  storeTrial: string;
  storeExpired: string;
  freeAdsTitle: string;
  freeAdsHint: string;
  freeAdsItem: string;
};

const messages: Record<'ar' | 'en', ProfileMessages> = {
  ar: {
    title: 'ملفي الشخصي',
    subtitle: 'حدّث بياناتك الشخصية وصورتك وكلمة المرور من مكان واحد.',
    personalInfo: 'البيانات الشخصية',
    avatarHint: 'ارفع صورة واضحة لحسابك أو اترك الأيقونة الافتراضية.',
    changePhoto: 'تغيير الصورة',
    removePhoto: 'إزالة الصورة',
    changeCover: 'تغيير الغلاف',
    removeCover: 'إزالة الغلاف',
    coverHint: 'غلاف عام يظهر في صفحة ملفك للزوار.',
    compressing: 'جاري ضغط الصورة...',
    uploading: 'جاري الرفع...',
    processing: 'جاري المعالجة...',
    cancelUpload: 'إلغاء الرفع',
    uploaded: 'تم الرفع',
    fullName: 'الاسم الكامل',
    email: 'البريد الإلكتروني',
    emailHint: 'لتغيير البريد استخدم نموذج تغيير البريد وأكّد الرمز المرسل إلى البريد الجديد.',
    phone: 'رقم الهاتف',
    bio: 'نبذة عنك',
    bioPlaceholder: 'اكتب نبذة قصيرة تظهر في ملفك الشخصي...',
    saveProfile: 'حفظ التغييرات',
    saving: 'جاري الحفظ...',
    passwordTitle: 'تغيير كلمة المرور',
    currentPassword: 'كلمة المرور الحالية',
    newPassword: 'كلمة المرور الجديدة',
    changePassword: 'تغيير كلمة المرور',
    profileSaved: 'تم تحديث الملف الشخصي بنجاح.',
    passwordSaved: 'تم تغيير كلمة المرور بنجاح.',
    profileError: 'تعذر تحديث الملف الشخصي. تحقق من البيانات وحاول مرة أخرى.',
    passwordError: 'تعذر تغيير كلمة المرور. تأكد من كلمة المرور الحالية.',
    emailChangeTitle: 'تغيير البريد الإلكتروني',
    newEmail: 'البريد الإلكتروني الجديد',
    requestEmailCode: 'إرسال رمز التحقق',
    verifyEmail: 'تأكيد البريد الجديد',
    verificationCode: 'رمز التحقق',
    emailCodeSent: 'تم إرسال رمز التحقق إلى البريد الجديد.',
    emailChanged: 'تم تحديث البريد الإلكتروني بنجاح.',
    emailChangeError: 'تعذر إرسال رمز التحقق. تأكد من البريد وحاول مرة أخرى.',
    emailVerifyError: 'تعذر تأكيد البريد. تحقق من الرمز وحاول مرة أخرى.',
    storeTitle: 'متجري',
    storeSubtitle: 'إدارة شعار المتجر والغلاف ومراقبة الاشتراك وعروض المتجر.',
    manageStore: 'إدارة المتجر',
    createStore: 'إنشاء متجر',
    storeActive: 'متجر نشط',
    storeTrial: 'تجربة مجانية',
    storeExpired: 'اشتراك منتهٍ',
    freeAdsTitle: 'إعلاناتك المجانية',
    freeAdsHint: 'يمكنك نشر هذه الإعلانات دون دفع.',
    freeAdsItem: 'متبقي {count} من «{plan}»'
  },
  en: {
    title: 'My Profile',
    subtitle: 'Update your personal details, photo and password from one place.',
    personalInfo: 'Personal information',
    avatarHint: 'Upload a clear profile photo or keep the default user icon.',
    changePhoto: 'Change photo',
    removePhoto: 'Remove photo',
    changeCover: 'Change cover',
    removeCover: 'Remove cover',
    coverHint: 'A public cover shown on your seller profile page.',
    compressing: 'Compressing image...',
    uploading: 'Uploading...',
    processing: 'Processing...',
    cancelUpload: 'Cancel upload',
    uploaded: 'Uploaded',
    fullName: 'Full name',
    email: 'Email address',
    emailHint: 'To change your email, use the email change form and verify the code sent to the new address.',
    phone: 'Phone number',
    bio: 'Bio',
    bioPlaceholder: 'Write a short bio for your profile...',
    saveProfile: 'Save changes',
    saving: 'Saving...',
    passwordTitle: 'Change password',
    currentPassword: 'Current password',
    newPassword: 'New password',
    changePassword: 'Change password',
    profileSaved: 'Profile updated successfully.',
    passwordSaved: 'Password changed successfully.',
    profileError: 'Could not update your profile. Check your details and try again.',
    passwordError: 'Could not change password. Check your current password.',
    emailChangeTitle: 'Change email address',
    newEmail: 'New email address',
    requestEmailCode: 'Send verification code',
    verifyEmail: 'Verify new email',
    verificationCode: 'Verification code',
    emailCodeSent: 'We sent a verification code to your new email.',
    emailChanged: 'Email address updated successfully.',
    emailChangeError: 'Could not send the verification code. Check the email and try again.',
    emailVerifyError: 'Could not verify the email. Check the code and try again.',
    storeTitle: 'My store',
    storeSubtitle: 'Manage your store branding, subscription and store listings.',
    manageStore: 'Manage store',
    createStore: 'Create store',
    storeActive: 'Active store',
    storeTrial: 'Free trial',
    storeExpired: 'Subscription expired',
    freeAdsTitle: 'Your free ads',
    freeAdsHint: 'You can publish these ads without paying.',
    freeAdsItem: '{count} «{plan}» left'
  }
};

export function ProfilePage() {
  const router = useRouter();
  const { dir, locale, localizedPath, m } = useI18n();
  const profileMessages = messages[locale];
  const authMessages = getAuthMessages(locale);
  const user = useAuthStore((state) => state.user);
  const setSession = useAuthStore((state) => state.setSession);
  const setAccessToken = useAuthStore((state) => state.setAccessToken);
  const hydrateFromStorage = useAuthStore((state) => state.hydrateFromStorage);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [bio, setBio] = useState('');
  const [avatar, setAvatar] = useState<string | null>(null);
  const [coverUrl, setCoverUrl] = useState<string | null>(null);
  const [avatarStage, setAvatarStage] = useState<'idle' | 'compressing' | 'uploading' | 'processing' | 'success'>('idle');
  const [avatarProgress, setAvatarProgress] = useState(0);
  const [coverStage, setCoverStage] = useState<'idle' | 'compressing' | 'uploading' | 'processing' | 'success'>('idle');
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
  const [profileMessage, setProfileMessage] = useState('');
  const [profileError, setProfileError] = useState('');
  const [passwordMessage, setPasswordMessage] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [emailMessage, setEmailMessage] = useState('');
  const [emailError, setEmailError] = useState('');
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [isSavingPassword, setIsSavingPassword] = useState(false);
  const [isSavingEmail, setIsSavingEmail] = useState(false);
  const [ownerStore, setOwnerStore] = useState<{
    id: string;
    nameAr: string;
    nameEn: string;
    accessStatus: string;
  } | null>(null);
  const [freeCredits, setFreeCredits] = useState<
    Array<{ planId: string; remaining: number; nameAr: string; nameEn: string }>
  >([]);

  const inputClass = 'w-full rounded-xl border border-gray-300 px-4 py-3 outline-none transition focus:ring-2 focus:ring-green-500';

  useEffect(() => {
    hydrateFromStorage();
    const token = getUserAccessToken();

    if (!token) {
      router.replace(localizedPath('/login'));
      return;
    }

    api
      .get<{ data: UserAuthUser }>('/users/me', { headers: { Authorization: `Bearer ${token}` } })
      .then((response) => {
        applyUser(response.data.data);
        saveUser(response.data.data);
        setSession({ accessToken: token, user: response.data.data });
      })
      .catch((error) => {
        const storedUser = getStoredUser();
        if (storedUser) {
          applyUser(storedUser);
          setSession({ accessToken: token, user: storedUser });
        }

        if (!token || (isAxiosError(error) && error.response?.status === 401)) {
          router.replace(localizedPath('/login'));
        }
      });

    api
      .get<{ data: Array<{ id: string; nameAr: string; nameEn: string; accessStatus: string }> }>('/stores/me', {
        headers: { Authorization: `Bearer ${token}` }
      })
      .then((response) => setOwnerStore(response.data.data[0] ?? null))
      .catch(() => setOwnerStore(null));

    api
      .get<{
        data: Array<{ planId: string; remaining: number; nameAr: string; nameEn: string }>;
      }>('/promotions/credits', { headers: { Authorization: `Bearer ${token}` } })
      .then((response) => setFreeCredits((response.data.data ?? []).filter((credit) => credit.remaining > 0)))
      .catch(() => setFreeCredits([]));
  }, []);

  useEffect(() => {
    if (user) applyUser(user);
  }, [user]);

  const applyUser = (nextUser: UserAuthUser) => {
    setFullName(nextUser.fullName ?? '');
    setEmail(nextUser.email ?? '');
    setPhone(nextUser.phone ?? '');
    setBio(nextUser.bio ?? '');
    setAvatar(nextUser.avatar ?? null);
    setCoverUrl(nextUser.coverUrl ?? null);
  };

  const getAuthHeaders = () => {
    const token = getUserAccessToken();
    return token ? { Authorization: `Bearer ${token}` } : undefined;
  };

  const cancelAvatarUpload = () => {
    abortActiveMediaCompression();
    avatarAbortRef.current?.abort();
    avatarAbortRef.current = null;
    setAvatarStage('idle');
    setAvatarProgress(0);
  };

  const cancelCoverUpload = () => {
    abortActiveMediaCompression();
    coverAbortRef.current?.abort();
    coverAbortRef.current = null;
    setCoverStage('idle');
    setCoverProgress(0);
  };

  const updateAvatar = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || avatarStage === 'compressing' || avatarStage === 'uploading' || avatarStage === 'processing') return;

    setProfileError('');
    if (avatarSuccessTimer.current) clearTimeout(avatarSuccessTimer.current);
    setAvatarProgress(0);
    const controller = new AbortController();
    avatarAbortRef.current = controller;

    try {
      const result = await uploadMediaFile(file, 'profiles', {
        signal: controller.signal,
        onStageChange: setAvatarStage,
        onProgress: setAvatarProgress
      });
      registerMediaPreviewUrl(result.key, result.url);
      setAvatar(result.key);
      setAvatarStage('success');
      setAvatarProgress(1);
      avatarSuccessTimer.current = setTimeout(() => {
        setAvatarStage('idle');
        setAvatarProgress(0);
      }, 1600);
    } catch (caught) {
      setAvatarStage('idle');
      setAvatarProgress(0);
      if (!(caught instanceof MediaUploadCancelledError)) {
        setProfileError(profileMessages.profileError);
      }
    } finally {
      avatarAbortRef.current = null;
    }
  };

  const updateCover = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || coverStage === 'compressing' || coverStage === 'uploading' || coverStage === 'processing') return;

    setProfileError('');
    if (coverSuccessTimer.current) clearTimeout(coverSuccessTimer.current);
    setCoverProgress(0);
    const controller = new AbortController();
    coverAbortRef.current = controller;

    try {
      const result = await uploadMediaFile(file, 'profiles', {
        signal: controller.signal,
        onStageChange: setCoverStage,
        onProgress: setCoverProgress
      });
      registerMediaPreviewUrl(result.key, result.url);
      setCoverUrl(result.key);
      setCoverStage('success');
      setCoverProgress(1);
      coverSuccessTimer.current = setTimeout(() => {
        setCoverStage('idle');
        setCoverProgress(0);
      }, 1600);
    } catch (caught) {
      setCoverStage('idle');
      setCoverProgress(0);
      if (!(caught instanceof MediaUploadCancelledError)) {
        setProfileError(profileMessages.profileError);
      }
    } finally {
      coverAbortRef.current = null;
    }
  };

  const saveProfile = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (phone.trim() && !isValidPhoneE164(phone.trim())) {
      setProfileError(authMessages.phoneInvalid);
      return;
    }

    setProfileError('');
    setProfileMessage('');
    setIsSavingProfile(true);

    try {
      const response = await api.patch<{ data: UserAuthUser }>(
        '/users/me',
        { fullName, phone, bio, avatar, coverUrl },
        { headers: getAuthHeaders() }
      );

      saveUser(response.data.data);
      setSession({ accessToken: getUserAccessToken(), user: response.data.data });
      setProfileMessage(profileMessages.profileSaved);
    } catch {
      setProfileError(profileMessages.profileError);
    } finally {
      setIsSavingProfile(false);
    }
  };

  const changePassword = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setPasswordError('');
    setPasswordMessage('');
    setIsSavingPassword(true);

    try {
      const response = await api.patch<{ data: { changed: boolean; tokens: UserAuthSession['tokens'] } }>(
        '/users/me/password',
        { currentPassword, newPassword },
        { headers: getAuthHeaders() }
      );
      if (response.data.data.tokens) {
        saveUserTokens(response.data.data.tokens);
        setAccessToken(response.data.data.tokens.accessToken);
      }
      setCurrentPassword('');
      setNewPassword('');
      setPasswordMessage(profileMessages.passwordSaved);
    } catch {
      setPasswordError(profileMessages.passwordError);
    } finally {
      setIsSavingPassword(false);
    }
  };

  const requestEmailChange = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setEmailError('');
    setEmailMessage('');
    setIsSavingEmail(true);

    try {
      await api.post('/users/me/email-change', { email: newEmail, locale }, { headers: getAuthHeaders() });
      setPendingEmailChange(true);
      setEmailVerificationCode('');
      setEmailMessage(profileMessages.emailCodeSent);
    } catch {
      setEmailError(profileMessages.emailChangeError);
    } finally {
      setIsSavingEmail(false);
    }
  };

  const verifyEmailChange = async () => {
    setEmailError('');
    setEmailMessage('');
    setIsSavingEmail(true);

    try {
      const response = await api.post<{ data: UserAuthSession }>(
        '/users/me/email-change/verify',
        { email: newEmail, code: emailVerificationCode },
        { headers: getAuthHeaders() }
      );
      saveUserSession(response.data.data);
      setSession({ accessToken: response.data.data.tokens.accessToken, user: response.data.data.user });
      applyUser(response.data.data.user);
      setNewEmail('');
      setEmailVerificationCode('');
      setPendingEmailChange(false);
      setEmailMessage(profileMessages.emailChanged);
    } catch {
      setEmailError(profileMessages.emailVerifyError);
    } finally {
      setIsSavingEmail(false);
    }
  };

  return (
    <div id="top" className="site-page-shell bg-gray-50" dir={dir}>
      <UserSiteHeader>
        <SiteHeaderSearch />
      </UserSiteHeader>

      <main className="site-container site-page-main site-page-main--wide min-w-0">
        <section className="mb-8 overflow-hidden rounded-3xl bg-gradient-to-br from-brand-700 to-ink-950 p-8 text-white shadow-lg">
          <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
            <div>
              <p className="mb-2 text-sm font-bold text-green-100">Oman Sale</p>
              <h1 className="mb-3 flex items-center gap-2 text-4xl font-black">
                {profileMessages.title}
                {user?.trustBadgeApproved ? <VerifiedBadge size="md" title={m.trustBadge.verifiedLabel} /> : null}
              </h1>
              <p className="max-w-2xl text-white/80">{profileMessages.subtitle}</p>
            </div>
            <AvatarWithBanBadge
              src={avatar ? resolveMediaUrl(avatar) : avatar}
              alt={fullName}
              size={96}
              isBlocked={user?.isBlocked}
              badgeLabel={user?.isBlocked ? m.profileExtra.accountBlocked : undefined}
              fallback={<User size={44} />}
            />
          </div>
        </section>

        {freeCredits.length > 0 ? (
          <section className="mb-8 rounded-3xl bg-white p-6 shadow-sm md:p-8">
            <h2 className="text-2xl font-black">{profileMessages.freeAdsTitle}</h2>
            <p className="mt-1 text-sm text-slate-500">{profileMessages.freeAdsHint}</p>
            <ul className="mt-4 space-y-2">
              {freeCredits.map((credit) => (
                <li key={credit.planId} className="font-bold text-slate-900">
                  {profileMessages.freeAdsItem
                    .replace('{count}', String(credit.remaining))
                    .replace('{plan}', locale === 'en' ? credit.nameEn : credit.nameAr)}
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        <section className="mb-8 rounded-3xl bg-white p-6 shadow-sm md:p-8">
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div className="flex items-start gap-4">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-green-50 text-green-700">
                <Store size={26} />
              </div>
              <div>
                <h2 className="text-2xl font-black">{profileMessages.storeTitle}</h2>
                <p className="mt-1 text-sm text-slate-500">{profileMessages.storeSubtitle}</p>
                {ownerStore ? (
                  <p className="mt-2 text-sm font-bold text-green-700">
                    {locale === 'en' ? ownerStore.nameEn : ownerStore.nameAr} •{' '}
                    {ownerStore.accessStatus === 'ACTIVE'
                      ? profileMessages.storeActive
                      : ownerStore.accessStatus === 'TRIAL'
                        ? profileMessages.storeTrial
                        : profileMessages.storeExpired}
                  </p>
                ) : null}
              </div>
            </div>
            <Link
              href={localizedPath(ownerStore ? '/my-store' : '/stores/create')}
              className="inline-flex items-center justify-center rounded-xl bg-green-600 px-6 py-3 font-bold text-white transition hover:bg-green-700"
            >
              {ownerStore ? profileMessages.manageStore : profileMessages.createStore}
            </Link>
          </div>
        </section>

        <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr]">
          <form onSubmit={saveProfile} className="rounded-3xl bg-white p-6 shadow-sm md:p-8">
            <div className="relative mb-8 overflow-hidden rounded-2xl bg-slate-100">
              <div className="h-36 md:h-44">
                {coverUrl ? (
                  <img
                    src={resolveMediaUrl(coverUrl)}
                    alt=""
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full items-center justify-center text-slate-400">
                    <User size={36} />
                  </div>
                )}
              </div>
              <div className="absolute bottom-3 end-3 flex flex-wrap gap-2">
                <label
                  className={`inline-flex cursor-pointer items-center gap-2 rounded-xl bg-white/95 px-3 py-2 text-xs font-bold shadow ${
                    coverStage === 'compressing' || coverStage === 'uploading' || coverStage === 'processing' ? 'pointer-events-none opacity-70' : ''
                  }`}
                >
                  <Camera size={14} />
                  {profileMessages.changeCover}
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(event) => void updateCover(event)}
                    className="hidden"
                    disabled={coverStage === 'compressing' || coverStage === 'uploading' || coverStage === 'processing'}
                  />
                </label>
                {coverUrl ? (
                  <button
                    type="button"
                    onClick={() => setCoverUrl(null)}
                    disabled={coverStage === 'compressing' || coverStage === 'uploading' || coverStage === 'processing'}
                    className="inline-flex items-center gap-2 rounded-xl bg-white/95 px-3 py-2 text-xs font-bold shadow disabled:opacity-60"
                  >
                    <X size={14} />
                    {profileMessages.removeCover}
                  </button>
                ) : null}
              </div>
            </div>
            {coverStage !== 'idle' ? (
              <div className="mb-6 max-w-sm rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5">
                <UploadProgress
                  stage={coverStage}
                  ratio={coverProgress}
                  compressingLabel={profileMessages.compressing}
                  uploadingLabel={profileMessages.uploading}
                  processingLabel={profileMessages.processing}
                  cancelLabel={profileMessages.cancelUpload}
                  uploadedLabel={profileMessages.uploaded}
                  onCancel={
                    coverStage === 'compressing' || coverStage === 'uploading' || coverStage === 'processing'
                      ? cancelCoverUpload
                      : undefined
                  }
                />
              </div>
            ) : null}
            <p className="mb-6 text-sm text-slate-500">{profileMessages.coverHint}</p>

            <div className="mb-8 flex flex-col gap-6 md:flex-row md:items-center">
              <AvatarWithBanBadge
                src={avatar ? resolveMediaUrl(avatar) : avatar}
                alt={fullName}
                size={112}
                isBlocked={user?.isBlocked}
                badgeLabel={user?.isBlocked ? m.profileExtra.accountBlocked : undefined}
                fallback={<User size={42} />}
              />
              <div className="flex-1">
                <h2 className="mb-2 text-2xl font-black">{profileMessages.personalInfo}</h2>
                <p className="mb-4 text-sm text-slate-500">{profileMessages.avatarHint}</p>
                <div className="flex flex-wrap gap-2">
                  <label
                    className={`inline-flex cursor-pointer items-center gap-2 rounded-xl bg-green-600 px-4 py-2 text-sm font-bold text-white transition hover:bg-green-700 ${
                      avatarStage === 'compressing' || avatarStage === 'uploading' || avatarStage === 'processing' ? 'pointer-events-none opacity-70' : ''
                    }`}
                  >
                    <Camera size={16} />
                    {profileMessages.changePhoto}
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(event) => void updateAvatar(event)}
                      className="hidden"
                      disabled={avatarStage === 'compressing' || avatarStage === 'uploading' || avatarStage === 'processing'}
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => setAvatar(null)}
                    disabled={avatarStage === 'compressing' || avatarStage === 'uploading' || avatarStage === 'processing'}
                    className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-4 py-2 text-sm font-bold text-slate-600 transition hover:bg-slate-50 disabled:opacity-60"
                  >
                    <X size={16} />
                    {profileMessages.removePhoto}
                  </button>
                </div>
                {avatarStage !== 'idle' ? (
                  <div className="mt-3 max-w-sm rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5">
                    <UploadProgress
                      stage={avatarStage}
                      ratio={avatarProgress}
                      compressingLabel={profileMessages.compressing}
                      uploadingLabel={profileMessages.uploading}
                      processingLabel={profileMessages.processing}
                      cancelLabel={profileMessages.cancelUpload}
                      uploadedLabel={profileMessages.uploaded}
                      onCancel={
                        avatarStage === 'compressing' || avatarStage === 'uploading' || avatarStage === 'processing'
                          ? cancelAvatarUpload
                          : undefined
                      }
                    />
                  </div>
                ) : null}
              </div>
            </div>

            <div className="grid gap-5 md:grid-cols-2">
              <Field label={profileMessages.fullName}>
                <input value={fullName} onChange={(event) => setFullName(event.target.value)} required className={inputClass} />
              </Field>
              <Field label={profileMessages.phone}>
                <PhoneInput
                  value={phone}
                  onChange={setPhone}
                  locale={locale}
                  disabled={isSavingProfile}
                  searchPlaceholder={authMessages.searchCountry}
                />
              </Field>
              <div className="md:col-span-2">
                <Field label={profileMessages.email}>
                  <div className="relative">
                    <Mail className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
                    <input value={email} readOnly className={`${inputClass} cursor-not-allowed bg-slate-50 pl-10 text-slate-500`} dir="ltr" />
                  </div>
                  <p className="mt-2 text-xs text-slate-500">{profileMessages.emailHint}</p>
                </Field>
              </div>
              <div className="md:col-span-2">
                <Field label={profileMessages.bio}>
                  <textarea
                    value={bio}
                    onChange={(event) => setBio(event.target.value)}
                    placeholder={profileMessages.bioPlaceholder}
                    className={`${inputClass} min-h-32 resize-none`}
                    maxLength={500}
                  />
                </Field>
              </div>
            </div>

            {profileError ? <p className="mt-5 rounded-xl bg-red-50 px-4 py-3 text-sm font-bold text-red-600">{profileError}</p> : null}
            {profileMessage ? <p className="mt-5 rounded-xl bg-green-50 px-4 py-3 text-sm font-bold text-green-700">{profileMessage}</p> : null}

            <button
              type="submit"
              disabled={isSavingProfile}
              className="mt-6 inline-flex items-center gap-2 rounded-xl bg-green-600 px-6 py-3 font-bold text-white transition hover:bg-green-700 disabled:opacity-70"
            >
              <Save size={18} />
              {isSavingProfile ? profileMessages.saving : profileMessages.saveProfile}
            </button>
          </form>

          <div className="space-y-6">
            <UserTrustBadgePanel />

            <form onSubmit={changePassword} className="h-fit rounded-3xl bg-white p-6 shadow-sm md:p-8">
              <div className="mb-6 flex h-14 w-14 items-center justify-center rounded-2xl bg-green-50 text-green-700">
                <Lock size={24} />
              </div>
              <h2 className="mb-6 text-2xl font-black">{profileMessages.passwordTitle}</h2>
              <div className="space-y-5">
                <Field label={profileMessages.currentPassword}>
                  <PasswordInput
                    value={currentPassword}
                    onChange={(event) => setCurrentPassword(event.target.value)}
                    required
                    className={inputClass}
                  />
                </Field>
                <Field label={profileMessages.newPassword}>
                  <PasswordInput
                    value={newPassword}
                    onChange={(event) => setNewPassword(event.target.value)}
                    required
                    minLength={8}
                    className={inputClass}
                  />
                </Field>
              </div>

              {passwordError ? <p className="mt-5 rounded-xl bg-red-50 px-4 py-3 text-sm font-bold text-red-600">{passwordError}</p> : null}
              {passwordMessage ? <p className="mt-5 rounded-xl bg-green-50 px-4 py-3 text-sm font-bold text-green-700">{passwordMessage}</p> : null}

              <button
                type="submit"
                disabled={isSavingPassword}
                className="mt-6 w-full rounded-xl bg-slate-900 px-6 py-3 font-bold text-white transition hover:bg-slate-800 disabled:opacity-70"
              >
                {isSavingPassword ? profileMessages.saving : profileMessages.changePassword}
              </button>
            </form>

            <form onSubmit={requestEmailChange} className="h-fit rounded-3xl bg-white p-6 shadow-sm md:p-8">
              <div className="mb-6 flex h-14 w-14 items-center justify-center rounded-2xl bg-green-50 text-green-700">
                <Mail size={24} />
              </div>
              <h2 className="mb-6 text-2xl font-black">{profileMessages.emailChangeTitle}</h2>
              <div className="space-y-5">
                <Field label={profileMessages.newEmail}>
                  <input
                    type="email"
                    value={newEmail}
                    onChange={(event) => {
                      setNewEmail(event.target.value);
                      setPendingEmailChange(false);
                      setEmailVerificationCode('');
                    }}
                    required
                    className={inputClass}
                    dir="ltr"
                  />
                </Field>
                {pendingEmailChange ? (
                  <Field label={profileMessages.verificationCode}>
                    <VerificationCodeInput value={emailVerificationCode} onChange={setEmailVerificationCode} disabled={isSavingEmail} />
                  </Field>
                ) : null}
              </div>

              {emailError ? <p className="mt-5 rounded-xl bg-red-50 px-4 py-3 text-sm font-bold text-red-600">{emailError}</p> : null}
              {emailMessage ? <p className="mt-5 rounded-xl bg-green-50 px-4 py-3 text-sm font-bold text-green-700">{emailMessage}</p> : null}

              {pendingEmailChange ? (
                <button
                  type="button"
                  onClick={verifyEmailChange}
                  disabled={isSavingEmail || emailVerificationCode.length !== 6}
                  className="mt-6 w-full rounded-xl bg-green-600 px-6 py-3 font-bold text-white transition hover:bg-green-700 disabled:opacity-70"
                >
                  {isSavingEmail ? profileMessages.saving : profileMessages.verifyEmail}
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={isSavingEmail || !newEmail.trim()}
                  className="mt-6 w-full rounded-xl bg-green-600 px-6 py-3 font-bold text-white transition hover:bg-green-700 disabled:opacity-70"
                >
                  {isSavingEmail ? profileMessages.saving : profileMessages.requestEmailCode}
                </button>
              )}
            </form>
          </div>
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}

function Field({ children, label }: { children: ReactNode; label: string }) {
  return (
    <label className="block">
      <span className="mb-2 block font-bold text-slate-700">{label}</span>
      {children}
    </label>
  );
}
