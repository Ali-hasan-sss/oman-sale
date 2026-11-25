import { prisma } from '../../shared/prisma/client';
import { resolveMediaUrl } from '../../shared/utils/media-reference';
import type { SearchQuery, SearchSuggestionsQuery } from './search.validation';

const publishedArticleWhere = {
  deletedAt: null,
  status: 'PUBLISHED' as const,
  OR: [{ publishedAt: null }, { publishedAt: { lte: new Date() } }]
};

function resolveOptionalMedia(value: string | null | undefined) {
  if (!value) return null;
  return resolveMediaUrl(value) || value;
}

export class SearchRepository {
  searchAds(query: SearchQuery) {
    return prisma.ad.findMany({
      where: {
        deletedAt: null,
        status: 'ACTIVE',
        OR: [
          { title: { contains: query.q, mode: 'insensitive' } },
          { description: { contains: query.q, mode: 'insensitive' } }
        ]
      },
      include: { images: true, category: true, promotion: { include: { plan: true } } },
      skip: (query.page - 1) * query.limit,
      take: query.limit,
      orderBy: [{ promotion: { plan: { priorityScore: 'desc' } } }, { createdAt: 'desc' }]
    });
  }

  async getSuggestions(query: SearchSuggestionsQuery) {
    const term = query.q.trim();
    const contains = { contains: term, mode: 'insensitive' as const };
    const limit = query.limit;
    const isEn = query.locale === 'en';

    const [listings, categories, articles, tourism, stores] = await Promise.all([
      prisma.ad.findMany({
        where: { deletedAt: null, status: 'ACTIVE', isActive: true, title: contains },
        select: {
          id: true,
          title: true,
          images: {
            where: { deletedAt: null, mediaType: 'IMAGE' },
            select: { imageUrl: true },
            orderBy: { sortOrder: 'asc' },
            take: 1
          }
        },
        take: limit,
        orderBy: { createdAt: 'desc' }
      }),
      prisma.category.findMany({
        where: {
          deletedAt: null,
          isActive: true,
          OR: [{ nameAr: contains }, { nameEn: contains }, { name: contains }, { slug: contains }]
        },
        select: { id: true, slug: true, nameAr: true, nameEn: true, name: true, icon: true, iconImageUrl: true },
        take: limit,
        orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }]
      }),
      prisma.article.findMany({
        where: {
          ...publishedArticleWhere,
          OR: [{ titleAr: contains }, { titleEn: contains }, { slug: contains }]
        },
        select: { id: true, slug: true, titleAr: true, titleEn: true, coverImageUrl: true },
        take: limit,
        orderBy: [{ publishedAt: 'desc' }, { createdAt: 'desc' }]
      }),
      prisma.tourismDestination.findMany({
        where: {
          isActive: true,
          OR: [
            { titleAr: contains },
            { titleEn: contains },
            { slug: contains },
            { aboutAr: contains },
            { aboutEn: contains },
            { addressAr: contains },
            { addressEn: contains }
          ]
        },
        select: { id: true, slug: true, titleAr: true, titleEn: true, imageUrl: true },
        take: limit,
        orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }]
      }),
      prisma.store.findMany({
        where: {
          deletedAt: null,
          isActive: true,
          OR: [{ nameAr: contains }, { nameEn: contains }, { slug: contains }]
        },
        select: { id: true, slug: true, nameAr: true, nameEn: true, logoUrl: true },
        take: limit,
        orderBy: { createdAt: 'desc' }
      })
    ]);

    const suggestions = [
      ...categories.map((item) => ({
        type: 'category' as const,
        id: item.id,
        slug: item.slug,
        label: (isEn ? item.nameEn : item.nameAr) || item.name,
        icon: item.icon,
        iconImageUrl: resolveOptionalMedia(item.iconImageUrl),
        imageUrl: null as string | null
      })),
      ...listings.map((item) => ({
        type: 'listing' as const,
        id: item.id,
        label: item.title,
        icon: null as string | null,
        iconImageUrl: null as string | null,
        imageUrl: resolveOptionalMedia(item.images[0]?.imageUrl)
      })),
      ...articles.map((item) => ({
        type: 'article' as const,
        id: item.id,
        slug: item.slug,
        label: isEn ? item.titleEn : item.titleAr,
        icon: null as string | null,
        iconImageUrl: null as string | null,
        imageUrl: resolveOptionalMedia(item.coverImageUrl)
      })),
      ...tourism.map((item) => ({
        type: 'tourism' as const,
        id: item.id,
        slug: item.slug,
        label: isEn ? item.titleEn : item.titleAr,
        icon: null as string | null,
        iconImageUrl: null as string | null,
        imageUrl: resolveOptionalMedia(item.imageUrl)
      })),
      ...stores.map((item) => ({
        type: 'store' as const,
        id: item.id,
        slug: item.slug,
        label: isEn ? item.nameEn : item.nameAr,
        icon: null as string | null,
        iconImageUrl: null as string | null,
        imageUrl: resolveOptionalMedia(item.logoUrl)
      }))
    ];

    return { suggestions: suggestions.slice(0, limit * 4) };
  }
}

export const searchRepository = new SearchRepository();
