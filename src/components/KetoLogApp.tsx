'use client';

import { useState } from 'react';
import {
  BarChart3,
  Flame,
  LogIn,
  LogOut,
  RefreshCw,
  Settings,
  Utensils,
  X,
} from 'lucide-react';
import { useKetoLog } from '@/hooks/use-ketolog';
import { LOGIN_URLS } from '@/lib/api-client';
import type { FavoriteFoodItem } from '@/lib/types';
import { ChatInputBar } from './ChatInputBar';
import { ConfirmationModal } from './ConfirmationModal';
import { DrivePickerModal } from './DrivePickerModal';
import { FavoriteEditorModal } from './FavoriteEditorModal';
import { FoodLogList } from './FoodLogList';
import { InsightsTab } from './InsightsTab';
import { MacroDashboard } from './MacroDashboard';
import { ReconnectBanner } from './ReconnectBanner';
import { SettingsModal } from './SettingsModal';
import { ButtonLink, IconButton } from './ui/button';
import { ErrorNotice } from './ui/notice';

interface FavoriteEditorState {
  mode: 'create' | 'edit';
  favorite?: FavoriteFoodItem;
}

export function KetoLogApp() {
  const { auth, preferences, foodLog, composer, ...app } = useKetoLog();
  const [activeTab, setActiveTab] = useState<'log' | 'insights'>('log');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [favoriteEditor, setFavoriteEditor] =
    useState<FavoriteEditorState | null>(null);

  const { selectedDay } = foodLog;

  return (
    <div className="flex min-h-dvh flex-col bg-canvas text-ink">
      {/* Sticky Top Chrome: App Bar + 401 Reconnect Banner + Consumed -> Target -> Remaining Dashboard */}
      <header className="sticky top-0 z-20 border-b border-line/80 bg-canvas/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-2xl items-center justify-between px-3 pt-[max(0.625rem,env(safe-area-inset-top))] pb-1 sm:px-4">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-accent/15 text-accent-bright">
              <Flame className="h-4 w-4" />
            </div>
            <div>
              <h1 className="text-sm font-bold tracking-tight text-ink leading-none">
                KetoLog
              </h1>
              <div className="mt-0.5 flex items-center gap-1.5 text-caption text-ink-subtle">
                <span>
                  {selectedDay
                    ? selectedDay.isToday
                      ? `${selectedDay.weekday}, ${new Date().toLocaleDateString([], { month: 'short', day: 'numeric' })}`
                      : selectedDay.fullLabel
                    : '\u00A0'}
                </span>
                {selectedDay && !selectedDay.isToday && (
                  <button
                    type="button"
                    onClick={foodLog.selectToday}
                    className="tap-area rounded bg-accent/15 px-1.5 py-0.5 text-caption font-semibold text-accent-ink transition hover:bg-accent/25"
                  >
                    Back to Today
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center">
            {/* Log | Insights Tab Switcher */}
            <div
              role="tablist"
              aria-label="App views"
              className="mr-1 inline-flex items-center rounded-xl border border-line bg-surface p-0.5"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'log'}
                onClick={() => setActiveTab('log')}
                className={`inline-flex items-center gap-1 tap-area min-h-10 rounded-lg px-2.5 text-xs font-semibold transition ${
                  activeTab === 'log'
                    ? 'bg-accent text-on-accent'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                <Utensils className="h-3 w-3" />
                Log
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'insights'}
                onClick={() => setActiveTab('insights')}
                className={`inline-flex items-center gap-1 tap-area min-h-10 rounded-lg px-2.5 text-xs font-semibold transition ${
                  activeTab === 'insights'
                    ? 'bg-accent text-on-accent'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                <BarChart3 className="h-3 w-3" />
                Insights
              </button>
            </div>

            {auth.status.authenticated && activeTab === 'log' && (
              <IconButton
                size="compact"
                onClick={() => void foodLog.reload()}
                disabled={foodLog.loading}
                aria-label="Refresh logs from Google Health"
              >
                <RefreshCw
                  className={`h-5 w-5 ${foodLog.loading ? 'animate-spin text-accent-bright' : ''}`}
                />
              </IconButton>
            )}

            <IconButton
              size="compact"
              onClick={() => setSettingsOpen(true)}
              aria-label="Settings"
            >
              <Settings className="h-5 w-5" />
            </IconButton>

            {auth.checked &&
              (auth.status.authenticated ? (
                <IconButton
                  size="compact"
                  onClick={app.signOut}
                  aria-label="Disconnect Google"
                >
                  <LogOut className="h-5 w-5" />
                </IconButton>
              ) : (
                <ButtonLink href={LOGIN_URLS.health} size="sm">
                  <LogIn className="h-4 w-4" />
                  Connect
                </ButtonLink>
              ))}
          </div>
        </div>

        {auth.expiredMessage && (
          <ReconnectBanner message={auth.expiredMessage} />
        )}

        {activeTab === 'log' && (
          <MacroDashboard
            consumed={foodLog.consumed}
            targets={preferences.targets}
          />
        )}
      </header>

      {/* Main Scrollable Content */}
      <main className={activeTab === 'log' ? 'flex-1 pb-40' : 'flex-1 pb-10'}>
        {app.error && (
          <div className="mx-auto max-w-2xl px-3 pt-3 sm:px-4">
            <ErrorNotice
              action={
                <IconButton
                  size="compact"
                  onClick={app.dismissError}
                  aria-label="Dismiss error"
                  className="-my-1.5 -mr-2"
                >
                  <X className="h-4 w-4" />
                </IconButton>
              }
            >
              {app.error}
            </ErrorNotice>
          </div>
        )}

        {activeTab === 'log' ? (
          <FoodLogList
            entries={foodLog.dayEntries}
            dayOptions={foodLog.dayOptions}
            selectedDateKey={foodLog.selectedDateKey}
            daysWithEntries={foodLog.daysWithEntries}
            onSelectDateKey={foodLog.selectDay}
            mealFilter={foodLog.mealFilter}
            onSelectMealFilter={foodLog.setMealFilter}
            historyContextCount={foodLog.otherDaysCount}
            authenticated={auth.status.authenticated}
            authConfigured={auth.status.configured}
            loading={!auth.checked || foodLog.loading}
            deletingName={foodLog.deletingName}
            favoriteKeys={preferences.favoriteKeys}
            onToggleFavorite={preferences.toggleFavorite}
            onEdit={composer.startEdit}
            onDelete={foodLog.remove}
            onExampleSelect={composer.setInput}
          />
        ) : (
          <InsightsTab
            authenticated={auth.status.authenticated}
            driveConnected={auth.status.driveConnected}
            driveExpired={auth.status.driveExpired}
            targets={preferences.targets}
            onHealthExpired={auth.markHealthExpired}
            onDriveExpired={auth.markDriveExpired}
          />
        )}
      </main>

      {activeTab === 'log' && (
        <ChatInputBar
          value={composer.input}
          onChange={composer.setInput}
          onSubmit={composer.parse}
          attachments={composer.attachments}
          onAddPhotoFiles={composer.addPhotos}
          onRemoveAttachment={composer.removeAttachment}
          onOpenDrivePicker={composer.openDrivePicker}
          driveConnected={auth.status.driveConnected}
          parsing={composer.parsing}
          processingPhoto={composer.processingPhoto}
          favorites={preferences.favorites}
          quickLoggingFavoriteId={foodLog.quickLoggingId}
          authenticated={auth.status.authenticated}
          onQuickLogFavorite={foodLog.quickLog}
          onEditFavorite={(favorite) =>
            setFavoriteEditor({ mode: 'edit', favorite })
          }
          onCreateFavorite={() => setFavoriteEditor({ mode: 'create' })}
          onManualEntry={composer.startManualEntry}
          onRemoveFavorite={preferences.removeFavorite}
        />
      )}

      {composer.review && (
        <ConfirmationModal
          mode={composer.review.mode}
          initialItems={composer.review.items}
          matchedDriveFiles={composer.review.matchedDriveFiles}
          favoriteKeys={preferences.favoriteKeys}
          saving={composer.saving}
          error={composer.reviewError}
          onCancel={composer.cancelReview}
          onConfirm={composer.confirmReview}
        />
      )}

      {favoriteEditor && (
        <FavoriteEditorModal
          mode={favoriteEditor.mode}
          initialFavorite={favoriteEditor.favorite}
          onCancel={() => setFavoriteEditor(null)}
          onSave={(data, existingId) => {
            preferences.saveFavorite(data, existingId);
            setFavoriteEditor(null);
          }}
        />
      )}

      {composer.drivePickerOpen && (
        <DrivePickerModal
          driveConnected={auth.status.driveConnected}
          driveExpired={auth.status.driveExpired}
          authConfigured={auth.status.configured}
          recipesFolder={preferences.recipesFolder}
          attachedFileIds={composer.attachments.flatMap((a) =>
            a.driveFileId ? [a.driveFileId] : []
          )}
          onClose={composer.closeDrivePicker}
          onSelectFile={composer.toggleDriveFile}
          onDriveExpired={auth.markDriveExpired}
          onDisconnectDrive={app.disconnectDrive}
        />
      )}

      {settingsOpen && (
        <SettingsModal
          targets={preferences.targets}
          recipesFolder={preferences.recipesFolder}
          saveMealPhotos={preferences.saveMealPhotos}
          driveConnected={auth.status.driveConnected}
          driveExpired={auth.status.driveExpired}
          authConfigured={auth.status.configured}
          onClose={() => setSettingsOpen(false)}
          onSave={(targets) => {
            preferences.updateTargets(targets);
            setSettingsOpen(false);
          }}
          onSaveRecipesFolder={preferences.updateRecipesFolder}
          onToggleSaveMealPhotos={preferences.updateSaveMealPhotos}
          onBackupNow={() => preferences.backUp()}
          onRestoreBackup={() => preferences.restore(true)}
          onDriveExpired={auth.markDriveExpired}
        />
      )}
    </div>
  );
}
