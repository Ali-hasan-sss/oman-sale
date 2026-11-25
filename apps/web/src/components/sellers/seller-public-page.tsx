'use client';

import { CalendarDays, Package, Phone, User, X } from 'lucide-react';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';

import { AdBannerSlot } from '@/components/home/hero-banners-section';
import { SiteFooter } from '@/components/home/site-footer';
import { FavoriteButton } from '@/components/listings/favorite-button';
import { ListingCardsSkeleton } from '@/components/listings/listing-card-skeleton';
import { ListingMediaCover } from '@/components/listings/listing-media-cover';
import { StorePublicPageSkeleton } from '@/components/stores/store-public-page-skeleton';
import { UserSiteHeader } from '@/components/navigation/user-site-header';
import { ListingTitleWithVerified } from '@/components/trust-badge/listing-verified-badge';
import { VerifiedBadge } from '@/components/trust-badge/verified-badge';
import { api } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { getListingLocationLabel } from '@/lib/oman-locations';
import { resolveMediaUrl } from '@/lib/media-url';

type PublicSeller = {
  id: string;
  fullName: string;
  phone?: string | null;
  avatar?: string | null;
  coverUrl?: string | null;
  bio?: string | null;
  listingsCount: number;
  trustBadgeApproved?: boolean;
  createdAt?: string;
};

type SellerListing = {
  id: string;
  title: string;
  price?: string | number | null;
  currency: string;
  city?: string | null;
  wilayah?: string | null;
  area?: string | null;
  images?: Array<{ imageUrl: string }>;
  category?: { nameAr?: string; nameEn?: string; name?: string };
  promotion?: { plan?: { badgeLabel?: string | null } | null } | null;
  trustBadgeApproved?: boolean;
};

type ListingsResponse = {
  items: SellerListing[];
  total: number;
  page: number;
  limit: number;
};

const fallbackImage = '/logo.png';

