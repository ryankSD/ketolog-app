'use client';

import { useState } from 'react';
import { ChevronRight, Equal } from 'lucide-react';
import { useReorder } from '@/hooks/use-reorder';
import { formatNumber } from '@/lib/client-utils';
import type { FavoriteFoodItem } from '@/lib/types';
import { Button } from './ui/button';
import { SearchField } from './ui/field';
import { Sheet, SheetBody } from './ui/sheet';

interface FavoritesSheetProps {
  favorites: FavoriteFoodItem[];
  onClose: () => void;
  onLog: (favorite: FavoriteFoodItem) => void;
  onEdit: (favorite: FavoriteFoodItem) => void;
  onReorder: (ids: string[]) => void;
  onCreate: () => void;
  onManualEntry: () => void;
}

/** Every favorite: find one, log it, or change the order of the quick row. */
export function FavoritesSheet({
  favorites,
  onClose,
  onLog,
  onEdit,
  onReorder,
  onCreate,
  onManualEntry,
}: FavoritesSheetProps) {
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState(false);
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
            <div className="mt-1 flex items-center justify-between gap-3">
              <p className="text-pretty text-meta text-ink-muted">
                {editing
                  ? 'Tap a favorite to change or remove it.'
                  : 'Tap to log. Drag to set the order of the quick row.'}
              </p>
              <button
                type="button"
                onClick={() => setEditing(!editing)}
                className="-mr-2 min-h-12 shrink-0 rounded-control px-2 text-meta font-semibold text-accent"
              >
                {editing ? 'Done' : 'Edit'}
              </button>
            </div>
          </>
        )}

        {shown.length === 0 ? (
          <p className="px-2 py-3.5 text-ink-muted">
            {text
              ? 'No favorite matches that.'
              : 'No favorites yet. Add one here, or tap a food in your log.'}
          </p>
        ) : (
          <ul ref={reorder.listRef} className="relative">
            {shown.map((fav) => (
              <li
                key={fav.id}
                data-reorder-id={fav.id}
                style={reorder.getRowStyle(fav.id)}
                className={`relative flex items-center border-b ${
                  reorder.draggingId === fav.id
                    ? 'rounded-control border-transparent bg-surface shadow-pop'
                    : 'border-line bg-sheet'
                }`}
              >
                <button
                  type="button"
                  onClick={() => (editing ? onEdit(fav) : onLog(fav))}
                  className="min-h-15 min-w-0 flex-1 break-words py-2 text-left focus-visible:-outline-offset-3"
                >
                  {fav.foodDisplayName}
                  <span className="block text-note text-ink-muted">
                    {formatNumber(fav.netCarbsGrams)}g net carbs,{' '}
                    {formatNumber(fav.calories)} cal
                  </span>
                </button>
                {editing && (
                  <ChevronRight aria-hidden="true" className="text-ink-muted" />
                )}
                {!editing && !text && (
                  <button
                    type="button"
                    aria-label={`Move ${fav.foodDisplayName}. Use the up and down arrow keys.`}
                    className="-mr-3 grid h-15 w-12 shrink-0 cursor-grab touch-none place-items-center text-ink-muted active:cursor-grabbing"
                    {...reorder.getHandleProps(fav.id)}
                  >
                    <Equal />
                  </button>
                )}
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
    </Sheet>
  );
}
