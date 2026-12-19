'use client';

import { useState } from 'react';
import { ArrowLeft, Settings2 } from 'lucide-react';
import { useCast } from '@/hooks/use-cast';
import { useChatBox } from '@/hooks/use-chat-box';
import { useDockHeight } from '@/hooks/use-dock-height';
import { useKetoLog } from '@/hooks/use-ketolog';
import { useRecipePages } from '@/hooks/use-recipe-pages';
import { RECIPE_FAVORITE_PREFIX } from '@/hooks/use-recipes';
import { useTheme } from '@/hooks/use-theme';
import { useView } from '@/hooks/use-view';
import { isDemoMode } from '@/lib/demo/demo-mode';
import type { FavoriteFoodItem } from '@/lib/types';
import { AppNotices } from './AppNotices';
import { ConfirmationModal } from './ConfirmationModal';
import { DrivePickerModal } from './DrivePickerModal';
import { FavoriteEditorModal } from './FavoriteEditorModal';
import { FavoritesSheet } from './FavoritesSheet';
import { InsightsTab } from './InsightsTab';
import { LogScreen } from './LogScreen';
import { AskSheet, LogSheet, QuestionSheet } from './recipes/LogSheet';
import { RecipeScreen } from './recipes/RecipeScreen';
import { RecipesScreen } from './recipes/RecipesScreen';
import { PrintSheet } from './recipes/SaveSheet';
import { SettingsModal } from './SettingsModal';
import { TopBar } from './TopBar';
import { IconButton } from './ui/button';
import { MessageBox } from './ui/message-box';
import { Toast } from './ui/toast';

const recipeIdOf = (favorite: FavoriteFoodItem) =>
  favorite.id.startsWith(RECIPE_FAVORITE_PREFIX)
    ? favorite.id.slice(RECIPE_FAVORITE_PREFIX.length)
    : null;