export function SellerPublicPage({ sellerId }: { sellerId: string }) {
  const { dir, locale, localizedPath, m } = useI18n();
  const text = m.sellerPublic;

  const [seller, setSeller] = useState<PublicSeller | null>(null);
  const [listings, setListings] = useState<SellerListing[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [isLoadingSeller, setIsLoadingSeller] = useState(true);
  const [isLoadingListings, setIsLoadingListings] = useState(true);
  const [error, setError] = useState('');
  const [lightboxImage, setLightboxImage] = useState<'cover' | 'avatar' | null>(null);

  const loadSeller = useCallback(async () => {
    setIsLoadingSeller(true);
    setError('');
    try {
      const response = await api.get<{ data: PublicSeller }>(`/users/public/${sellerId}`);
      setSeller(response.data.data);
    } catch {
      setSeller(null);
      setError(text.notFound);
    } finally {
      setIsLoadingSeller(false);
    }
  }, [sellerId, text.notFound]);

  const loadListings = useCallback(async () => {
    setIsLoadingListings(true);
    try {
      const response = await api.get<{ data: ListingsResponse }>(`/users/public/${sellerId}/ads`, {
        params: { page, limit: 12 }
      });
      setListings((current) => (page === 1 ? response.data.data.items : [...current, ...response.data.data.items]));
      setTotal(response.data.data.total);
    } catch {
      if (page === 1) setListings([]);
    } finally {
      setIsLoadingListings(false);
    }
  }, [page, sellerId]);

  useEffect(() => {
    setPage(1);
    setListings([]);
  }, [sellerId]);

  useEffect(() => {
    void loadSeller();
  }, [loadSeller]);

  useEffect(() => {
    if (!seller) return;
    void loadListings();
  }, [loadListings, seller]);

  const coverSrc = seller?.coverUrl ? resolveMediaUrl(seller.coverUrl) : '';
  const avatarSrc = seller?.avatar ? resolveMediaUrl(seller.avatar) : '';
  const memberYear = seller?.createdAt ? new Date(seller.createdAt).getFullYear() : null;
  const hasMore = listings.length < total;

  return (
    <div className="site-page-shell bg-gray-50" dir={dir}>
      <UserSiteHeader />

      {isLoadingSeller ? (
        <StorePublicPageSkeleton />
      ) : !seller ? (
        <div className="site-container site-page-main site-page-main--narrower min-w-0 py-24 text-center">
          <p className="mb-6 text-gray-600">{error || text.notFound}</p>
          <Link href={localizedPath('/')} className="inline-flex rounded-xl bg-green-600 px-6 py-3 font-bold text-white">
            {text.backHome}
          </Link>
        </div>
      ) : (
        <>
          <section className="relative h-52 overflow-hidden bg-slate-200 md:h-72">
            {coverSrc ? (
              <button
                type="button"
                onClick={() => setLightboxImage('cover')}
                className="block h-full w-full cursor-zoom-in"
                aria-label={seller.fullName}
              >
                <img src={coverSrc} alt={seller.fullName} loading="eager" decoding="async" className="h-full w-full object-cover" />
              </button>
            ) : (
              <img src={fallbackImage} alt={seller.fullName} className="h-full w-full object-contain p-12" />
            )}
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-gray-50 to-transparent" />
          </section>

          <section className="bg-gray-50 pb-8">
            <div className="site-container">
              <div className="relative z-10 -mt-14 md:-mt-[4.5rem]">
                <div className="rounded-3xl border border-white/50 bg-white/55 p-6 shadow-xl backdrop-blur-md md:p-8">
                  <div className="flex flex-col gap-6 md:flex-row md:items-start">
                    {avatarSrc ? (
                      <button
                        type="button"
                        onClick={() => setLightboxImage('avatar')}
                        className="relative -mt-16 h-24 w-24 shrink-0 cursor-zoom-in self-start overflow-hidden rounded-2xl border-4 border-white/80 bg-white/70 shadow-lg backdrop-blur-sm md:-mt-20 md:h-28 md:w-28"
                        aria-label={seller.fullName}
                      >
                        <img src={avatarSrc} alt={seller.fullName} loading="lazy" decoding="async" className="h-full w-full object-cover" />
                        {seller.trustBadgeApproved ? (
                          <VerifiedBadge
                            size="md"
                            title={m.trustBadge.verifiedLabel}
                            className="absolute -bottom-1 -end-1 border-2 border-white"
                          />
                        ) : null}
                      </button>
                    ) : (
                      <div className="relative -mt-16 flex h-24 w-24 shrink-0 items-center justify-center self-start rounded-2xl border-4 border-white/80 bg-brand-700 text-white shadow-lg backdrop-blur-sm md:-mt-20 md:h-28 md:w-28">
                        <User size={40} />
                        {seller.trustBadgeApproved ? (
                          <VerifiedBadge
                            size="md"
                            title={m.trustBadge.verifiedLabel}
                            className="absolute -bottom-1 -end-1 border-2 border-white"
                          />
                        ) : null}
                      </div>
                    )}
                    <div className="min-w-0 flex-1 md:pt-2">
                      <p className="mb-2 text-sm font-bold text-green-700">{text.sellerProfile}</p>
                      <h1 className="text-3xl font-black text-gray-900">{seller.fullName}</h1>
                      {seller.bio ? (
                        <p className="mt-4 max-w-3xl whitespace-pre-wrap leading-relaxed text-gray-600">{seller.bio}</p>
                      ) : null}
                      <div className="mt-5 flex flex-wrap gap-4 text-sm text-gray-700">
                        {memberYear ? (
                          <span className="inline-flex items-center gap-2 font-bold">
                            <CalendarDays size={18} className="text-green-600" />
                            {text.memberSince} {memberYear}
                          </span>
                        ) : null}
                        {seller.phone ? (
                          <a href={`tel:${seller.phone}`} className="inline-flex items-center gap-2 font-bold" dir="ltr">
                            <Phone size={18} className="text-green-600" />
                            {seller.phone}
                          </a>
                        ) : null}
                        <span className="inline-flex items-center gap-2 font-bold text-gray-600">
                          <Package size={18} className="text-green-600" />
                          {seller.listingsCount} {text.listings}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </section>

          <main className="site-container pb-12">
            <AdBannerSlot placement="LISTING" variant="inline" />
            <section className="mb-8">
              <div className="mb-6 flex items-center justify-between gap-4">
                <h2 className="text-2xl font-black text-gray-900">{text.sellerListings}</h2>
                <p className="text-sm font-bold text-gray-500">
                  {total.toLocaleString(locale === 'ar' ? 'ar-OM' : 'en-US')} {text.results}
                </p>
              </div>

              {isLoadingListings && listings.length === 0 ? (
                <ListingCardsSkeleton count={8} />
              ) : listings.length === 0 ? (
                <p className="rounded-xl border border-dashed border-gray-300 bg-white px-4 py-12 text-center text-gray-500">
                  {text.noListings}
                </p>
              ) : (
                <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                  {listings.map((listing) => (
                    <ListingCard
                      key={listing.id}
                      listing={listing}
                      locale={locale}
                      localizedPath={localizedPath}
                      featuredLabel={m.common.featured}
                      verifiedLabel={m.trustBadge.verifiedLabel}
                    />
                  ))}
                </div>
              )}

              {hasMore ? (
                <div className="mt-8 text-center">
                  <button
                    type="button"
                    disabled={isLoadingListings}
                    onClick={() => setPage((current) => current + 1)}
                    className="rounded-xl bg-slate-900 px-6 py-3 font-bold text-white disabled:opacity-60"
                  >
                    {isLoadingListings ? text.loading : text.loadMore}
                  </button>
                </div>
              ) : null}
            </section>
          </main>

          {lightboxImage === 'cover' && coverSrc ? (
            <ImageLightbox src={coverSrc} alt={seller.fullName} dir={dir} onClose={() => setLightboxImage(null)} />
          ) : null}
          {lightboxImage === 'avatar' && avatarSrc ? (
            <ImageLightbox src={avatarSrc} alt={seller.fullName} dir={dir} onClose={() => setLightboxImage(null)} />
          ) : null}
        </>
      )}

      <SiteFooter />
    </div>
  );
}

function ListingCard({
  listing,
  locale,
  localizedPath,
  featuredLabel,
  verifiedLabel
}: {
  listing: SellerListing;
  locale: 'ar' | 'en';
  localizedPath: (href: string) => string;
  featuredLabel: string;
  verifiedLabel: string;
}) {
  const categoryName =
    (locale === 'en' ? listing.category?.nameEn : listing.category?.nameAr) ?? listing.category?.name ?? '';

  return (
    <Link
      href={localizedPath(`/listing/${listing.id}`)}
      className="group overflow-hidden rounded-2xl bg-white shadow-sm transition hover:-translate-y-1 hover:shadow-lg"
    >
      <div className="relative h-52 overflow-hidden">
        <ListingMediaCover
          items={listing.images}
          alt={listing.title}
          fallbackSrc={fallbackImage}
          className="h-full w-full transition-transform duration-500 group-hover:scale-105"
          imageClassName="h-full w-full"
        />
        <FavoriteButton
          adId={listing.id}
          className="absolute end-3 top-3 flex h-9 w-9 items-center justify-center rounded-full bg-white/90 transition hover:bg-white"
        />
        {listing.promotion ? (
          <span className="absolute start-3 top-3 rounded-md bg-green-500 px-3 py-1 text-xs font-bold text-white">
            {listing.promotion.plan?.badgeLabel ?? featuredLabel}
          </span>
        ) : null}
        {categoryName ? (
          <span className="absolute bottom-3 end-3 rounded-md bg-black/60 px-3 py-1 text-xs text-white backdrop-blur-sm">
            {categoryName}
          </span>
        ) : null}
      </div>
      <div className="p-4">
        <ListingTitleWithVerified
          title={listing.title}
          verified={listing.trustBadgeApproved}
          label={verifiedLabel}
          titleClassName="line-clamp-1"
          className="mb-2"
        />
        <p className="mb-3 text-xl font-black text-green-600">{formatPrice(listing.price, listing.currency)}</p>
        <div className="flex items-center gap-1 text-sm text-gray-500">
          <span>{getListingLocationLabel(listing.city, listing.wilayah, listing.area, locale) || '-'}</span>
        </div>
      </div>
    </Link>
  );
}

function ImageLightbox({
  src,
  alt,
  dir,
  onClose
}: {
  src: string;
  alt: string;
  dir: 'rtl' | 'ltr';
  onClose: () => void;
}) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };

    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKeyDown);

    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [onClose]);

  if (!mounted) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[300] flex items-center justify-center bg-black/95 p-4 pt-[max(1rem,env(safe-area-inset-top))]"
      dir={dir}
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <button
        type="button"
        onClick={onClose}
        className="absolute end-4 top-4 z-10 flex h-11 w-11 items-center justify-center rounded-full bg-white/10 text-white transition hover:bg-white/20"
        style={{ top: 'max(1rem, env(safe-area-inset-top))' }}
        aria-label="Close"
      >
        <X size={24} />
      </button>
      <img
        src={src}
        alt={alt}
        className="max-h-[90vh] max-w-full object-contain"
        onClick={(event) => event.stopPropagation()}
      />
    </div>,
    document.body
  );
}

function formatPrice(price: string | number | null | undefined, currency: string) {
  if (price == null || price === '') return '-';
  const value = Number(price);
  if (Number.isNaN(value)) return `${price} ${currency}`;
  return `${value.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 3 })} ${currency}`;
}
