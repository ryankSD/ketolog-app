'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUp,
  Camera,
  FileText,
  FolderOpen,
  Image as ImageIcon,
  Loader2,
  Sparkles,
  X,
} from 'lucide-react';
import type { FavoriteFoodItem, MediaAttachment } from '@/lib/types';
import { FavoritesTray } from './FavoritesTray';

interface ChatInputBarProps {
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  attachments: MediaAttachment[];
  onAddPhotoFiles: (files: FileList) => void;
  onRemoveAttachment: (id: string) => void;
  onOpenDrivePicker: () => void;
  driveConnected: boolean;
  parsing: boolean;
  processingPhoto: boolean;
  disabled?: boolean;
  favorites: FavoriteFoodItem[];
  quickLoggingFavoriteId: string | null;
  authenticated: boolean;
  onQuickLogFavorite: (favorite: FavoriteFoodItem) => void;
  onEditFavorite: (favorite: FavoriteFoodItem) => void;
  onCreateFavorite: () => void;
  onManualEntry: () => void;
  onRemoveFavorite: (id: string) => void;
}

export function ChatInputBar({
  value,
  onChange,
  onSubmit,
  attachments,
  onAddPhotoFiles,
  onRemoveAttachment,
  onOpenDrivePicker,
  driveConnected,
  parsing,
  processingPhoto,
  disabled,
  favorites,
  quickLoggingFavoriteId,
  authenticated,
  onQuickLogFavorite,
  onEditFavorite,
  onCreateFavorite,
  onManualEntry,
  onRemoveFavorite,
}: ChatInputBarProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);
  const photoMenuRef = useRef<HTMLDivElement>(null);
  const [photoMenuOpen, setPhotoMenuOpen] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  const canSubmit =
    !parsing &&
    !processingPhoto &&
    !disabled &&
    (value.trim().length > 0 || attachments.length > 0);

  const hasImages = attachments.some((a) => a.kind === 'image');
  const hasDriveFiles = attachments.some((a) => a.kind !== 'image');

  const parsingStages = useMemo(() => {
    if (hasImages && hasDriveFiles) {
      return [
        'Reading photo & Google Drive recipe...',
        'Extracting ingredients & nutrition facts...',
        'Calculating keto macros & net carbs...',
      ];
    }
    if (hasImages) {
      return [
        'Inspecting photo with Gemini...',
        'Reading nutrition label & portions...',
        'Calculating keto macros & net carbs...',
      ];
    }
    if (hasDriveFiles) {
      return [
        'Loading recipe from Google Drive...',
        'Analyzing ingredients & serving yield...',
        'Calculating keto macros & net carbs...',
      ];
    }
    return [
      'Analyzing meal & checking nutrition facts...',
      'Calculating keto macros & net carbs...',
      'Preparing editable confirmation card...',
    ];
  }, [hasImages, hasDriveFiles]);

  useEffect(() => {
    if (!parsing) {
      setElapsedSeconds(0);
      return;
    }
    setElapsedSeconds(0);
    const interval = window.setInterval(() => {
      setElapsedSeconds((sec) => sec + 1);
    }, 1000);
    return () => window.clearInterval(interval);
  }, [parsing]);

  const activeStageText =
    parsingStages[
      Math.min(parsingStages.length - 1, Math.floor(elapsedSeconds / 3))
    ];

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 140)}px`;
  }, [value]);

  useEffect(() => {
    if (!photoMenuOpen) return;
    const handleOutsideClick = (e: MouseEvent) => {
      if (
        photoMenuRef.current &&
        !photoMenuRef.current.contains(e.target as Node)
      ) {
        setPhotoMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [photoMenuOpen]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (canSubmit) {
        onSubmit();
      }
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      onAddPhotoFiles(e.target.files);
    }
    // Reset so selecting the same photo again still triggers onChange
    e.target.value = '';
    setPhotoMenuOpen(false);
  };

  return (
    <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line/90 bg-canvas/95 backdrop-blur-md">
      {/* Hidden native inputs for direct rear camera vs photo gallery */}
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handleFileChange}
        className="hidden"
        aria-hidden="true"
      />
      <input
        ref={galleryInputRef}
        type="file"
        accept="image/*"
        multiple
        onChange={handleFileChange}
        className="hidden"
        aria-hidden="true"
      />

      <div className="mx-auto max-w-2xl px-3 py-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] sm:px-4">
        {/* Live parsing progress banner */}
        {parsing && (
          <div
            role="status"
            aria-live="polite"
            className="mb-2 overflow-hidden rounded-xl border border-accent/30 bg-accent/10"
          >
            <div className="h-1 w-full overflow-hidden bg-accent/15">
              <div className="animate-progress-slide h-full w-1/3 rounded-full bg-accent-bright" />
            </div>
            <div className="flex items-center justify-between gap-2 px-3 py-2 text-xs text-accent-ink">
              <div className="flex min-w-0 items-center gap-2">
                <Sparkles className="h-3.5 w-3.5 shrink-0 animate-pulse text-accent-bright" />
                <span className="truncate font-medium">{activeStageText}</span>
              </div>
              <span className="shrink-0 tabular-nums text-caption text-accent-ink/80">
                {elapsedSeconds > 0 ? `${elapsedSeconds}s` : 'Working...'}
              </span>
            </div>
          </div>
        )}

        {/* Expandable / Collapsible Favorites section above the entry box */}
        <FavoritesTray
          favorites={favorites}
          quickLoggingId={quickLoggingFavoriteId}
          authenticated={authenticated}
          onQuickLog={onQuickLogFavorite}
          onEditFavorite={onEditFavorite}
          onCreateFavorite={onCreateFavorite}
          onManualEntry={onManualEntry}
          onRemoveFavorite={onRemoveFavorite}
        />

        {/* Attached photos & Drive recipe chips */}
        {(attachments.length > 0 || processingPhoto) && (
          <div className="mb-2 flex flex-wrap items-center gap-2">
            {attachments.map((att) =>
              att.kind === 'image' && att.previewUrl ? (
                <div
                  key={att.id}
                  className="relative h-20 w-20 overflow-hidden rounded-xl border border-line-strong bg-surface"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={att.previewUrl}
                    alt={att.name}
                    className="h-full w-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => onRemoveAttachment(att.id)}
                    disabled={parsing}
                    aria-label={`Remove ${att.name}`}
                    className="absolute right-0 top-0 flex h-11 w-11 items-start justify-end p-1 disabled:opacity-40"
                  >
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-canvas/85 text-ink">
                      <X className="h-4 w-4" />
                    </span>
                  </button>
                </div>
              ) : (
                <div
                  key={att.id}
                  className="inline-flex max-w-full items-center gap-1.5 rounded-xl border border-line-strong bg-surface px-2.5 text-xs text-ink"
                >
                  <FileText
                    className={`h-3.5 w-3.5 shrink-0 ${
                      att.kind === 'drive-doc' ? 'text-accent-bright' : 'text-danger-bright'
                    }`}
                  />
                  <span className="max-w-[180px] truncate">{att.name}</span>
                  <button
                    type="button"
                    onClick={() => onRemoveAttachment(att.id)}
                    disabled={parsing}
                    aria-label={`Remove ${att.name}`}
                    className="-mr-2.5 flex h-11 w-10 items-center justify-center text-ink-muted transition hover:text-ink disabled:opacity-40"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              )
            )}

            {processingPhoto && (
              <div className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-surface px-2.5 py-1.5 text-xs text-ink-muted">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-accent-bright" />
                Preparing photo...
              </div>
            )}
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (canSubmit) {
              onSubmit();
            }
          }}
          className="relative flex items-end rounded-2xl border border-line bg-surface/90 p-1.5 focus-within:border-accent/60"
        >
          {/* Photo (Camera / Gallery) button & popover */}
          <div ref={photoMenuRef} className="relative shrink-0">
            {photoMenuOpen && (
              <div className="absolute bottom-14 left-0 z-40 w-56 overflow-hidden rounded-xl border border-line bg-surface p-1 shadow-xl">
                <button
                  type="button"
                  onClick={() => cameraInputRef.current?.click()}
                  className="flex w-full items-center gap-2.5 min-h-12 rounded-lg px-3 text-left text-sm font-medium text-ink transition hover:bg-raised"
                >
                  <Camera className="h-4 w-4 text-accent-bright" />
                  Take Photo (Camera)
                </button>
                <button
                  type="button"
                  onClick={() => galleryInputRef.current?.click()}
                  className="flex w-full items-center gap-2.5 min-h-12 rounded-lg px-3 text-left text-sm font-medium text-ink transition hover:bg-raised"
                >
                  <ImageIcon className="h-4 w-4 text-accent-bright" />
                  Choose from Gallery
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => setPhotoMenuOpen((open) => !open)}
              disabled={parsing || disabled}
              title="Attach photo (label, plate, or recipe)"
              aria-label="Attach photo from camera or gallery"
              className={`flex h-12 w-12 items-center justify-center rounded-xl transition disabled:opacity-50 ${
                photoMenuOpen
                  ? 'bg-accent/20 text-accent-ink'
                  : 'text-ink-muted hover:bg-raised hover:text-ink'
              }`}
            >
              <Camera className="h-5 w-5" />
            </button>
          </div>

          {/* Google Drive Doc / PDF picker button */}
          <button
            type="button"
            onClick={() => {
              setPhotoMenuOpen(false);
              onOpenDrivePicker();
            }}
            disabled={parsing || disabled}
            title="Pick a Google Doc or PDF recipe from Google Drive"
            aria-label="Pick a recipe from Google Drive"
            className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-xl text-ink-muted transition hover:bg-raised hover:text-ink disabled:opacity-50"
          >
            <FolderOpen className="h-5 w-5" />
            {driveConnected && (
              <span
                aria-hidden="true"
                className="absolute right-2.5 top-2.5 h-1.5 w-1.5 rounded-full bg-accent-bright"
              />
            )}
          </button>

          <textarea
            ref={textareaRef}
            rows={1}
            enterKeyHint="send"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onKeyDown={handleKeyDown}
            disabled={parsing || disabled}
            placeholder={
              attachments.length > 0
                ? 'Add a note, e.g. 1/4 of this'
                : 'What did you eat?'
            }
            aria-label="Describe what you ate"
            className="max-h-36 min-h-12 min-w-0 flex-1 resize-none bg-transparent py-3 pl-1 pr-2 text-base text-ink placeholder:text-ink-subtle focus:outline-none disabled:opacity-50"
          />

          <button
            type="submit"
            disabled={!canSubmit}
            aria-label="Parse food with Gemini"
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-accent text-on-accent transition hover:bg-accent-bright active:scale-95 disabled:bg-raised disabled:text-ink-subtle"
          >
            {parsing ? (
              <Loader2 className="h-4 w-4 animate-spin text-accent-bright" />
            ) : (
              <ArrowUp className="h-5 w-5 stroke-[2.5]" />
            )}
          </button>
        </form>
      </div>
    </div>
  );
}
