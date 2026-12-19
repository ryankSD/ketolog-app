import type { KeyboardEvent } from 'react';
import { ArrowUp } from 'lucide-react';
import { useAutoGrow } from '@/hooks/use-auto-grow';

/** A text box that grows with what is typed, with a button to send it. */
export function MessageBox({
  value,
  onChange,
  onSend,
  placeholder,
  sendLabel = 'Send',
  sending = false,
}: {
  value: string;
  onChange: (value: string) => void;
  onSend: () => void;
  placeholder: string;
  sendLabel?: string;
  /** An answer is on its way, so nothing more can be sent yet */
  sending?: boolean;
}) {
  const textRef = useAutoGrow(value);

  const send = () => {
    if (!value.trim() || sending) return;
    textRef.current?.blur();
    onSend();
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      send();
    }
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        send();
      }}
      className="flex items-end rounded-panel border-[1.5px] border-line bg-field p-0.75 pl-2 focus-within:border-accent"
    >
      <textarea
        ref={textRef}
        rows={1}
        enterKeyHint="send"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={handleKeyDown}
        placeholder={placeholder}
        aria-label={placeholder}
        className="h-12 min-w-0 flex-1 resize-none bg-transparent px-1.5 py-3 text-body leading-6 outline-none"
      />
      {value.trim() && (
        <button
          type="submit"
          disabled={sending}
          aria-label={sendLabel}
          className="grid h-12 w-12 shrink-0 place-items-center rounded-tile bg-accent text-on-accent transition duration-150 active:scale-95 disabled:opacity-60"
        >
          <ArrowUp />
        </button>
      )}
    </form>
  );
}
