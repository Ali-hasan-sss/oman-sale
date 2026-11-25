import type { ChatAd, Locale, User } from '../types';

export type ChatStoreSummary = NonNullable<ChatAd['store']>;

export type ChatPeerDisplay =
  | {
      kind: 'store';
      peerUserId?: string;
      name: string;
      avatar: string | null;
      phone: string | null;
      storeSlug: string;
    }
  | {
      kind: 'user';
      peerUserId?: string;
      name: string;
      avatar: string | null;
      phone: string | null;
      sellerId: string;
    };

export function resolveChatPeerDisplay(input: {
  ad?: ChatAd | null;
  otherUser?: User | null;
  locale: Locale;
}): ChatPeerDisplay | null {
  const otherUser = input.otherUser ?? null;
  const store = input.ad?.store ?? null;

  if (store?.slug) {
    return {
      kind: 'store',
      peerUserId: otherUser?.id,
      name: (input.locale === 'en' ? store.nameEn : store.nameAr) || otherUser?.fullName || '-',
      avatar: store.logoUrl ?? otherUser?.avatar ?? null,
      phone: store.phone ?? otherUser?.phone ?? null,
      storeSlug: store.slug
    };
  }

  if (!otherUser?.id) return null;

  return {
    kind: 'user',
    peerUserId: otherUser.id,
    name: otherUser.fullName || '-',
    avatar: otherUser.avatar ?? null,
    phone: otherUser.phone ?? null,
    sellerId: otherUser.id
  };
}
