'use client';

import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import {
  ArrowUp,
  Camera,
  ChevronDown,
  Loader2,
  MessageCircle,
  X,
} from 'lucide-react';
import { useAutoGrow } from '@/hooks/use-auto-grow';
import { useDismissable } from '@/hooks/use-dismissable';
import type {
  ChatMessage,
  RecipeChat as RecipeChatState,
} from '@/hooks/use-recipe-chat';
import { formatNumber } from '@/lib/client-utils';
import type { RecipeOption } from '@/lib/recipe-draft';
import { Button, IconButton } from '../ui/button';
import { Notice } from '../ui/notice';

function Options({
  options,
  chat,
  onPick,
}: {
  options: RecipeOption[];
  chat: RecipeChatState;
  onPick: (option: RecipeOption) => void;
}) {
  return (
    <div className="mt-2 grid gap-1.5">
      {options.map((option, i) => {
        const netCarbs = chat.previewOption(option);
        return (
          <button
            key={i}
            type="button"
            disabled={chat.sending}
            onClick={() => onPick(option)}
            className="flex min-h-13 items-center gap-3 rounded-control border-[1.5px] border-line bg-field px-3.5 py-1.5 text-left transition duration-150 active:scale-[0.98] disabled:opacity-50"
          >
            <span className="min-w-0 flex-1 font-semibold">{option.label}</span>
            <span className="shrink-0 text-right text-meta">
              {netCarbs === null ? (
                <span className="text-ink-muted">
                  {chat.lookingUp.size > 0 ? 'Looking up…' : 'No data yet'}
                </span>
              ) : (
                <>
                  <b>{formatNumber(netCarbs)}g</b>{' '}
                  <span className="text-ink-muted">net carbs</span>
                </>
              )}
            </span>
          </button>
        );
      })}
      <p className="text-meta text-ink-muted">
        Per serving. Nothing changes until you pick one.
      </p>
    </div>
  );
}

function Message({
  message,
  chat,
  onPick,
  onRemember,
}: {
  message: ChatMessage;
  chat: RecipeChatState;
  onPick: (option: RecipeOption) => void;
  onRemember: (preference: string) => void;
}) {
  if (message.from === 'you') {
    return (
      <li className="ml-10 w-fit max-w-[85%] justify-self-end whitespace-pre-wrap break-words rounded-panel bg-selected px-3.5 py-2">
        {message.text}
      </li>
    );
  }
  return (
    <li className="break-words">
      {message.text && <p className="whitespace-pre-wrap">{message.text}</p>}
      {message.preference && (
        <div className="mt-2 rounded-control bg-surface p-3 text-meta">
          <p>
            Remember “{message.preference}” for every recipe? It goes in your
            food preferences in Settings.
          </p>
          <div className="mt-2 flex gap-2">
            <Button
              size="sm"
              onClick={() => {
                onRemember(message.preference!);
                chat.dismissPreference(message.id);
              }}
            >
              Remember
            </Button>
            <Button
              size="sm"
              variant="on-surface"
              onClick={() => chat.dismissPreference(message.id)}
            >
              Not now
            </Button>
          </div>
        </div>
      )}
      {message.options && message.options.length > 0 && (
        <Options options={message.options} chat={chat} onPick={onPick} />
      )}
      {message.isChange && (
        <Button size="sm" variant="secondary" className="mt-2" onClick={chat.undo}>
          Undo
        </Button>
      )}
    </li>
  );
}

/** Asks for a photo of a label that couldn't be found. */
function LabelRequest({
  name,
  onPhoto,
  onSkip,
}: {
  name: string;
  onPhoto: (photo: File) => void;
  onSkip: () => void;
}) {
  const photoRef = useRef<HTMLInputElement>(null);
  return (
    <div
      role="status"
      className="mb-2.5 rounded-control bg-selected pb-2.5 pl-3.5 pr-1.5 text-meta"
    >
      <div className="flex items-start justify-between gap-1">
        <p className="min-w-0 break-words py-3">
          I couldn’t find a label for the <b>{name}</b>. If it’s nearby, can you
          take a photo of it?
        </p>
        <IconButton aria-label={`Skip the label for ${name}`} onClick={onSkip}>
          <X />
        </IconButton>
      </div>
      <input
        ref={photoRef}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          const photo = e.target.files?.[0];
          e.target.value = '';
          if (photo) onPhoto(photo);
        }}
      />
      <Button size="sm" onClick={() => photoRef.current?.click()}>
        <Camera />
        Take a photo
      </Button>
    </div>
  );
}

/**
 * The conversation, pinned to the bottom. It opens over the recipe for
 * questions and answers, and folds down to the latest change when the recipe
 * is what matters.
 */
