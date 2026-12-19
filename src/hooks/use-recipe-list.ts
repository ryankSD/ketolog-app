import { useCallback, useEffect, useMemo, useState } from 'react';
import { listDriveFiles } from '@/lib/api-client';
import { findFromFile, hasChangedInDrive } from '@/lib/recipe-files';
import type { Recipe } from '@/lib/recipe-types';
import type { DriveFileItem, DriveFolderConfig } from '@/lib/types';
import { useDriveSearch } from './use-drive-search';

export type RecipeSort = 'recent' | 'made';

/** Shorter than this would match half of the owner's Drive */
const MIN_SEARCH = 2;

interface DriveAccess {
  state: 'checking' | 'off' | 'expired' | 'on';
  folder: DriveFolderConfig | null;
  /** The Recipes page is showing, so its files are needed */
  isShowing: boolean;
  onExpired: () => void;
}

/**
 * Finding a recipe on the Recipes page: plain text, no AI. Lists the saved
 * recipes, then the files in the owner's recipes folder that KetoLog hasn't
 * read yet. Without a folder, a search looks through all of Drive.
 */
export function useRecipeList(recipes: Recipe[], drive: DriveAccess) {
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
              `${r.title} ${r.original?.name ?? ''} ${r.ingredients.map((i) => i.name).join(' ')}`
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

  const folderId = drive.folder?.id ?? null;
  const search = useCallback(
    (q: string) => listDriveFiles(q, folderId ?? ''),
    [folderId]
  );
  const driveQuery = text.length >= MIN_SEARCH ? query.trim() : '';
  const canList = drive.state === 'on' && (folderId !== null || driveQuery !== '');
  const { items, answeredQuery, error, refresh } = useDriveSearch<DriveFileItem>({
    enabled: canList && drive.isShowing,
    query: driveQuery,
    search,
    onExpired: drive.onExpired,
    noun: 'files',
  });

  const driveFiles = useMemo(() => {
    if (!canList || answeredQuery === null) return [];
    // Until Drive answers, what is already listed is narrowed down here
    const isAnswer = answeredQuery === driveQuery && text.length !== 1;
    return items.filter(
      (f) =>
        (isAnswer || f.name.toLowerCase().includes(text)) &&
        !findFromFile(recipes, f.id)
    );
  }, [answeredQuery, canList, driveQuery, items, recipes, text]);

  /** Every file listed so far, to tell whether an open recipe's has changed */
  const [seen, setSeen] = useState<Record<string, DriveFileItem>>({});
  useEffect(() => {
    if (items.length === 0) return;
    setSeen((files) => ({
      ...files,
      ...Object.fromEntries(items.map((f) => [f.id, f])),
    }));
  }, [items]);
  const findChangedFile = (recipe: Recipe): DriveFileItem | null => {
    const file = seen[recipe.original?.id ?? ''];
    return hasChangedInDrive(recipe, file) ? file : null;
  };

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
    findChangedFile,
    drive: {
      state: drive.state,
      folderName: drive.folder?.name ?? null,
      files: driveFiles,
      loading: canList && !error && answeredQuery !== driveQuery,
      error: canList ? error : null,
      emptyNote: text
        ? 'No other file there matches that.'
        : items.length > 0
          ? 'Everything in it is in KetoLog.'
          : 'No recipes there yet. KetoLog reads Google Docs, PDFs, Word files and photos.',
      refresh: () => void refresh(),
    },
  };
}

export type RecipeList = ReturnType<typeof useRecipeList>;
export type DriveList = RecipeList['drive'];
