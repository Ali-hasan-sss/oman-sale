export type CategoryRef = {
  id: string;
  parentId?: string | null;
  sortOrder?: number;
};

export type SubcategoryFilterLevel<T extends CategoryRef> = {
  levelIndex: number;
  parentId: string;
  options: T[];
  selectedId: string;
  title: string;
};

export const getDirectChildCategories = <T extends CategoryRef>(categories: T[], parentId: string) =>
  categories
    .filter((category) => category.parentId === parentId)
    .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));

export const getEffectiveCategoryId = (rootId: string, selectedPath: string[]) => {
  for (let index = selectedPath.length - 1; index >= 0; index -= 1) {
    const selectedId = selectedPath[index];
    if (selectedId) return selectedId;
  }

  return rootId;
};

export const updateSubcategoryPath = (currentPath: string[], levelIndex: number, categoryId: string) => {
  if (!categoryId) return currentPath.slice(0, levelIndex);

  const nextPath = currentPath.slice(0, levelIndex);
  nextPath[levelIndex] = categoryId;
  return nextPath;
};

export type SubcategoryViewState<T extends CategoryRef & { name: string }> = {
  options: T[];
  currentParentId: string;
  currentParent: T;
  backTarget: { id: string; name: string } | null;
};

export const getSubcategoryViewState = <T extends CategoryRef & { name: string }>(
  categories: T[],
  rootId: string,
  selectedPath: string[],
  getLabel: (category: T) => string
): SubcategoryViewState<T> | null => {
  if (!rootId) return null;

  const rootCategory = categories.find((category) => category.id === rootId);
  if (!rootCategory) return null;

  const currentParentId = selectedPath.length > 0 ? selectedPath[selectedPath.length - 1]! : rootId;
  const currentParent = categories.find((category) => category.id === currentParentId) ?? rootCategory;
  const options = getDirectChildCategories(categories, currentParentId);

  if (options.length === 0 && selectedPath.length === 0) return null;

  let backTarget: { id: string; name: string } | null = null;

  if (selectedPath.length > 1) {
    const backId = selectedPath[selectedPath.length - 2]!;
    const backCategory = categories.find((category) => category.id === backId);
    if (backCategory) {
      backTarget = { id: backId, name: getLabel(backCategory) };
    }
  } else if (selectedPath.length === 1) {
    backTarget = { id: rootId, name: getLabel(rootCategory) };
  }

  return {
    options,
    currentParentId,
    currentParent,
    backTarget
  };
};

export const buildSubcategoryFilterLevels = <T extends CategoryRef>(
  categories: T[],
  rootId: string,
  selectedPath: string[],
  getLabel: (category: T) => string,
  rootLevelTitle: string
): SubcategoryFilterLevel<T>[] => {
  const levels: SubcategoryFilterLevel<T>[] = [];
  let currentParentId = rootId;

  for (let levelIndex = 0; levelIndex < categories.length; levelIndex += 1) {
    const options = getDirectChildCategories(categories, currentParentId);
    if (options.length === 0) break;

    const selectedId = selectedPath[levelIndex] ?? '';
    const parentCategory = categories.find((category) => category.id === currentParentId);
    const title = levelIndex === 0 ? rootLevelTitle : parentCategory ? getLabel(parentCategory) : rootLevelTitle;

    levels.push({
      levelIndex,
      parentId: currentParentId,
      options,
      selectedId,
      title
    });

    if (!selectedId) break;

    const nestedOptions = getDirectChildCategories(categories, selectedId);
    if (nestedOptions.length === 0) break;

    currentParentId = selectedId;
  }

  return levels;
};

export const isSubcategoryPathComplete = <T extends CategoryRef>(
  categories: T[],
  rootId: string,
  selectedPath: string[]
) => {
  if (!rootId) return false;

  const levels = buildSubcategoryFilterLevels(categories, rootId, selectedPath, () => '', '');
  if (levels.some((level) => level.options.length > 0 && !level.selectedId)) return false;

  const effectiveId = getEffectiveCategoryId(rootId, selectedPath);
  return getDirectChildCategories(categories, effectiveId).length === 0;
};

export const PASSENGER_CARS_SLUG = 'passenger-cars';
export const MODEL_YEAR_MIN = 1900;
export const MODEL_YEAR_MAX = 2028;

export const isCategoryUnderSlug = <T extends { id: string; parentId?: string | null; slug: string }>(
  categories: T[],
  categoryId: string,
  ancestorSlug: string
) => {
  let current = categories.find((category) => category.id === categoryId);

  while (current) {
    if (current.slug === ancestorSlug) return true;
    current = current.parentId ? categories.find((category) => category.id === current!.parentId) : undefined;
  }

  return false;
};

/** Detects admin/category filters that duplicate the fixed passenger-cars model-year control. */
export const isModelYearCategoryFilter = (filter: {
  slug?: string | null;
  title?: string | null;
  titleAr?: string | null;
  titleEn?: string | null;
  options?: Array<{ label?: string | null; labelAr?: string | null; labelEn?: string | null }>;
}) => {
  const text = [filter.slug, filter.title, filter.titleAr, filter.titleEn]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

  if (/(model[-_\s]?year|year[-_\s]?of[-_\s]?manufacture|سنة\s*الصنع|سنه\s*الصنع|^year$|snat-alsun)/i.test(text)) {
    return true;
  }

  const labels = (filter.options ?? [])
    .map((option) => String(option.label ?? option.labelAr ?? option.labelEn ?? '').trim())
    .filter(Boolean);
  if (labels.length < 3) return false;

  const yearLikeCount = labels.filter((label) => /^(19|20)\d{2}$/.test(label)).length;
  return yearLikeCount / labels.length >= 0.6;
};

export const selectFilterOption = (currentOptionIds: string[], filterOptionIds: string[], optionId: string) => {
  const withoutSameFilter = currentOptionIds.filter((id) => !filterOptionIds.includes(id));
  return [...withoutSameFilter, optionId];
};
