export type Locale = 'ar' | 'en';

export type ScreenName =
  | 'home'
  | 'offers'
  | 'myOffers'
  | 'addOffer'
  | 'addStore'
  | 'myStore'
  | 'chat'
  | 'login'
  | 'register'
  | 'completeProfile'
  | 'profile'
  | 'settings'
  | 'favorites'
  | 'listingDetail'
  | 'chatConversation'
  | 'categoryOffers'
  | 'storesBrowse'
  | 'storeDetail'
  | 'sellerProfile'
  | 'search'
  | 'notifications'
  | 'news'
  | 'articleDetail'
  | 'landmarks'
  | 'landmarkDetail'
  | 'terms'
  | 'privacy'
  | 'refund'
  | 'bannerAd';

export type User = {
  id: string;
  fullName: string;
  email: string;
  phone?: string | null;
  bio?: string | null;
  role?: string;
  avatar?: string | null;
  coverUrl?: string | null;
  profileCompleted?: boolean;
  isBlocked?: boolean;
  isActive?: boolean;
  trustBadgeApproved?: boolean;
  trustBadgeStatus?: 'NONE' | 'PENDING' | 'APPROVED' | 'REJECTED';
};

export type AuthSession = {
  user: User;
  tokens: {
    accessToken: string;
    refreshToken: string;
  };
};

export type Listing = {
  id: string;
  title: string;
  description?: string;
  price?: string | number | null;
  currency: string;
  city?: string | null;
  wilayah?: string | null;
  area?: string | null;
  views?: number;
  createdAt?: string;
  expiresAt?: string | null;
  contactPhone?: string | null;
  isSold?: boolean;
  isActive?: boolean;
  trustBadgeApproved?: boolean;
  images?: Array<{ imageUrl: string; mediaType?: 'IMAGE' | 'VIDEO' | string | null }>;
  category?: {
    name?: string;
    nameAr?: string;
    nameEn?: string;
  } | null;
  user?: {
    id: string;
    fullName: string;
    email?: string;
    phone?: string | null;
    avatar?: string | null;
    createdAt?: string;
    isBlocked?: boolean;
    trustBadgeApproved?: boolean;
  } | null;
  promotion?: {
    endsAt?: string | null;
    plan?: {
      nameAr?: string;
      nameEn?: string;
      badgeLabel?: string | null;
    } | null;
  } | null;
  store?: {
    id: string;
    nameAr: string;
    nameEn: string;
    slug: string;
    logoUrl?: string | null;
    phone?: string | null;
    trustBadgeApproved?: boolean;
  } | null;
};

export type ChatAd = {
  id: string;
  title: string;
  price?: string | number | null;
  currency: string;
  city?: string | null;
  wilayah?: string | null;
  area?: string | null;
  images?: Array<{ imageUrl: string }>;
  store?: {
    id: string;
    nameAr: string;
    nameEn: string;
    slug: string;
    logoUrl?: string | null;
    phone?: string | null;
    trustBadgeApproved?: boolean;
  } | null;
};

export type ChatMessage = {
  id: string;
  conversationId: string;
  content: string;
  senderId: string;
  receiverId: string;
  createdAt: string;
  isRead: boolean;
  readAt?: string | null;
};

export type ChatConversation = {
  id: string;
  updatedAt: string;
  lastMessageAt?: string | null;
  unreadCount?: number;
  ad: ChatAd;
  participants: Array<{
    userId: string;
    user: User;
  }>;
  messages: ChatMessage[];
};

export type HeroBanner = {
  id: string;
  sortOrder: number;
  imageUrl: string;
  text?: string | null;
  linkUrl: string;
};

export type HeroSlide = {
  id: string;
  sortOrder: number;
  platform?: 'WEB' | 'MOBILE' | 'ALL';
  imageUrl: string;
  /** portrait image for the rotating hero card (falls back to imageUrl) */
  cardImageUrl?: string | null;
  title: string;
  subtitle: string;
  buttonLabel: string;
  buttonLink: string;
};
