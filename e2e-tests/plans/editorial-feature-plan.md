# Feature-file plan: Fronts Tool v2, editorial only

**Scope.** `/v2/editorial` only. The client routes it through `/:priority(...)` in `fronts-client/src/routes/routes.ts`. Excluded: editions (`/v2/issues/*`, `manage-editions`, `Editions/`), Feast (packages, chef, recipe, `FeastCollection*`), `/features` and other priorities, and the v1 Play pages such as `/editorial/config`.

This plan is based on a scan of the component tree and the e2e folder. Confirm the scenario lists against the code when writing each feature file.

## Already covered

Feature files are in `e2e-tests/features/`, steps in `e2e-tests/steps/`.

| Feature file | What it covers |
|---|---|
| `landing-page.feature` | The landing page offers editorial fronts. |
| `editorial-front.feature` | The seeded front shows its collection and card. |
| `feed-item.feature` | Article and event-graphic feed items, View and Ophan actions, tooltips, dragging an item. |
| `feed-section.feature` | Article and event-graphic filter, event-graphic search, adding to the clipboard, toggling the clipboard, and the open-fronts count, current-fronts menu and feedback link in the feed header. |

Gaps remaining in the feed area:

- **Article search:** the CAPI search form and its filters (`feed/CapiSearchContainer.tsx`, `FieldFilter.tsx`, `TagInput.tsx`, `DateInput.tsx`).
- **Pagination:** `feed/Pagination.tsx`.

## Feature areas

All paths are under `fronts-client/src/components/`.

**A. Shell and navigation**

- App shell, `Home.tsx` and `NotFound.tsx` (unknown routes).
- `FrontsEdit/FrontsMenu.tsx`, `FrontList.tsx`, `CurrentFrontsList.tsx`: front picker, favourites, open fronts, closing a front, switching between fronts.
- `Subnav/` and the `/subnavs` routes, if counted as editorial.
- `ErrorBanner.tsx`, `PressFailAlert.tsx`, `OphanBanner.tsx`.

**B. Front view**

- `FrontsEdit/FrontContainer.tsx`, `FrontContent.tsx`, `Edit.tsx`.
- `FrontsEdit/FrontCollectionsOverview.tsx`, `CollectionOverview.tsx`: overview pane and jumping to a collection.
- Front-level actions: preview and view the front, launch and press, "last updated" indicator.

**C. Collection**

- `FrontsEdit/Collection.tsx`, `FrontsEdit/CollectionComponents/Collection.tsx`, `CollectionDisplay.tsx`, `GroupDisplay.tsx`: groups and the "show more" control.
- Collection header and meta: expand and collapse, item count, last-updated time and editing user, discard, launch and publish controls, draft vs live state.
- Warnings and notifications: `CollectionWarningList.tsx`, `OpenFormsWarning.tsx`, `AbTestHeadlineWarning.tsx`, `CollectionNotification.tsx`, `form/CollectionEditedError.tsx`.
- `CollectionHoverItems.tsx` and collection-level hover actions.

**D. Card display (collection and clipboard)**

- `card/article/ArticleCard.tsx`, `ArticleBody.tsx`, `card/CardSettingsDisplay.tsx`: heading, kicker, byline, trail, image and replacements, metadata badges (boost, immersive, breaking).
- `card/snapLink/SnapLinkCard.tsx`: snap link cards.
- `card/eventGraphic/EventGraphicCard.tsx`: event-graphic cards in a collection.
- Card hover actions: view, delete, copy and paste, Ophan link.
- `FrontsEdit/CollectionComponents/Sublinks.tsx`: supporting items.

**E. Drag and drop**

- Feed to collection (`DragToAdd.tsx`, `DropZone.tsx`).
- Reordering within a collection.
- Moving a card between collections or groups, and between fronts.
- Making a card a sublink.
- To and from the clipboard.
- Dragging a URL or snap in (`DragToAddSnap.tsx`).
- Dragging an image onto a card.
- Drag-intent behaviour (`DragIntentContainer.tsx`).

**F. Clipboard**

- `Clipboard.tsx`, `ClipboardHeader.tsx`: empty state, adding and removing items, clearing, contents persisting across reloads.