export function KetoLogApp() {
  const app = useKetoLog();
  const { auth, preferences, composer, recipes, recipeChat } = app;
  const { view, openScreen, closeScreen } = useView();
  const { theme, changeTheme } = useTheme();
  const pages = useRecipePages(app, { view, openScreen });
  const cast = useCast(app.recipeBook, recipes.book.recipes, view === 'recipe', app.showToast);
  const chatBox = useChatBox(composer, recipeChat, () => openScreen('recipe'));
  const recipesDockRef = useDockHeight();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [favoritesOpen, setFavoritesOpen] = useState(false);
  // Opens over the favorites sheet. 'new' starts an empty one.
  const [favoriteEditor, setFavoriteEditor] = useState<
    FavoriteFoodItem | 'new' | null
  >(null);

  const openSettings = () => setSettingsOpen(true);
  const closeEditor = () => setFavoriteEditor(null);
  const createRecipe = () => {
    recipeChat.startNew();
    openScreen('recipe');
  };
  const findRecipe = (id: string | null) =>
    recipes.book.recipes.find((r) => r.id === id) ?? null;

  return (
    <>
      {view === 'log' && (
        <LogScreen
          app={app}
          onSubmit={chatBox.submit}
          planned={pages.planned}
          plannedOpen={pages.plannedOpen}
          onTogglePlanned={() => pages.setPlannedOpen(!pages.plannedOpen)}
          planActions={pages.planActions}
          onOpenRecipes={() => openScreen('recipes')}
          onOpenInsights={() => openScreen('insights')}
          onCreateRecipe={createRecipe}
          onOpenSettings={openSettings}
          onOpenFavorites={() => setFavoritesOpen(true)}
        />
      )}
      {view === 'recipes' && (
        <RecipesScreen
          book={recipes.book}
          list={pages.list}
          unsaved={pages.unsaved}
          isSample={isDemoMode()}
          syncing={pages.syncing}
          dockRef={recipesDockRef}
          dock={
            <MessageBox
              value={chatBox.newRecipe}
              onChange={chatBox.setNewRecipe}
              onSend={chatBox.createRecipe}
              placeholder="Create a new recipe"
              sendLabel="Create recipe"
            />
          }
          planActions={pages.planActions}
          onBack={closeScreen}
          onSync={() => {
            void app.recipeBook.sync();
            pages.list.drive.refresh();
          }}
          onOpenInsights={() => openScreen('insights')}
          onOpenSettings={openSettings}
          onOpenRecipe={pages.openRecipe}
          onResume={pages.resume}
          onDiscard={pages.discard}
          onLogBatch={(batch) =>
            recipes.startLog({ recipeId: batch.recipeId, batchId: batch.id })
          }
          onToss={(batch) => recipes.toss(batch.id)}
          onKeep={(batch) => recipes.keepBatch(batch.id)}
          onStar={(recipe) => recipes.star(recipe.id)}
          onShare={(recipe) => void recipes.share(recipe)}
          onDelete={(recipe) => recipes.remove(recipe.id)}
          notices={
            <AppNotices
              expiredMessage={null}
              error={app.error}
              onDismissError={app.dismissError}
              unsaved={[]}
              onDismissUnsaved={app.foodLog.dismissUnsaved}
              className="mb-3 mt-1.5"
            />
          }
          onOpenFile={pages.openFile}
          onConnectDrive={pages.rememberToReturn}
        />
      )}
      {view === 'recipe' && (
        <RecipeScreen
          chat={recipeChat}
          base={pages.base}
          unsaved={pages.isOpenUnsaved}
          linked={pages.linked}
          docState={pages.docState}
          fileChange={pages.fileChange}
          onReadAgain={pages.readAgain}
          folderName={preferences.recipesFolder?.name ?? 'your Google Drive'}
          casting={pages.base?.id === cast.castingId ? cast.controls : null}
          onCast={cast.available ? cast.cast : undefined}
          onBack={closeScreen}
          onOpenLinked={pages.openLinked}
          onSave={pages.save}
          onLog={pages.logRecipe}
          onPrint={recipes.print}
          onShare={(recipe) => void recipes.share(recipe)}
          onRetryDoc={recipes.retryDoc}
          onRememberPreference={pages.rememberPreference}
        />
      )}
      {view === 'insights' && (
        <>
          <TopBar
            title="Insights"
            back={
              <IconButton aria-label="Back" onClick={closeScreen}>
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

      {pages.logging && (
        <LogSheet
          key={`${pages.logging.recipe.id} ${pages.logging.target.planId ?? ''}`}
          recipe={pages.logging.recipe}
          note={pages.logging.note}
          plan={pages.logging.plan}
          start={1}
          onSave={(entry) => {
            const { target } = pages.logging!;
            recipes.closeLog();
            recipes.logOrSchedule({
              recipeId: target.recipeId,
              batchId: target.batchId,
              planId: target.planId,
              ...entry,
            });
          }}
          onUnschedule={() => {
            const { planId } = pages.logging!.target;
            recipes.closeLog();
            if (planId) recipes.unschedule(planId);
          }}
          onClose={recipes.closeLog}
        />
      )}

      {recipes.question && (
        <QuestionSheet
          title={recipes.question.title}
          note={recipes.question.note}
          yes={recipes.question.yes}
          no={recipes.question.no}
          servings={recipes.question.servings}
          onAnswer={recipes.answerQuestion}
          onClose={recipes.dismissQuestion}
        />
      )}

      {chatBox.asking !== null && (
        <AskSheet
          text={chatBox.asking}
          onAte={chatBox.ate}
          onMake={chatBox.makeIt}
          onClose={chatBox.cancel}
        />
      )}

      {recipes.printChoice && (
        <PrintSheet files={recipes.printChoice} onClose={recipes.closePrintChoice} />
      )}

      {favoritesOpen && (
        <FavoritesSheet
          favorites={app.allFavorites}
          onClose={() => setFavoritesOpen(false)}
          onLog={(favorite) => {
            setFavoritesOpen(false);
            app.tapFavorite(favorite, 'menu');
          }}
          onEdit={(favorite) => {
            const recipe = findRecipe(recipeIdOf(favorite));
            if (!recipe) return setFavoriteEditor(favorite);
            setFavoritesOpen(false);
            pages.openRecipe(recipe);
          }}
          onRemove={(id) => {
            const recipeId = id.startsWith(RECIPE_FAVORITE_PREFIX)
              ? id.slice(RECIPE_FAVORITE_PREFIX.length)
              : null;
            if (recipeId) recipes.star(recipeId);
            else preferences.removeFavorite(id);
          }}
          onReorder={(ids) =>
            preferences.reorderFavorites(
              ids.filter((id) => !id.startsWith(RECIPE_FAVORITE_PREFIX))
            )
          }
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
          foodPreferences={preferences.foodPreferences}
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
          onChangeFoodPreferences={preferences.updateFoodPreferences}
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
