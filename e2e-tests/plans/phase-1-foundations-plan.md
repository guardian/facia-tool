# Phase 1 plan: Foundations (v2 editorial)

Detailed plan for Phase 1 of [editorial-feature-plan.md](./editorial-feature-plan.md). Scope is `/v2` and `/v2/editorial` only. Editions, Feast, `/features` and other priorities are excluded.

Phase 1 has two goals:

1. Refactor the existing step files so later phases can reuse selectors and helpers.
2. Close the remaining gaps in the foundation features: landing page, app shell and routing, the seeded editorial front, and the feed and clipboard shell.

Evidence for the current state comes from [e2e-tests/steps/](../steps) and [e2e-tests/features/](../features).

## Part 0: Shared selector and page-object extraction

The existing step files define selectors and helpers inline, and several are duplicated. Doing this part first means every later feature imports these helpers instead of copying them. These tasks should be done in order. Each is a pure refactor, so run the whole suite after each one and expect no behaviour change.

| # | Task | Why / what is duplicated today |
|---|---|---|
| **0.1** | Create `e2e-tests/steps/support/` and move `feedItem()` out of [fixtures.ts](../steps/fixtures.ts) into `support/feed.ts`. Re-export from `fixtures.ts` only if needed during migration, then remove. | `fixtures.ts` currently mixes the Playwright-BDD setup with a page helper. Keep `fixtures.ts` for `test`, `Given`, `When`, `Then` and `expect` only. |
| **0.2** | Add `support/urls.ts` with `landingUrl(stack)`, `editorialFrontUrl(stack)` and `frontUrl(stack, priority)`. Replace the inline `${stack.baseUrl}/v2...` strings in [background.steps.ts](../steps/background.steps.ts). | Hard-coded in several places. Later phases need to open specific fronts and priorities. |
| **0.3** | Add `support/testData.ts` holding the seeded names: front "Test Editorial Front", collection "E2E Editorial Collection", article "Synthetic E2E article", the event-graphic titles and kind. | The strings are repeated in feature files and as the `eventGraphicTitles` constant in [feed-section.steps.ts](../steps/feed-section.steps.ts). Keep a comment pointing at the WireMock and DynamoDB fixtures they come from, so changes stay in sync. |
| **0.4** | Add `support/hover.ts` with `hoveredItem(page)`, `hoverActions(page)` and `hoverAction(page, testId)`. Move `clipboardAction` and `ophanAction` onto it as thin wrappers. Add `hoverOverCard(page, scope, title)`. | The same hover sequence appears twice: `I hover over the feed item` in [feed-item.steps.ts](../steps/feed-item.steps.ts) and `I add the event graphic...` and `hover over the Clipboard action` in feed-section. Collection cards will reuse it in Phase 3 and 4 (delete, copy). |
| **0.5** | Add `support/clipboard.ts`: `clipboard(page)`, `clipboardWrapper(page)`, `clipboardToggle(page)`, `clipboardItem(page, title)`, and a `resetClipboard(page, stack)` helper. Move the `PUT /userdata/clipboard` call out of the `the clipboard is empty` step. | Clipboard locators are spread over feed-section steps. Phase 4 (clipboard) and drag and drop need them. |
| **0.6** | Add `support/collection.ts`: `collection(page, name)`, `collectionDropZone(page, name)` and `collectionDropIndicator(page, name)`. Move them out of `feed-item.steps.ts`. | Currently private to the drag step but needed by every collection and drag feature. |
| **0.7** | Add `support/dragAndDrop.ts` with `dragOver(page, source, target)` and `releaseDrag(page)`. The `try/finally` that presses Escape and releases the mouse should live here. Make the two drag steps use it. | The manual mouse sequence (`hover`, `down`, `move`, `move`) is the most fragile code in the suite and every Phase 4 scenario needs it. |
| **0.8** | Add `support/front.ts`: `frontName(page)`, `openFrontNames(page)`, `feedHeaderLogo(page)`, `frontsMenuButton(page)`. | `front-name` is queried in three different steps (editorial-front and two in feed-section). Phase 2 builds on this. |
| **0.9** | Add `support/feed.ts` locators beyond `feedItem`: `feedTypeFilter`, `articleSearchInput`, `eventGraphicSearchInput`, and `selectFeedType`. | Used in feed-section and by Phase 8 search features. |
| **0.10** | Consolidate assertions with identical wording. Decide one phrase for "I should see the article card named" (collection) and "...in the feed", and keep both explicit. Put steps that are generic (for example `I should see {string} in the feed`) in `common.steps.ts`, and rename any ambiguous ones. | Prevents duplicate-step errors as feature files grow. Review for steps with hidden dependence on page state. |
| **0.11** | Remove or quarantine out-of-scope steps in [feed-section.steps.ts](../steps/feed-section.steps.ts): `I should see the recipe search`, `I choose to browse chefs in the feed`, `I should see the chef search` and `I should see the edition header in the feed header`. | These are Feast or editions steps. They are not editorial. Check whether any feature uses them. If none, delete them. |
| **0.12** | Split step files by area, not by feature file, so they match the page objects: `common.steps.ts` (stack, auth, navigation), `front.steps.ts`, `collection.steps.ts`, `feed.steps.ts` and `clipboard.steps.ts`. Keep names stable. | Step definitions are global in playwright-bdd, so file placement is only organisational. Do this last so earlier diffs stay reviewable. |
| **0.13** | Document the conventions in `e2e-tests/README.md`: `support/` modules hold locators, `steps/` hold only wiring, one assertion per `Then`, and naming for test IDs. | Keeps phases 2 to 9 consistent. |

