import type { ComponentProps } from 'react';
import { Ionicons } from '@expo/vector-icons';

import type { Locale, ScreenName } from '../types';

type IoniconName = ComponentProps<typeof Ionicons>['name'];

export type AppSearchDestinationKind = 'screen' | 'setting';

export type AppSearchDestination = {
  id: string;
  screen: ScreenName;
  kind: AppSearchDestinationKind;
  titleAr: string;
  titleEn: string;
  keywordsAr: string[];
  keywordsEn: string[];
  icon: IoniconName;
};

export const appSearchDestinations: AppSearchDestination[] = [
  {
    id: 'home',
    screen: 'home',
    kind: 'screen',
    titleAr: 'الرئيسية',
    titleEn: 'Home',
    keywordsAr: ['رئيسية', 'الصفحة الرئيسية', 'هوم'],
    keywordsEn: ['home', 'main', 'start'],
    icon: 'home-outline'
  },
  {
    id: 'offers',
    screen: 'offers',
    kind: 'screen',
    titleAr: 'الإعلانات',
    titleEn: 'Listings',
    keywordsAr: ['اعلانات', 'إعلانات', 'عروض', 'تصفح'],
    keywordsEn: ['listings', 'offers', 'ads', 'browse'],
    icon: 'grid-outline'
  },
  {
    id: 'addOffer',
    screen: 'addOffer',
    kind: 'screen',
    titleAr: 'إضافة إعلان',
    titleEn: 'Add listing',
    keywordsAr: ['اضافة اعلان', 'إضافة إعلان', 'بيع', 'نشر', 'اعلان جديد'],
    keywordsEn: ['add listing', 'sell', 'publish', 'new ad', 'post'],
    icon: 'add-circle-outline'
  },
  {
    id: 'myOffers',
    screen: 'myOffers',
    kind: 'screen',
    titleAr: 'إعلاناتي',
    titleEn: 'My listings',
    keywordsAr: ['اعلاناتي', 'إعلاناتي', 'عروضي'],
    keywordsEn: ['my listings', 'my ads', 'my offers'],
    icon: 'file-tray-full-outline'
  },
  {
    id: 'chat',
    screen: 'chat',
    kind: 'screen',
    titleAr: 'المحادثات',
    titleEn: 'Chats',
    keywordsAr: ['محادثات', 'دردشة', 'رسائل', 'شات'],
    keywordsEn: ['chat', 'messages', 'inbox', 'conversations'],
    icon: 'chatbubbles-outline'
  },
  {
    id: 'notifications',
    screen: 'notifications',
    kind: 'screen',
    titleAr: 'الإشعارات',
    titleEn: 'Notifications',
    keywordsAr: ['اشعارات', 'إشعارات', 'تنبيهات'],
    keywordsEn: ['notifications', 'alerts'],
    icon: 'notifications-outline'
  },
  {
    id: 'favorites',
    screen: 'favorites',
    kind: 'screen',
    titleAr: 'المفضلة',
    titleEn: 'Favorites',
    keywordsAr: ['مفضلة', 'المفضلة', 'محفوظات'],
    keywordsEn: ['favorites', 'saved', 'wishlist'],
    icon: 'heart-outline'
  },
  {
    id: 'storesBrowse',
    screen: 'storesBrowse',
    kind: 'screen',
    titleAr: 'استعرض المتاجر',
    titleEn: 'Browse stores',
    keywordsAr: ['متاجر', 'استعرض المتاجر', 'محلات'],
    keywordsEn: ['stores', 'shops', 'browse stores'],
    icon: 'storefront-outline'
  },
  {
    id: 'addStore',
    screen: 'addStore',
    kind: 'screen',
    titleAr: 'إنشاء متجر',
    titleEn: 'Create store',
    keywordsAr: ['انشاء متجر', 'إنشاء متجر', 'افتح متجر', 'متجر جديد'],
    keywordsEn: ['create store', 'open store', 'new store'],
    icon: 'add-circle-outline'
  },
  {
    id: 'myStore',
    screen: 'myStore',
    kind: 'screen',
    titleAr: 'متجري',
    titleEn: 'My store',
    keywordsAr: ['متجري', 'ادارة المتجر', 'إدارة المتجر'],
    keywordsEn: ['my store', 'store dashboard', 'manage store'],
    icon: 'storefront'
  },
  {
    id: 'news',
    screen: 'news',
    kind: 'screen',
    titleAr: 'الأخبار',
    titleEn: 'News',
    keywordsAr: ['اخبار', 'أخبار', 'مقالات', 'مدونة'],
    keywordsEn: ['news', 'articles', 'blog'],
    icon: 'newspaper-outline'
  },
  {
    id: 'landmarks',
    screen: 'landmarks',
    kind: 'screen',
    titleAr: 'المعالم',
    titleEn: 'Landmarks',
    keywordsAr: ['معالم', 'سياحة', 'اماكن', 'أماكن'],
    keywordsEn: ['landmarks', 'tourism', 'places', 'destinations'],
    icon: 'map-outline'
  },
  {
    id: 'profile',
    screen: 'profile',
    kind: 'screen',
    titleAr: 'ملفي الشخصي',
    titleEn: 'My profile',
    keywordsAr: ['ملف', 'حسابي', 'الملف الشخصي', 'بروفايل'],
    keywordsEn: ['profile', 'account', 'my account'],
    icon: 'person-circle-outline'
  },
  {
    id: 'settings',
    screen: 'settings',
    kind: 'setting',
    titleAr: 'الإعدادات',
    titleEn: 'Settings',
    keywordsAr: ['اعدادات', 'إعدادات', 'تفضيلات', 'خيارات'],
    keywordsEn: ['settings', 'preferences', 'options'],
    icon: 'settings-outline'
  },
  {
    id: 'settings-language',
    screen: 'settings',
    kind: 'setting',
    titleAr: 'اللغة',
    titleEn: 'Language',
    keywordsAr: ['لغة', 'اللغة', 'عربي', 'انجليزي', 'إنجليزي'],
    keywordsEn: ['language', 'locale', 'arabic', 'english'],
    icon: 'language-outline'
  },
  {
    id: 'settings-notifications',
    screen: 'settings',
    kind: 'setting',
    titleAr: 'إعدادات الإشعارات',
    titleEn: 'Notification settings',
    keywordsAr: ['اعدادات الاشعارات', 'إعدادات الإشعارات', 'تنبيهات'],
    keywordsEn: ['notification settings', 'alert settings'],
    icon: 'notifications-outline'
  },
  {
    id: 'terms',
    screen: 'terms',
    kind: 'setting',
    titleAr: 'شروط الاستخدام',
    titleEn: 'Terms of use',
    keywordsAr: ['شروط', 'شروط الاستخدام', 'اتفاقية'],
    keywordsEn: ['terms', 'terms of use', 'agreement'],
    icon: 'document-text-outline'
  },
  {
    id: 'privacy',
    screen: 'privacy',
    kind: 'setting',
    titleAr: 'سياسة الخصوصية',
    titleEn: 'Privacy policy',
    keywordsAr: ['خصوصية', 'سياسة الخصوصية'],
    keywordsEn: ['privacy', 'privacy policy'],
    icon: 'shield-checkmark-outline'
  },
  {
    id: 'refund',
    screen: 'refund',
    kind: 'setting',
    titleAr: 'سياسة الاسترداد',
    titleEn: 'Refund policy',
    keywordsAr: ['استرداد', 'سياسة الاسترداد', 'ارجاع', 'إرجاع'],
    keywordsEn: ['refund', 'refund policy', 'return'],
    icon: 'cash-outline'
  }
];

