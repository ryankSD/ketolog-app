'use client';

import {
  useCallback,
  useEffect,
  useState,
  type FormEvent,
  type ReactNode,
} from 'react';
import {
  CloudDownload,
  CloudUpload,
  ExternalLink,
  Folder,
  Loader2,
  LogIn,
  LogOut,
  RefreshCcw,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { useDriveSearch } from '@/hooks/use-drive-search';
import { useDriveWorkspace } from '@/hooks/use-drive-workspace';
import { LOGIN_URLS, listDriveFolders } from '@/lib/api-client';
import { computeMacroSplitPercentages } from '@/lib/client-utils';
import type { FavoriteTap, FavoriteTaps } from '@/lib/favorite-taps';
import type { Theme } from '@/lib/theme';
import {
  DEFAULT_DAILY_TARGETS,
  type DailyTargets,
  type DriveFolderConfig,
} from '@/lib/types';
import { Button, ButtonLink, IconButton } from './ui/button';
import { SearchField, TextField } from './ui/field';
import { Notice } from './ui/notice';
import { PickerMessage, PickerRow } from './ui/picker';
import { Segmented } from './ui/segmented';
import { Sheet, SheetBody, SheetFooter } from './ui/sheet';

interface SettingsModalProps {
  targets: DailyTargets;
  recipesFolder: DriveFolderConfig | null;
  saveMealPhotos: boolean;
  favoriteTaps: FavoriteTaps;
  foodPreferences: string[];
  theme: Theme;
  authenticated: boolean;
  driveConnected: boolean;
  driveExpired: boolean;
  authConfigured: boolean;
  onClose: () => void;
  onSave: (targets: DailyTargets) => void;
  onSaveRecipesFolder: (folder: DriveFolderConfig | null) => void;
  onToggleSaveMealPhotos: (enabled: boolean) => void;
  onChangeFavoriteTaps: (taps: FavoriteTaps) => void;
  onChangeFoodPreferences: (preferences: string[]) => void;
  onChangeTheme: (theme: Theme) => void;
  onBackupNow: () => Promise<boolean>;
  onRestoreBackup: () => Promise<boolean>;
  onDriveExpired: () => void;
  onSignOut: () => void;
}

/** A titled part of the sheet, set apart by a line. */
function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="border-t border-line pt-4">
      <h3 className="text-total font-bold">{title}</h3>
      {children}
    </section>
  );
}