### Test IDs worth adding in the client (do alongside 0.x if selectors prove brittle)

These are in `fronts-client/src` and are small changes. Raise them as separate PRs so the refactor stays pure.

- A stable test ID on the landing page lists and links, in `Home.tsx` (today the tests rely on heading and link text).
- A test ID on the collection header and collection title, to replace `getByTitle(name)` in collection lookups.
- A test ID on the card heading, so `getByRole("heading")` isn't ambiguous between feed and collection cards.
- Existing IDs to reuse: `front-name`, `feed-item`, `collection`, `drop-zone`, `clipboard`, `clipboard-wrapper`, `hover-actions-wrapper`, `fronts-menu-button`, `fronts-menu-item`.

### Part 0 exit criteria

- No selector is defined in more than one step file.
- `fixtures.ts` has no page helpers.
- The existing 4 feature files pass unchanged.
- No Feast or editions steps remain.

## Part 1: Foundation features, in priority order

The first two items are tiny and mostly exist. Priority comes from what blocks Phase 2 and from user value. For each item, write the feature file with `feature-file-from-templates`, then wire it with `feature-file-step-definitions`.

| Priority | Feature file | Status | Scenarios to add |
|---|---|---|---|
| **P1** | `landing-page.feature` (extend) | Partly covered | See the list below. |
| **P1** | `editorial-front.feature` (extend) | Partly covered | See the list below. |
| **P2** | `app-shell.feature` (new) | Not covered | See the list below. |
| **P2** | `feed-section.feature` (extend) | Mostly covered | See the list below. |
| **P3** | `feed-item.feature` (extend) | Mostly covered | See the list below. |
| **P4** | `auth-and-access.feature` (new) | Not covered | See the list below. |

### P1: `landing-page.feature` (extend)

Source: [Home.tsx](../../fronts-client/src/components/Home.tsx), [constants/priorities](../../fronts-client/src/constants), [routes.ts](../../fronts-client/src/routes/routes.ts).

Existing: "The landing page offers editorial fronts".

Add:

- The landing page lists every front priority the tool knows about. Use a Scenario Outline over the priorities, but assert only that "editorial" is a link, and that other priorities are listed. Do not drive them.
- Choosing "editorial" opens the editorial fronts page (URL is `/v2/editorial`).
- The browser tab title or app header shows the tool name, if one is rendered by `App.tsx`.
- The landing page can be reached from the editorial page via the app's home link or logo, if one exists.
- Sections that are out of scope (Manage Editions, Feast) are not asserted.

### P1: `editorial-front.feature` (extend)

Source: [Edit.tsx](../../fronts-client/src/components/FrontsEdit/Edit.tsx), [FrontContainer.tsx](../../fronts-client/src/components/FrontsEdit/FrontContainer.tsx), [FrontSection.tsx](../../fronts-client/src/components/FrontsEdit/FrontSection/FrontSection.tsx), [CollectionDisplay.tsx](../../fronts-client/src/components/CollectionDisplay.tsx).

Existing: "The seeded front displays its collection and card".

Add (these establish the baseline for Phase 2 and Phase 3):

- The front opens with the feed and the front side by side: feed section, front column, and clipboard toggle are all visible.
- The editorial page shows an empty state when no front is open. Check whether the seeded stack opens a front by default. If it does, cover this with a front-closed scenario in Phase 2.
- The seeded front's collection is expanded and shows its card count.
- The seeded card shows its headline, and its metadata (kicker, section, publication state) where displayed.
- The page remains on `/v2/editorial` after reload and still shows the same front (persistence of open fronts).

### P2: `app-shell.feature` (new)

