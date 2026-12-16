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
  icon?: ReactNode;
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
  icon,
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
      className="fixed inset-x-0 bottom-0 top-auto m-0 mx-auto max-h-[90dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-2xl border border-line bg-canvas text-ink shadow-2xl backdrop:bg-black/75 backdrop:backdrop-blur-sm open:flex sm:bottom-auto sm:top-1/2 sm:-translate-y-1/2 sm:rounded-2xl"
    >
      <div className="flex shrink-0 items-center gap-2 border-b border-line py-2 pl-4 pr-2">
        {onBack ? (
          <IconButton aria-label="Back" onClick={onBack} className="-ml-3">
            <ArrowLeft className="h-5 w-5" />
          </IconButton>
        ) : (
          icon && (
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent/15 text-accent-bright">
              {icon}
            </div>
          )
        )}
        <div className="min-w-0 flex-1">
          <h2 id={titleId} className="text-base font-semibold text-ink">
            {title}
          </h2>
          {description && (
            <p className="text-xs text-ink-muted">{description}</p>
          )}
        </div>
        <IconButton aria-label="Close" onClick={onClose} disabled={locked}>
          <X className="h-5 w-5" />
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
      className={`min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 ${className}`}
    >
      {children}
    </div>
  );
}

/** Actions that stay visible at the bottom of a sheet. */
export function SheetFooter({ children }: { children: ReactNode }) {
  return (
    <div className="flex shrink-0 items-center justify-end gap-2 border-t border-line bg-canvas px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
      {children}
    </div>
  );
}
