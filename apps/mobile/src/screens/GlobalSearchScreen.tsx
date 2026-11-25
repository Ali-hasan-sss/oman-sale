import { Ionicons } from '@expo/vector-icons';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View
} from 'react-native';

import { AppText } from '../components/AppText';
import { HeroBannersSection } from '../components/HeroBannersSection';
import { AppTextInput } from '../components/AppTextInput';
import { LazyRemoteImage } from '../components/LazyRemoteImage';
import { ListingCard } from '../components/ListingCard';
import { ListingListSkeleton } from '../components/skeleton';
import { useScreenInsets } from '../hooks/use-screen-insets';
import { useI18n } from '../i18n';
import {
  getAppSearchDestinationLabel,
  matchAppSearchDestinations,
  type AppSearchDestination
} from '../lib/app-search-destinations';
import { CategoryIcon } from '../lib/category-icons';
import { rowDirection } from '../lib/layout-direction';
import { resolveDeviceMediaUrl } from '../lib/media-url';
import { getCityLabel } from '../lib/oman-cities';
import { fetchArticles, type ArticleSummary } from '../services/articles.service';
import { fetchCategories, fetchFilteredListings, type CategoryOption } from '../services/listings.service';
import {
  fetchSearchSuggestions,
  type SearchSuggestion,
  type SearchSuggestionType
} from '../services/search.service';
import { fetchPublicStores, type PublicStore } from '../services/stores.service';
import { fetchTourismDestinations, type TourismDestination } from '../services/tourism.service';
import type { Listing, ScreenName } from '../types';
import { colors, radius, shadow } from '../theme';

const fallbackLogo = require('../../assets/logo-symbol.png');
const RESULT_LIMIT = 8;
const MIN_SUGGESTIONS_LENGTH = 1;
const SUGGESTIONS_DEBOUNCE_MS = 300;
const SUGGESTION_THUMB_SIZE = 40;

const suggestionFallbackIcon: Record<SearchSuggestionType, keyof typeof Ionicons.glyphMap> = {
  listing: 'pricetag-outline',
  category: 'grid-outline',
  article: 'newspaper-outline',
  store: 'storefront-outline',
  tourism: 'map-outline'
};

function SuggestionVisual({ suggestion }: { suggestion: SearchSuggestion }) {
  if (suggestion.type === 'category') {
    if (suggestion.iconImageUrl || suggestion.icon) {
      return (
        <View style={styles.suggestionThumb}>
          <CategoryIcon
            icon={suggestion.icon}
            iconImageUrl={suggestion.iconImageUrl}
            size={suggestion.iconImageUrl ? SUGGESTION_THUMB_SIZE : 22}
            color={colors.brandDark}
            frame={Boolean(suggestion.iconImageUrl)}
          />
        </View>
      );
    }
  }

  const imageRef = suggestion.imageUrl;
  const imageUri = imageRef ? resolveDeviceMediaUrl(imageRef) || imageRef : '';
  if (imageUri) {
    return (
      <View style={styles.suggestionThumb}>
        <Image source={{ uri: imageUri }} style={styles.suggestionThumbImage} resizeMode="cover" />
      </View>
    );
  }

  return (
    <View style={[styles.suggestionThumb, styles.suggestionThumbFallback]}>
      <Ionicons name={suggestionFallbackIcon[suggestion.type]} size={18} color={colors.brandDark} />
    </View>
  );
}

type GlobalSearchScreenProps = {
  onListingPress: (listingId: string) => void;
  onStorePress: (slug: string) => void;
  onCategoryPress: (categoryId: string) => void;
  onArticlePress: (slug: string) => void;
  onLandmarkPress: (idOrSlug: string) => void;
  onOpenScreen: (screen: ScreenName) => void;
  onBrowseOffers: () => void;
  onBrowseStores: () => void;
  onBrowseNews: () => void;
};

