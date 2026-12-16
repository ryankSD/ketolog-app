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
import { Button, IconButton } from './ui/button';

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
    <div className="mb-2 overflow-hidden rounded-xl border border-line/90 bg-surface/75">
      <button
        type="button"
        onClick={() => setExpanded((open) => !open)}
        aria-expanded={expanded}
        className="flex min-h-11 w-full items-center justify-between px-3 text-left transition hover:bg-raised/60"
      >
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-soft">
          <Star
            className={`h-3.5 w-3.5 ${
              favorites.length > 0
                ? 'fill-accent-bright text-accent-bright'
                : 'text-ink-subtle'
            }`}
          />
          Favorites &amp; Quick Add
          <span className="rounded-full bg-raised px-1.5 py-0.5 text-caption font-semibold tabular-nums text-ink-muted">
            {favorites.length}
          </span>
        </span>
        <span className="inline-flex items-center gap-1 text-caption text-ink-subtle">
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
        <div className="border-t border-line/80 p-2">
          {/* Quick manual actions */}
          <div className="mb-2 flex items-center gap-1.5">
            <Button
              variant="secondary"
              size="sm"
              className="flex-1"
              onClick={onManualEntry}
              disabled={quickLoggingId !== null}
            >
              <Plus className="h-3.5 w-3.5 text-accent-bright" />
              Manual Log
            </Button>
            <Button
              variant="secondary"
              size="sm"
              className="flex-1"
              onClick={onCreateFavorite}
              disabled={quickLoggingId !== null}
            >
              <Star className="h-3.5 w-3.5 text-accent-bright" />
              New Favorite
            </Button>
          </div>

          {favorites.length === 0 ? (
            <p className="px-1.5 py-1.5 text-center text-caption text-ink-subtle">
              No favorites saved yet. Tap <span className="text-ink-soft">New Favorite</span>,
              star any logged meal, or toggle <span className="text-ink-soft">Save to Favorites</span> on entry.
            </p>
          ) : (
            <ul className="max-h-52 space-y-1.5 overflow-y-auto overscroll-contain pr-0.5">
              {favorites.map((fav) => {
                const isLogging = quickLoggingId === fav.id;
                const isBusy = quickLoggingId !== null;

                return (
                  <li
                    key={fav.id}
                    className="flex items-center justify-between gap-1.5 rounded-lg border border-line/90 bg-canvas/70 py-1 pl-2.5 pr-0.5 transition hover:border-line-strong"
                  >
                    <button
                      type="button"
                      onClick={() => onEditFavorite(fav)}
                      disabled={isBusy}
                      title="Edit favorite (affects future entries only)"
                      className="min-h-11 min-w-0 flex-1 text-left disabled:opacity-50"
                    >
                      <p className="truncate text-xs font-medium text-ink">
                        {fav.foodDisplayName}
                      </p>
                      <p className="mt-0.5 truncate text-caption tabular-nums text-ink-muted">
                        {formatNumber(fav.calories)} kcal ·{' '}
                        {formatNumber(fav.totalFatGrams)}g F ·{' '}
                        {formatNumber(fav.proteinGrams)}g P ·{' '}
                        <span className="text-accent-bright">
                          {formatNumber(fav.netCarbsGrams)}g NC
                        </span>
                      </p>
                    </button>

                    <div className="flex shrink-0 items-center">
                      <Button
                        variant="soft"
                        size="sm"
                        onClick={() => onQuickLog(fav)}
                        disabled={isBusy || !authenticated}
                        aria-label={`Quick log ${fav.foodDisplayName}`}
                      >
                        {isLogging ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <>
                            <Plus className="h-4 w-4" />
                            Add
                          </>
                        )}
                      </Button>
                      <IconButton
                        size="compact"
                        onClick={() => onEditFavorite(fav)}
                        disabled={isBusy}
                        aria-label={`Edit favorite ${fav.foodDisplayName}`}
                      >
                        <Pencil className="h-4 w-4" />
                      </IconButton>
                      <IconButton
                        size="compact"
                        tone="danger"
                        onClick={() => onRemoveFavorite(fav.id)}
                        disabled={isBusy}
                        aria-label={`Remove ${fav.foodDisplayName} from favorites`}
                      >
                        <X className="h-4 w-4" />
                      </IconButton>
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