export function RecipeChat({
  chat,
  onLabelPhoto,
  onRememberPreference,
}: {
  chat: RecipeChatState;
  onLabelPhoto: (ingredientId: string, photo: File) => void;
  onRememberPreference: (preference: string) => void;
}) {
  const { recipe, messages, sending, error, needsLabel } = chat;
  const [text, setText] = useState('');
  const [open, setOpen] = useState(false);
  const textRef = useAutoGrow(text);
  const listRef = useRef<HTMLOListElement>(null);
  const panelRef = useDismissable<HTMLDivElement>(open, () => setOpen(false));

  const latest = messages[messages.length - 1];
  const latestId = latest?.id;

  // A change shows on the recipe itself, so get out of its way. An answer is
  // only here, so show it
  useEffect(() => {
    if (!latest || latest.from === 'you') return;
    if (latest.preference) setOpen(true);
    else if (latest.isChange !== undefined) setOpen(false);
    else if (latest.options) setOpen(true);
    // Only when a message arrives, not when it loses its buttons
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [latestId]);

  useEffect(() => {
    const list = listRef.current;
    if (open && list) list.scrollTop = list.scrollHeight;
  }, [open, latestId, sending]);

  const submit = async () => {
    const message = text.trim();
    if (!message || sending) return;
    textRef.current?.blur();
    setText('');
    setOpen(true);
    // Put back if it wasn't answered, unless something new was typed
    if (!(await chat.send(message))) setText((now) => now || message);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      void submit();
    }
  };

  const placeholder = recipe ? 'Ask or change something' : 'What do you have?';

  return (
    <div ref={panelRef} className="mx-auto max-w-3xl px-3">
      {open && messages.length > 0 && (
        <section aria-label="Conversation" className="animate-rise">
          <div className="flex items-center justify-between pl-2">
            <h2 className="text-meta font-semibold">Conversation</h2>
            <IconButton
              aria-label="Hide conversation"
              onClick={() => setOpen(false)}
            >
              <ChevronDown />
            </IconButton>
          </div>
          <ol
            ref={listRef}
            data-scroll-area
            aria-live="polite"
            className="grid max-h-[42dvh] gap-3.5 overflow-y-auto overscroll-contain px-2 pb-3"
          >
            {messages.map((message) => (
              <Message
                key={message.id}
                message={message}
                chat={chat}
                onPick={chat.pickOption}
                onRemember={onRememberPreference}
              />
            ))}
            {sending && (
              <li className="flex items-center gap-2 text-ink-muted">
                <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
                Thinking…
              </li>
            )}
          </ol>
        </section>
      )}

      {!open && latest && (
        <div
          role="status"
          className="mb-2.5 flex min-h-13 items-center gap-1 rounded-control bg-selected pr-1.5"
        >
          <button
            type="button"
            aria-label={`Show conversation. Latest: ${latest.text || 'a preference to remember'}`}
            onClick={() => setOpen(true)}
            className="flex min-h-13 min-w-0 flex-1 items-center gap-2.5 rounded-control py-2 pl-3.5 text-left text-meta"
          >
            {sending ? (
              <Loader2 className="h-5 w-5 animate-spin" />
            ) : (
              <MessageCircle className="h-5 w-5 text-accent" />
            )}
            <span className="line-clamp-4 min-w-0 flex-1 break-words">
              {sending ? 'Thinking…' : latest.text || 'Remember this preference?'}
            </span>
          </button>
          {latest.isChange && (
            <button
              type="button"
              onClick={chat.undo}
              className="min-h-12 min-w-14 shrink-0 rounded-control font-bold text-accent active:bg-ink/12"
            >
              Undo
            </button>
          )}
        </div>
      )}

      {needsLabel && !sending && (
        <LabelRequest
          key={needsLabel.id}
          name={needsLabel.name}
          onPhoto={(photo) => onLabelPhoto(needsLabel.id, photo)}
          onSkip={() => chat.skipLabel(needsLabel.name)}
        />
      )}

      {error && <Notice className="mb-2.5">{error}</Notice>}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
        className="flex items-end rounded-panel border-[1.5px] border-line bg-field p-0.75 pl-2 focus-within:border-accent"
      >
        <textarea
          ref={textRef}
          rows={1}
          enterKeyHint="send"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          aria-label={placeholder}
          className="h-12 min-w-0 flex-1 resize-none bg-transparent px-1.5 py-3 text-body leading-6 outline-none"
        />
        {text.trim() && (
          <button
            type="submit"
            disabled={sending}
            aria-label="Send"
            className="grid h-12 w-12 shrink-0 place-items-center rounded-tile bg-accent text-on-accent transition duration-150 active:scale-95 disabled:opacity-60"
          >
            <ArrowUp />
          </button>
        )}
      </form>
    </div>
  );
}