export function GlobalSearchScreen({
  onListingPress,
  onStorePress,
  onCategoryPress,
  onArticlePress,
  onLandmarkPress,
  onOpenScreen,
  onBrowseOffers,
  onBrowseStores,
  onBrowseNews
}: GlobalSearchScreenProps) {
  const { locale, t, isRtl } = useI18n();
  const text = t.globalSearch;
  const { scrollTopPadding, scrollBottomPadding } = useScreenInsets();
  const textAlign = isRtl ? styles.rtl : styles.ltr;

  const [searchInput, setSearchInput] = useState('');
  const [query, setQuery] = useState('');
  const [categories, setCategories] = useState<CategoryOption[]>([]);
  const [listings, setListings] = useState<Listing[]>([]);
  const [stores, setStores] = useState<PublicStore[]>([]);
  const [articles, setArticles] = useState<ArticleSummary[]>([]);
  const [landmarks, setLandmarks] = useState<TourismDestination[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [suggestions, setSuggestions] = useState<SearchSuggestion[]>([]);
  const [loadingSuggestions, setLoadingSuggestions] = useState(false);
  const [suggestionsOpen, setSuggestionsOpen] = useState(false);
  const suggestionsAbortRef = useRef<AbortController | null>(null);

  const trimmedInput = searchInput.trim();
  const showSuggestions = suggestionsOpen && trimmedInput.length >= MIN_SUGGESTIONS_LENGTH;

  const suggestionTypeLabels: Record<SearchSuggestionType, string> = {
    listing: text.suggestionListing,
    category: text.suggestionCategory,
    article: text.suggestionArticle,
    store: text.suggestionStore,
    tourism: text.suggestionTourism
  };

  useEffect(() => {
    fetchCategories(locale)
      .then((items) => setCategories(Array.isArray(items) ? items : []))
      .catch(() => setCategories([]));
  }, [locale]);

  useEffect(() => {
    if (!showSuggestions) {
      suggestionsAbortRef.current?.abort();
      suggestionsAbortRef.current = null;
      setSuggestions([]);
      setLoadingSuggestions(false);
      return;
    }

    const controller = new AbortController();
    suggestionsAbortRef.current = controller;
    const timer = setTimeout(() => {
      setLoadingSuggestions(true);
      fetchSearchSuggestions({ q: trimmedInput, locale, limit: 5 })
        .then((items) => {
          if (controller.signal.aborted) return;
          setSuggestions(items);
        })
        .catch(() => {
          if (!controller.signal.aborted) setSuggestions([]);
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoadingSuggestions(false);
        });
    }, SUGGESTIONS_DEBOUNCE_MS);

    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [locale, showSuggestions, trimmedInput]);

  const matchedCategories = useMemo(() => {
    if (!query) return [];
    const term = query.toLowerCase();
    return categories.filter((category) => {
      const name = (locale === 'en' ? category.nameEn : category.nameAr) ?? category.name;
      return name.toLowerCase().includes(term) || (category.slug ?? '').toLowerCase().includes(term);
    });
  }, [categories, locale, query]);

  const matchedAppPages = useMemo(
    () => (query ? matchAppSearchDestinations(query, locale, 10) : []),
    [locale, query]
  );

  const suggestionAppPages = useMemo(
    () => (trimmedInput.length >= MIN_SUGGESTIONS_LENGTH ? matchAppSearchDestinations(trimmedInput, locale, 4) : []),
    [locale, trimmedInput]
  );

  const loadResults = useCallback(async (term: string) => {
    const trimmed = term.trim();
    if (!trimmed) {
      setListings([]);
      setStores([]);
      setArticles([]);
      setLandmarks([]);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    try {
      const [listingsResult, storesResult, articlesResult, destinations] = await Promise.all([
        fetchFilteredListings({ q: trimmed, page: 1, limit: RESULT_LIMIT }),
        fetchPublicStores({ q: trimmed, page: 1, limit: RESULT_LIMIT }),
        fetchArticles({ q: trimmed, page: 1, limit: RESULT_LIMIT }),
        fetchTourismDestinations().catch(() => [] as TourismDestination[])
      ]);
      const term = trimmed.toLowerCase();
      setListings(listingsResult.items);
      setStores(storesResult.items);
      setArticles(articlesResult.items);
      setLandmarks(
        destinations
          .filter((destination) => {
            const title = locale === 'en' ? destination.titleEn : destination.titleAr;
            return (
              title.toLowerCase().includes(term) ||
              destination.slug.toLowerCase().includes(term) ||
              destination.titleAr.toLowerCase().includes(term) ||
              destination.titleEn.toLowerCase().includes(term)
            );
          })
          .slice(0, RESULT_LIMIT)
      );
    } catch {
      setListings([]);
      setStores([]);
      setArticles([]);
      setLandmarks([]);
    } finally {
      setIsLoading(false);
    }
  }, [locale]);

  useEffect(() => {
    loadResults(query).catch(() => undefined);
  }, [loadResults, query]);

  const submitSearch = () => {
    setSuggestionsOpen(false);
    setQuery(trimmedInput);
  };

  const handleSuggestionPress = (suggestion: SearchSuggestion) => {
    setSuggestionsOpen(false);
    setSearchInput(suggestion.label);
    setQuery(suggestion.label);

    switch (suggestion.type) {
      case 'listing':
        onListingPress(suggestion.id);
        break;
      case 'category':
        onCategoryPress(suggestion.id);
        break;
      case 'store':
        if (suggestion.slug) onStorePress(suggestion.slug);
        break;
      case 'article':
        if (suggestion.slug) onArticlePress(suggestion.slug);
        break;
      case 'tourism':
        onLandmarkPress(suggestion.slug || suggestion.id);
        break;
      default:
        break;
    }
  };

  const handleAppDestinationPress = (destination: AppSearchDestination) => {
    setSuggestionsOpen(false);
    const label = getAppSearchDestinationLabel(destination, locale);
    setSearchInput(label);
    setQuery(label);
    onOpenScreen(destination.screen);
  };

  const dismissSuggestions = () => {
    setSuggestionsOpen(false);
  };

  const hasResults =
    matchedAppPages.length > 0 ||
    matchedCategories.length > 0 ||
    listings.length > 0 ||
    stores.length > 0 ||
    articles.length > 0 ||
    landmarks.length > 0;

  const hasSuggestionItems = suggestionAppPages.length > 0 || suggestions.length > 0;

  const localizedArticleTitle = (article: ArticleSummary) =>
    locale === 'en' ? article.titleEn : article.titleAr;

  return (
    <ScrollView
      contentContainerStyle={[styles.content, { paddingTop: scrollTopPadding, paddingBottom: scrollBottomPadding }]}
      keyboardShouldPersistTaps="always"
      keyboardDismissMode="on-drag"
      nestedScrollEnabled
      refreshControl={
        query ? (
          <RefreshControl
            refreshing={isLoading}
            onRefresh={() => loadResults(query).catch(() => undefined)}
            colors={[colors.brand]}
            tintColor={colors.brand}
          />
        ) : undefined
      }
    >
      <Pressable onPress={showSuggestions ? dismissSuggestions : undefined}>
        <AppText style={[styles.title, textAlign]}>{text.title}</AppText>
        <AppText style={[styles.hint, textAlign]}>{text.hint}</AppText>
      </Pressable>

      <View style={styles.searchBox}>
        <View style={styles.searchField}>
          <AppTextInput
            value={searchInput}
            onChangeText={(value) => {
              setSearchInput(value);
              setSuggestionsOpen(true);
            }}
            onFocus={() => setSuggestionsOpen(true)}
            placeholder={text.placeholder}
            placeholderTextColor={colors.muted}
            returnKeyType="search"
            onSubmitEditing={submitSearch}
            style={[
              styles.searchInput,
              isRtl ? styles.searchInputIconLeft : styles.searchInputIconRight
            ]}
          />
          <Pressable
            style={[styles.searchIconButton, isRtl ? styles.searchIconLeft : styles.searchIconRight]}
            onPress={submitSearch}
            accessibilityRole="button"
            accessibilityLabel={text.search}
          >
            <Ionicons name="search" size={20} color={colors.brandDark} />
          </Pressable>
        </View>

        {showSuggestions ? (
          <ScrollView
            style={styles.suggestionsPanel}
            contentContainerStyle={styles.suggestionsPanelContent}
            nestedScrollEnabled
            keyboardShouldPersistTaps="always"
            showsVerticalScrollIndicator
          >
            {loadingSuggestions && !hasSuggestionItems ? (
              <View style={styles.suggestionsLoading}>
                <ActivityIndicator color={colors.brand} size="small" />
                <AppText style={[styles.suggestionsLoadingText, textAlign]}>{text.suggestionsLoading}</AppText>
              </View>
            ) : !hasSuggestionItems ? (
              <AppText style={[styles.suggestionsEmpty, textAlign]}>{text.suggestionsEmpty}</AppText>
            ) : (
              <>
                {suggestionAppPages.map((destination, index) => {
                  const typeLabel =
                    destination.kind === 'setting' ? text.suggestionSetting : text.suggestionScreen;
                  return (
                    <Pressable
                      key={`app-${destination.id}`}
                      style={({ pressed }) => [
                        styles.suggestionRow,
                        rowDirection(isRtl),
                        index > 0 && styles.suggestionRowBorder,
                        pressed && styles.chipPressed
                      ]}
                      onPress={() => handleAppDestinationPress(destination)}
                    >
                      <View style={[styles.suggestionThumb, styles.suggestionThumbFallback]}>
                        <Ionicons name={destination.icon} size={18} color={colors.brandDark} />
                      </View>
                      <AppText style={[styles.suggestionLabel, textAlign]} numberOfLines={1}>
                        {getAppSearchDestinationLabel(destination, locale)}
                      </AppText>
                      <View style={styles.suggestionBadge}>
                        <AppText style={styles.suggestionBadgeText}>{typeLabel}</AppText>
                      </View>
                    </Pressable>
                  );
                })}
                {suggestions.map((suggestion, index) => {
                  const typeLabel = suggestionTypeLabels[suggestion.type];
                  const showBorder = suggestionAppPages.length > 0 || index > 0;
                  return (
                    <Pressable
                      key={`${suggestion.type}-${suggestion.id}`}
                      style={({ pressed }) => [
                        styles.suggestionRow,
                        rowDirection(isRtl),
                        showBorder && styles.suggestionRowBorder,
                        pressed && styles.chipPressed
                      ]}
                      onPress={() => handleSuggestionPress(suggestion)}
                    >
                      <SuggestionVisual suggestion={suggestion} />
                      <AppText style={[styles.suggestionLabel, textAlign]} numberOfLines={1}>
                        {suggestion.label}
                      </AppText>
                      <View style={styles.suggestionBadge}>
                        <AppText style={styles.suggestionBadgeText}>{typeLabel}</AppText>
                      </View>
                    </Pressable>
                  );
                })}
              </>
            )}
          </ScrollView>
        ) : null}
      </View>

      <Pressable
        style={showSuggestions ? styles.suggestionsDismissArea : undefined}
        onPress={showSuggestions ? dismissSuggestions : undefined}
      >
        <HeroBannersSection placement="SEARCH" flush />

      {!query ? null : (
        <AppText style={[styles.queryLabel, textAlign]}>
          {text.queryLabel}: <AppText style={styles.queryValue}>&quot;{query}&quot;</AppText>
        </AppText>
      )}

      {query && isLoading ? <ListingListSkeleton count={3} /> : null}

      {query && !isLoading && !hasResults ? (
        <AppText style={[styles.empty, textAlign]}>{text.empty}</AppText>
      ) : null}

      {query && !isLoading && matchedAppPages.length > 0 ? (
        <View style={styles.section}>
          <AppText style={[styles.sectionTitle, textAlign]}>{text.pages}</AppText>
          <View style={styles.appPagesList}>
            {matchedAppPages.map((destination) => {
              const typeLabel =
                destination.kind === 'setting' ? text.suggestionSetting : text.suggestionScreen;
              return (
                <Pressable
                  key={`result-app-${destination.id}`}
                  style={({ pressed }) => [
                    styles.appPageRow,
                    rowDirection(isRtl),
                    pressed && styles.chipPressed
                  ]}
                  onPress={() => handleAppDestinationPress(destination)}
                >
                  <View style={styles.appPageIcon}>
                    <Ionicons name={destination.icon} size={18} color={colors.brandDark} />
                  </View>
                  <AppText style={[styles.appPageLabel, textAlign]} numberOfLines={1}>
                    {getAppSearchDestinationLabel(destination, locale)}
                  </AppText>
                  <View style={styles.suggestionBadge}>
                    <AppText style={styles.suggestionBadgeText}>{typeLabel}</AppText>
                  </View>
                </Pressable>
              );
            })}
          </View>
        </View>
      ) : null}

      {query && !isLoading && matchedCategories.length > 0 ? (
        <View style={styles.section}>
          <AppText style={[styles.sectionTitle, textAlign]}>{text.categories}</AppText>
          <View style={styles.chipsWrap}>
            {matchedCategories.slice(0, 12).map((category) => (
              <Pressable
                key={category.id}
                style={({ pressed }) => [styles.categoryChip, pressed && styles.chipPressed]}
                onPress={() => onCategoryPress(category.id)}
              >
                <AppText style={styles.categoryChipText} numberOfLines={1}>
                  {(locale === 'en' ? category.nameEn : category.nameAr) ?? category.name}
                </AppText>
              </Pressable>
            ))}
          </View>
        </View>
      ) : null}

      {query && !isLoading && listings.length > 0 ? (
        <View style={styles.section}>
          <View style={[styles.sectionHeader, rowDirection(isRtl)]}>
            <AppText style={[styles.sectionTitle, textAlign]}>{text.listings}</AppText>
            <Pressable onPress={onBrowseOffers}>
              <AppText style={styles.viewAll}>{text.viewAll}</AppText>
            </Pressable>
          </View>
          {listings.map((listing) => (
            <ListingCard
              key={listing.id}
              listing={listing}
              locale={locale}
              featuredLabel={t.common.featured}
              onPress={() => onListingPress(listing.id)}
              onStorePress={onStorePress}
            />
          ))}
        </View>
      ) : null}

      {query && !isLoading && articles.length > 0 ? (
        <View style={styles.section}>
          <View style={[styles.sectionHeader, rowDirection(isRtl)]}>
            <AppText style={[styles.sectionTitle, textAlign]}>{text.articles}</AppText>
            <Pressable onPress={onBrowseNews}>
              <AppText style={styles.viewAll}>{text.viewAll}</AppText>
            </Pressable>
          </View>
          {articles.map((article) => (
            <Pressable
              key={article.id}
              style={({ pressed }) => [styles.articleCard, pressed && styles.chipPressed]}
              onPress={() => onArticlePress(article.slug)}
            >
              {article.coverImageUrl ? (
                <LazyRemoteImage uri={article.coverImageUrl} style={styles.articleCover} />
              ) : (
                <View style={styles.articleCoverFallback}>
                  <Image source={fallbackLogo} style={styles.articleCoverLogo} resizeMode="contain" />
                </View>
              )}
              <View style={styles.articleBody}>
                <AppText style={[styles.articleTitle, textAlign]} numberOfLines={2}>
                  {localizedArticleTitle(article)}
                </AppText>
              </View>
            </Pressable>
          ))}
        </View>
      ) : null}

      {query && !isLoading && landmarks.length > 0 ? (
        <View style={styles.section}>
          <View style={[styles.sectionHeader, rowDirection(isRtl)]}>
            <AppText style={[styles.sectionTitle, textAlign]}>{text.landmarks}</AppText>
          </View>
          {landmarks.map((destination) => (
            <Pressable
              key={destination.id}
              style={({ pressed }) => [styles.articleCard, pressed && styles.chipPressed]}
              onPress={() => onLandmarkPress(destination.slug || destination.id)}
            >
              {destination.imageUrl ? (
                <LazyRemoteImage uri={destination.imageUrl} style={styles.articleCover} />
              ) : (
                <View style={styles.articleCoverFallback}>
                  <Image source={fallbackLogo} style={styles.articleCoverLogo} resizeMode="contain" />
                </View>
              )}
              <View style={styles.articleBody}>
                <AppText style={[styles.articleTitle, textAlign]} numberOfLines={2}>
                  {locale === 'en' ? destination.titleEn : destination.titleAr}
                </AppText>
              </View>
            </Pressable>
          ))}
        </View>
      ) : null}

      {query && !isLoading && stores.length > 0 ? (
        <View style={styles.section}>
          <View style={[styles.sectionHeader, rowDirection(isRtl)]}>
            <AppText style={[styles.sectionTitle, textAlign]}>{text.stores}</AppText>
            <Pressable onPress={onBrowseStores}>
              <AppText style={styles.viewAll}>{text.viewAll}</AppText>
            </Pressable>
          </View>
          {stores.map((store) => {
            const name = locale === 'en' ? store.nameEn : store.nameAr;
            const bio = locale === 'en' ? store.bioEn : store.bioAr;
            const cityLabel = getCityLabel(store.city ?? '', locale);
            return (
              <Pressable
                key={store.id}
                style={({ pressed }) => [styles.storeCard, pressed && styles.chipPressed]}
                onPress={() => onStorePress(store.slug)}
              >
                {store.coverUrl ? (
                  <LazyRemoteImage uri={store.coverUrl} style={styles.storeCover} />
                ) : (
                  <View style={styles.storeCoverFallback}>
                    <Image source={fallbackLogo} style={styles.storeCoverLogo} resizeMode="contain" />
                  </View>
                )}
                <View style={styles.storeBody}>
                  <AppText style={[styles.storeName, textAlign]} numberOfLines={1}>
                    {name}
                  </AppText>
                  {bio ? (
                    <AppText style={[styles.storeBio, textAlign]} numberOfLines={2}>
                      {bio}
                    </AppText>
                  ) : null}
                  <AppText style={[styles.storeMeta, textAlign]}>
                    {store.listingsCount ?? 0} {t.storesBrowse.listings}
                    {cityLabel ? ` · ${cityLabel}` : ''}
                  </AppText>
                </View>
              </Pressable>
            );
          })}
        </View>
      ) : null}
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: 16,
    gap: 12
  },
  title: {
    fontSize: 28,
    fontWeight: '900',
    color: colors.ink
  },
  hint: {
    color: colors.muted,
    lineHeight: 22
  },
  searchBox: {
    gap: 10,
    zIndex: 20
  },
  searchField: {
    position: 'relative',
    justifyContent: 'center'
  },
  searchInput: {
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.md,
    paddingVertical: 12,
    backgroundColor: colors.surface
  },
  searchInputIconLeft: {
    paddingLeft: 48,
    paddingRight: 14
  },
  searchInputIconRight: {
    paddingRight: 48,
    paddingLeft: 14
  },
  searchIconButton: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 20
  },
  searchIconLeft: {
    left: 4
  },
  searchIconRight: {
    right: 4
  },
  suggestionsPanel: {
    maxHeight: 280,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    overflow: 'hidden',
    ...shadow
  },
  suggestionsPanelContent: {
    flexGrow: 0
  },
  suggestionsDismissArea: {
    minHeight: 320,
    gap: 12
  },
  suggestionsLoading: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 18,
    paddingHorizontal: 14
  },
  suggestionsLoadingText: {
    color: colors.muted,
    fontSize: 13
  },
  suggestionsEmpty: {
    color: colors.muted,
    fontSize: 13,
    textAlign: 'center',
    paddingVertical: 18,
    paddingHorizontal: 14
  },
  suggestionRow: {
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 10
  },
  suggestionRowBorder: {
    borderTopWidth: 1,
    borderTopColor: colors.line
  },
  suggestionThumb: {
    width: SUGGESTION_THUMB_SIZE,
    height: SUGGESTION_THUMB_SIZE,
    borderRadius: 10,
    overflow: 'hidden',
    backgroundColor: colors.brandSoft,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0
  },
  suggestionThumbImage: {
    width: '100%',
    height: '100%'
  },
  suggestionThumbFallback: {
    borderWidth: 1,
    borderColor: colors.line
  },
  suggestionBadge: {
    borderRadius: radius.pill,
    backgroundColor: colors.brandSoft,
    paddingHorizontal: 10,
    paddingVertical: 4,
    flexShrink: 0
  },
  suggestionBadgeText: {
    color: colors.brand,
    fontSize: 11,
    fontWeight: '800'
  },
  suggestionLabel: {
    flex: 1,
    minWidth: 0,
    color: colors.ink,
    fontSize: 14,
    fontWeight: '600'
  },
  queryLabel: {
    color: colors.muted,
    fontSize: 14
  },
  queryValue: {
    color: colors.ink,
    fontWeight: '800'
  },
  empty: {
    color: colors.muted,
    textAlign: 'center',
    paddingVertical: 24
  },
  section: {
    gap: 10
  },
  sectionHeader: {
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '900',
    color: colors.ink
  },
  viewAll: {
    color: colors.brand,
    fontWeight: '800',
    fontSize: 13
  },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8
  },
  appPagesList: {
    gap: 8
  },
  appPageRow: {
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    paddingHorizontal: 12,
    paddingVertical: 12
  },
  appPageIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: colors.brandSoft,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0
  },
  appPageLabel: {
    flex: 1,
    minWidth: 0,
    color: colors.ink,
    fontSize: 14,
    fontWeight: '700'
  },
  categoryChip: {
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: '#a7f3d0',
    backgroundColor: '#ecfdf5',
    paddingHorizontal: 14,
    paddingVertical: 8,
    maxWidth: '100%'
  },
  categoryChipText: {
    color: '#047857',
    fontWeight: '700',
    fontSize: 13
  },
  chipPressed: {
    opacity: 0.9
  },
  articleCard: {
    borderRadius: radius.lg,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
    ...shadow
  },
  articleCover: {
    width: '100%',
    height: 140
  },
  articleCoverFallback: {
    height: 140,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.brandSoft
  },
  articleCoverLogo: {
    width: 56,
    height: 56,
    opacity: 0.5
  },
  articleBody: {
    padding: 12
  },
  articleTitle: {
    fontWeight: '800',
    color: colors.ink,
    fontSize: 15,
    lineHeight: 22
  },
  storeCard: {
    borderRadius: radius.lg,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
    ...shadow
  },
  storeCover: {
    width: '100%',
    height: 96
  },
  storeCoverFallback: {
    height: 96,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.brandSoft
  },
  storeCoverLogo: {
    width: 56,
    height: 56,
    opacity: 0.5
  },
  storeBody: {
    padding: 12,
    gap: 4
  },
  storeName: {
    fontWeight: '900',
    color: colors.ink,
    fontSize: 16
  },
  storeBio: {
    color: colors.muted,
    fontSize: 13,
    lineHeight: 18
  },
  storeMeta: {
    color: colors.muted,
    fontSize: 12,
    fontWeight: '600'
  },
  rtl: { textAlign: 'right' },
  ltr: { textAlign: 'left' },
  inputRtl: { textAlign: 'right' },
  inputLtr: { textAlign: 'left' }
});
