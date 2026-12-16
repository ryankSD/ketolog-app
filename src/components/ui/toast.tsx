import type { Toast as ToastState } from '@/hooks/use-toast';

/** A short confirmation above the bottom area, with Undo when there is one. */
export function Toast({
  toast,
  onDismiss,
}: {
  toast: ToastState;
  onDismiss: () => void;
}) {
  return (
    <div
      role="status"
      className={`fixed bottom-[calc(var(--dock-h)+12px)] left-1/2 z-9 flex min-h-13 w-max max-w-[calc(100%-24px)] -translate-x-1/2 items-center gap-3.5 rounded-control bg-ink px-4.5 text-control text-canvas transition-all duration-250 wide:left-auto wide:right-6 wide:translate-x-0 ${
        toast.open ? '' : 'invisible translate-y-3 opacity-0'
      }`}
    >
      <span>{toast.text}</span>
      {toast.undo && (
        <button
          type="button"
          onClick={() => {
            toast.undo?.();
            onDismiss();
          }}
          className="-mr-2 min-h-12 min-w-12 font-bold underline underline-offset-3 focus-visible:outline-canvas focus-visible:-outline-offset-3"
        >
          Undo
        </button>
      )}
    </div>
  );
}