function normalize(value: string) {
  return value.trim().toLowerCase().replace(/\s+/g, ' ');
}

export function getAppSearchDestinationLabel(destination: AppSearchDestination, locale: Locale) {
  return locale === 'en' ? destination.titleEn : destination.titleAr;
}

export function matchAppSearchDestinations(term: string, locale: Locale, limit = 8) {
  const needle = normalize(term);
  if (!needle) return [];

  const scored = appSearchDestinations
    .map((destination) => {
      const title = normalize(getAppSearchDestinationLabel(destination, locale));
      const keywords = (locale === 'en' ? destination.keywordsEn : destination.keywordsAr).map(normalize);
      const allKeywords = [
        ...keywords,
        normalize(destination.titleAr),
        normalize(destination.titleEn),
        ...destination.keywordsAr.map(normalize),
        ...destination.keywordsEn.map(normalize)
      ];

      let score = 0;
      if (title === needle) score = 100;
      else if (title.startsWith(needle)) score = 80;
      else if (title.includes(needle)) score = 60;
      else if (allKeywords.some((keyword) => keyword === needle || keyword.startsWith(needle))) score = 50;
      else if (allKeywords.some((keyword) => keyword.includes(needle))) score = 30;

      return { destination, score };
    })
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score || a.destination.titleEn.localeCompare(b.destination.titleEn));

  return scored.slice(0, limit).map((item) => item.destination);
}
