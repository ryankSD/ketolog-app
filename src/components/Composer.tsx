'use client';

import {
  useRef,
  useState,
  type ChangeEvent,
  type KeyboardEvent,
} from 'react';
import {
  ArrowUp,
  Camera,
  FileText,
  Image as ImageIcon,
  Loader2,
  Plus,
  X,
} from 'lucide-react';
import { useAutoGrow } from '@/hooks/use-auto-grow';
import { useDismissable } from '@/hooks/use-dismissable';
import { useParsingStatus } from '@/hooks/use-parsing-status';
import type { MediaAttachment } from '@/lib/types';
import { RecipeIcon } from './recipes/RecipeIcon';

interface ComposerProps {
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  placeholder: string;
  attachments: MediaAttachment[];
  onAddPhotos: (files: FileList) => void;
  onRemoveAttachment: (id: string) => void;
  onOpenRecipes: () => void;
  onCreateRecipe: () => void;
  parsing: boolean;
  processingPhoto: boolean;
}

const MENU_ITEM =
  'flex min-h-14 w-full items-center gap-3.5 rounded-control px-3.5 font-semibold hover:bg-surface active:bg-surface [&>svg]:text-accent';

function ParsingStatus({ attachments }: { attachments: MediaAttachment[] }) {
  const { text, seconds } = useParsingStatus(attachments);
  return (
    <div className="mb-2.5 overflow-hidden rounded-control bg-surface">
      <div className="h-1 overflow-hidden">
        <div className="h-full w-1/3 animate-progress-slide rounded-full bg-accent" />
      </div>
      <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-meta">
        <span role="status" className="min-w-0">
          {text}
        </span>
        <span className="shrink-0 text-ink-muted">{seconds}s</span>
      </div>
    </div>
  );
}

function Attachment({
  attachment,
  disabled,
  onRemove,
}: {
  attachment: MediaAttachment;
  disabled: boolean;
  onRemove: () => void;
}) {
  const removeButton = (
    <button
      type="button"
      onClick={onRemove}
      disabled={disabled}
      aria-label={`Remove ${attachment.name}`}
      className="grid h-12 w-12 shrink-0 place-items-center disabled:opacity-50"
    >
      <X className="h-5 w-5" />
    </button>
  );

  if (attachment.kind === 'image' && attachment.previewUrl) {
    return (
      <div className="flex h-18 items-center rounded-tile bg-surface">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={attachment.previewUrl}
          alt={attachment.name}
          className="h-18 w-18 rounded-tile object-cover"
        />
        {removeButton}
      </div>
    );
  }
  return (
    <div className="flex max-w-full items-center rounded-tile bg-surface pl-3.5 text-meta font-semibold">
      <FileText className="h-5 w-5 text-accent" aria-hidden="true" />
      <span className="ml-2 truncate">{attachment.name}</span>
      {removeButton}
    </div>
  );
}

/** Describes a meal in words, with photos or a recipe if needed. */
export function Composer({
  value,
  onChange,
  onSubmit,
  placeholder,
  attachments,
  onAddPhotos,
  onRemoveAttachment,
  onOpenRecipes,
  onCreateRecipe,
  parsing,
  processingPhoto,
}: ComposerProps) {
  const textRef = useAutoGrow(value);
  const cameraRef = useRef<HTMLInputElement>(null);
  const galleryRef = useRef<HTMLInputElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useDismissable<HTMLDivElement>(menuOpen, () =>
    setMenuOpen(false)
  );

  const hasContent = value.trim().length > 0 || attachments.length > 0;
  const canSubmit = hasContent && !parsing && !processingPhoto;

  const submit = () => {
    if (!canSubmit) return;
    textRef.current?.blur();
    onSubmit();
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      submit();
    }
  };

  const handleFiles = (e: ChangeEvent<HTMLInputElement>) => {
    if (e.target.files?.length) onAddPhotos(e.target.files);
    // Reset so choosing the same photo again still counts as a change
    e.target.value = '';
  };

  const choose = (action: () => void) => () => {
    setMenuOpen(false);
    action();
  };

  return (
    <div className="mx-3 mt-2.5 wide:mx-6">
      <input
        ref={cameraRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handleFiles}
        hidden
      />
      <input
        ref={galleryRef}
        type="file"
        accept="image/*"
        multiple
        onChange={handleFiles}
        hidden
      />

      {parsing && <ParsingStatus attachments={attachments} />}

      {(attachments.length > 0 || processingPhoto) && (
        <div className="mb-2.5 flex flex-wrap items-center gap-2">
          {attachments.map((attachment) => (
            <Attachment
              key={attachment.id}
              attachment={attachment}
              disabled={parsing}
              onRemove={() => onRemoveAttachment(attachment.id)}
            />
          ))}
          {processingPhoto && (
            <p
              role="status"
              className="flex min-h-12 items-center gap-2 px-2 text-meta text-ink-muted"
            >
              <Loader2 className="h-5 w-5 animate-spin" />
              Preparing photo…
            </p>
          )}
        </div>
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
        className="relative flex items-end rounded-panel border-[1.5px] border-line bg-field p-0.75 focus-within:border-accent"
      >
        <div ref={menuRef} className="shrink-0">
          {menuOpen && (
            <div
              id="composer-menu"
              className="absolute -left-0.5 bottom-[calc(100%+8px)] w-64 origin-bottom-left animate-pop rounded-panel border-[1.5px] border-line bg-sheet p-1.5 shadow-pop"
            >
              <button
                type="button"
                onClick={choose(() => cameraRef.current?.click())}
                className={MENU_ITEM}
              >
                <Camera />
                Camera
              </button>
              <button
                type="button"
                onClick={choose(() => galleryRef.current?.click())}
                className={MENU_ITEM}
              >
                <ImageIcon />
                Gallery
              </button>
              <button
                type="button"
                onClick={choose(onOpenRecipes)}
                className={MENU_ITEM}
              >
                <FileText />
                Recipe from Drive
              </button>
              <button
                type="button"
                onClick={choose(onCreateRecipe)}
                className={MENU_ITEM}
              >
                <RecipeIcon />
                Create a recipe
              </button>
            </div>
          )}
          <button
            type="button"
            onClick={() => setMenuOpen(!menuOpen)}
            disabled={parsing}
            aria-label="Add a photo or recipe"
            aria-expanded={menuOpen}
            aria-controls="composer-menu"
            className="grid h-12 w-12 place-items-center rounded-tile text-accent disabled:opacity-50"
          >
            <Plus
              className={`transition-transform duration-250 ease-settle ${menuOpen ? 'rotate-45' : ''}`}
            />
          </button>
        </div>

        <textarea
          ref={textRef}
          rows={1}
          enterKeyHint="send"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={handleKeyDown}
          readOnly={parsing}
          placeholder={placeholder}
          aria-label={placeholder}
          className="h-12 min-w-0 flex-1 resize-none bg-transparent px-1.5 py-3 text-body leading-6 outline-none"
        />

        {hasContent && (
          <button
            type="submit"
            disabled={!canSubmit}
            aria-label="Review meal"
            className="grid h-12 w-12 shrink-0 place-items-center rounded-tile bg-accent text-on-accent transition duration-150 active:scale-95 disabled:opacity-60"
          >
            {parsing ? <Loader2 className="animate-spin" /> : <ArrowUp />}
          </button>
        )}
      </form>
    </div>
  );
}
