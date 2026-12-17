# Recipes and the fridge

Status: approved. Being built on `claude/recipes-fridge-2d29ec`.

## Why

The owner creates most dinners by going back and forth with Gemini, starting from what's on hand. That part works. What follows doesn't: make a PDF, print it, save it, rename it, upload it to Drive, then still log the meal. On 2026-12-15 the beef and broccoli was never logged, because they were exhausted and meant to do it later.

They have the energy to enter data while creating a recipe, and not after eating. So the app collects everything at creation and asks for one tap later.

**It works if** a recipe dinner gets logged without typing anything after the meal, and its net carbs can be trusted.

## What it does

### 1. Create

- Opens from the Log tab or the Recipes tab. Both open the same screen.
- Starts from what's on hand: "beef and broccoli, 9 oz steak".
- It reads like a normal recipe while it is being written: "Serving size: 2", then lines such as "1 medium onion, diced (4 oz)", then steps. The app says "serving", not "portion".
- Net carbs, calories, fat and protein stay at the top, per serving, with a switch to the whole recipe. Ingredients don't show their own net carbs or the USDA food they matched.
- The chat stays at the bottom. A question, such as "how can I make this lower?", gets an answer and changes nothing. Suggestions show the net carbs the app works out for them. The recipe changes only when the owner picks one or says to do it.
- The latest change shows by the chat, with Undo.
- Changing an amount recalculates at once, without AI.

### 2. Finish

- Set how many portions it makes.
- Tapping Done names the recipe and saves it to Drive.
- Print gives one page: macros, ingredients and steps, like the owner's current PDF.
- Optionally attach days to portions: "half tonight, half tomorrow". Any day works, or none.

### 3. Fridge

- Lists what's left: "Beef and broccoli, 1½ of 2 portions left".
- A portion with a day shows on that day as planned. It is marked as not eaten, and "left today" shows the number with it included.
- Actions: **Ate it**, **Move to another day**, **Back to the fridge**, **Threw it out**.
- Ate it offers 1 portion (selected), ½, ⅓, or a typed amount. Any remainder goes back to the fridge with no day.

### 4. Follow up

- Opening the app after a planned meal shows "Did you eat the beef and broccoli?" with **Yes** and **Not yet**.
- It shows that evening, and once more the next morning, then stops.
- Seven days after cooking, it asks once: "Still have this?"
- Meals with no plan are not chased.

## Rules

- Nothing is logged to Google Health until the owner confirms it was eaten. Planned and thrown-out portions never reach Google Health or the history sheet.
- AI writes the recipe. It does not estimate nutrition. It may copy numbers from a label it found or was shown, with the source kept.
- Correcting an amount updates portions not yet eaten. Logged ones stay as they are unless the owner chooses to update them.

## Where the numbers come from

Macros are the ingredient's weight multiplied by values from USDA FoodData Central, which is free and needs an API key.

- Most amounts are already in ounces. Spoons, cloves and cups are converted to grams, and the converted weight is shown.
- AI turns "baby bella mushrooms" into a database search. The app shows which food was matched, and the owner can change it.
- Packaged foods, such as shirataki noodles, use the label. The app looks for it: USDA's packaged foods first, then a Google search by Gemini, which must copy the numbers from a page and give its link. Without a brand, it uses a common one and says which. The numbers are refused unless Gemini has a record of opening a page, because without one it gives believable wrong ones. If nothing is found, the chat asks for a photo of the label. Typing it is the last resort.
- A label that says 0g carbs may be rounding down, as Kikkoman soy sauce does. If USDA measured a few grams in the same plain food, the measured food is used.
- An ingredient with no match is marked "no data" and the total says it is incomplete. It never silently counts as zero.
- Matches are remembered, so a correction is made only once.

Why this matters: Gemini's PDF gave the beef and broccoli 7.5g net carbs a portion. USDA values put it near 11g (see "USDA check").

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

The main choice is where recipes and the fridge are stored. The app has no database.

| Approach | For | Against |
|---|---|---|
| **A. A file in the KetoLog Drive folder, with a copy on the phone (proposed)** | Same pattern as the current backup. No new service. Survives a lost phone | A server can't read it while the owner is away, so phone notifications need a small extra store |
| B. A hosted database | Ready for notifications from day one | New service to run, and recipes leave the owner's own accounts |
| C. On the phone only | Simplest | Lost with the phone or cleared storage |

A is proposed. When notifications arrive, only the meal name, the day and whether it was answered would go to a small server store.

## How it fits the app

- **Navigation:** Recipes becomes a third screen beside Log and Insights, and Android Back closes it. The fridge is at the top of it, with past recipes below.
- **Drive:** each recipe is saved as a Google Doc, which "1/4 of my pizza sauce recipe" already knows how to read.
- **Logging:** confirming a portion uses the existing save path, so undo and daily totals work as they do now.
- **Code:** screens follow the project's UI rules: tokens, `api-client.ts`, hooks, and shared `ui/` pieces. Demo mode gets invented recipes, labeled as sample data.

## Order of work

1. This design, with the follow-up shown when the app is opened.
2. Phone notifications. This is what would have caught the beef and broccoli, so step 1 is not the finish line.
3. Kitchen display test.

## Not included

Weekly meal planning, shopping lists, pantry tracking, sharing, and reminders for unplanned meals.

## To check before building

- Done, 2026-12-16: the current Drive permission can create a Doc in the owner's existing recipes folder, outside `KetoLog`. Recipe Docs go in the saved recipes folder. With no folder chosen, they go in `KetoLog/Recipes`.
- Done: how well USDA matches suit real ingredients. See "USDA check".
- Current Gemini prices, and the hosting plan's limits on scheduled jobs (step 2).

## Assumptions to correct

- "Evening" means 8 PM and "next morning" means 9 AM.
- Net carbs are total carbs minus fiber and sugar alcohols, as in the rest of the app.
- Past recipes are kept but stay out of the way, since they are rarely reused.
