# Cast a recipe to a Nest display

Status: revised 2026-12-19 with the owner's feedback from the test. Waiting for approval.

## Why

The owner cooks from recipes in KetoLog and wants to read them on the kitchen Nest display. A whole recipe on one screen is unreadable from across the room. They asked for the ingredients first, then one step at a time, each with only the ingredients it uses.

## What the owner decided

- Cast to the display itself, rather than mirroring the phone.
- The first screen has the recipe's name, then servings and total time, then the ingredients. The button says **Start Cooking**, not Next.
- Every ingredient has a checkbox. Tapping it marks it as prepped.
- Ingredients show both the familiar amount and the weight in ounces, for a kitchen scale.
- Buttons sit at the top right, in a header that stays put while the rest scrolls.
- Each step shows the ingredients it uses, as in the test.
- The last step has **Back** and a button that ends it.
- The test's text size and colors are right. Keep both.
- AI tidying of recipes for the display is a later idea, not part of this (see [future ideas](../../FUTURE_IDEAS.md)).

## What the test showed (2026-12-18 and 19, on the owner's display)

- Casting works from the installed app. The display is 1024x600.
- After 16 minutes the recipe was still up and its buttons still worked. Scrolling works.
- Touch needs a workaround: a Nest display passes touches to a page only while media is playing, and puts its own touch layer on top. Playing a hidden image, renewed every 9 minutes, and hiding that layer fixed it. Google doesn't support this, so an update could break it.
- The phone lost control. At 16 minutes it still said "connected", but showed page 2 and 5 minutes, and its buttons did nothing. The display counted 3 phones, so the phone had probably reconnected.
  - Likely cause, from Chrome's source, not confirmed on the phone: when Android suspends the connection, Chrome lets go of it without telling the page, and drops what the page sends. After a reconnect it may not pick the page's messages up again.
- Sometimes the list of displays doesn't open on the first tap, and does on a later one. The cause isn't known.

## On the display

```
 Creamy chicken and cabbage                  [ Start Cooking ]
 Serves 2 · 35 min
 -------------------------------------------------------------
 [x] 4 chicken thighs (24 oz)    [ ] 1/4 green cabbage (8 oz)
 [ ] 6 white mushrooms (4 oz)    [ ] 1 tbsp butter (0.5 oz)
 Sauce
 [ ] 1/4 cup heavy cream (2.1 oz)
```

```
 Step 1 of 3                                [ Back ]  [ Next ]
 Brown the chicken
 -------------------------------------------------------------
 ( 4 chicken thighs ) ( 1 tbsp butter )

 Cook in the butter over medium-high heat,
 about 6 minutes a side. Set aside.
```

- The header stays put on every screen. Only what is under it scrolls, and a fade at the bottom shows there is more. Nothing is at the bottom of the screen.
- Ingredients are in two columns that read left to right, so scrolling goes in order. Section headings such as "Sauce" span both.
- Tapping anywhere on an ingredient checks it: the box fills and the text is struck through and dimmed. Tapping again undoes it. Checks stay when going to a step and back. They are never saved to the recipe.
- **Start Cooking** works whether or not everything is checked.
- The weight is added to every ingredient whose weight is known, including cups and spoons. It is left out when the line is already in ounces, when the weight is unknown, or under 0.1 oz. Liquids show weight, not fluid ounces. This changes only the display; the phone and printed recipe keep their current rule.
- Step ingredients keep the familiar amount only, as in the test, since weighing happens before cooking.
- A step with no title shows only "Step 2 of 6" above its text.
- Long names wrap to two lines at most, so the header can't crowd out the recipe.
- The last step has **Back** and **Stop Cooking**, which closes the recipe on the display.
- Taps in the first half second after a screen changes are ignored, so a double tap on **Next** can't skip a step or land on **Stop Cooking**.
- If nobody taps anything for 2 hours, it closes by itself.
- Dark, with the app's colors. No nutrition numbers.

## On the phone

