# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

One person: the owner, tracking a keto diet for themselves. They use KetoLog as an installed app on a Pixel phone. Desktop browser use is incidental.

## Product Purpose

Log food with as little effort as possible, and see at a glance how much of the day's calories, fat, protein and net carbs remains. Success means a meal gets logged soon after eating and the remaining numbers can be trusted.

## Positioning

Meals are described in plain language, photographed, re-logged from favorites, or pulled from the owner's own Google Drive recipes. Entries are saved to the owner's own Google Health account, with no separate database. Sugar alcohols are preserved so net carbs stay exact.

## Operating Context

- All four logging methods are in regular use: typing, photos, favorites and Drive recipes. None is secondary.
- Every parsed meal is reviewed, and corrected if needed, before it is saved.
- The Insights tab shows longer trends and answers questions about them.
- Google sign-in expires every 7 days because the Google Cloud project stays in Testing mode. Reconnecting is a normal weekly event, not an error.

## Capabilities and Constraints

- Calories, fat, protein and net carbs are always visible on the Log view. Net carbs is the most important of the four.
- Not going over on calories and net carbs matters most, then fat. Protein is a goal: going past it is fine, and so is missing it. The owner may want to configure this later.
- The owner would like the most important number to be configurable. Not built yet.
- The owner has many favorites. A few quick ones are not enough; all of them must be easy to find.
- Wanted on the Log view, not built yet: a time on every logged food, and a subtotal of calories, protein and net carbs for meals with several foods.
- Favorites, targets and preferences are stored on the device and can be backed up to Google Drive.
- Terms: net carbs = total carbs − fiber − sugar alcohols.
- Undecided: a full Android and iPhone app. The UI must stay easy to port, but no store packaging or public release is planned.

## Evidence on Hand

Development-only sample data is in `src/lib/demo/`. Open the dev server with `?demo=1`. It is invented data, not the owner's records.

## Product Principles

1. The remaining numbers can be read at a glance, on a phone, without effort.
2. Every common action is easy to hit with a thumb.
3. Each screen has a clear order of importance. Secondary controls don't compete with logging and remaining macros.
4. Nothing is written to Google Health without the owner seeing it first, except a favorite when the owner has set it to log right away.
5. UI decisions must survive a move to another platform.

## Accessibility & Inclusion

The owner finds the current text and buttons too small on their phone. Body text contrast is at least 4.5:1, text is at least 12px, and primary touch targets are at least 48px.
