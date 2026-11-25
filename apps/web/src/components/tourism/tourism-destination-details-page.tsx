'use client';

import { ArrowRight, Calendar, Images, Mail, MapPin, Star } from 'lucide-react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';

import { AdBannerSlot } from '@/components/home/hero-banners-section';
import { ListingMediaGalleryModal } from '@/components/listings/listing-media-gallery-modal';
import { tourismDestinationDetails, tourismDestinations } from '@/data/tourism';
import { api } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { resolveMediaUrl } from '@/lib/media-url';
import { siteContactEmail } from '@/lib/site-contact';

type ApiTourismDestination = {
  id: string;
  slug: string;
  imageUrl: string;
  galleryImages?: string[];
  titleAr: string;
  titleEn: string;
  rating: string;
  ratingLabelAr: string;
  ratingLabelEn: string;
  aboutAr: string;
  aboutEn: string;
  highlightsAr: string[];
  highlightsEn: string[];
  activitiesAr: string[];
  activitiesEn: string[];
  bestTimeAr: string;
  bestTimeEn: string;
  addressAr: string;
  addressEn: string;
};

export function TourismDestinationDetailsPage({ destinationId }: { destinationId: string }) {
  const { locale, dir, localizedPath } = useI18n();
  const [apiDestination, setApiDestination] = useState<ApiTourismDestination | null>(null);
  const [apiLoaded, setApiLoaded] = useState(false);
  const [galleryOpen, setGalleryOpen] = useState(false);
  const [activeGalleryIndex, setActiveGalleryIndex] = useState(0);
  const staticDestination = tourismDestinations.find((item) => item.id === destinationId);
  const staticDetails = tourismDestinationDetails[destinationId];

  useEffect(() => {
    let cancelled = false;
    setApiLoaded(false);
    api
      .get<{ data: ApiTourismDestination }>(`/tourism/destinations/${destinationId}`)
      .then((response) => {
        if (!cancelled) setApiDestination(response.data.data);
      })
      .catch(() => {
        if (!cancelled) setApiDestination(null);
      })
      .finally(() => {
        if (!cancelled) setApiLoaded(true);
      });

    return () => {
      cancelled = true;
    };
  }, [destinationId]);

  const galleryItems = useMemo(() => {
    const sources = apiDestination
      ? [apiDestination.imageUrl, ...(apiDestination.galleryImages ?? [])]
      : staticDestination?.image
        ? [staticDestination.image]
        : [];
    const unique = [...new Set(sources.map((item) => resolveMediaUrl(item)).filter(Boolean))];
    return unique.map((imageUrl) => ({ imageUrl }));
  }, [apiDestination, staticDestination]);

  if (!apiDestination && (!staticDestination || !staticDetails)) {
    if (!apiLoaded) {
      return <div className="py-20 text-center text-gray-500">Loading...</div>;
    }
    notFound();
  }

  const title = apiDestination ? (locale === 'en' ? apiDestination.titleEn : apiDestination.titleAr) : staticDestination!.title[locale];
  const image = apiDestination ? resolveMediaUrl(apiDestination.imageUrl) : staticDestination!.image;
  const hasGallery = galleryItems.length > 0;
  const rating = apiDestination?.rating ?? staticDetails!.rating;
  const ratingLabel = apiDestination ? (locale === 'en' ? apiDestination.ratingLabelEn : apiDestination.ratingLabelAr) : staticDetails!.ratingLabel[locale];
  const aboutTitle = locale === 'en' ? `About ${title}` : `عن ${title}`;
  const about = apiDestination ? (locale === 'en' ? apiDestination.aboutEn : apiDestination.aboutAr) : staticDetails!.about[locale];
  const highlights = apiDestination ? (locale === 'en' ? apiDestination.highlightsEn : apiDestination.highlightsAr) : staticDetails!.highlights[locale];
  const activities = apiDestination ? (locale === 'en' ? apiDestination.activitiesEn : apiDestination.activitiesAr) : staticDetails!.activities[locale];
  const bestTime = apiDestination ? (locale === 'en' ? apiDestination.bestTimeEn : apiDestination.bestTimeAr) : staticDetails!.bestTime[locale];
  const address = apiDestination ? (locale === 'en' ? apiDestination.addressEn : apiDestination.addressAr) : staticDetails!.address[locale];
  const homeLabel = locale === 'en' ? 'Home' : 'الرئيسية';
  const tourismLabel = locale === 'en' ? 'Tourist landmarks' : 'مناطق سلطنة عمان';
  const travelAdsLabel = locale === 'en' ? 'Travel and tourism listings' : 'إعلانات السفر والسياحة';
  const highlightsTitle = locale === 'en' ? 'Top highlights' : 'أبرز المعالم';
  const activitiesTitle = locale === 'en' ? 'Activities' : 'الأنشطة والفعاليات';
  const bestTimeTitle = locale === 'en' ? 'Best time to visit' : 'أفضل وقت للزيارة';
  const contactTitle = locale === 'en' ? 'Contact information' : 'معلومات الاتصال';
  const quickLinksTitle = locale === 'en' ? 'Quick links' : 'روابط سريعة';
  const galleryTitle = locale === 'en' ? 'Photo gallery' : 'معرض الصور';
  const galleryHint = locale === 'en' ? 'Tap an image to view fullscreen' : 'اضغط على صورة للعرض بملء الشاشة';
  const mediaLabel = locale === 'en' ? 'Photo' : 'صورة';

  const openGallery = (index: number) => {
    setActiveGalleryIndex(index);
    setGalleryOpen(true);
  };

  return (
    <main className="site-container site-page-main min-w-0">
      <div className="mb-6 flex items-center gap-2 text-sm text-gray-600">
        <Link className="hover:text-green-600" href={localizedPath('/')}>
          {homeLabel}
        </Link>
        <ArrowRight className="h-4 w-4" />
        <Link className="hover:text-green-600" href={localizedPath('/tourism')}>
          {tourismLabel}
        </Link>
        <ArrowRight className="h-4 w-4" />
        <span className="text-gray-900">{title}</span>
      </div>

      <AdBannerSlot placement="DESTINATION" variant="inline" />

      <section className="relative mb-8 h-96 overflow-hidden rounded-2xl">
        <button
          type="button"
          onClick={() => hasGallery && openGallery(0)}
          className={`h-full w-full ${hasGallery ? 'cursor-zoom-in' : 'cursor-default'}`}
          aria-label={hasGallery ? galleryHint : undefined}
        >
          <img src={image} alt={title} loading="eager" decoding="async" className="h-full w-full object-cover" />
        </button>
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/60 to-transparent" />
        <div className="pointer-events-none absolute bottom-8 right-8">
          <h1 className="mb-2 text-5xl font-bold text-white">{title}</h1>
          <div className="flex items-center gap-2 text-white">
            <Star className="h-5 w-5 fill-yellow-400 text-yellow-400" />
            <span className="font-bold">{rating}</span>
            <span className="text-sm">{ratingLabel}</span>
          </div>
        </div>
        {galleryItems.length > 1 ? (
          <button
            type="button"
            onClick={() => openGallery(0)}
            className="absolute bottom-8 left-8 inline-flex items-center gap-2 rounded-full bg-white/90 px-4 py-2 text-sm font-bold text-slate-900 shadow-lg transition hover:bg-white"
          >
            <Images size={18} />
            {galleryItems.length} {locale === 'en' ? 'photos' : 'صورة'}
          </button>
        ) : null}
      </section>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-3">
        <div className="space-y-8 lg:col-span-2">
          {galleryItems.length > 1 ? (
            <ContentSection title={galleryTitle}>
              <p className="mb-4 text-sm text-gray-500">{galleryHint}</p>
              <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
                {galleryItems.map((item, index) => (
                  <button
                    key={`${item.imageUrl}-${index}`}
                    type="button"
                    onClick={() => openGallery(index)}
                    className="group relative aspect-[4/3] overflow-hidden rounded-xl"
                  >
                    <img
                      src={resolveMediaUrl(item.imageUrl)}
                      alt=""
                      className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                    />
                    <span className="absolute inset-0 bg-black/0 transition group-hover:bg-black/10" />
                  </button>
                ))}
              </div>
            </ContentSection>
          ) : null}

          <ContentSection title={aboutTitle}>
            <p className="text-gray-700 leading-relaxed">{about}</p>
          </ContentSection>

          <ContentSection title={highlightsTitle}>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {highlights.map((item) => (
                <BulletItem key={item}>{item}</BulletItem>
              ))}
            </div>
          </ContentSection>

          <ContentSection title={activitiesTitle}>
            <div className="space-y-3">
              {activities.map((item, index) => (
                <div key={item} className="flex items-start gap-3">
                  <span className="font-bold text-green-600">{index + 1}.</span>
                  <span className="text-gray-700">{item}</span>
                </div>
              ))}
            </div>
          </ContentSection>

          <section className="rounded-xl bg-gradient-to-br from-green-50 to-emerald-50 p-6">
            <div className="mb-3 flex items-center gap-3">
              <Calendar className="h-6 w-6 text-green-600" />
              <h2 className="text-2xl font-bold">{bestTimeTitle}</h2>
            </div>
            <p className="text-lg text-gray-700">{bestTime}</p>
          </section>
        </div>

        <aside className="space-y-6 lg:sticky lg:top-40 lg:self-start">
          <div className="rounded-xl bg-white p-6 shadow-sm">
            <h3 className="mb-4 text-xl font-bold">{contactTitle}</h3>
            <div className="space-y-4">
              <ContactRow icon={<Mail className="h-5 w-5 text-green-600" />} value={siteContactEmail} ltr />
              <ContactRow icon={<MapPin className="mt-1 h-5 w-5 text-green-600" />} value={address} />
            </div>
          </div>

          <div className="rounded-xl bg-gradient-to-br from-blue-50 to-indigo-50 p-6">
            <h3 className="mb-4 text-xl font-bold">{quickLinksTitle}</h3>
            <div className="space-y-2">
              <Link className="block text-blue-600 hover:text-blue-700" href={localizedPath('/tourism')}>
                {tourismLabel}
              </Link>
              <Link className="block text-blue-600 hover:text-blue-700" href={localizedPath('/all-listings')}>
                {travelAdsLabel}
              </Link>
              <Link className="block text-blue-600 hover:text-blue-700" href={localizedPath('/')}>
                {homeLabel}
              </Link>
            </div>
          </div>
        </aside>
      </div>

      {galleryOpen && hasGallery ? (
        <ListingMediaGalleryModal
          items={galleryItems}
          initialIndex={activeGalleryIndex}
          title={title}
          mediaLabel={mediaLabel}
          dir={dir}
          onClose={(finalIndex) => {
            if (typeof finalIndex === 'number') setActiveGalleryIndex(finalIndex);
            setGalleryOpen(false);
          }}
        />
      ) : null}
    </main>
  );
}

function ContentSection({ children, title }: { children: React.ReactNode; title: string }) {
  return (
    <section className="rounded-xl bg-white p-6 shadow-sm">
      <h2 className="mb-4 text-2xl font-bold">{title}</h2>
      {children}
    </section>
  );
}

function BulletItem({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-3">
      <div className="mt-2 h-2 w-2 rounded-full bg-green-600" />
      <span className="text-gray-700">{children}</span>
    </div>
  );
}

function ContactRow({ icon, ltr = false, value }: { icon: React.ReactNode; ltr?: boolean; value: string }) {
  return (
    <div className="flex items-start gap-3 text-gray-700">
      {icon}
      <span dir={ltr ? 'ltr' : undefined}>{value}</span>
    </div>
  );
}
