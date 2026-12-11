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
    <div className="fixed inset-x-0 bottom-0 z-30 border-t border-zinc-800/90 bg-zinc-950/95 backdrop-blur-md">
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
            className="mb-2 overflow-hidden rounded-xl border border-sky-500/30 bg-sky-500/10"
          >
            <div className="h-1 w-full overflow-hidden bg-sky-950/80">
              <div className="animate-progress-slide h-full w-1/3 rounded-full bg-sky-400" />
            </div>
            <div className="flex items-center justify-between gap-2 px-3 py-2 text-xs text-sky-200">
              <div className="flex min-w-0 items-center gap-2">
                <Sparkles className="h-3.5 w-3.5 shrink-0 animate-pulse text-sky-400" />
                <span className="truncate font-medium">{activeStageText}</span>
              </div>
              <span className="shrink-0 tabular-nums text-[11px] text-sky-300/80">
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
                  className="relative h-14 w-14 overflow-hidden rounded-xl border border-zinc-700 bg-zinc-900"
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
                    className="absolute right-0.5 top-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-zinc-950/85 text-zinc-200 transition hover:bg-rose-500 hover:text-white disabled:opacity-40"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              ) : (
                <div
                  key={att.id}
                  className="inline-flex max-w-full items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-200"
                >
                  <FileText
                    className={`h-3.5 w-3.5 shrink-0 ${
                      att.kind === 'drive-doc' ? 'text-sky-400' : 'text-rose-400'
                    }`}
                  />
                  <span className="max-w-[180px] truncate">{att.name}</span>
                  <button
                    type="button"
                    onClick={() => onRemoveAttachment(att.id)}
                    disabled={parsing}
                    aria-label={`Remove ${att.name}`}
                    className="ml-0.5 rounded-full p-0.5 text-zinc-400 transition hover:bg-zinc-800 hover:text-zinc-100 disabled:opacity-40"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              )
            )}

            {processingPhoto && (
              <div className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-400">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-sky-400" />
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
          className="relative flex items-end gap-1.5 rounded-2xl border border-zinc-800 bg-zinc-900/90 p-1.5 focus-within:border-sky-500/60"
        >
          {/* Photo (Camera / Gallery) button & popover */}
          <div ref={photoMenuRef} className="relative shrink-0">
            {photoMenuOpen && (
              <div className="absolute bottom-12 left-0 z-40 w-48 overflow-hidden rounded-xl border border-zinc-800 bg-zinc-900 p-1 shadow-xl">
                <button
                  type="button"
                  onClick={() => cameraInputRef.current?.click()}
                  className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium text-zinc-200 transition hover:bg-zinc-800"
                >
                  <Camera className="h-4 w-4 text-sky-400" />
                  Take Photo (Camera)
                </button>
                <button
                  type="button"
                  onClick={() => galleryInputRef.current?.click()}
                  className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium text-zinc-200 transition hover:bg-zinc-800"
                >
                  <ImageIcon className="h-4 w-4 text-indigo-400" />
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
              className={`flex h-9 w-9 items-center justify-center rounded-xl transition disabled:opacity-50 ${
                photoMenuOpen
                  ? 'bg-sky-500/20 text-sky-300'
                  : 'text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100'
              }`}
            >
              <Camera className="h-4 w-4" />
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
            className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-zinc-400 transition hover:bg-zinc-800 hover:text-zinc-100 disabled:opacity-50"
          >
            <FolderOpen className="h-4 w-4" />
            {driveConnected && (
              <span
                aria-hidden="true"
                className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-sky-400"
              />
            )}
          </button>

          <textarea
            ref={textareaRef}
            rows={1}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onKeyDown={handleKeyDown}
            disabled={parsing || disabled}
            placeholder={
              attachments.length > 0
                ? "Optional note (e.g. '1/4 of this', '2 servings', 'at noon')..."
                : "Log a meal, snap a label/plate, or pick a Drive recipe..."
            }
            aria-label="Describe what you ate"
            className="max-h-36 min-h-[36px] flex-1 resize-none bg-transparent py-1.5 pl-1 text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none disabled:opacity-50"
          />

          <button
            type="submit"
            disabled={!canSubmit}
            aria-label="Parse food with Gemini"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-500 text-zinc-950 transition hover:bg-sky-400 active:scale-95 disabled:bg-zinc-800 disabled:text-zinc-500"
          >
            {parsing ? (
              <Loader2 className="h-4 w-4 animate-spin text-sky-400" />
            ) : (
              <ArrowUp className="h-4 w-4 stroke-[2.5]" />
            )}
          </button>
        </form>
      </div>
    </div>
  );
}
