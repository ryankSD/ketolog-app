'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  Check,
  FileText,
  FolderOpen,
  Loader2,
  LogIn,
  LogOut,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import type { DriveFileItem, DriveFolderConfig } from '@/lib/types';

const GOOGLE_DOC_MIME = 'application/vnd.google-apps.document';

interface DrivePickerModalProps {
  driveConnected: boolean;
  driveExpired: boolean;
  authConfigured: boolean;
  recipesFolder: DriveFolderConfig | null;
  attachedFileIds: string[];
  onClose: () => void;
  onSelectFile: (file: DriveFileItem) => void;
  onDriveExpired: () => void;
  onDisconnectDrive: () => void;
}

function formatModifiedDate(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString([], {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function DrivePickerModal({
  driveConnected,
  driveExpired,
  authConfigured,
  recipesFolder,
  attachedFileIds,
  onClose,
  onSelectFile,
  onDriveExpired,
  onDisconnectDrive,
}: DrivePickerModalProps) {
  const [query, setQuery] = useState('');
  const [scope, setScope] = useState<'folder' | 'all'>(
    recipesFolder ? 'folder' : 'all'
  );
  const [files, setFiles] = useState<DriveFileItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const activeFolderId = scope === 'folder' && recipesFolder ? recipesFolder.id : '';

  const loadFiles = useCallback(
    async (searchText: string, folderId: string) => {
      if (!driveConnected) return;
      setLoading(true);
      setError(null);

      try {
        const params = new URLSearchParams();
        if (searchText.trim()) {
          params.set('q', searchText.trim());
        }
        if (folderId) {
          params.set('folderId', folderId);
        }
        const qs = params.toString();
        const res = await fetch(`/api/drive/files${qs ? `?${qs}` : ''}`, {
          cache: 'no-store',
        });
        const data = await res.json().catch(() => ({}));

        if (res.status === 401) {
          onDriveExpired();
          return;
        }

        if (!res.ok) {
          setError(
            data.error ||
              `Could not list Google Drive files (HTTP ${res.status}).`
          );
          return;
        }

        setFiles(Array.isArray(data.files) ? data.files : []);
      } catch {
        setError('Network error while loading Google Drive files.');
      } finally {
        setLoading(false);
      }
    },
    [driveConnected, onDriveExpired]
  );

  useEffect(() => {
    if (!driveConnected) return;
    const timer = window.setTimeout(() => {
      loadFiles(query, activeFolderId);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [driveConnected, query, activeFolderId, loadFiles]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Pick a Google Drive recipe"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-0 backdrop-blur-sm sm:items-center sm:p-4"
    >
      <div className="flex max-h-[85dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-2xl border border-zinc-800 bg-zinc-950 shadow-2xl sm:rounded-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-zinc-800 px-4 py-3">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-sky-500/15 text-sky-400">
              <FolderOpen className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-zinc-100">
                Google Drive Recipes
              </h2>
              <p className="text-xs text-zinc-400">
                Pick a Google Doc or PDF recipe to parse with Gemini.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Google Drive picker"
            className="rounded-lg p-1.5 text-zinc-400 transition hover:bg-zinc-800 hover:text-zinc-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        {!driveConnected ? (
          <div className="p-6 text-center pb-[max(1.5rem,env(safe-area-inset-bottom))]">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-sky-500/15 text-sky-400">
              <FileText className="h-6 w-6" />
            </div>
            <h3 className="mt-4 text-base font-semibold text-zinc-100">
              {driveExpired
                ? 'Google Drive Session Expired'
                : 'Connect Google Drive (Read-Only)'}
            </h3>
            <p className="mx-auto mt-2 max-w-sm text-xs leading-relaxed text-zinc-400">
              KetoLog uses a separate read-only Google Drive session so your
              Google Health token stays isolated. Connect to browse and attach
              Google Docs or PDF recipes directly.
            </p>
            {!authConfigured ? (
              <p className="mt-4 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
                Configure Google OAuth credentials in{' '}
                <code className="font-mono">.env.local</code> first.
              </p>
            ) : (
              <a
                href="/api/auth/login?service=drive"
                className="mt-5 inline-flex items-center gap-2 rounded-xl bg-sky-500 px-5 py-2.5 text-sm font-semibold text-zinc-950 transition hover:bg-sky-400 active:scale-[0.98]"
              >
                <LogIn className="h-4 w-4" />
                {driveExpired ? 'Reconnect Google Drive' : 'Connect Google Drive'}
              </a>
            )}
          </div>
        ) : (
          <>
            {/* Search toolbar */}
            <div className="space-y-2 border-b border-zinc-800/80 px-4 py-2.5">
              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
                  <input
                    type="search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search Docs & PDFs by name..."
                    className="w-full rounded-xl border border-zinc-800 bg-zinc-900 py-2 pl-9 pr-3 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-sky-500 focus:outline-none"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => loadFiles(query, activeFolderId)}
                  disabled={loading}
                  aria-label="Refresh Drive files"
                  className="rounded-xl border border-zinc-800 bg-zinc-900 p-2 text-zinc-400 transition hover:border-zinc-700 hover:text-zinc-100 disabled:opacity-50"
                >
                  <RefreshCw
                    className={`h-4 w-4 ${loading ? 'animate-spin text-sky-400' : ''}`}
                  />
                </button>
                <button
                  type="button"
                  onClick={onDisconnectDrive}
                  title="Disconnect Google Drive"
                  aria-label="Disconnect Google Drive"
                  className="rounded-xl border border-zinc-800 bg-zinc-900 p-2 text-zinc-400 transition hover:border-rose-500/40 hover:text-rose-400"
                >
                  <LogOut className="h-4 w-4" />
                </button>
              </div>

              {recipesFolder && (
                <div className="flex items-center gap-1.5 text-xs">
                  <button
                    type="button"
                    onClick={() => setScope('folder')}
                    className={`truncate rounded-lg px-2.5 py-1 font-medium transition ${
                      scope === 'folder'
                        ? 'bg-sky-500/20 text-sky-300'
                        : 'text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200'
                    }`}
                  >
                    In &ldquo;{recipesFolder.name}&rdquo;
                  </button>
                  <button
                    type="button"
                    onClick={() => setScope('all')}
                    className={`shrink-0 rounded-lg px-2.5 py-1 font-medium transition ${
                      scope === 'all'
                        ? 'bg-sky-500/20 text-sky-300'
                        : 'text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200'
                    }`}
                  >
                    All Drive
                  </button>
                </div>
              )}
            </div>

            {/* File list */}
            <div className="flex-1 overflow-y-auto p-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
              {error && (
                <div className="mb-3 flex items-start gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2.5 text-xs text-rose-200">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                  <span className="break-words">{error}</span>
                </div>
              )}

              {loading && files.length === 0 ? (
                <div className="flex items-center justify-center py-10 text-sm text-zinc-400">
                  <Loader2 className="mr-2 h-4 w-4 animate-spin text-sky-400" />
                  Loading your Google Docs &amp; PDFs...
                </div>
              ) : files.length === 0 ? (
                <div className="py-10 text-center text-xs text-zinc-500">
                  No Google Docs or PDFs matched
                  {query.trim() ? ` "${query.trim()}"` : ''}.
                </div>
              ) : (
                <ul className="space-y-1.5">
                  {files.map((file) => {
                    const isDoc = file.mimeType === GOOGLE_DOC_MIME;
                    const isAttached = attachedFileIds.includes(file.id);

                    return (
                      <li key={file.id}>
                        <button
                          type="button"
                          onClick={() => onSelectFile(file)}
                          className={`flex w-full items-center justify-between gap-3 rounded-xl border px-3 py-2.5 text-left transition active:scale-[0.99] ${
                            isAttached
                              ? 'border-sky-500/40 bg-sky-500/10'
                              : 'border-zinc-800/80 bg-zinc-900/60 hover:border-zinc-700 hover:bg-zinc-900'
                          }`}
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <span
                              className={`shrink-0 rounded-md border px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                                isDoc
                                  ? 'border-sky-500/30 bg-sky-500/10 text-sky-300'
                                  : 'border-rose-500/30 bg-rose-500/10 text-rose-300'
                              }`}
                            >
                              {isDoc ? 'DOC' : 'PDF'}
                            </span>
                            <div className="min-w-0">
                              <p className="truncate text-sm font-medium text-zinc-100">
                                {file.name}
                              </p>
                              {file.modifiedTime && (
                                <p className="text-[11px] text-zinc-500">
                                  Updated {formatModifiedDate(file.modifiedTime)}
                                </p>
                              )}
                            </div>
                          </div>

                          {isAttached ? (
                            <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-sky-500/20 px-2 py-0.5 text-[11px] font-medium text-sky-300">
                              <Check className="h-3 w-3" />
                              Attached
                            </span>
                          ) : (
                            <span className="shrink-0 text-xs font-medium text-sky-400">
                              Attach
                            </span>
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
