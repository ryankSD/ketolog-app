'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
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
  Search,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { computeMacroSplitPercentages } from '@/lib/client-utils';
import {
  DEFAULT_DAILY_TARGETS,
  type DailyTargets,
  type DriveFolderConfig,
  type DriveFolderItem,
  type DriveWorkspaceStatus,
} from '@/lib/types';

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
  const [folders, setFolders] = useState<DriveFolderItem[]>([]);
  const [loadingFolders, setLoadingFolders] = useState(false);
  const [folderError, setFolderError] = useState<string | null>(null);

  // Managed Drive Workspace & Backup governance state
  const [workspaceStatus, setWorkspaceStatus] =
    useState<DriveWorkspaceStatus | null>(null);
  const [loadingWorkspace, setLoadingWorkspace] = useState(false);
  const [confirmDeleteSheet, setConfirmDeleteSheet] = useState(false);
  const [deletingSheet, setDeletingSheet] = useState(false);
  const [backupBusy, setBackupBusy] = useState<'backup' | 'restore' | null>(null);
  const [governanceNotice, setGovernanceNotice] = useState<string | null>(null);
  const [governanceError, setGovernanceError] = useState<string | null>(null);

  const previewSplit = computeMacroSplitPercentages({
    calories: Math.max(0, Number(calories) || 0),
    fatGrams: Math.max(0, Number(fatGrams) || 0),
    proteinGrams: Math.max(0, Number(proteinGrams) || 0),
    netCarbsGrams: Math.max(0, Number(netCarbsGrams) || 0),
  });

  const loadWorkspaceStatus = useCallback(async () => {
    if (!driveConnected) return;
    setLoadingWorkspace(true);
    try {
      const res = await fetch('/api/drive/workspace', { cache: 'no-store' });
      const data = await res.json().catch(() => ({}));
      if (res.status === 401 && data.code === 'DRIVE_AUTH_EXPIRED') {
        onDriveExpired();
        return;
      }
      if (res.ok && data.status) {
        setWorkspaceStatus(data.status as DriveWorkspaceStatus);
      }
    } catch {
      // Non-fatal
    } finally {
      setLoadingWorkspace(false);
    }
  }, [driveConnected, onDriveExpired]);

  useEffect(() => {
    if (driveConnected && !pickingFolder) {
      loadWorkspaceStatus();
    }
  }, [driveConnected, pickingFolder, loadWorkspaceStatus]);

  const loadFolders = useCallback(
    async (searchText: string) => {
      if (!driveConnected) return;
      setLoadingFolders(true);
      setFolderError(null);

      try {
        const params = new URLSearchParams();
        if (searchText.trim()) {
          params.set('q', searchText.trim());
        }
        const qs = params.toString();
        const res = await fetch(`/api/drive/folders${qs ? `?${qs}` : ''}`, {
          cache: 'no-store',
        });
        const data = await res.json().catch(() => ({}));

        if (res.status === 401) {
          onDriveExpired();
          setPickingFolder(false);
          return;
        }

        if (!res.ok) {
          setFolderError(
            data.error ||
              `Could not load Google Drive folders (HTTP ${res.status}).`
          );
          return;
        }

        setFolders(Array.isArray(data.folders) ? data.folders : []);
      } catch {
        setFolderError('Network error while loading Google Drive folders.');
      } finally {
        setLoadingFolders(false);
      }
    },
    [driveConnected, onDriveExpired]
  );

  useEffect(() => {
    if (!pickingFolder || !driveConnected) return;
    const timer = window.setTimeout(() => {
      loadFolders(folderQuery);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [pickingFolder, driveConnected, folderQuery, loadFolders]);

  const handleDeleteSpreadsheet = async () => {
    setDeletingSheet(true);
    setGovernanceError(null);
    setGovernanceNotice(null);

    try {
      const res = await fetch('/api/drive/workspace', { method: 'DELETE' });
      const data = await res.json().catch(() => ({}));
      if (res.status === 401) {
        onDriveExpired();
        return;
      }
      if (!res.ok) {
        setGovernanceError(
          data.error || `Could not delete spreadsheet (HTTP ${res.status}).`
        );
        return;
      }
      setConfirmDeleteSheet(false);
      if (data.status) {
        setWorkspaceStatus(data.status as DriveWorkspaceStatus);
      }
      setGovernanceNotice(
        'KetoLog History moved to Google Drive Trash. A fresh sheet will be created automatically on your next sync.'
      );
    } catch {
      setGovernanceError('Network error while deleting KetoLog History.');
    } finally {
      setDeletingSheet(false);
    }
  };

  const handleManualBackup = async () => {
    setBackupBusy('backup');
    setGovernanceError(null);
    setGovernanceNotice(null);
    const ok = await onBackupNow();
    setBackupBusy(null);
    if (ok) {
      setGovernanceNotice('Settings & favorites backed up to KetoLog/ketolog-config.json.');
      loadWorkspaceStatus();
    } else {
      setGovernanceError(
        'Could not write backup. Reconnect Google Drive if you recently added the drive.file scope.'
      );
    }
  };

  const handleManualRestore = async () => {
    setBackupBusy('restore');
    setGovernanceError(null);
    setGovernanceNotice(null);
    const ok = await onRestoreBackup();
    setBackupBusy(null);
    if (ok) {
      setGovernanceNotice('Restored settings & favorites from Google Drive backup.');
    } else {
      setGovernanceError('No KetoLog backup file found in Google Drive yet.');
    }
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
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Settings"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-0 backdrop-blur-sm sm:items-center sm:p-4"
    >
      <div className="flex max-h-[90dvh] w-full max-w-md flex-col overflow-hidden rounded-t-2xl border border-zinc-800 bg-zinc-950 shadow-2xl sm:rounded-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-zinc-800 px-4 py-3">
          <div className="flex items-center gap-2">
            {pickingFolder && (
              <button
                type="button"
                onClick={() => setPickingFolder(false)}
                aria-label="Back to settings"
                className="rounded-lg p-1 text-zinc-400 transition hover:bg-zinc-800 hover:text-zinc-100"
              >
                <ArrowLeft className="h-4 w-4" />
              </button>
            )}
            <div>
              <h2 className="text-base font-semibold text-zinc-100">
                {pickingFolder ? 'Choose Recipes Folder' : 'Settings'}
              </h2>
              <p className="text-xs text-zinc-400">
                {pickingFolder
                  ? 'Includes My Drive, Shared with me, and Shared Drives.'
                  : 'Targets, Google Drive backup, photos & history sheet.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="rounded-lg p-1.5 text-zinc-400 transition hover:bg-zinc-800 hover:text-zinc-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {pickingFolder ? (
          <>
            <div className="flex items-center gap-2 border-b border-zinc-800/80 px-4 py-2.5">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
                <input
                  type="search"
                  value={folderQuery}
                  onChange={(e) => setFolderQuery(e.target.value)}
                  placeholder="Search folders (including shared)..."
                  className="w-full rounded-xl border border-zinc-800 bg-zinc-900 py-2 pl-9 pr-3 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-sky-500 focus:outline-none"
                />
              </div>
              <button
                type="button"
                onClick={() => loadFolders(folderQuery)}
                disabled={loadingFolders}
                aria-label="Refresh folders"
                className="rounded-xl border border-zinc-800 bg-zinc-900 p-2 text-zinc-400 transition hover:border-zinc-700 hover:text-zinc-100 disabled:opacity-50"
              >
                <RefreshCw
                  className={`h-4 w-4 ${loadingFolders ? 'animate-spin text-sky-400' : ''}`}
                />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
              {folderError && (
                <div className="mb-3 flex items-start gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2.5 text-xs text-rose-200">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                  <span className="break-words">{folderError}</span>
                </div>
              )}

              {loadingFolders && folders.length === 0 ? (
                <div className="flex items-center justify-center py-10 text-sm text-zinc-400">
                  <Loader2 className="mr-2 h-4 w-4 animate-spin text-sky-400" />
                  Loading Google Drive folders...
                </div>
              ) : folders.length === 0 ? (
                <div className="py-10 text-center text-xs text-zinc-500">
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
                            setPickingFolder(false);
                          }}
                          className={`flex w-full items-center justify-between gap-2.5 rounded-xl border px-3 py-2.5 text-left transition active:scale-[0.99] ${
                            isSelected
                              ? 'border-sky-500/50 bg-sky-500/10'
                              : 'border-zinc-800/80 bg-zinc-900/60 hover:border-zinc-700 hover:bg-zinc-900'
                          }`}
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <Folder className="h-4 w-4 shrink-0 text-sky-400" />
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="truncate text-sm font-medium text-zinc-100">
                                  {folder.name}
                                </span>
                                {folder.shared && (
                                  <span className="inline-flex shrink-0 items-center gap-0.5 rounded bg-zinc-800 px-1.5 py-0.5 text-[10px] font-medium text-zinc-300">
                                    <Users className="h-2.5 w-2.5 text-sky-400" />
                                    Shared
                                  </span>
                                )}
                              </div>
                              {folder.ownerName && (
                                <p className="truncate text-[11px] text-zinc-500">
                                  Owner: {folder.ownerName}
                                </p>
                              )}
                            </div>
                          </div>

                          {isSelected ? (
                            <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-sky-500/20 px-2 py-0.5 text-[11px] font-medium text-sky-300">
                              <Check className="h-3 w-3" />
                              Selected
                            </span>
                          ) : (
                            <span className="shrink-0 text-xs font-medium text-sky-400">
                              Select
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
        ) : (
          <form
            onSubmit={handleSubmit}
            className="flex flex-1 flex-col overflow-hidden"
          >
            <div className="flex-1 space-y-4 overflow-y-auto p-4">
              {/* Daily Macro Targets */}
              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="text-xs font-medium text-zinc-300">
                    Daily Calories (kcal)
                  </span>
                  <input
                    type="number"
                    min="500"
                    max="10000"
                    step="1"
                    required
                    value={calories}
                    onChange={(e) => setCalories(e.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm tabular-nums text-zinc-100 focus:border-sky-500 focus:outline-none"
                  />
                </label>

                <label className="block">
                  <span className="text-xs font-medium text-zinc-300">
                    Daily Fat (g)
                  </span>
                  <input
                    type="number"
                    min="0"
                    max="500"
                    step="1"
                    required
                    value={fatGrams}
                    onChange={(e) => setFatGrams(e.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm tabular-nums text-zinc-100 focus:border-sky-500 focus:outline-none"
                  />
                </label>

                <label className="block">
                  <span className="text-xs font-medium text-zinc-300">
                    Daily Protein (g)
                  </span>
                  <input
                    type="number"
                    min="10"
                    max="500"
                    step="1"
                    required
                    value={proteinGrams}
                    onChange={(e) => setProteinGrams(e.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm tabular-nums text-zinc-100 focus:border-sky-500 focus:outline-none"
                  />
                </label>

                <label className="block">
                  <span className="text-xs font-medium text-zinc-300">
                    Daily Net Carbs (g)
                  </span>
                  <input
                    type="number"
                    min="0"
                    max="200"
                    step="1"
                    required
                    value={netCarbsGrams}
                    onChange={(e) => setNetCarbsGrams(e.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm tabular-nums text-zinc-100 focus:border-sky-500 focus:outline-none"
                  />
                </label>
              </div>

              <div className="rounded-xl border border-zinc-800 bg-zinc-900/70 px-3 py-2.5 text-xs text-zinc-400">
                <div className="font-medium text-zinc-300 tabular-nums">
                  Macro split: Fat {previewSplit.fatPct}% · Protein{' '}
                  {previewSplit.proteinPct}% · Net Carbs{' '}
                  {previewSplit.netCarbsPct}%
                </div>
                <div className="mt-0.5 text-[11px] text-zinc-500 tabular-nums">
                  Implied from macros:{' '}
                  {previewSplit.impliedCalories.toLocaleString()} kcal
                </div>
              </div>

              {/* Google Drive Recipes Folder Setting */}
              <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-3">
                <div className="flex items-center gap-2">
                  <FolderOpen className="h-4 w-4 text-sky-400" />
                  <h3 className="text-xs font-semibold text-zinc-200">
                    Google Drive Recipes Folder
                  </h3>
                </div>
                <p className="mt-1 text-[11px] leading-relaxed text-zinc-400">
                  Pick a folder (including shared folders) so saying things like{' '}
                  <span className="text-zinc-200">
                    &ldquo;my pizza sauce recipe&rdquo;
                  </span>{' '}
                  automatically finds the right Doc or PDF.
                </p>

                {!driveConnected ? (
                  <div className="mt-2.5">
                    {authConfigured ? (
                      <a
                        href="/api/auth/login?service=drive"
                        className="inline-flex items-center gap-1.5 rounded-lg bg-sky-500/15 px-3 py-1.5 text-xs font-semibold text-sky-300 transition hover:bg-sky-500 hover:text-zinc-950"
                      >
                        <LogIn className="h-3.5 w-3.5" />
                        {driveExpired
                          ? 'Reconnect Google Drive'
                          : 'Connect Google Drive'}
                      </a>
                    ) : (
                      <p className="text-[11px] text-amber-300">
                        Configure Google OAuth credentials first.
                      </p>
                    )}
                  </div>
                ) : (
                  <div className="mt-2.5 flex items-center justify-between gap-2 rounded-lg border border-zinc-800 bg-zinc-950/80 px-2.5 py-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <Folder className="h-4 w-4 shrink-0 text-sky-400" />
                      <span className="truncate text-xs font-medium text-zinc-200">
                        {recipesFolder
                          ? recipesFolder.name
                          : 'All Drive (no folder set)'}
                      </span>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setPickingFolder(true)}
                        className="rounded-lg bg-sky-500/15 px-2.5 py-1 text-[11px] font-semibold text-sky-300 transition hover:bg-sky-500 hover:text-zinc-950"
                      >
                        {recipesFolder ? 'Change' : 'Choose'}
                      </button>
                      {recipesFolder && (
                        <button
                          type="button"
                          onClick={() => onSaveRecipesFolder(null)}
                          title="Clear recipes folder"
                          aria-label="Clear recipes folder"
                          className="rounded-lg p-1 text-zinc-500 transition hover:bg-zinc-800 hover:text-rose-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* KetoLog Managed Drive Data Folder (Photos, Backup, History Sheet) */}
              <div className="space-y-2.5 rounded-xl border border-zinc-800 bg-zinc-900/60 p-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <FileSpreadsheet className="h-4 w-4 text-sky-400" />
                    <h3 className="text-xs font-semibold text-zinc-200">
                      KetoLog Drive Data &amp; Backup
                    </h3>
                  </div>
                  {loadingWorkspace && (
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-sky-400" />
                  )}
                </div>

                {/* Save Meal Photos Toggle */}
                <label className="flex cursor-pointer items-start justify-between gap-3 rounded-lg border border-zinc-800 bg-zinc-950/70 px-2.5 py-2">
                  <div className="flex items-start gap-2">
                    <Camera className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sky-400" />
                    <div>
                      <span className="block text-xs font-medium text-zinc-200">
                        Save meal photos to Google Drive
                      </span>
                      <span className="block text-[10px] text-zinc-500">
                        Archives logged photos into{' '}
                        <code className="font-mono text-zinc-400">
                          KetoLog/Meal Photos/
                        </code>
                      </span>
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={saveMealPhotos}
                    onChange={(e) => onToggleSaveMealPhotos(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-zinc-700 bg-zinc-900 accent-sky-500"
                  />
                </label>

                {driveConnected && (
                  <>
                    {/* Settings & Favorites Cloud Backup */}
                    <div className="rounded-lg border border-zinc-800 bg-zinc-950/70 p-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <p className="text-xs font-medium text-zinc-200">
                            Settings &amp; Favorites Backup
                          </p>
                          <p className="text-[10px] text-zinc-500">
                            {workspaceStatus?.hasBackup
                              ? `Saved in KetoLog/ketolog-config.json${
                                  workspaceStatus.backupUpdatedAt
                                    ? ` · ${new Date(workspaceStatus.backupUpdatedAt).toLocaleDateString()}`
                                    : ''
                                }`
                              : 'Auto-backs up targets, favorites & folder settings to KetoLog/.'}
                          </p>
                        </div>
                      </div>
                      <div className="mt-2 flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={handleManualBackup}
                          disabled={backupBusy !== null}
                          className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-[11px] font-medium text-zinc-200 transition hover:border-sky-500/40 hover:text-sky-300 disabled:opacity-50"
                        >
                          {backupBusy === 'backup' ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <CloudUpload className="h-3 w-3 text-sky-400" />
                          )}
                          Backup Now
                        </button>
                        <button
                          type="button"
                          onClick={handleManualRestore}
                          disabled={backupBusy !== null}
                          className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-[11px] font-medium text-zinc-200 transition hover:border-sky-500/40 hover:text-sky-300 disabled:opacity-50"
                        >
                          {backupBusy === 'restore' ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <CloudDownload className="h-3 w-3 text-sky-400" />
                          )}
                          Restore
                        </button>
                      </div>
                    </div>

                    {/* Managed History Spreadsheet + Delete Confirmation */}
                    <div className="rounded-lg border border-zinc-800 bg-zinc-950/70 p-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-xs font-medium text-zinc-200">
                            KetoLog History Spreadsheet
                          </p>
                          <p className="text-[10px] text-zinc-500">
                            {workspaceStatus?.exists
                              ? `${workspaceStatus.rowCount ?? 0} daily rows · managed automatically`
                              : 'Auto-created when you sync on the Insights tab.'}
                          </p>
                        </div>
                        {workspaceStatus?.exists &&
                          workspaceStatus.spreadsheetUrl && (
                            <a
                              href={workspaceStatus.spreadsheetUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-sky-500/15 px-2 py-1 text-[11px] font-semibold text-sky-300 hover:bg-sky-500 hover:text-zinc-950"
                            >
                              Open
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          )}
                      </div>

                      {workspaceStatus?.exists && !confirmDeleteSheet && (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteSheet(true)}
                          className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 text-[11px] font-medium text-rose-300 transition hover:bg-rose-500/20"
                        >
                          <Trash2 className="h-3 w-3" />
                          Delete History Spreadsheet
                        </button>
                      )}

                      {confirmDeleteSheet && (
                        <div className="mt-2 rounded-lg border border-rose-500/40 bg-rose-500/10 p-2.5 text-[11px] text-rose-200">
                          <div className="flex items-start gap-1.5">
                            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-400" />
                            <p>
                              Move <strong>KetoLog History</strong> to your
                              Google Drive Trash? Your Google Health logs stay
                              safe, and a fresh sheet will auto-create on your
                              next sync.
                            </p>
                          </div>
                          <div className="mt-2 flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteSheet(false)}
                              disabled={deletingSheet}
                              className="rounded-lg border border-zinc-700 px-2.5 py-1 text-[11px] text-zinc-300 hover:bg-zinc-800"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              onClick={handleDeleteSpreadsheet}
                              disabled={deletingSheet}
                              className="inline-flex items-center gap-1 rounded-lg bg-rose-500 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-rose-400 disabled:opacity-50"
                            >
                              {deletingSheet && (
                                <Loader2 className="h-3 w-3 animate-spin" />
                              )}
                              Confirm Delete
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </>
                )}

                {governanceNotice && (
                  <p className="text-[11px] text-sky-300">{governanceNotice}</p>
                )}
                {governanceError && (
                  <p className="text-[11px] text-rose-300">{governanceError}</p>
                )}
              </div>
            </div>

            <div className="flex items-center justify-between border-t border-zinc-800 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
              <button
                type="button"
                onClick={handleReset}
                className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium text-zinc-400 transition hover:bg-zinc-900 hover:text-zinc-200"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset Targets
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-xl border border-zinc-700 px-4 py-2 text-sm font-medium text-zinc-300 transition hover:bg-zinc-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-sky-500 px-4 py-2 text-sm font-semibold text-zinc-950 transition hover:bg-sky-400 active:scale-[0.98]"
                >
                  <Save className="h-4 w-4" />
                  Save
                </button>
              </div>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
