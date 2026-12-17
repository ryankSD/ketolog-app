'use client';

import { useCallback, useState } from 'react';
import { FileText, FileType2, Image as ImageIcon, LogIn, LogOut, RefreshCcw } from 'lucide-react';
import { useDriveSearch } from '@/hooks/use-drive-search';
import { LOGIN_URLS, listDriveFiles } from '@/lib/api-client';
import type { DriveFileItem, DriveFolderConfig } from '@/lib/types';
import { Button, ButtonLink, IconButton } from './ui/button';
import { SearchField } from './ui/field';
import { Notice } from './ui/notice';
import { PickerMessage, PickerRow } from './ui/picker';
import { Sheet, SheetBody } from './ui/sheet';

const GOOGLE_DOC_MIME = 'application/vnd.google-apps.document';
const DOCX_MIME =
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

/** "Google Doc", "PDF", "Word file" or "Photo" */
function fileKind(mimeType: string): string {
  if (mimeType === GOOGLE_DOC_MIME) return 'Google Doc';
  if (mimeType === DOCX_MIME) return 'Word file';
  if (mimeType.startsWith('image/')) return 'Photo';
  return 'PDF';
}

const SCOPE =
  'min-h-12 rounded-control px-3.5 text-meta font-semibold transition duration-150';
const SCOPE_ON = 'bg-accent text-on-accent';
const SCOPE_OFF = 'text-ink-muted hover:text-ink';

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
      title="Recipes"
      description="Pick a recipe for Gemini to read: a Google Doc, PDF, Word file or photo."
      onClose={onClose}
    >
      {!driveConnected ? (
        <SheetBody>
          <h3 className="mt-2 text-total font-bold">
            {driveExpired
              ? 'Your Google Drive connection expired'
              : 'Connect Google Drive (read-only)'}
          </h3>
          <p className="mt-1.5 max-w-prose text-meta text-ink-muted">
            KetoLog uses a separate read-only Google Drive sign-in, so your
            Google Health access stays on its own. Connect to attach recipes
            from Google Docs, PDFs, Word files and photos.
          </p>
          {authConfigured ? (
            <ButtonLink href={LOGIN_URLS.drive} className="mt-4 w-full">
              <LogIn />
              {driveExpired ? 'Reconnect Google Drive' : 'Connect Google Drive'}
            </ButtonLink>
          ) : (
            <Notice tone="info" className="mt-4">
              Add your Google sign-in details to <code>.env.local</code> first.
            </Notice>
          )}
        </SheetBody>
      ) : (
        <>
          <div className="shrink-0 space-y-2 px-5 pb-2.5 pt-1">
            <div className="flex items-center gap-1">
              <SearchField
                value={query}
                onChange={setQuery}
                placeholder="Search recipes"
                aria-label="Search Google Drive recipes"
              />
              <IconButton
                onClick={() => void refresh()}
                disabled={loading}
                aria-label="Refresh Drive files"
                className="-mr-2"
              >
                <RefreshCcw className={loading ? 'animate-spin' : ''} />
              </IconButton>
            </div>

            {recipesFolder && (
              <div
                role="group"
                aria-label="Where to look"
                className="flex w-fit max-w-full rounded-control bg-surface"
              >
                <button
                  type="button"
                  aria-pressed={scope === 'folder'}
                  onClick={() => setScope('folder')}
                  className={`${SCOPE} truncate ${scope === 'folder' ? SCOPE_ON : SCOPE_OFF}`}
                >
                  {recipesFolder.name}
                </button>
                <button
                  type="button"
                  aria-pressed={scope === 'all'}
                  onClick={() => setScope('all')}
                  className={`${SCOPE} shrink-0 ${scope === 'all' ? SCOPE_ON : SCOPE_OFF}`}
                >
                  All Drive
                </button>
              </div>
            )}
          </div>

          <SheetBody>
            {error && <Notice className="mb-3">{error}</Notice>}

            {loading && files.length === 0 ? (
              <PickerMessage loading>Loading your recipe files…</PickerMessage>
            ) : files.length === 0 ? (
              <PickerMessage>
                No recipe files matched
                {query.trim() ? ` “${query.trim()}”` : ''}.
              </PickerMessage>
            ) : (
              <ul className="space-y-2">
                {files.map((file) => {
                  const kind = fileKind(file.mimeType);
                  return (
                    <PickerRow
                      key={file.id}
                      icon={
                        kind === 'Photo' ? (
                          <ImageIcon />
                        ) : kind === 'PDF' ? (
                          <FileType2 />
                        ) : (
                          <FileText />
                        )
                      }
                      name={file.name}
                      detail={[
                        kind,
                        formatModifiedDate(file.modifiedTime),
                      ]
                        .filter(Boolean)
                        .join(', ')}
                      selected={attachedFileIds.includes(file.id)}
                      actionLabel="Attach"
                      selectedLabel="Attached"
                      onSelect={() => onSelectFile(file)}
                    />
                  );
                })}
              </ul>
            )}

            <Button
              variant="danger-soft"
              size="sm"
              className="mt-4 w-full"
              onClick={onDisconnectDrive}
            >
              <LogOut className="h-5 w-5" />
              Disconnect Google Drive
            </Button>
          </SheetBody>
        </>
      )}
    </Sheet>
  );
}
