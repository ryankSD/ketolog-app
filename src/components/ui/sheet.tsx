'use client';

import {
  useEffect,
  useId,
  useRef,
  type ReactNode,
  type SyntheticEvent,
} from 'react';
import { ArrowLeft, X } from 'lucide-react';
import { IconButton } from './button';

interface SheetProps {
  title: string;
  description?: string;
  onClose: () => void;
  /** Set while showing a step inside the sheet, so Back returns from it first */
  onBack?: () => void;
  /** True while closing would lose work in progress, such as a save */
  locked?: boolean;
  children: ReactNode;
}

/**
 * The one modal in the app: a sheet from the bottom of the phone, centered on
 * wider screens. Render it only while it should be open.
 *
 * Built on the native dialog, which keeps focus inside and turns Escape and
 * the Android Back button or gesture into a `cancel` event.
 */
export function Sheet({
  title,
  description,
  onClose,
  onBack,
  locked = false,
  children,
}: SheetProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  const dismiss = () => {
    if (locked) return;
    (onBack ?? onClose)();
  };

  const handleCancel = (e: SyntheticEvent<HTMLDialogElement>) => {
    if (e.target !== e.currentTarget) return;
    // The parent decides whether to close by no longer rendering the sheet
    e.preventDefault();
    dismiss();
  };

  // Browsers may close a dialog without asking if Back is pressed repeatedly.
  // Treat it as a normal dismissal, and reopen if the sheet should still show.
  const handleClose = () => {
    const dialog = ref.current;
    if (!dialog || dialog.open) return;
    dismiss();
    window.setTimeout(() => {
      if (dialog.isConnected && !dialog.open) dialog.showModal();
    }, 0);
  };

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={handleCancel}
      onClose={handleClose}
      className="fixed inset-x-0 bottom-0 top-auto m-0 mx-auto max-h-[88dvh] w-full max-w-140 flex-col overflow-hidden rounded-t-sheet bg-sheet text-ink backdrop:bg-scrim open:flex open:animate-rise wide:bottom-auto wide:top-1/2 wide:-translate-y-1/2 wide:rounded-sheet wide:open:animate-none"
    >
      <div className="flex shrink-0 items-center gap-2 pb-1.5 pl-5 pr-2 pt-3">
        {onBack && (
          <IconButton aria-label="Back" onClick={onBack} className="-ml-3">
            <ArrowLeft />
          </IconButton>
        )}
        <div className="min-w-0 flex-1">
          <h2
            id={titleId}
            className="text-balance break-words text-heading font-bold leading-tight"
          >
            {title}
          </h2>
          {description && (
            <p className="mt-0.5 text-meta text-ink-muted">{description}</p>
          )}
        </div>
        <IconButton
          aria-label="Close"
          onClick={onClose}
          disabled={locked}
          className="self-start"
        >
          <X />
        </IconButton>
      </div>
      {children}
    </dialog>
  );
}

/** The scrolling part of a sheet. */
export function SheetBody({
  className = '',
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      data-scroll-area
      className={`min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-[calc(16px+var(--safe-b))] pt-1 ${className}`}
    >
      {children}
    </div>
  );
}

/** Actions that stay visible at the bottom of a sheet. */
export function SheetFooter({ children }: { children: ReactNode }) {
  return (
    <div className="flex shrink-0 items-center justify-end gap-2 border-t border-line px-5 pb-[calc(12px+var(--safe-b))] pt-3">
      {children}
    </div>
  );
}
