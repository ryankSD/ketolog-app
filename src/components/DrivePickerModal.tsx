'use client';

import { useCallback, useState } from 'react';
import {
  Check,
  FileText,
  FolderOpen,
  Loader2,
  LogIn,
  LogOut,
  RefreshCw,
} from 'lucide-react';
import { useDriveSearch } from '@/hooks/use-drive-search';
import { LOGIN_URLS, listDriveFiles } from '@/lib/api-client';
import type { DriveFileItem, DriveFolderConfig } from '@/lib/types';
import { ButtonLink, IconButton } from './ui/button';
import { SearchField } from './ui/field';
import { ErrorNotice } from './ui/notice';
import { Sheet, SheetBody } from './ui/sheet';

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

  const folderId = scope === 'folder' && recipesFolder ? recipesFolder.id : '';
  const search = useCallback(
    (text: string) => listDriveFiles(text, folderId),
    [folderId]
  );
  const {
    items: files,
    loading,
    error,
    refresh,
  } = useDriveSearch({
    enabled: driveConnected,
    query,
    search,
    onExpired: onDriveExpired,
    noun: 'files',
  });

  return (
    <Sheet
      title="Google Drive Recipes"
      description="Pick a Google Doc or PDF recipe to parse with Gemini."
      icon={<FolderOpen className="h-4 w-4" />}
      onClose={onClose}
    >
        {!driveConnected ? (
          <div className="p-6 text-center pb-[max(1.5rem,env(safe-area-inset-bottom))]">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-accent/15 text-accent-bright">
              <FileText className="h-6 w-6" />
            </div>
            <h3 className="mt-4 text-base font-semibold text-ink">
              {driveExpired
                ? 'Google Drive Session Expired'
                : 'Connect Google Drive (Read-Only)'}
            </h3>
            <p className="mx-auto mt-2 max-w-sm text-xs leading-relaxed text-ink-muted">
              KetoLog uses a separate read-only Google Drive session so your
              Google Health token stays isolated. Connect to browse and attach
              Google Docs or PDF recipes directly.
            </p>
            {!authConfigured ? (
              <p className="mt-4 rounded-xl border border-warning/30 bg-warning/10 px-3 py-2 text-xs text-warning-ink">
                Configure Google OAuth credentials in{' '}
                <code className="font-mono">.env.local</code> first.
              </p>
            ) : (
              <ButtonLink href={LOGIN_URLS.drive} className="mt-5">
                <LogIn className="h-4 w-4" />
                {driveExpired ? 'Reconnect Google Drive' : 'Connect Google Drive'}
              </ButtonLink>
            )}
          </div>
        ) : (
          <>
            {/* Search toolbar */}
            <div className="space-y-2 border-b border-line/80 px-4 py-2.5">
              <div className="flex items-center gap-2">
                <SearchField
                  value={query}
                  onChange={setQuery}
                  placeholder="Search Docs & PDFs by name..."
                  aria-label="Search Google Drive recipes"
                />
                <IconButton
                  onClick={() => void refresh()}
                  disabled={loading}
                  aria-label="Refresh Drive files"
                >
                  <RefreshCw
                    className={`h-4 w-4 ${loading ? 'animate-spin text-accent-bright' : ''}`}
                  />
                </IconButton>
                <IconButton
                  tone="danger"
                  onClick={onDisconnectDrive}
                  aria-label="Disconnect Google Drive"
                >
                  <LogOut className="h-4 w-4" />
                </IconButton>
              </div>

              {recipesFolder && (
                <div className="flex items-center gap-1.5 text-xs">
                  <button
                    type="button"
                    onClick={() => setScope('folder')}
                    className={`min-h-11 truncate rounded-lg px-3 font-medium transition ${
                      scope === 'folder'
                        ? 'bg-accent/20 text-accent-ink'
                        : 'text-ink-muted hover:bg-surface hover:text-ink'
                    }`}
                  >
                    In &ldquo;{recipesFolder.name}&rdquo;
                  </button>
                  <button
                    type="button"
                    onClick={() => setScope('all')}
                    className={`min-h-11 shrink-0 rounded-lg px-3 font-medium transition ${
                      scope === 'all'
                        ? 'bg-accent/20 text-accent-ink'
                        : 'text-ink-muted hover:bg-surface hover:text-ink'
                    }`}
                  >
                    All Drive
                  </button>
                </div>
              )}
            </div>

            {/* File list */}
            <SheetBody className="pb-[max(1rem,env(safe-area-inset-bottom))]">
              {error && <ErrorNotice className="mb-3">{error}</ErrorNotice>}

              {loading && files.length === 0 ? (
                <div className="flex items-center justify-center py-10 text-sm text-ink-muted">
                  <Loader2 className="mr-2 h-4 w-4 animate-spin text-accent-bright" />
                  Loading your Google Docs &amp; PDFs...
                </div>
              ) : files.length === 0 ? (
                <div className="py-10 text-center text-xs text-ink-subtle">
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
                          className={`flex w-full items-center justify-between min-h-14 gap-3 rounded-xl border px-3 py-2.5 text-left transition active:scale-[0.99] ${
                            isAttached
                              ? 'border-accent/40 bg-accent/10'
                              : 'border-line/80 bg-surface/60 hover:border-line-strong hover:bg-surface'
                          }`}
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <span
                              className={`shrink-0 rounded-md border px-1.5 py-0.5 text-caption font-bold uppercase ${
                                isDoc
                                  ? 'border-accent/30 bg-accent/10 text-accent-ink'
                                  : 'border-danger/30 bg-danger/10 text-danger-ink'
                              }`}
                            >
                              {isDoc ? 'DOC' : 'PDF'}
                            </span>
                            <div className="min-w-0">
                              <p className="truncate text-sm font-medium text-ink">
                                {file.name}
                              </p>
                              {file.modifiedTime && (
                                <p className="text-caption text-ink-subtle">
                                  Updated {formatModifiedDate(file.modifiedTime)}
                                </p>
                              )}
                            </div>
                          </div>

                          {isAttached ? (
                            <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-accent/20 px-2 py-0.5 text-caption font-medium text-accent-ink">
                              <Check className="h-3 w-3" />
                              Attached
                            </span>
                          ) : (
                            <span className="shrink-0 text-xs font-medium text-accent-bright">
                              Attach
                            </span>
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </SheetBody>
          </>
        )}
    </Sheet>
  );
}
