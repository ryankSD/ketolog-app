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