Source: [App.tsx](../../fronts-client/src/components/App.tsx), [NotFound.tsx](../../fronts-client/src/components/NotFound.tsx), [ErrorBanner.tsx](../../fronts-client/src/components/ErrorBanner.tsx).

- An unknown route such as `/v2/not-a-page` shows the not-found page.
- An unknown priority is not treated as a front, and shows the not-found page.
- The app loads without a visible error banner for the seeded stack.
- Reloading `/v2/editorial` returns to the same page, which confirms that the v2 server routing works.
- Navigating from the landing page to a front and back with the browser history keeps the app usable.

Keep scenarios small. They exist to prove the shell works before anything depends on it.

### P2: `feed-section.feature` (extend)

Source: [FeedSection.tsx](../../fronts-client/src/components/feed/FeedSection.tsx), [FeedSectionHeader.tsx](../../fronts-client/src/components/feed/FeedSectionHeader.tsx), [Clipboard.tsx](../../fronts-client/src/components/Clipboard.tsx), [ClipboardHeader.tsx](../../fronts-client/src/components/ClipboardHeader.tsx).

Existing: filter options, event-graphic list and search (match and empty state), add to clipboard, clipboard toggle, header open-fronts count, current-fronts menu, feedback link.

Add:

- The clipboard shows an empty state when it has no items (use `resetClipboard` from Task 0.5).
- The clipboard stays open or closed across a reload, if the client persists that state. Verify in the client first.
- Closing the clipboard from its own header, as well as from the feed toggle, if the UI offers it.
- Switching the feed type back and forth keeps the open fronts and the clipboard unchanged.
- The event-graphic search can be cleared to restore the full list.

Anything about the CAPI article search form, filters and pagination belongs to Phase 8.

### P3: `feed-item.feature` (extend)

Source: [FeedItem.tsx](../../fronts-client/src/components/feed/FeedItem.tsx), [ArticleFeedItem.tsx](../../fronts-client/src/components/feed/ArticleFeedItem.tsx), [EventGraphicFeedItem.tsx](../../fronts-client/src/components/feed/EventGraphicFeedItem.tsx), [HoverActions](../../fronts-client/src/components/inputs/HoverActionButtons.tsx).

Existing: article details, video indicator, live vs non-live actions, tooltip, event-graphic kind, draggable item.

Add:

- A feed article that is already on the open front is marked as used. Confirm the indicator exists in the client first. If it does, this moves to Phase 8.
- An article's headline and standfirst follow the stub's content. Add a second seeded article and assert both, so tests don't rely on a single record.
- An article with a pillar or section shows its section and colour.
- An article with a very long headline wraps without losing its actions.
- The Clipboard hover action adds an article (not just an event graphic) to the clipboard.

Seeding more than one article is a prerequisite for many Phase 2 to 4 scenarios, so do it with Part 0.3.

### P4: `auth-and-access.feature` (new)

Source: the `/cookie` and `/_healthcheck` setup in [setup/](../setup), plus `selectors/configSelectors`.

- A user with no auth cookie is redirected to the login flow.
- A signed-in user sees the tool. This is already the background, so assert it explicitly once.
- A user without permission for a priority sees the permission message, if the client has one.

Check the stack's pan-domain fixtures first. If a no-permission user cannot be produced cheaply, defer this feature.

## Test data and fixtures to prepare

These support Part 1 and the later phases. Do them with Part 0.3.

- Add a second seeded article to the Content API WireMock stubs ([fixtures/wiremock/content-api](../fixtures/wiremock/content-api)) with a different section and publication state (for example, one non-live).
- Add a second collection to the seeded front, ready for Phase 3 and 4 (moving cards between collections).
- Add a second seeded front, ready for Phase 2 (front switching).
- Keep each seeded name in `support/testData.ts` only.

## Recommended order of work

1. Part 0, tasks 0.1 to 0.13, in order, with the suite green after each one.
2. Seed the extra test data.
3. P1: extend `landing-page.feature` and `editorial-front.feature`.
4. P2: add `app-shell.feature`, then extend `feed-section.feature`.
5. P3: extend `feed-item.feature`.
6. P4: `auth-and-access.feature`, only if the stack supports it.

For each feature file: write it with `feature-file-from-templates`, wire it with `feature-file-step-definitions`, reuse a `support/` helper before writing a new locator, run the BDD suite, then move on.

## Open questions to confirm in the code before writing scenarios

- Does the editorial page open a front by default, or is one chosen from the menu?
- Does the client persist clipboard open/closed state?
- Which priorities appear in `constants/priorities`, and which are excluded from the plan?
- Is there a visible "used on front" indicator on feed items?
- Can the stack produce a signed-in user without editorial permission?
