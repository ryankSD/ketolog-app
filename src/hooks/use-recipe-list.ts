import { useCallback, useMemo, useState } from 'react';
import { listDriveFiles } from '@/lib/api-client';
import type { Recipe } from '@/lib/recipe-types';
import type { DriveFileItem } from '@/lib/types';
import { useDriveSearch } from './use-drive-search';

export type RecipeSort = 'recent' | 'made';

/**
 * Finding a recipe on the Recipes page: plain text, no AI. Drive files whose
 * name matches are listed too, unless KetoLog already has them.
 */
export function useRecipeList(
  recipes: Recipe[],
  drive: { connected: boolean; folderId: string | null; onExpired: () => void }
) {
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<RecipeSort>('recent');
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [leftoversOpen, setLeftoversOpen] = useState(true);
  const [toMakeOpen, setToMakeOpen] = useState(true);

  const text = query.trim().toLowerCase();

  const shown = useMemo(
    () =>
      recipes
        .filter(
          (r) =>
            (!onlyFavorites || r.starred) &&
            (!text ||
              `${r.title} ${r.ingredients.map((i) => i.name).join(' ')}`
                .toLowerCase()
                .includes(text))
        )
        .sort((a, b) =>
          sort === 'made'
            ? (b.made ?? 0) - (a.made ?? 0) || b.cookedOn.localeCompare(a.cookedOn)
            : b.cookedOn.localeCompare(a.cookedOn)
        ),
    [onlyFavorites, recipes, sort, text]
  );

  const { folderId } = drive;
  const search = useCallback(
    (q: string) => listDriveFiles(q, folderId ?? ''),
    [folderId]
  );
  const files = useDriveSearch<DriveFileItem>({
    enabled: drive.connected && text.length >= 2,
    query: query.trim(),
    search,
    onExpired: drive.onExpired,
    noun: 'files',
  });
  const known = useMemo(
    () =>
      new Set(
        recipes.flatMap((r) => [r.original?.id, r.driveFileId].filter(Boolean))
      ),
    [recipes]
  );
  const driveFiles =
    text.length >= 2 ? files.items.filter((f) => !known.has(f.id)) : [];

  return {
    query,
    setQuery,
    searching: text.length > 0,
    sort,
    setSort,
    onlyFavorites,
    toggleFavorites: () => setOnlyFavorites((on) => !on),
    leftoversOpen,
    setLeftoversOpen,
    toMakeOpen,
    setToMakeOpen,
    shown,
    driveFiles,
    driveLoading: files.loading && text.length >= 2,
  };
}

export type RecipeList = ReturnType<typeof useRecipeList>;
