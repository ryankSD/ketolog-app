import type { FavoriteFoodItem } from '@/lib/types';
import { ConfirmSheet } from './ui/confirm-sheet';

/** Asks before a favorite is removed. */
export function RemoveFavoriteSheet({
  favorite,
  onConfirm,
  onClose,
}: {
  favorite: FavoriteFoodItem;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <ConfirmSheet
      title="Remove this favorite?"
      description={`${favorite.foodDisplayName}. Foods you already logged stay as they are.`}
      confirmLabel="Remove"
      onConfirm={onConfirm}
      onClose={onClose}
    />
  );
}
