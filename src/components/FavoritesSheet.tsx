'use client';

import { useState } from 'react';
import { Equal, Pencil } from 'lucide-react';
import { useReorder } from '@/hooks/use-reorder';
import { formatNumber } from '@/lib/client-utils';
import type { FavoriteFoodItem } from '@/lib/types';
import { RemoveFavoriteSheet } from './RemoveFavoriteSheet';
import { Button, IconButton } from './ui/button';
import { SearchField } from './ui/field';
import { Sheet, SheetBody } from './ui/sheet';
import { SwipeRow } from './ui/swipe-row';

interface FavoritesSheetProps {
  favorites: FavoriteFoodItem[];
  onClose: () => void;
  /** Opens the favorite ready to adjust and save */
  onLog: (favorite: FavoriteFoodItem) => void;
  onEdit: (favorite: FavoriteFoodItem) => void;
  onRemove: (id: string) => void;
  onReorder: (ids: string[]) => void;
  onCreate: () => void;
  onManualEntry: () => void;
}

/** Every favorite: find, log, change or remove one, or reorder the quick row. */
export function FavoritesSheet({
  favorites,
  onClose,
  onLog,
  onEdit,
  onRemove,
  onReorder,
  onCreate,
  onManualEntry,
}: FavoritesSheetProps) {
  const [query, setQuery] = useState('');
  const [removing, setRemoving] = useState<FavoriteFoodItem | null>(null);
  const reorder = useReorder<HTMLUListElement>(
    favorites.map((f) => f.id),
    onReorder
  );

  const text = query.trim().toLowerCase();
  const shown = text
    ? favorites.filter((f) => f.foodDisplayName.toLowerCase().includes(text))
    : favorites;

  return (
    <Sheet title="Favorites" onClose={onClose}>
      <SheetBody>
        {favorites.length > 0 && (
          <>
            <SearchField
              value={query}
              onChange={setQuery}
              placeholder="Find a favorite"
              aria-label="Find a favorite"
            />
            <p className="mb-1 mt-2.5 text-pretty text-meta text-ink-muted">
              Tap to log.{' '}
              <span className="hidden pointer-coarse:inline">
                Swipe right to edit, left to remove.{' '}
              </span>
              Drag to set the order of the quick row.
            </p>
          </>
        )}

        {shown.length === 0 ? (
          <p className="px-2 py-3.5 text-ink-muted">
            {text
              ? 'No favorite matches that.'
              : 'No favorites yet. Add one here, or tap the star on a food in your log.'}
          </p>
        ) : (
          <ul ref={reorder.listRef} className="relative">
            {shown.map((fav) => (
              <li
                key={fav.id}
                data-reorder-id={fav.id}
                style={reorder.getRowStyle(fav.id)}
                className={`relative ${
                  reorder.draggingId === fav.id
                    ? 'rounded-control shadow-pop'
                    : 'border-b border-line'
                }`}
              >
                <SwipeRow
                  onEdit={() => onEdit(fav)}
                  onDelete={() => setRemoving(fav)}
                  deleteLabel="Remove"
                  className={`flex items-center ${
                    reorder.draggingId === fav.id ? 'bg-surface' : 'bg-sheet'
                  }`}
                >
                  <IconButton
                    aria-label={`Edit ${fav.foodDisplayName}`}
                    onClick={() => onEdit(fav)}
                    className="-ml-3 focus-visible:-outline-offset-3"
                  >
                    <Pencil className="text-ink-muted" />
                  </IconButton>
                  <button
                    type="button"
                    onClick={() => onLog(fav)}
                    className="min-h-15 min-w-0 flex-1 break-words py-2 pl-1 text-left focus-visible:-outline-offset-3"
                  >
                    {fav.foodDisplayName}
                    <span className="block text-note text-ink-muted">
                      {formatNumber(fav.netCarbsGrams)}g net carbs,{' '}
                      {formatNumber(fav.calories)} cal
                    </span>
                  </button>
                  {!text && (
                    <button
                      type="button"
                      data-no-swipe
                      aria-label={`Move ${fav.foodDisplayName}. Use the up and down arrow keys.`}
                      className="-mr-3 grid h-15 w-12 shrink-0 cursor-grab touch-none place-items-center text-ink-muted focus-visible:-outline-offset-3 active:cursor-grabbing"
                      {...reorder.getHandleProps(fav.id)}
                    >
                      <Equal />
                    </button>
                  )}
                </SwipeRow>
              </li>
            ))}
          </ul>
        )}
        <p role="status" className="sr-only">
          {reorder.announcement}
        </p>

        <div className="mt-4 grid grid-cols-2 gap-2.5">
          <Button variant="secondary" onClick={onCreate}>
            New favorite
          </Button>
          <Button variant="secondary" onClick={onManualEntry}>
            Enter by hand
          </Button>
        </div>
      </SheetBody>

      {removing && (
        <RemoveFavoriteSheet
          favorite={removing}
          onConfirm={() => {
            onRemove(removing.id);
            setRemoving(null);
          }}
          onClose={() => setRemoving(null)}
        />
      )}
    </Sheet>
  );
}
