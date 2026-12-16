import { Button } from './button';
import { Sheet, SheetBody } from './sheet';

interface ConfirmSheetProps {
  title: string;
  description: string;
  confirmLabel: string;
  onConfirm: () => void;
  onClose: () => void;
}

/** Asks before something is deleted. */
export function ConfirmSheet({
  title,
  description,
  confirmLabel,
  onConfirm,
  onClose,
}: ConfirmSheetProps) {
  return (
    <Sheet title={title} description={description} onClose={onClose}>
      <SheetBody>
        <div className="mt-3 grid grid-cols-2 gap-2.5">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="danger" onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </div>
      </SheetBody>
    </Sheet>
  );
}