**G. Card edit form** (`form/ArticleMetaForm.tsx`)

- Open and close, save, cancel and validation.
- Text fields: headline (rich text), kicker with suggestions, byline, trail text, sport score.
- Toggles: immersive, large headline, quote headline, breaking, show byline, live updates, mini-nav.
- Boost levels (`form/BoostToggles.tsx`).
- Image options: hide image, cutout, replacement image, cover-card images, slideshow and multimedia slideshow, video.
- Image upload and crop (`inputs/InputImage.tsx`, `SelectMediaInput.ts`) and image validation.
- Snap link forms (same form, different fields).
- Card palette (`form/PaletteForm.tsx`).
- Field-reset rules (the `mayReset*` tests) and A/B test headline fields.

**H. Feed, remaining**

- CAPI article search with filters, tags, dates and pagination.
- Searching by section.
- Feed item states: already on the front, preview, live and draft indicators.

**I. Cross-cutting**

- Keyboard navigation and move shortcuts (`keyboard/`).
- Undo and redo of edits.
- Concurrent editing and the "collection edited" conflict.
- Permissions and read-only behaviour.
- Persistence after a reload.

## Prioritised plan

Each phase is one or more feature files. For each, write the feature with the `feature-file-from-templates` skill, then wire it with `feature-file-step-definitions` before moving on, so the shared step library grows one feature at a time.

| Phase | Items | Why |
|---|---|---|
| **1. Foundations (partly done)** | Landing page, seeded front, shared "front loaded" background, feed header and clipboard toggle. | Already in place. Extract shared selectors and page-object helpers from the existing step files before adding more. |
| **2. Front shell** | B (front container, collection overview) and A (fronts menu, open, close, switch). | Every later feature needs "front X is open" steps. Highest reuse for the least effort. |
| **3. Collection display** | C (header, expand and collapse, groups, counts, metadata) and D (article, snap and event-graphic card display). | Supplies the "collection contains card Y" assertions reused by editing, drag and form features. |
| **4. Core journey: building a front** | Drag from feed to collection (E), reorder and move, clipboard (F), card hover actions (delete, copy and paste). | The main user value: adding and arranging content. Builds on phases 2 and 3 and the existing feed steps. |
| **5. Card edit form basics** | Open and close, headline, kicker, byline, trail, simple toggles, save or cancel. | The most-used editing flow. This should be worked through from simplest to the most complex fields. |
| **6. Publishing flow** | Draft vs live state and discard. Then launch, publish and press-failure alerts, once the scenarios and test environment support them. | The second main journey after building. Needs phases 3 and 4. |
| **7. Card edit form, advanced** | Boost, immersive, image options and replacement, slideshow, video, upload and crop, snap forms, palette, field-reset rules. | The largest and highest-branching area, so split into several feature files. Needs image and stub setup. |
| **8. Feed search, remaining** | CAPI search filters, tags, dates, pagination, feed-item "already used" states. | Self-contained and low risk. Can run in parallel with phases 5 to 7. |
| **9. Cross-cutting** | Keyboard navigation, undo and redo, concurrent-edit conflicts, warnings and banners, subnav. | Most complex or environment-dependent, and shares little step vocabulary with the rest. |

## Shared-code recommendations

- Put page objects and locators in one place, e.g. `e2e-tests/steps/support/`, with one module each for front, collection, card, feed, clipboard and card form. Step files stay thin.
- Keep shared steps in a few generic files:
  - `background.steps.ts` for "the front is open".
  - A collection steps file for "the collection contains card…", with a card-identification helper keyed on headline.
  - A drag-and-drop helper used by every drag scenario, including the feed items already covered.
- Build seeded data through fixtures. Reuse the stack setup in `e2e-tests/setup/` and add fixtures for multi-collection fronts, groups and snap cards.
- Use Scenario Outlines for form toggles and fields so one step set covers many fields.

## Practical workflow

1. Pick the next item from the phase table.
2. Write its `.feature` file with `feature-file-from-templates`.
3. Wire it up with `feature-file-step-definitions`, reusing existing steps first and moving new generic steps into shared files.
4. Run the BDD suite, then go to the next item.
