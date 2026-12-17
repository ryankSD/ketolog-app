'use client';

import { useState } from 'react';
import { ArrowLeft, Settings2 } from 'lucide-react';
import { useKetoLog } from '@/hooks/use-ketolog';
import { useTheme } from '@/hooks/use-theme';
import { useView } from '@/hooks/use-view';
import type { FavoriteFoodItem } from '@/lib/types';
import { AppNotices } from './AppNotices';
import { ConfirmationModal } from './ConfirmationModal';
import { DrivePickerModal } from './DrivePickerModal';
import { FavoriteEditorModal } from './FavoriteEditorModal';
import { FavoritesSheet } from './FavoritesSheet';
import { InsightsTab } from './InsightsTab';
import { LogScreen } from './LogScreen';
import { RecipeScreen } from './recipes/RecipeScreen';
import { SettingsModal } from './SettingsModal';
import { TopBar } from './TopBar';
import { IconButton } from './ui/button';
import { Toast } from './ui/toast';

export function KetoLogApp() {
  const app = useKetoLog();
  const { auth, preferences, foodLog, composer } = app;
  const { view, openScreen, closeScreen } = useView();
  const { theme, changeTheme } = useTheme();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [favoritesOpen, setFavoritesOpen] = useState(false);
  // Opens over the favorites sheet. 'new' starts an empty one.
  const [favoriteEditor, setFavoriteEditor] = useState<
    FavoriteFoodItem | 'new' | null
  >(null);

  const openSettings = () => setSettingsOpen(true);
  const closeEditor = () => setFavoriteEditor(null);

  return (
    <>
      {view === 'log' && (
        <LogScreen
          app={app}
          onOpenInsights={() => openScreen('insights')}
          onCreateRecipe={() => openScreen('recipe')}
          onOpenSettings={openSettings}
          onOpenFavorites={() => setFavoritesOpen(true)}
        />
      )}
      {view === 'recipe' && (
        <RecipeScreen
          chat={app.recipeChat}
          onBack={closeScreen}
          onFinish={(recipe, finished) => {
            app.recipeFinish.finish(recipe, finished);
            app.recipeChat.clear();
            closeScreen();
          }}
        />
      )}
      {view === 'insights' && (
        <>
          <TopBar
            title="Insights"
            back={
              <IconButton aria-label="Back to the log" onClick={closeScreen}>
                <ArrowLeft />
              </IconButton>
            }
            actions={
              <IconButton aria-label="Settings" onClick={openSettings}>
                <Settings2 />
              </IconButton>
            }
          />
          <main className="mx-auto max-w-3xl px-3 pb-[calc(24px+var(--safe-b))] pt-3">
            <AppNotices
              expiredMessage={auth.expiredMessage}
              error={app.error}
              onDismissError={app.dismissError}
              unsaved={app.foodLog.unsaved}
              onDismissUnsaved={app.foodLog.dismissUnsaved}
              className="mb-3"
            />
            <InsightsTab
              authenticated={auth.status.authenticated}
              driveConnected={auth.status.driveConnected}
              driveExpired={auth.status.driveExpired}
              targets={preferences.targets}
              onHealthExpired={auth.markHealthExpired}
              onDriveExpired={auth.markDriveExpired}
            />
          </main>
        </>
      )}

      <Toast toast={app.toast} onDismiss={app.dismissToast} />

      {favoritesOpen && (
        <FavoritesSheet
          favorites={preferences.favorites}
          onClose={() => setFavoritesOpen(false)}
          onLog={(favorite) => {
            setFavoritesOpen(false);
            app.tapFavorite(favorite, 'menu');
          }}
          onEdit={setFavoriteEditor}
          onRemove={preferences.removeFavorite}
          onReorder={preferences.reorderFavorites}
          onCreate={() => setFavoriteEditor('new')}
          onManualEntry={() => {
            setFavoritesOpen(false);
            composer.startManualEntry();
          }}
        />
      )}

      {favoriteEditor && (
        <FavoriteEditorModal
          favorite={favoriteEditor === 'new' ? undefined : favoriteEditor}
          onCancel={closeEditor}
          onSave={(data, existingId) => {
            preferences.saveFavorite(data, existingId);
            closeEditor();
          }}
          onRemove={(id) => {
            preferences.removeFavorite(id);
            closeEditor();
          }}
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
          favoriteTaps={preferences.favoriteTaps}
          theme={theme}
          authenticated={auth.status.authenticated}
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
          onChangeFavoriteTaps={preferences.updateFavoriteTaps}
          onChangeTheme={changeTheme}
          onBackupNow={() => preferences.backUp()}
          onRestoreBackup={() => preferences.restore(true)}
          onDriveExpired={auth.markDriveExpired}
          onSignOut={() => {
            setSettingsOpen(false);
            void app.signOut();
          }}
        />
      )}
    </>
  );
}