/** Food rules every recipe chat follows, e.g. "No spinach". */
function FoodPreferences({
  items,
  onChange,
}: {
  items: string[];
  onChange: (items: string[]) => void;
}) {
  const [text, setText] = useState('');
  const add = () => {
    const item = text.trim();
    if (!item) return;
    if (!items.some((x) => x.toLowerCase() === item.toLowerCase())) {
      onChange([...items, item]);
    }
    setText('');
  };

  return (
    <Section title="Food preferences">
      <p className="mt-1 text-note text-ink-muted">
        Every recipe follows these. They go to Gemini with your recipe chats
        and are left out when you share a recipe.
      </p>
      {items.length > 0 && (
        <ul className="mt-2.5 space-y-2">
          {items.map((item) => (
            <li
              key={item}
              className="flex min-h-12 items-center gap-2 rounded-tile bg-surface py-1 pl-3.5 pr-1"
            >
              <span className="min-w-0 flex-1 text-meta">{item}</span>
              <IconButton
                tone="danger"
                onClick={() => onChange(items.filter((x) => x !== item))}
                aria-label={`Remove ${item}`}
              >
                <Trash2 className="h-5 w-5" />
              </IconButton>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-2.5 flex items-end gap-2">
        <div className="min-w-0 flex-1">
          <TextField
            label="Add a preference"
            maxLength={120}
            enterKeyHint="done"
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== 'Enter') return;
              e.preventDefault();
              add();
            }}
          />
        </div>
        <Button
          variant="secondary"
          className="h-14"
          onClick={add}
          disabled={!text.trim()}
        >
          Add
        </Button>
      </div>
    </Section>
  );
}

const TAP_CHOICES: Array<{ value: FavoriteTap; label: string }> = [
  { value: 'review', label: 'Review first' },
  { value: 'log', label: 'Log right away' },
];

const THEME_CHOICES: Array<{ value: Theme; label: string }> = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
];

export function SettingsModal({
  targets,
  recipesFolder,
  saveMealPhotos,
  favoriteTaps,
  foodPreferences,
  theme,
  authenticated,
  driveConnected,
  driveExpired,
  authConfigured,
  onClose,
  onSave,
  onSaveRecipesFolder,
  onToggleSaveMealPhotos,
  onChangeFavoriteTaps,
  onChangeFoodPreferences,
  onChangeTheme,
  onBackupNow,
  onRestoreBackup,
  onDriveExpired,
  onSignOut,
}: SettingsModalProps) {
  const [calories, setCalories] = useState(String(targets.calories));
  const [fatGrams, setFatGrams] = useState(String(targets.fatGrams));
  const [proteinGrams, setProteinGrams] = useState(String(targets.proteinGrams));
  const [netCarbsGrams, setNetCarbsGrams] = useState(
    String(targets.netCarbsGrams)
  );

  // Sync input fields if restored from Drive backup while modal is open
  useEffect(() => {
    setCalories(String(targets.calories));
    setFatGrams(String(targets.fatGrams));
    setProteinGrams(String(targets.proteinGrams));
    setNetCarbsGrams(String(targets.netCarbsGrams));
  }, [targets]);

  // Inline folder browser state
  const [pickingFolder, setPickingFolder] = useState(false);
  const [folderQuery, setFolderQuery] = useState('');
  const closeFolderPicker = useCallback(() => setPickingFolder(false), []);
  const handleFolderSearchExpired = useCallback(() => {
    onDriveExpired();
    closeFolderPicker();
  }, [onDriveExpired, closeFolderPicker]);
  const {
    items: folders,
    loading: loadingFolders,
    error: folderError,
    refresh: refreshFolders,
  } = useDriveSearch({
    enabled: pickingFolder && driveConnected,
    query: folderQuery,
    search: listDriveFolders,
    onExpired: handleFolderSearchExpired,
    noun: 'folders',
  });

  const workspace = useDriveWorkspace({
    enabled: driveConnected && !pickingFolder,
    onBackUp: onBackupNow,
    onRestore: onRestoreBackup,
    onExpired: onDriveExpired,
  });
  const [confirmDeleteSheet, setConfirmDeleteSheet] = useState(false);
  const deletingSheet = workspace.busy === 'delete';

  const previewSplit = computeMacroSplitPercentages({
    calories: Math.max(0, Number(calories) || 0),
    fatGrams: Math.max(0, Number(fatGrams) || 0),
    proteinGrams: Math.max(0, Number(proteinGrams) || 0),
    netCarbsGrams: Math.max(0, Number(netCarbsGrams) || 0),
  });

  const handleDeleteSheet = async () => {
    if (await workspace.deleteSheet()) setConfirmDeleteSheet(false);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const next: DailyTargets = {
      calories: Math.max(
        500,
        Math.round(Number(calories) || DEFAULT_DAILY_TARGETS.calories)
      ),
      fatGrams: Math.max(0, Math.round(Number(fatGrams) || 0)),
      proteinGrams: Math.max(
        10,
        Math.round(Number(proteinGrams) || DEFAULT_DAILY_TARGETS.proteinGrams)
      ),
      netCarbsGrams: Math.max(0, Math.round(Number(netCarbsGrams) || 0)),
    };
    onSave(next);
  };

  const handleReset = () => {
    setCalories(String(DEFAULT_DAILY_TARGETS.calories));
    setFatGrams(String(DEFAULT_DAILY_TARGETS.fatGrams));
    setProteinGrams(String(DEFAULT_DAILY_TARGETS.proteinGrams));
    setNetCarbsGrams(String(DEFAULT_DAILY_TARGETS.netCarbsGrams));
  };

  const backupDate = workspace.status?.backupUpdatedAt
    ? new Date(workspace.status.backupUpdatedAt).toLocaleDateString()
    : '';

  return (
    <Sheet
      title={pickingFolder ? 'Recipes folder' : 'Settings'}
      description={
        pickingFolder
          ? 'From My Drive, Shared with me and shared drives.'
          : undefined
      }
      onClose={onClose}
      onBack={pickingFolder ? closeFolderPicker : undefined}
    >
      {pickingFolder ? (
        <>
          <div className="flex shrink-0 items-center gap-1 px-5 pb-2.5 pt-1">
            <SearchField
              value={folderQuery}
              onChange={setFolderQuery}
              placeholder="Search folders"
              aria-label="Search Google Drive folders"
            />
            <IconButton
              onClick={() => void refreshFolders()}
              disabled={loadingFolders}
              aria-label="Refresh folders"
              className="-mr-2"
            >
              <RefreshCcw className={loadingFolders ? 'animate-spin' : ''} />
            </IconButton>
          </div>

          <SheetBody>
            {folderError && <Notice className="mb-3">{folderError}</Notice>}
            {loadingFolders && folders.length === 0 ? (
              <PickerMessage loading>Loading your folders…</PickerMessage>
            ) : folders.length === 0 ? (
              <PickerMessage>
                No folders matched
                {folderQuery.trim() ? ` “${folderQuery.trim()}”` : ''}.
              </PickerMessage>
            ) : (
              <ul className="space-y-2">
                {folders.map((folder) => (
                  <PickerRow
                    key={folder.id}
                    icon={<Folder />}
                    name={folder.name}
                    detail={[
                      folder.shared ? 'Shared' : '',
                      folder.ownerName ? `Owner: ${folder.ownerName}` : '',
                    ]
                      .filter(Boolean)
                      .join(', ')}
                    selected={recipesFolder?.id === folder.id}
                    actionLabel="Select"
                    selectedLabel="Selected"
                    onSelect={() => {
                      onSaveRecipesFolder({ id: folder.id, name: folder.name });
                      closeFolderPicker();
                    }}
                  />
                ))}
              </ul>
            )}
          </SheetBody>
        </>
      ) : (
        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <SheetBody className="space-y-5">
            <section>
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-total font-bold">Daily targets</h3>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={handleReset}
                  aria-label="Reset targets to the defaults"
                >
                  <RotateCcw className="h-5 w-5" />
                  Reset
                </Button>
              </div>
              <div className="mt-2.5 grid grid-cols-2 gap-3">
                <TextField
                  label="Net carb limit (g)"
                  type="number"
                  inputMode="numeric"
                  min="0"
                  max="200"
                  step="1"
                  required
                  value={netCarbsGrams}
                  onChange={(e) => setNetCarbsGrams(e.target.value)}
                />
                <TextField
                  label="Calorie limit"
                  type="number"
                  inputMode="numeric"
                  min="500"
                  max="10000"
                  step="1"
                  required
                  value={calories}
                  onChange={(e) => setCalories(e.target.value)}
                />
                <TextField
                  label="Fat limit (g)"
                  type="number"
                  inputMode="numeric"
                  min="0"
                  max="500"
                  step="1"
                  required
                  value={fatGrams}
                  onChange={(e) => setFatGrams(e.target.value)}
                />
                <TextField
                  label="Protein goal (g)"
                  type="number"
                  inputMode="numeric"
                  min="10"
                  max="500"
                  step="1"
                  required
                  value={proteinGrams}
                  onChange={(e) => setProteinGrams(e.target.value)}
                />
              </div>
              <p className="mt-2.5 text-note text-ink-muted">
                Split: fat {previewSplit.fatPct}%, protein{' '}
                {previewSplit.proteinPct}%, net carbs {previewSplit.netCarbsPct}
                %. These macros add up to{' '}
                {previewSplit.impliedCalories.toLocaleString()} cal.
              </p>
            </section>

            <Section title="Favorites">
              <p className="mt-1 text-note text-ink-muted">
                Review first lets you set the servings and time. Log right away
                saves at the current time, with Undo.
              </p>
              <Segmented
                label="Tapping a favorite in the bottom bar"
                choices={TAP_CHOICES}
                value={favoriteTaps.bar}
                onChange={(bar) =>
                  onChangeFavoriteTaps({ ...favoriteTaps, bar })
                }
              />
              <Segmented
                label="Tapping a favorite in the favorites menu"
                choices={TAP_CHOICES}
                value={favoriteTaps.menu}
                onChange={(menu) =>
                  onChangeFavoriteTaps({ ...favoriteTaps, menu })
                }
              />
            </Section>

            <FoodPreferences
              items={foodPreferences}
              onChange={onChangeFoodPreferences}
            />

            <Section title="Appearance">
              <Segmented
                label="Theme"
                choices={THEME_CHOICES}
                value={theme}
                onChange={onChangeTheme}
              />
              <p className="mt-2 text-note text-ink-muted">
                System follows this device’s light or dark setting.
              </p>
            </Section>

            <Section title="Recipes folder">
              <p className="mt-1 text-note text-ink-muted">
                Pick a folder (shared ones work too) so that typing “my pizza
                sauce recipe” finds the right Doc or PDF.
              </p>
              {driveConnected ? (
                <div className="mt-2.5 flex items-center gap-2 rounded-tile bg-surface py-1.5 pl-3.5 pr-1.5">
                  <Folder
                    className="h-5 w-5 shrink-0 text-accent"
                    aria-hidden="true"
                  />
                  <span className="min-w-0 flex-1 truncate text-meta font-semibold">
                    {recipesFolder ? recipesFolder.name : 'All of Drive'}
                  </span>
                  {recipesFolder && (
                    <IconButton
                      tone="danger"
                      onClick={() => onSaveRecipesFolder(null)}
                      aria-label="Clear recipes folder"
                    >
                      <Trash2 className="h-5 w-5" />
                    </IconButton>
                  )}
                  <Button
                    variant="on-surface"
                    size="sm"
                    onClick={() => setPickingFolder(true)}
                  >
                    {recipesFolder ? 'Change' : 'Choose'}
                  </Button>
                </div>
              ) : authConfigured ? (
                <ButtonLink
                  href={LOGIN_URLS.drive}
                  variant="secondary"
                  size="sm"
                  className="mt-2.5 w-full"
                >
                  <LogIn className="h-5 w-5" />
                  {driveExpired
                    ? 'Reconnect Google Drive'
                    : 'Connect Google Drive'}
                </ButtonLink>
              ) : (
                <p className="mt-2 text-note">
                  Add your Google sign-in details to <code>.env.local</code>{' '}
                  first.
                </p>
              )}
            </Section>

            <Section title="Google Drive backup">
              <label className="mt-1 flex min-h-13 cursor-pointer items-center justify-between gap-4">
                <span>
                  <span className="block text-meta font-semibold">
                    Save meal photos
                  </span>
                  <span className="block text-caption text-ink-muted">
                    Keeps logged photos in KetoLog/Meal Photos
                  </span>
                </span>
                <input
                  type="checkbox"
                  checked={saveMealPhotos}
                  onChange={(e) => onToggleSaveMealPhotos(e.target.checked)}
                  className="h-6 w-6 shrink-0"
                />
              </label>

              {driveConnected && (
                <div className="mt-3 space-y-5">
                  <div>
                    <p className="text-meta font-semibold">
                      Settings and favorites
                    </p>
                    <p className="break-words text-caption text-ink-muted">
                      {workspace.status?.hasBackup
                        ? `Backed up to KetoLog/ketolog-config.json${backupDate ? ` on ${backupDate}` : ''}`
                        : 'Backed up to your KetoLog folder automatically.'}
                    </p>
                    <div className="mt-2 grid grid-cols-2 gap-2">
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={workspace.backUp}
                        disabled={workspace.busy !== null}
                      >
                        {workspace.busy === 'backup' ? (
                          <Loader2 className="h-5 w-5 animate-spin" />
                        ) : (
                          <CloudUpload className="h-5 w-5" />
                        )}
                        Back up now
                      </Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={workspace.restore}
                        disabled={workspace.busy !== null}
                      >
                        {workspace.busy === 'restore' ? (
                          <Loader2 className="h-5 w-5 animate-spin" />
                        ) : (
                          <CloudDownload className="h-5 w-5" />
                        )}
                        Restore
                      </Button>
                    </div>
                  </div>

                  <div>
                    <p className="text-meta font-semibold">
                      History spreadsheet
                    </p>
                    <p className="text-caption text-ink-muted">
                      {workspace.loading && !workspace.status
                        ? 'Checking…'
                        : workspace.status?.exists
                          ? `${workspace.status.rowCount ?? 0} daily rows, kept up to date automatically`
                          : 'Created the first time you sync in Insights.'}
                    </p>
                    {workspace.status?.exists && !confirmDeleteSheet && (
                      <div className="mt-2 grid grid-cols-2 gap-2">
                        {workspace.status.spreadsheetUrl && (
                          <ButtonLink
                            variant="secondary"
                            size="sm"
                            href={workspace.status.spreadsheetUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            <ExternalLink className="h-5 w-5" />
                            Open
                          </ButtonLink>
                        )}
                        <Button
                          variant="danger-soft"
                          size="sm"
                          onClick={() => setConfirmDeleteSheet(true)}
                        >
                          <Trash2 className="h-5 w-5" />
                          Delete
                        </Button>
                      </div>
                    )}
                    {confirmDeleteSheet && (
                      <div className="mt-2 rounded-tile bg-surface p-3.5">
                        <p className="text-meta">
                          Move <strong>KetoLog History</strong> to your Google
                          Drive Trash? Your Google Health log isn’t affected,
                          and your next sync makes a new spreadsheet.
                        </p>
                        <div className="mt-3 grid grid-cols-2 gap-2">
                          <Button
                            variant="on-surface"
                            size="sm"
                            onClick={() => setConfirmDeleteSheet(false)}
                            disabled={deletingSheet}
                          >
                            Cancel
                          </Button>
                          <Button
                            variant="danger"
                            size="sm"
                            onClick={handleDeleteSheet}
                            disabled={deletingSheet}
                          >
                            {deletingSheet && (
                              <Loader2 className="h-5 w-5 animate-spin" />
                            )}
                            Move to Trash
                          </Button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {workspace.notice && (
                <Notice tone="info" className="mt-3">
                  {workspace.notice}
                </Notice>
              )}
              {workspace.error && (
                <Notice className="mt-3">{workspace.error}</Notice>
              )}
            </Section>

            {/* Temporary: remove with public/cast-test once casting is decided */}
            <Section title="Cast test">
              <p className="mt-1 text-note text-ink-muted">
                Sends a made-up recipe to a Nest display. Nothing is saved.
              </p>
              <ButtonLink
                href="/cast-test/phone.html"
                variant="secondary"
                size="sm"
                className="mt-2.5 w-full"
              >
                Open the cast test
              </ButtonLink>
            </Section>

            {(authenticated || authConfigured) && (
              <Section title="Google Health">
                {authenticated ? (
                  <Button
                    variant="danger-soft"
                    size="sm"
                    className="mt-2.5 w-full"
                    onClick={onSignOut}
                  >
                    <LogOut className="h-5 w-5" />
                    Sign out
                  </Button>
                ) : (
                  <ButtonLink
                    href={LOGIN_URLS.health}
                    size="sm"
                    className="mt-2.5 w-full"
                  >
                    <LogIn className="h-5 w-5" />
                    Connect Google
                  </ButtonLink>
                )}
              </Section>
            )}
          </SheetBody>

          <SheetFooter>
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit">Save targets</Button>
          </SheetFooter>
        </form>
      )}
    </Sheet>
  );
}
