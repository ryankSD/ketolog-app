'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  Check,
  CloudDownload,
  CloudUpload,
  ExternalLink,
  FileSpreadsheet,
  Folder,
  FolderOpen,
  Loader2,
  LogIn,
  RefreshCw,
  RotateCcw,
  Save,
  Trash2,
  Users,
} from 'lucide-react';
import { useDriveSearch } from '@/hooks/use-drive-search';
import { useDriveWorkspace } from '@/hooks/use-drive-workspace';
import { LOGIN_URLS, listDriveFolders } from '@/lib/api-client';
import { computeMacroSplitPercentages } from '@/lib/client-utils';
import {
  DEFAULT_DAILY_TARGETS,
  type DailyTargets,
  type DriveFolderConfig,
} from '@/lib/types';
import { Button, ButtonLink, IconButton } from './ui/button';
import { SearchField, TextField } from './ui/field';
import { ErrorNotice } from './ui/notice';
import { Sheet, SheetBody, SheetFooter } from './ui/sheet';

interface SettingsModalProps {
  targets: DailyTargets;
  recipesFolder: DriveFolderConfig | null;
  saveMealPhotos: boolean;
  driveConnected: boolean;
  driveExpired: boolean;
  authConfigured: boolean;
  onClose: () => void;
  onSave: (targets: DailyTargets) => void;
  onSaveRecipesFolder: (folder: DriveFolderConfig | null) => void;
  onToggleSaveMealPhotos: (enabled: boolean) => void;
  onBackupNow: () => Promise<boolean>;
  onRestoreBackup: () => Promise<boolean>;
  onDriveExpired: () => void;
}

