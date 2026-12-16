import { Star } from 'lucide-react';
import { formatNumber } from '@/lib/client-utils';
import type { FavoriteFoodItem } from '@/lib/types';

interface QuickFavoritesProps {
  favorites: FavoriteFoodItem[];
  onLog: (favorite: FavoriteFoodItem) => void;
  onOpenAll: () => void;
}

/** One tap logs a favorite. The star opens all of them. */
export function QuickFavorites({
  favorites,
  onLog,
  onOpenAll,
}: QuickFavoritesProps) {
  return (
    <div className="flex gap-2 pl-3 wide:pl-6">
      <button
        type="button"
        onClick={onOpenAll}
        aria-label="All favorites"
        className="grid h-13 w-13 shrink-0 place-items-center rounded-tile bg-surface text-accent transition duration-150 active:scale-95"
      >
        <Star className="fill-current" />
      </button>
      {favorites.length === 0 ? (
        <p className="self-center pr-3 text-meta text-ink-muted">
          Favorites you add appear here, ready to log in one tap.
        </p>
      ) : (
        <div
          role="group"
          aria-label="Log a favorite"
          className="flex gap-2 overflow-x-auto overscroll-x-contain rounded-l-tile pr-3 [scrollbar-width:none]"
        >
          {favorites.map((fav) => (
            <button
              key={fav.id}
              type="button"
              onClick={() => onLog(fav)}
              className="h-13 max-w-53 shrink-0 rounded-tile border-[1.5px] border-line bg-field px-3.5 text-left leading-[1.2] transition duration-120 focus-visible:-outline-offset-3 active:scale-95 active:bg-surface"
            >
              <span className="block truncate text-meta font-semibold">
                {fav.foodDisplayName}
              </span>
              <span className="mt-px block text-caption text-ink-muted">
                {formatNumber(fav.netCarbsGrams)}g net carbs
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
