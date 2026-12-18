'use client';

import { useMemo, useState } from 'react';
import { ChartNoAxesColumn, RefreshCcw, Settings2 } from 'lucide-react';
import { useDockHeight } from '@/hooks/use-dock-height';
import type { KetoLog } from '@/hooks/use-ketolog';
import { useLogView } from '@/hooks/use-log-view';
import { useWaterlineScroll } from '@/hooks/use-waterline-scroll';
import {
  formatEntryTime,
  formatNumber,
  type DayOption,
} from '@/lib/client-utils';
import { sortEntries } from '@/lib/meals';
import type { NutritionLogEntry } from '@/lib/types';
import { AppNotices } from './AppNotices';
import { Composer } from './Composer';
import { ConnectPrompt } from './ConnectPrompt';
import { DayStrip } from './DayStrip';
import { EntryList } from './EntryList';
import { LogControls } from './LogControls';
import { QuickFavorites } from './QuickFavorites';
import { RecipeIcon } from './recipes/RecipeIcon';
import { PlannedMeals, type PlanActions, type PlannedMeal } from './recipes/RecipeCards';
import { TopBar } from './TopBar';
import { IconButton } from './ui/button';
import { ConfirmSheet } from './ui/confirm-sheet';
import { Waterline } from './Waterline';

interface LogScreenProps {
  app: KetoLog;
  /** Logs food, or starts a recipe when that's what was asked for */
  onSubmit: () => void;
  /** Today's and missed planned meals */
  planned: PlannedMeal[];
  plannedOpen: boolean;
  onTogglePlanned: () => void;
  planActions: PlanActions;
  onOpenRecipes: () => void;
  onOpenInsights: () => void;
  onOpenSettings: () => void;
  onOpenFavorites: () => void;
  onCreateRecipe: () => void;
}

function getPrompt(day: DayOption | undefined, hasAttachments: boolean): string {
  if (hasAttachments) return 'Add a note, e.g. 1/4 of this';
  if (!day || day.isToday) return 'What did you eat?';
  return `What did you eat ${day.isYesterday ? 'yesterday' : day.weekdayLong}?`;
}

