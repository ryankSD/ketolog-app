'use client';

import { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Loader2,
  Pencil,
  Plus,
  Star,
  X,
} from 'lucide-react';
import { formatNumber } from '@/lib/client-utils';
import type { FavoriteFoodItem } from '@/lib/types';

interface FavoritesTrayProps {
  favorites: FavoriteFoodItem[];
  quickLoggingId: string | null;
  authenticated: boolean;
  onQuickLog: (favorite: FavoriteFoodItem) => void;
  onEditFavorite: (favorite: FavoriteFoodItem) => void;
  onCreateFavorite: () => void;
  onManualEntry: () => void;
  onRemoveFavorite: (id: string) => void;
}

export function FavoritesTray({
  favorites,
  quickLoggingId,
  authenticated,
  onQuickLog,
  onEditFavorite,
  onCreateFavorite,
  onManualEntry,
  onRemoveFavorite,
}: FavoritesTrayProps) {
  const [expanded, setExpanded] = useState(false);

  return (
    <div className="mb-2 overflow-hidden rounded-xl border border-zinc-800/90 bg-zinc-900/75">
      <button
        type="button"
        onClick={() => setExpanded((open) => !open)}
        aria-expanded={expanded}
        className="flex w-full items-center justify-between px-3 py-1.5 text-left transition hover:bg-zinc-800/60"
      >
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-300">
          <Star
            className={`h-3.5 w-3.5 ${
              favorites.length > 0
                ? 'fill-sky-400 text-sky-400'
                : 'text-zinc-500'
            }`}
          />
          Favorites &amp; Quick Add
          <span className="rounded-full bg-zinc-800 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-zinc-400">
            {favorites.length}
          </span>
        </span>
        <span className="inline-flex items-center gap-1 text-[11px] text-zinc-500">
          {expanded ? (
            <>
              Hide
              <ChevronDown className="h-3.5 w-3.5" />
            </>
          ) : (
            <>
              Open
              <ChevronUp className="h-3.5 w-3.5" />
            </>
          )}
        </span>
      </button>

      {expanded && (
        <div className="border-t border-zinc-800/80 p-2">
          {/* Quick manual actions */}
          <div className="mb-2 flex items-center gap-1.5">
            <button
              type="button"
              onClick={onManualEntry}
              disabled={quickLoggingId !== null}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-zinc-700/90 bg-zinc-950/80 px-2.5 py-1.5 text-xs font-medium text-zinc-200 transition hover:border-sky-500/50 hover:text-sky-300 active:scale-[0.99] disabled:opacity-40"
            >
              <Plus className="h-3.5 w-3.5 text-sky-400" />
              Manual Log
            </button>
            <button
              type="button"
              onClick={onCreateFavorite}
              disabled={quickLoggingId !== null}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-zinc-700/90 bg-zinc-950/80 px-2.5 py-1.5 text-xs font-medium text-zinc-200 transition hover:border-sky-500/50 hover:text-sky-300 active:scale-[0.99] disabled:opacity-40"
            >
              <Star className="h-3.5 w-3.5 text-sky-400" />
              New Favorite
            </button>
          </div>

          {favorites.length === 0 ? (
            <p className="px-1.5 py-1.5 text-center text-[11px] text-zinc-500">
              No favorites saved yet. Tap <span className="text-zinc-300">New Favorite</span>,
              star any logged meal, or toggle <span className="text-zinc-300">Save to Favorites</span> on entry.
            </p>
          ) : (
            <ul className="max-h-44 space-y-1.5 overflow-y-auto pr-0.5">
              {favorites.map((fav) => {
                const isLogging = quickLoggingId === fav.id;
                const isBusy = quickLoggingId !== null;

                return (
                  <li
                    key={fav.id}
                    className="flex items-center justify-between gap-1.5 rounded-lg border border-zinc-800/90 bg-zinc-950/70 px-2.5 py-1.5 transition hover:border-zinc-700"
                  >
                    <button
                      type="button"
                      onClick={() => onEditFavorite(fav)}
                      disabled={isBusy}
                      title="Edit favorite (affects future entries only)"
                      className="min-w-0 flex-1 text-left disabled:opacity-50"
                    >
                      <p className="truncate text-xs font-medium text-zinc-100">
                        {fav.foodDisplayName}
                      </p>
                      <p className="mt-0.5 truncate text-[10px] tabular-nums text-zinc-400">
                        {formatNumber(fav.calories)} kcal ·{' '}
                        {formatNumber(fav.totalFatGrams)}g F ·{' '}
                        {formatNumber(fav.proteinGrams)}g P ·{' '}
                        <span className="text-sky-400">
                          {formatNumber(fav.netCarbsGrams)}g NC
                        </span>
                      </p>
                    </button>

                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onQuickLog(fav)}
                        disabled={isBusy || !authenticated}
                        title={
                          authenticated
                            ? 'Log now to Google Health'
                            : 'Connect Google Health to quick-log'
                        }
                        aria-label={`Quick log ${fav.foodDisplayName}`}
                        className="inline-flex h-7 items-center gap-1 rounded-lg bg-sky-500/15 px-2 text-[11px] font-semibold text-sky-300 transition hover:bg-sky-500 hover:text-zinc-950 active:scale-95 disabled:opacity-40"
                      >
                        {isLogging ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <>
                            <Plus className="h-3 w-3 stroke-[2.5]" />
                            Add
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => onEditFavorite(fav)}
                        disabled={isBusy}
                        title="Edit favorite for future entries"
                        aria-label={`Edit favorite ${fav.foodDisplayName}`}
                        className="rounded-lg p-1 text-zinc-500 transition hover:bg-zinc-800 hover:text-zinc-100 disabled:opacity-40"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() => onRemoveFavorite(fav.id)}
                        disabled={isBusy}
                        title="Remove favorite"
                        aria-label={`Remove ${fav.foodDisplayName} from favorites`}
                        className="rounded-lg p-1 text-zinc-500 transition hover:bg-zinc-800 hover:text-rose-400 disabled:opacity-40"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