- A **Cast** button beside Print and Share, on saved recipes with no unsaved changes, the same rule those two follow.
- While casting, a bar on the recipe shows the display's name, where it is ("Step 2 of 4"), **Back**, **Next** and **Stop**.
- The display is in charge and needs nothing from the phone once the recipe is there. Locking the phone or leaving KetoLog doesn't stop it.
- The phone never claims a connection it hasn't checked. It asks the display when KetoLog comes back into view and after each button. With no answer in 3 seconds, it tries to rejoin by itself. If that fails, the bar says "Your phone lost its connection. The display still works." with **Reconnect**.
- **Reconnect** casts again, which restarts the page on the display. It returns to the same screen with the same checks. Stop Cooking, Stop and the 2-hour limit clear them, so the next cast starts fresh.
- If the list of displays closes faster than a person could have closed it, KetoLog tries once more by itself. If that fails too, it says "The list of displays didn't open. Tap Cast again." Closing the list yourself shows no error.
- Where casting isn't possible, such as on an iPhone, the button isn't shown.

## Which ingredients each step uses

- Nothing records this today, and matching words fails on steps like "Add everything else". So the first time a recipe is cast, Gemini links them, and the result is saved with the recipe. Later casts are immediate.
- It saves which ingredients, not their text, so editing an amount shows up without asking again.
- An amount for one step ("half the butter") is shown only when the recipe says so. Otherwise the full amount is shown.
- If the steps change, or an ingredient is added or removed, the next cast links them again.
- This only links. It doesn't rewrite the recipe.
- The ingredients page appears right away; linking happens while it is being read. If linking fails, the steps still show without their ingredients, and the phone says so and offers **Try again**.
- A Gemini answer that names an ingredient the recipe doesn't have is ignored.

## Approaches

| | Good | Bad |
|---|---|---|
| **A. KetoLog's own page on the display (chosen)** | Laid out for the screen; buttons where you read; phone is free | One-time $5 and registering the display; touch depends on a workaround |
| B. A large cooking view on the phone, mirrored | Free; nothing to register | Phone has to stay on the recipe; phone-shaped picture |
| C. Pictures of each page | Simple to send | No buttons on the display |

For the phone losing control: rejoin, and **Reconnect** if that fails (chosen). Sending button presses through KetoLog's server instead would avoid the phone's cast connection, but needs a live channel and storage the app doesn't have, for a backup control.

For the links: Gemini on the first cast (chosen) works for recipes already saved and those brought in from Drive. Having it done while a recipe is written would miss those, and word matching is unreliable.

## Constraints

- The owner's Cast application is `9FC6EA80`, unpublished, so it works only on displays registered to their account.
- The display can't sign in, so its page must be public. It holds no recipes: the phone sends the recipe when it casts.
- The display's page moves to `https://ketolog.headspin.dev/cast`. The owner changes that address once in the Cast console and restarts the display.
- The project's UI rules apply: tokens, `api-client.ts`, logic in `src/hooks/`, shared `ui/` pieces, 48px touch targets.
- Demo mode gets invented links and never contacts Gemini.

## Not included

Rewriting recipes for the display, timers, voice control, logging from the display, casting unsaved recipes, more than one display at once, and publishing the Cast app for other people.

## Cleanup

The cast test is removed in the same change: `public/cast-test/` and its section in Settings.

## How we'll know it works

- Unit tests: which ingredients get a weight; moving between screens; checks kept and cleared; reading Gemini's links, including unknown ingredients; when links are out of date; links surviving save and sync.
- `?demo=1` at 412px, and the display page at 1024x600 and 1280x800, with a long ingredient list, a long step and untitled steps.
- Early in the build, on the owner's phone: lock it for 10 minutes, then see whether rejoining works. If it can't, drop the automatic attempt and go straight to **Reconnect**.
- On the owner's phone and display: a real recipe from start to finish, **Next** on the display after 15 minutes, **Reconnect** returning to the same step, and casting again after stopping.

## Left to the builder

How the display remembers its place, the wording sent to Gemini, and the file layout.
