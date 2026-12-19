import { FileText, Image as ImageIcon, Loader2 } from 'lucide-react';
import type { DriveList } from '@/hooks/use-recipe-list';
import { LOGIN_URLS } from '@/lib/api-client';
import type { DriveFileItem } from '@/lib/types';
import { Button, ButtonLink } from '../ui/button';
import { Notice } from '../ui/notice';

const formatDate = (time: string) => {
  const date = new Date(time);
  return date.toLocaleDateString([], {
    month: 'short',
    day: 'numeric',
    ...(date.getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' }),
  });
};

interface DriveRecipesProps {
  drive: DriveList;
  onOpen: (file: DriveFileItem) => void;
  onOpenSettings: () => void;
  /** Going to Google to sign in, to come back to this page after */
  onConnect: () => void;
}

/** The recipes in the owner's Drive folder that KetoLog hasn't read yet. */
export function DriveRecipes({ drive, onOpen, onOpenSettings, onConnect }: DriveRecipesProps) {
  if (drive.state === 'checking') return null;
  if (drive.state !== 'on') {
    const expired = drive.state === 'expired';
    return (
      <Notice
        tone="info"
        className="mt-5"
        action={
          <ButtonLink href={LOGIN_URLS.drive} size="sm" onClick={onConnect}>
            {expired ? 'Reconnect' : 'Connect'}
          </ButtonLink>
        }
      >
        {expired
          ? 'Your Google Drive connection expired. Reconnect to see the recipes in your folder.'
          : 'Connect Google Drive to see the recipes you have there.'}
      </Notice>
    );
  }

  const { folderName, files, loading, error } = drive;
  return (
    <section className="mt-6">
      {folderName === null && (
        <Notice
          tone="info"
          className="mb-3"
          action={
            <Button size="sm" onClick={onOpenSettings}>
              Settings
            </Button>
          }
        >
          Choose your recipes folder in Settings to see what’s in it here.
        </Notice>
      )}
      {(folderName !== null || files.length > 0 || loading) && (
        <h2 className="break-words px-1 text-title font-bold">
          {folderName !== null ? `From your ${folderName} folder` : 'From your Google Drive'}
        </h2>
      )}
      {error && (
        <Notice
          className="mt-2"
          action={
            <Button size="sm" onClick={drive.refresh}>
              Try again
            </Button>
          }
        >
          {error}
        </Notice>
      )}
      <ul className="mt-1">
        {files.map((file) => {
          const Icon = file.mimeType.startsWith('image/') ? ImageIcon : FileText;
          return (
            <li key={file.id} className="border-b border-line">
              <button
                type="button"
                onClick={() => onOpen(file)}
                className="flex min-h-15 w-full items-center gap-3 rounded-control px-1 py-2 text-left active:bg-surface"
              >
                <Icon className="h-5 w-5 shrink-0 text-accent" aria-hidden="true" />
                <span className="min-w-0 flex-1">
                  <span className="block break-words font-semibold">{file.name}</span>
                  {file.modifiedTime && (
                    <span className="block text-note text-ink-muted">
                      Changed {formatDate(file.modifiedTime)}
                    </span>
                  )}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {loading && files.length === 0 && (
        <p role="status" className="flex min-h-12 items-center gap-2 px-1 text-meta text-ink-muted">
          <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
          Looking in your Drive…
        </p>
      )}
      {!loading && !error && files.length === 0 && folderName !== null && (
        <p className="px-1 py-2 text-meta text-ink-muted">{drive.emptyNote}</p>
      )}
    </section>
  );
}
