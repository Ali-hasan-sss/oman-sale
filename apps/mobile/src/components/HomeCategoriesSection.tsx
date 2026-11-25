import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useMemo } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { AppText } from './AppText';
import { HomeCategoriesGridSkeleton } from './skeleton';
import { SectionHeader } from './vertex/SectionHeader';
import { useI18n } from '../i18n';
import { CategoryIcon } from '../lib/category-icons';
import { insetEnd, rowDirection } from '../lib/layout-direction';
import type { CategoryOption } from '../services/listings.service';
import { useListingsStore } from '../stores';
import { colors, radius } from '../theme';

const pastel = [
  { bg: '#fefce8', fg: '#ca8a04' },
  { bg: '#fdf2f8', fg: '#db2777' },
  { bg: '#eff6ff', fg: '#2563eb' },
  { bg: '#f0fdf4', fg: '#16a34a' },
  { bg: '#eef2ff', fg: '#4f46e5' },
  { bg: '#ecfdf5', fg: '#059669' },
  { bg: '#f0fdfa', fg: '#0d9488' },
  { bg: '#fef2f2', fg: '#dc2626' },
  { bg: '#fff7ed', fg: '#ea580c' },
  { bg: '#faf5ff', fg: '#9333ea' }
];

const getCategoryLabel = (category: CategoryOption, locale: 'ar' | 'en') =>
  (locale === 'ar' ? category.nameAr : category.nameEn) ?? category.name;

type HomeCategoriesSectionProps = {
  onCategoryPress?: (categoryId: string) => void;
  onBrowseOffers?: () => void;
};

export function HomeCategoriesSection({ onCategoryPress, onBrowseOffers }: HomeCategoriesSectionProps) {
  const { locale, isRtl, t } = useI18n();
  const { width } = useWindowDimensions();
  const gap = 12;
  const pad = 16;
  const cardWidth = (width - pad * 2 - gap) / 2;
  const visualSize = Math.min(72, Math.round(cardWidth * 0.42));
  const categories = useListingsStore((state) => state.categories);
  const isLoading = useListingsStore((state) => state.isLoadingCategories);
  const hasLoadedCategories = useListingsStore((state) => state.hasLoadedCategories);
  const loadCategories = useListingsStore((state) => state.loadCategories);

  useEffect(() => {
    loadCategories(locale, { refresh: useListingsStore.getState().hasLoadedCategories }).catch(() => undefined);
  }, [locale, loadCategories]);

  const rootCategories = useMemo(
    () =>
      (categories ?? [])
        .filter((category) => !category.parentId)
        .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)),
    [categories]
  );

  const showSkeleton = isLoading && !hasLoadedCategories && rootCategories.length === 0;
  if (!showSkeleton && rootCategories.length === 0) return null;

  return (
    <View style={styles.section}>
      <SectionHeader
        title={t.home.categoriesTitle}
        subtitle={t.home.categoriesSubtitle}
        actionLabel={onBrowseOffers ? (locale === 'ar' ? 'كل الفئات' : 'All categories') : undefined}
        onAction={onBrowseOffers}
      />

      {showSkeleton ? (
        <HomeCategoriesGridSkeleton count={4} />
      ) : (
        <View style={[styles.grid, rowDirection(isRtl)]}>
          {rootCategories.map((category, index) => {
            const tone = pastel[index % pastel.length]!;
            const hasImage = Boolean(category.iconImageUrl);
            return (
              <Pressable
                key={category.id}
                style={({ pressed }) => [styles.card, { width: cardWidth }, pressed && styles.cardPressed]}
                onPress={() => onCategoryPress?.(category.id)}
              >
                <LinearGradient
                  colors={['#ffffff', '#ffffff', '#f0fdf4']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={StyleSheet.absoluteFill}
                />
                <View style={[styles.copy, { paddingBottom: visualSize + 16 }]}>
                  <AppText style={styles.cardTitle} numberOfLines={2}>
                    {getCategoryLabel(category, locale)}
                  </AppText>
                  <AppText style={styles.cardMeta}>
                    {category._count?.ads ?? 0} {t.home.adCount}
                  </AppText>
                </View>
                <View
                  style={[
                    styles.visual,
                    insetEnd(isRtl, 12),
                    hasImage
                      ? styles.visualImage
                      : { backgroundColor: tone.bg, borderRadius: visualSize * 0.28, padding: 6 }
                  ]}
                >
                  <CategoryIcon
                    icon={category.icon}
                    iconImageUrl={category.iconImageUrl}
                    size={hasImage ? visualSize : visualSize * 0.72}
                    color={tone.fg}
                    frame={hasImage}
                  />
                </View>
              </Pressable>
            );
          })}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    paddingHorizontal: 16,
    paddingTop: 18,
    marginBottom: 8
  },
  grid: {
    flexWrap: 'wrap',
    gap: 12
  },
  card: {
    minHeight: 150,
    borderRadius: radius.md,
    overflow: 'hidden',
    paddingTop: 14,
    paddingHorizontal: 14,
    paddingBottom: 12,
    backgroundColor: '#fff',
    shadowColor: '#0f172a',
    shadowOpacity: 0.05,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1
  },
  cardPressed: {
    opacity: 0.92,
    transform: [{ scale: 0.98 }]
  },
  copy: {
    width: '100%',
    zIndex: 1
  },
  cardTitle: {
    width: '100%',
    fontWeight: '900',
    color: colors.ink,
    fontSize: 15,
    lineHeight: 22
  },
  cardMeta: {
    marginTop: 2,
    color: '#64748b',
    fontSize: 12
  },
  visual: {
    position: 'absolute',
    bottom: 12,
    shadowColor: '#0f172a',
    shadowOpacity: 0.18,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 6 },
    elevation: 2
  },
  visualImage: {
    shadowOpacity: 0.12
  }
});