/** Where the day stands, what was eaten, and the ways to log more. */
export function LogScreen({
  app,
  onSubmit,
  planned,
  plannedOpen,
  onTogglePlanned,
  planActions,
  onOpenRecipes,
  onOpenInsights,
  onOpenSettings,
  onOpenFavorites,
  onCreateRecipe,
}: LogScreenProps) {
  const { auth, preferences, foodLog, composer } = app;
  const { selectedDay, dayEntries, loaded } = foodLog;
  const [deleting, setDeleting] = useState<NutritionLogEntry | null>(null);

  const { options, sortBy, toggleGroupByMeal } = useLogView();
  const sortedEntries = useMemo(
    () => sortEntries(dayEntries, options.sort),
    [dayEntries, options.sort]
  );
  const scroll = useWaterlineScroll(
    foodLog.selectedDateKey,
    sortedEntries,
    options
  );
  const dockRef = useDockHeight();

  const isStarting = !auth.checked || (foodLog.loading && !loaded);

  const renderLog = () => {
    if (isStarting) {
      return (
        <div role="status" aria-label="Loading your log" className="grid gap-2.5">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-31 animate-pulse rounded-panel bg-surface"
            />
          ))}
        </div>
      );
    }
    if (!auth.status.authenticated && !auth.status.expired) {
      return <ConnectPrompt configured={auth.status.configured} />;
    }
    if (!loaded) {
      return (
        <p className="px-2 py-3.5 text-ink-muted">
          {auth.status.expired
            ? 'Reconnect Google Health to see your log.'
            : 'Your log didn’t load. Tap Sync at the top to try again.'}
        </p>
      );
    }
    if (sortedEntries.length === 0) {
      return (
        <p className="px-2 py-3.5 text-ink-muted">
          {selectedDay?.isToday
            ? 'Nothing logged yet today.'
            : 'Nothing was logged on this day.'}
        </p>
      );
    }
    return (
      <>
        <LogControls
          options={options}
          onSortBy={sortBy}
          onToggleGroupByMeal={toggleGroupByMeal}
        />
        <EntryList
          entries={sortedEntries}
          grouped={options.groupByMeal}
          favoriteKeys={preferences.favoriteKeys}
          onEdit={composer.startEdit}
          onDelete={setDeleting}
          onToggleFavorite={app.toggleFavorite}
        />
      </>
    );
  };

  return (
    <div
      ref={scroll.screenRef}
      data-log-screen
      className="group wide:grid wide:h-dvh wide:grid-cols-[minmax(0,1.3fr)_minmax(400px,1fr)] wide:grid-rows-[auto_minmax(0,1fr)_auto] wide:overflow-hidden"
    >
      <TopBar
        barRef={scroll.barRef}
        pageName="Food log"
        title={selectedDay?.title ?? ''}
        className="mb-[calc(var(--bar-h)*-1)] wide:relative wide:col-start-1 wide:row-start-1 wide:mb-0 wide:self-start"
        actions={
          <>
            {auth.status.authenticated && (
              <IconButton
                aria-label="Sync with Google Health"
                aria-busy={foodLog.loading}
                onClick={() => {
                  if (!foodLog.loading) void app.sync();
                }}
              >
                <RefreshCcw className={foodLog.loading ? 'animate-spin' : ''} />
              </IconButton>
            )}
            <IconButton aria-label="Recipes" onClick={onOpenRecipes}>
              <RecipeIcon />
            </IconButton>
            <IconButton aria-label="Insights" onClick={onOpenInsights}>
              <ChartNoAxesColumn />
            </IconButton>
            <IconButton aria-label="Settings" onClick={onOpenSettings}>
              <Settings2 />
            </IconButton>
          </>
        }
      />

      <Waterline
        totals={foodLog.consumed}
        targets={preferences.targets}
        known={loaded}
        waterlineRef={scroll.waterlineRef}
        compactRef={scroll.compactRef}
        onExpand={scroll.expand}
      />

      <DayStrip
        days={foodLog.dayOptions}
        selectedKey={foodLog.selectedDateKey}
        dayTotals={foodLog.dayTotals}
        targets={preferences.targets}
        known={loaded}
        onSelect={foodLog.selectDay}
      />

      <main
        ref={scroll.listRef}
        className="grid auto-rows-max grid-cols-[minmax(0,1fr)] content-start gap-2.5 px-3 pb-[calc(var(--dock-h)+32px)] pt-1.5 wide:col-start-2 wide:row-start-2 wide:overflow-y-auto wide:px-6 wide:pb-5"
      >
        {selectedDay?.isToday && (
          <PlannedMeals meals={planned} open={plannedOpen} onToggle={onTogglePlanned} {...planActions} />
        )}
        {renderLog()}
      </main>

      <div
        ref={dockRef}
        className="fixed inset-x-0 bottom-0 z-5 bg-canvas pb-[calc(10px+var(--safe-b))] pt-2.5 shadow-dock wide:static wide:col-start-2 wide:row-start-3 wide:border-t wide:border-line wide:pb-5 wide:pt-3.5 wide:shadow-none"
      >
        <AppNotices
          expiredMessage={auth.expiredMessage}
          error={app.error}
          onDismissError={app.dismissError}
          unsaved={foodLog.unsaved}
          onDismissUnsaved={foodLog.dismissUnsaved}
          className="mx-3 mb-2.5 wide:mx-6"
        />
        <QuickFavorites
          favorites={app.allFavorites}
          onLog={(favorite) => app.tapFavorite(favorite, 'bar')}
          onOpenAll={onOpenFavorites}
        />
        <Composer
          value={composer.input}
          onChange={composer.setInput}
          onSubmit={onSubmit}
          placeholder={getPrompt(selectedDay, composer.attachments.length > 0)}
          attachments={composer.attachments}
          onAddPhotos={composer.addPhotos}
          onRemoveAttachment={composer.removeAttachment}
          onOpenRecipes={composer.openDrivePicker}
          onCreateRecipe={onCreateRecipe}
          parsing={composer.parsing}
          processingPhoto={composer.processingPhoto}
        />
      </div>

      {deleting && (
        <ConfirmSheet
          title="Delete this food?"
          description={`${deleting.foodDisplayName}, ${formatNumber(deleting.netCarbsGrams)}g net carbs, logged at ${formatEntryTime(deleting.timestamp)}.`}
          confirmLabel="Delete"
          onConfirm={() => {
            foodLog.remove(deleting);
            setDeleting(null);
          }}
          onClose={() => setDeleting(null)}
        />
      )}
    </div>
  );
}
