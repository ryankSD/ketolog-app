# Recipes and leftovers

Status: creating, finishing and the food lookup were approved and built on `claude/recipes-fridge-2d29ec`. The Recipes page, leftovers and scheduling below were redesigned with the owner on 2026-12-17 from a clickable mockup, and are being built on `claude/recipes-page-54f827`.

## Why

The owner creates most dinners by going back and forth with Gemini, starting from what's on hand. That part works. What follows doesn't: make a PDF, print it, save it, rename it, upload it to Drive, then still log the meal. On 2026-12-15 the beef and broccoli was never logged, because they were exhausted and meant to do it later.

They have the energy to enter data while creating a recipe, and not after eating. So the app collects everything at creation and asks for one tap later.

**It works if** a recipe dinner gets logged without typing anything after the meal, and its net carbs can be trusted.

## What it does

### 1. Create

- Starts from the chat box, which is the same on the Log screen and the Recipes page. It logs food or starts a recipe. When it can't tell, it asks "Did you eat this, or want to make it?"
- Starts from what's on hand: "beef and broccoli, 9 oz steak".
- It reads like a normal recipe while it is being written: "Serving size: 2", then lines such as "1 medium onion, diced (4 oz)", then steps. The app says "serving", not "portion".
- Net carbs, calories, fat and protein stay at the top in one box: per serving always, with the whole recipe folded away below it and closed by default. Decimals are the same size as the whole number. Ingredients don't show their own net carbs or the USDA food they matched.
- The chat stays at the bottom. A question, such as "how can I make this lower?", gets an answer and changes nothing. Suggestions show the net carbs the app works out for them. The recipe changes only when the owner picks one or says to do it.
- The latest change shows by the chat, with Undo.
- Changing an amount recalculates at once, without AI.

### 2. Saving

- Under the recipe's name, one line always says where it stands: "Not saved yet", "Saved in Google Drive", or "Changes not saved yet" with **Undo changes**.
- While something is unsaved, **Save** (or **Save changes**) stays in the top bar, and Print and Share are hidden. A new recipe also has a trash icon to discard it, which asks first.
- Saving a new recipe asks for its name and how many servings it makes. It is then saved in KetoLog and as a Google Doc in the recipes folder chosen in Settings. Nothing reaches Drive before that.
- Saving changes to a saved recipe asks: **Update recipe** (same Doc) or **New variation** (its own Doc and name, linked both ways: "Variation of Keto pizza dough").
- A recipe brought in from the owner's own file (PDF, Google Doc, Word file or photo of a card) never changes that file. Saved unchanged, no new Doc is made. Once updated, the new version is saved as a Google Doc.
- Leaving with something unsaved keeps it on the phone. It waits at the top of the Recipes page under "Not saved yet", with **Keep working on it** and **Discard**. Several can wait at once.
- **Print** opens the original file, whatever it is. If the recipe was changed in KetoLog since, it offers the original or the changed version.
- **Share** opens the phone's share menu with the recipe as text. Food preferences are never included.

### 3. Log or schedule

One form for food eaten now, eaten earlier, or planned for later. It opens from a leftover, from a recipe, or from a starred recipe in favorites.

- Fields: **Servings** (typed, any amount such as 0.5), **Day** and **Meal**. Net carbs and calories for that amount update as it is typed.
- If the meal has started or passed, the button says **Log** and it counts right away. If it is still to come (a later day, or a meal later today), the button says **Schedule**: it shows on that day and counts only once the owner says they ate it.
- Logging a recipe that isn't saved saves it first ("Save, then log"), then logs.
- After logging part of a new batch: "Save the other 7 servings as leftovers?" **Yes** or **No**. The number can be changed there, for when someone else ate some or it was a double batch. Logging the whole batch asks nothing.
- If that recipe already has leftovers: "Is this from your leftovers?" **Yes** or **No, a new batch**.
- "Made once / twice / X times" goes up each time a new batch is logged, eaten all at once or not.

### 4. The Recipes page

Opens from an icon in the Log screen's top bar: a lined page beside a fork. Sync, Insights and Settings stay in its top bar. The chat box is at the bottom. From top to bottom:

- **Not saved yet**, only when something is waiting (see Saving).
- **Leftovers (n)**, which can be collapsed, oldest batch first. Each card: name, servings left, "Made Dec 15", net carbs, calories, fat and protein per serving, a row for each scheduled serving, then **Log or schedule** and **Toss**. Toss throws out everything left in that batch. It asks first ("Toss the turkey chili? The 2½ servings left will be removed. Nothing is logged."), keeps the recipe, and can be undone. It stays a word, not a trash can, because a trash can on a recipe card means deleting the recipe.
- **Scheduled to make**, only when a recipe has a day but hasn't been cooked: its name and its scheduled rows.
- **My recipes**: a plain text search with no AI, for finding something known to be there. It also lists Drive files whose name matches, with **Bring in**; KetoLog then works out the nutrition from the ingredients, and anything it can't find is named, never zero. Sort by **Recent** or **Most made**, and a **Favorites** filter. Each card: name, date on the right, "Made twice" (or "Not made yet", or "variation of ..."), macros per serving, then star, edit, share and delete.
- The star adds 1 serving to the food favorites, like any other food, with a message and Undo.
- Delete asks first. Food already logged stays, and so does the Google Doc.

