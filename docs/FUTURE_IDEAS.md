# Future ideas

Things the owner wants to remember, but not build yet.

## Tidy recipes for the kitchen display with AI

Raised 2026-12-19, while designing [casting to a Nest display](superpowers/specs/2026-12-18-cast-recipes-design.md).

Not every recipe will suit one step per screen. AI could rework a recipe for the display:

- Take amounts out of the step text when the step's ingredients already show them.
- Give steps a short title when the recipe has none.
- Split steps that have too much text.

**Wait for:** the owner using casting for a while. They want to see it in real use before saying what it should do.

**To settle then:** whether this changes the saved recipe or only what the display shows, and whether the owner reviews it first.

## Cast recipes to TVs as well as touch displays

Raised 2026-12-19. The owner cast the test to a TV and it showed buttons nobody can tap. If KetoLog is ever released, many people will cook from a kitchen TV instead of a touch display.

- The display's page can ask the device whether it has touch (`touch_input_supported`) and whether it has a remote's arrow keys (`dpad_input_supported`). So one receiver page can have two layouts. The owner's Nest display reports touch; what their TV reports hasn't been checked.
- The list of cast devices can't be limited to touch screens. A web app can only require video or audio, so speakers can be left out, but not TVs.
- On a TV: no buttons or checkboxes, larger text for reading across a room, and ingredients that fit without scrolling by hand.
- The phone becomes the main control, so it has to be dependable. Today it can lose the display after sitting idle.
- A TV remote might be able to move between steps. Not tested.

**Wait for:** a decision to release KetoLog to other people. The current design assumes a touch display.

## Bring your own AI key, or use a hosted version

Raised 2026-12-19. The owner may pilot KetoLog with their dad, who would use his own OpenAI API key. The idea: everyone brings their own key, unless they use a version the owner hosts (eventually).

**Today:** one Gemini key, the owner's, serves whoever uses the site. Five features call Gemini directly: logging food, recipe chat, food labels, matching ingredients to steps, and Ask your trends. Food logs, recipes and backups are already separate, because each person signs in with their own Google account.

**The rule to build toward**, decided in one place for every AI request:

1. The person has added their own key: use it.
2. They haven't, but the owner allows them: use the owner's key, up to a monthly limit.
3. Neither: ask them to add a key. Never fall back to the owner's key.

**In this order, each useful without the next:**

1. **Require a Google sign-in** for everything that uses the owner's keys. This stops strangers, but doesn't tell one signed-in person from another.
2. **One shared AI piece.** Features ask for a task, such as "read this meal", and it talks to Gemini or OpenAI. Each AI needs the same abilities: photos, PDFs, web search and answers in a fixed shape. Compare both on the same made-up meals before trusting OpenAI's numbers. Recipe nutrition changes least, since it comes from USDA and labels.
3. **Your own key, in Settings.** Choose Gemini or OpenAI, paste a key, test it, remove it. Suggested storage: encrypted in a cookie that the page can't read, as sign-ins are now. That needs no database, but the key is entered once on each device. Never put it in the Drive backup, logs or error messages.
4. **People the owner allows.** KetoLog must learn who signed in, which it doesn't today (it keeps only Google's access, not an email address). A short list is enough for a pilot.
5. **The hosted version.** Accounts, usage limits, billing, a privacy policy and probably a database. It also needs Google's approval: the app is in Testing mode, which means adding each person by hand and reconnecting every 7 days. Leaving it triggers a paid security review (see [PROCESS_GUIDE.md](PROCESS_GUIDE.md)).

A pilot needs steps 1 to 3. Step 5 is a product decision, not just a feature.

**Wait for:** the owner deciding to start the pilot.

**To settle then:**

- Does "bring your own key" mean using the owner's site with a personal key, or running a separate copy? The plan above assumes the owner's site, which is simpler for a family member.
- Creating an API key is a lot to ask of most people. If KetoLog is released widely, would hosted be the default and a personal key the option?
- Which phone and display does the first pilot user have? Casting from the web app doesn't work on an iPhone, and each display has to be registered while the Cast app is unpublished.
