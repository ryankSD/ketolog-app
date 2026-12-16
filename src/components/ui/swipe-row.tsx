'use client';

import type { ReactNode } from 'react';
import { Pencil, Trash2 } from 'lucide-react';
import { useSwipe } from '@/hooks/use-swipe';

interface SwipeRowProps {
  onEdit: () => void;
  onDelete: () => void;
  /** "Delete", or "Remove" when only a shortcut goes away */
  deleteLabel?: string;
  disabled?: boolean;
  className?: string;
  children: ReactNode;
}

const TRAY =
  'absolute inset-0 hidden items-center gap-2 px-4 text-meta font-semibold opacity-70 group-data-armed/swipe:opacity-100';
const ICON =
  'transition-transform duration-150 group-data-armed/swipe:scale-125';

/**
 * A row that edits when swiped right and deletes when swiped left. The row
 * needs its own buttons for both, for anyone not using touch.
 */
export function SwipeRow({
  onEdit,
  onDelete,
  deleteLabel = 'Delete',
  disabled,
  className = '',
  children,
}: SwipeRowProps) {
  const { rootRef, surfaceRef, handlers } = useSwipe({
    onSwipeLeft: onDelete,
    onSwipeRight: onEdit,
    disabled,
  });

  return (
    <div
      ref={rootRef}
      className="group/swipe relative overflow-hidden rounded-[inherit] data-[swipe=left]:bg-over data-[swipe=right]:bg-accent"
    >
      <div
        aria-hidden="true"
        className={`${TRAY} text-on-accent group-data-[swipe=right]/swipe:flex`}
      >
        <Pencil className={ICON} />
        Edit
      </div>
      <div
        aria-hidden="true"
        className={`${TRAY} justify-end text-on-water group-data-[swipe=left]/swipe:flex`}
      >
        {deleteLabel}
        <Trash2 className={ICON} />
      </div>
      <div
        ref={surfaceRef}
        className={`relative touch-pan-y ${className}`}
        {...handlers}
      >
        {children}
      </div>
    </div>
  );
}