### 5. Scheduled food

- A scheduled serving shows as a row on its leftover card (or under "Scheduled to make"), worded so past and future can't be confused:
  - Past: "Was for lunch yesterday" or "Was for lunch Tue, Dec 15", with **Didn't eat it** and **Ate it**. Didn't eat it puts it back in the leftovers with no day.
  - Today: "Today at dinner", with **Change** and **Ate it**.
  - Later: "Saturday at dinner", with **Change**. Change opens the same form, which also offers "No day".
- The Log screen shows one short line, never a card, and only when something is scheduled for today or a past one needs an answer: "Did you eat the turkey chili yesterday?", "Dinner today: Creamy chicken and cabbage", or "2 scheduled meals to check". Tapping it opens the Recipes page at Leftovers.

### 6. Food preferences

- A list in Settings, starting with "No spinach" and "Mexican crema, not sour cream". It is sent to Gemini with recipe chats and never included when a recipe is shared.
- Mentioning one in the chat offers to remember it. The app doesn't guess others.

### 7. Logging a saved recipe from elsewhere

- **From the Log chat:** typing a saved recipe ("a serving of turkey chili", "¼ of my pizza sauce") uses that recipe's own numbers from KetoLog, never numbers Gemini works out from the file. The owner asked for this when we discussed logging pizza with its toppings. The chat checks KetoLog's recipes by name before searching Drive. If the recipe has leftovers, logging it takes the amount out of them, oldest batch first, and the message says so, with Undo. *(My call: one consistent rule, so leftovers don't quietly go out of date.)*
- **From a starred recipe:** the favorite stores the recipe, not a copy of its numbers, so it always logs the current version. A tap works like any other favorite, following the existing "tap to log" setting. If there are leftovers, it takes 1 serving from them, as above. *(My call, from the owner's earlier "logging a favorite when some is in the fridge also takes a serving out".)*
- **A Google Doc edited by hand:** before **Update recipe** writes to a Doc, KetoLog checks whether it was changed in Google Docs since KetoLog last saved it. If it was, KetoLog saves to a new Doc instead and says so, so hand edits are never overwritten. *(My call.)*

## Rules

- Nothing is logged to Google Health until the owner confirms it was eaten. Scheduled and tossed servings never reach Google Health or the history sheet.
- AI writes the recipe. It does not estimate nutrition. It may copy numbers from a label it found or was shown, with the source kept.
- Updating a recipe changes leftovers not yet eaten. Food already logged stays as it was.
- Amounts sent to the food log are rounded to 0.1g.

## Where the numbers come from

Macros are the ingredient's weight multiplied by values from USDA FoodData Central, which is free and needs an API key.

- Most amounts are already in ounces. Spoons, cloves and cups are converted to grams, and the converted weight is shown.
- AI turns "baby bella mushrooms" into a database search. The app shows which food was matched, and the owner can change it.
- Packaged foods, such as shirataki noodles, use the label. The app looks for it: USDA's packaged foods first, then a Google search by Gemini, which must copy the numbers from a page and give its link. Without a brand, it uses a common one and says which. The numbers are refused unless Gemini has a record of opening a page, because without one it gives believable wrong ones. If nothing is found, the chat asks for a photo of the label. Typing it is the last resort.
- A label that says 0g carbs may be rounding down, as Kikkoman soy sauce does. If USDA measured a few grams in the same plain food, the measured food is used.
- An ingredient with no match is marked "no data" and the total says it is incomplete. It never silently counts as zero.
- Matches are remembered, so a correction is made only once.

Why this matters: Gemini's PDF gave the beef and broccoli 7.5g net carbs a serving. USDA values put it near 11g (see "USDA check").

### USDA check, 2026-12-16

Half the batch comes to **11.1g net carbs**, against the PDF's 7.5g. Other valid USDA entries for the same foods move it between about 10 and 11g.

| Ingredient | Weight | Net carbs in half the batch |
|---|---|---|
| Broccoli | 6 oz | 3.3g |
| Baby bella (cremini) mushrooms | 4 oz | 2.1g |
| Yellow onion | 1.5 oz | 1.4g |
| Kikkoman soy sauce | 3⅓ tbsp | 1.7g |
| Red bell pepper | 1.75 oz | 1.4g |
| Garlic | 6 g | 0.8g |
| Ginger | 6 g | 0.5g |
| Flank steak, avocado oil, sesame oil | | 0g |

- Nine of ten foods had a good match in the first results. "Cremini" had none, because USDA spells it "crimini". The search needs alternate spellings.
- The mushroom figure (4.3g carbs, 0.6g fiber per 100 g) comes from sites that republish USDA data, because the shared test key ran out. Confirm it with the owner's own key.
- The owner used Kikkoman soy sauce, not tamari. It is counted at 1g carbs per tablespoon, the label value in third-party listings. Labels round to whole grams; USDA's generic soy sauce would give 1.2g instead of 1.7g. Confirm on the bottle.
- "Baby bella", "cremini" and "crimini" are one food, so the search must treat them alike.
- Spoon and clove weights (soy sauce, garlic, ginger, oils) are estimates.
- Some USDA entries omit fiber. The app must treat that as unknown, not zero, unless total carbs are also zero.
- `DEMO_KEY` allowed 10 requests, then blocked for most of a day. The owner's free key is needed before Task 5 can be tried with live lookups.

## Approaches considered

### Where recipes and leftovers are stored

The app has no database.

| Approach | For | Against |
|---|---|---|
| **A. A file in the KetoLog Drive folder, with a copy on the phone (chosen)** | Same pattern as the current backup. No new service. Survives a lost phone | A server can't read it while the owner is away, so phone notifications need a small extra store |
| B. A hosted database | Ready for notifications from day one | New service to run, and recipes leave the owner's own accounts |
| C. On the phone only | Simplest | Lost with the phone or cleared storage |

When notifications arrive, only the meal name, the day and whether it was answered would go to a small server store.

### Logging and scheduling (2026-12-17)

| Approach | For | Against |
|---|---|---|
| A. Separate buttons: Ate it, Schedule, Back to the fridge | Each button does one thing | Three similar choices; "Ate it" sounded like all of it was eaten; picking "today at dinner" was unclear |
| **B. One form, and the day and meal decide (chosen by the owner)** | One button, "Log or schedule". Any amount. The button says what will happen | Food scheduled for later today needs one more tap at dinner |
| C. Everything counts at once, even for later days | No follow-up | Food not eaten would reach Google Health, which the rules forbid |

### What leftovers are

| Approach | For | Against |
|---|---|---|
| A. Every saved recipe makes servings in the fridge | No question to answer | Wrong when the owner eats it all, shares it, or throws it out; saving a recipe for later would fill the fridge |
| **B. Leftovers only when some are left (chosen by the owner)** | Asked once, at the moment they know: "Save the other 7 servings?" | One extra question after logging part of a batch |

### Reminders on the Log screen

| Approach | For | Against |
|---|---|---|
| A. A card per meal with buttons | Answer without leaving the Log | The owner found them too big, and "scheduled for Tuesday" didn't read as past |
| **B. One line that opens Leftovers (chosen by the owner)** | Takes little room; everything is handled in one place | One more tap |

## How it fits the app

- **Navigation:** Recipes becomes a third screen beside Log and Insights, and Android Back closes it. An open recipe is a screen on top of it.
- **Drive:** each recipe made in KetoLog is saved as a Google Doc, which "1/4 of my pizza sauce recipe" already knows how to read. Drive search must also find Word files and photos, which it doesn't today.
- **Logging:** logging a serving uses the existing save path, so Undo and daily totals work as they do now. Undo also puts the serving back in the leftovers.
- **Code:** screens follow the project's UI rules: tokens, `api-client.ts`, hooks, and shared `ui/` pieces. Demo mode gets invented recipes, labeled as sample data.

## Order of work

1. This design: the Recipes page, leftovers, scheduling, saving, and the line on the Log screen.
2. Phone notifications. This is what would have caught the beef and broccoli, so step 1 is not the finish line.
3. Kitchen display test.

## Not included

Weekly meal planning beyond picking a day for a serving, shopping lists, pantry tracking, and reminders for food with no day.

## To check before building

- Done, 2026-12-16: the current Drive permission can create a Doc in the owner's existing recipes folder, outside `KetoLog`. Recipe Docs go in the saved recipes folder. With no folder chosen, they go in `KetoLog/Recipes`.
- Done: how well USDA matches suit real ingredients. See "USDA check".
- Current Gemini prices, and the hosting plan's limits on scheduled jobs (step 2).

## Assumptions to correct

- A meal "has started" from 4 AM for breakfast, 11 AM for lunch and 5 PM for dinner, matching how the app already guesses the meal. A snack is always now.
- A leftover still there 7 days after it was made gets one "Still have this?" row on its card (Yes keeps it, Toss tosses it). This wasn't in the mockup; it keeps the earlier rule without adding a card to the Log screen.
- Net carbs are total carbs minus fiber and sugar alcohols, as in the rest of the app.