export function SettingsModal({
  targets,
  recipesFolder,
  saveMealPhotos,
  driveConnected,
  driveExpired,
  authConfigured,
  onClose,
  onSave,
  onSaveRecipesFolder,
  onToggleSaveMealPhotos,
  onBackupNow,
  onRestoreBackup,
  onDriveExpired,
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

  const handleSubmit = (e: React.FormEvent) => {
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

  return (
    <Sheet
      title={pickingFolder ? 'Choose Recipes Folder' : 'Settings'}
      description={
        pickingFolder
          ? 'Includes My Drive, Shared with me, and Shared Drives.'
          : 'Targets, Google Drive backup, photos & history sheet.'
      }
      onClose={onClose}
      onBack={pickingFolder ? closeFolderPicker : undefined}
    >
        {pickingFolder ? (
          <>
            <div className="flex items-center gap-2 border-b border-line/80 px-4 py-2.5">
              <SearchField
                value={folderQuery}
                onChange={setFolderQuery}
                placeholder="Search folders (including shared)..."
                aria-label="Search Google Drive folders"
              />
              <IconButton
                onClick={() => void refreshFolders()}
                disabled={loadingFolders}
                aria-label="Refresh folders"
              >
                <RefreshCw
                  className={`h-4 w-4 ${loadingFolders ? 'animate-spin text-accent-bright' : ''}`}
                />
              </IconButton>
            </div>

            <SheetBody className="pb-[max(1rem,env(safe-area-inset-bottom))]">
              {folderError && (
                <ErrorNotice className="mb-3">{folderError}</ErrorNotice>
              )}

              {loadingFolders && folders.length === 0 ? (
                <div className="flex items-center justify-center py-10 text-sm text-ink-muted">
                  <Loader2 className="mr-2 h-4 w-4 animate-spin text-accent-bright" />
                  Loading Google Drive folders...
                </div>
              ) : folders.length === 0 ? (
                <div className="py-10 text-center text-xs text-ink-subtle">
                  No folders matched
                  {folderQuery.trim() ? ` "${folderQuery.trim()}"` : ''}.
                </div>
              ) : (
                <ul className="space-y-1.5">
                  {folders.map((folder) => {
                    const isSelected = recipesFolder?.id === folder.id;
                    return (
                      <li key={folder.id}>
                        <button
                          type="button"
                          onClick={() => {
                            onSaveRecipesFolder({
                              id: folder.id,
                              name: folder.name,
                            });
                            closeFolderPicker();
                          }}
                          className={`flex w-full items-center justify-between min-h-14 gap-2.5 rounded-xl border px-3 py-2.5 text-left transition active:scale-[0.99] ${
                            isSelected
                              ? 'border-accent/50 bg-accent/10'
                              : 'border-line/80 bg-surface/60 hover:border-line-strong hover:bg-surface'
                          }`}
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <Folder className="h-4 w-4 shrink-0 text-accent-bright" />
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="truncate text-sm font-medium text-ink">
                                  {folder.name}
                                </span>
                                {folder.shared && (
                                  <span className="inline-flex shrink-0 items-center gap-0.5 rounded bg-raised px-1.5 py-0.5 text-caption font-medium text-ink-soft">
                                    <Users className="h-2.5 w-2.5 text-accent-bright" />
                                    Shared
                                  </span>
                                )}
                              </div>
                              {folder.ownerName && (
                                <p className="truncate text-caption text-ink-subtle">
                                  Owner: {folder.ownerName}
                                </p>
                              )}
                            </div>
                          </div>

                          {isSelected ? (
                            <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-accent/20 px-2 py-0.5 text-caption font-medium text-accent-ink">
                              <Check className="h-3 w-3" />
                              Selected
                            </span>
                          ) : (
                            <span className="shrink-0 text-xs font-medium text-accent-bright">
                              Select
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
        ) : (
          <form
            onSubmit={handleSubmit}
            className="flex min-h-0 flex-1 flex-col"
          >
            <SheetBody className="space-y-4">
              {/* Daily Macro Targets */}
              <div className="grid grid-cols-2 gap-3">
                <TextField
                  label="Daily Calories (kcal)"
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
                  label="Daily Fat (g)"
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
                  label="Daily Protein (g)"
                  type="number"
                  inputMode="numeric"
                  min="10"
                  max="500"
                  step="1"
                  required
                  value={proteinGrams}
                  onChange={(e) => setProteinGrams(e.target.value)}
                />
                <TextField
                  label="Daily Net Carbs (g)"
                  type="number"
                  inputMode="numeric"
                  min="0"
                  max="200"
                  step="1"
                  required
                  value={netCarbsGrams}
                  onChange={(e) => setNetCarbsGrams(e.target.value)}
                />
              </div>

              <div className="rounded-xl border border-line bg-surface/70 px-3 py-2.5 text-xs text-ink-muted">
                <div className="font-medium text-ink-soft tabular-nums">
                  Macro split: Fat {previewSplit.fatPct}% · Protein{' '}
                  {previewSplit.proteinPct}% · Net Carbs{' '}
                  {previewSplit.netCarbsPct}%
                </div>
                <div className="mt-0.5 text-caption text-ink-subtle tabular-nums">
                  Implied from macros:{' '}
                  {previewSplit.impliedCalories.toLocaleString()} kcal
                </div>
              </div>

              {/* Google Drive Recipes Folder Setting */}
              <div className="rounded-xl border border-line bg-surface/60 p-3">
                <div className="flex items-center gap-2">
                  <FolderOpen className="h-4 w-4 text-accent-bright" />
                  <h3 className="text-xs font-semibold text-ink">
                    Google Drive Recipes Folder
                  </h3>
                </div>
                <p className="mt-1 text-caption leading-relaxed text-ink-muted">
                  Pick a folder (including shared folders) so saying things like{' '}
                  <span className="text-ink">
                    &ldquo;my pizza sauce recipe&rdquo;
                  </span>{' '}
                  automatically finds the right Doc or PDF.
                </p>

                {!driveConnected ? (
                  <div className="mt-2.5">
                    {authConfigured ? (
                      <ButtonLink href={LOGIN_URLS.drive} variant="soft" size="sm">
                        <LogIn className="h-3.5 w-3.5" />
                        {driveExpired
                          ? 'Reconnect Google Drive'
                          : 'Connect Google Drive'}
                      </ButtonLink>
                    ) : (
                      <p className="text-caption text-warning-ink">
                        Configure Google OAuth credentials first.
                      </p>
                    )}
                  </div>
                ) : (
                  <div className="mt-2.5 flex items-center justify-between gap-2 rounded-lg border border-line bg-canvas/80 px-2.5 py-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <Folder className="h-4 w-4 shrink-0 text-accent-bright" />
                      <span className="truncate text-xs font-medium text-ink">
                        {recipesFolder
                          ? recipesFolder.name
                          : 'All Drive (no folder set)'}
                      </span>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <Button
                        variant="soft"
                        size="sm"
                        onClick={() => setPickingFolder(true)}
                      >
                        {recipesFolder ? 'Change' : 'Choose'}
                      </Button>
                      {recipesFolder && (
                        <IconButton
                          tone="danger"
                          size="compact"
                          onClick={() => onSaveRecipesFolder(null)}
                          aria-label="Clear recipes folder"
                        >
                          <Trash2 className="h-4 w-4" />
                        </IconButton>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* KetoLog Managed Drive Data Folder (Photos, Backup, History Sheet) */}
              <div className="space-y-2.5 rounded-xl border border-line bg-surface/60 p-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <FileSpreadsheet className="h-4 w-4 text-accent-bright" />
                    <h3 className="text-xs font-semibold text-ink">
                      KetoLog Drive Data &amp; Backup
                    </h3>
                  </div>
                  {workspace.loading && (
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-accent-bright" />
                  )}
                </div>

                {/* Save Meal Photos Toggle */}
                <label className="flex min-h-12 cursor-pointer items-center justify-between gap-3 rounded-lg border border-line bg-canvas/70 px-2.5 py-2">
                  <div className="flex items-start gap-2">
                    <Camera className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent-bright" />
                    <div>
                      <span className="block text-xs font-medium text-ink">
                        Save meal photos to Google Drive
                      </span>
                      <span className="block text-caption text-ink-subtle">
                        Archives logged photos into{' '}
                        <code className="font-mono text-ink-muted">
                          KetoLog/Meal Photos/
                        </code>
                      </span>
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={saveMealPhotos}
                    onChange={(e) => onToggleSaveMealPhotos(e.target.checked)}
                    className="h-6 w-6 shrink-0 accent-accent"
                  />
                </label>

                {driveConnected && (
                  <>
                    {/* Settings & Favorites Cloud Backup */}
                    <div className="rounded-lg border border-line bg-canvas/70 p-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <p className="text-xs font-medium text-ink">
                            Settings &amp; Favorites Backup
                          </p>
                          <p className="text-caption text-ink-subtle">
                            {workspace.status?.hasBackup
                              ? `Saved in KetoLog/ketolog-config.json${
                                  workspace.status.backupUpdatedAt
                                    ? ` · ${new Date(workspace.status.backupUpdatedAt).toLocaleDateString()}`
                                    : ''
                                }`
                              : 'Auto-backs up targets, favorites & folder settings to KetoLog/.'}
                          </p>
                        </div>
                      </div>
                      <div className="mt-2 flex items-center gap-1.5">
                        <Button
                          variant="secondary"
                          size="sm"
                          className="flex-1"
                          onClick={workspace.backUp}
                          disabled={workspace.busy !== null}
                        >
                          {workspace.busy === 'backup' ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <CloudUpload className="h-3 w-3 text-accent-bright" />
                          )}
                          Backup Now
                        </Button>
                        <Button
                          variant="secondary"
                          size="sm"
                          className="flex-1"
                          onClick={workspace.restore}
                          disabled={workspace.busy !== null}
                        >
                          {workspace.busy === 'restore' ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <CloudDownload className="h-3 w-3 text-accent-bright" />
                          )}
                          Restore
                        </Button>
                      </div>
                    </div>

                    {/* Managed History Spreadsheet + Delete Confirmation */}
                    <div className="rounded-lg border border-line bg-canvas/70 p-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-xs font-medium text-ink">
                            KetoLog History Spreadsheet
                          </p>
                          <p className="text-caption text-ink-subtle">
                            {workspace.status?.exists
                              ? `${workspace.status.rowCount ?? 0} daily rows · managed automatically`
                              : 'Auto-created when you sync on the Insights tab.'}
                          </p>
                        </div>
                        {workspace.status?.exists &&
                          workspace.status.spreadsheetUrl && (
                            <ButtonLink
                              variant="soft"
                              size="sm"
                              href={workspace.status.spreadsheetUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                            >
                              Open
                              <ExternalLink className="h-3 w-3" />
                            </ButtonLink>
                          )}
                      </div>

                      {workspace.status?.exists && !confirmDeleteSheet && (
                        <Button
                          variant="danger-soft"
                          size="sm"
                          className="mt-2"
                          onClick={() => setConfirmDeleteSheet(true)}
                        >
                          <Trash2 className="h-3 w-3" />
                          Delete History Spreadsheet
                        </Button>
                      )}

                      {confirmDeleteSheet && (
                        <div className="mt-2 rounded-lg border border-danger/40 bg-danger/10 p-2.5 text-caption text-danger-ink">
                          <div className="flex items-start gap-1.5">
                            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-danger-bright" />
                            <p>
                              Move <strong>KetoLog History</strong> to your
                              Google Drive Trash? Your Google Health logs stay
                              safe, and a fresh sheet will auto-create on your
                              next sync.
                            </p>
                          </div>
                          <div className="mt-2 flex items-center justify-end gap-1.5">
                            <Button
                              variant="secondary"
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
                                <Loader2 className="h-3 w-3 animate-spin" />
                              )}
                              Confirm Delete
                            </Button>
                          </div>
                        </div>
                      )}
                    </div>
                  </>
                )}

                {workspace.notice && (
                  <p className="text-caption text-accent-ink">{workspace.notice}</p>
                )}
                {workspace.error && (
                  <p className="text-caption text-danger-ink">{workspace.error}</p>
                )}
              </div>
            </SheetBody>

            <SheetFooter>
              <Button
                variant="secondary"
                className="mr-auto"
                onClick={handleReset}
              >
                <RotateCcw className="h-4 w-4" />
                Reset
              </Button>
              <Button variant="secondary" onClick={onClose}>
                Cancel
              </Button>
              <Button type="submit">
                <Save className="h-4 w-4" />
                Save
              </Button>
            </SheetFooter>
          </form>
        )}
    </Sheet>
  );
}
