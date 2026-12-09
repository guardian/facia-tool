Feature: Feed item actions and presentation
  Editors can inspect feed items, use their hover actions, and add supported
  content to the clipboard while browsing the editorial fronts page

  Background:
    Given the application stack is running
    And I am signed in through pan-domain auth
    And I have opened the editorial fronts page

  Scenario: An article feed item shows its content details
    Then I should see the article card named "Synthetic E2E article" in the feed
    And the feed article "Synthetic E2E article" should show its section, publication age, thumbnail, and audience
  # Evidence: fronts-client/src/components/feed/FeedItem.tsx lines 192-247
  # Evidence: fronts-client/src/components/feed/ArticleFeedItem.tsx lines 59-87
  # Evidence: fronts-client/src/services/faciaApi.ts lines 285-292

  Scenario: Only an article with video content is marked as containing video
    Given the feed contains the article "Synthetic E2E video article"
    And the feed contains the article "Synthetic E2E article"
    Then the feed article "Synthetic E2E video article" should show a video content indicator
    And the feed article "Synthetic E2E article" should not show a video content indicator
  # Evidence: fronts-client/src/components/feed/FeedItem.tsx lines 234-246
  # Evidence: fronts-client/src/components/feed/ArticleFeedItem.tsx lines 66-70

  Scenario: A live article offers View and Ophan actions
    Given the feed contains the article "Synthetic E2E article"
    When I hover over the feed item "Synthetic E2E article"
    Then the hovered item should offer Clipboard
    And its View action should link to "https://www.theguardian.com/e2e/article"
    And its Ophan action should link to "https://dashboard.ophan.co.uk/info?path=/e2e/article"
  # Evidence: fronts-client/src/components/feed/FeedItem.tsx lines 171-173, 249-267
  # Evidence: fronts-client/src/components/inputs/HoverActionButtons.tsx lines 58-74, 77-99, 101-123
  # Evidence: fronts-client/src/util/paths.ts lines 6-12, 17-26
  # Evidence: fronts-client/src/components/feed/ArticleFeedItem.tsx lines 59-71

  Scenario: A non-live article offers a preview View action but no Ophan action
    Given the article feed is set to "Draft"
    When I hover over the feed item "Synthetic E2E draft article"
    Then the hovered item should offer Clipboard
    And its View action should link to "https://preview.gutools.co.uk/e2e/draft-article"
    And the hovered item should not offer Ophan
  # Evidence: fronts-client/src/components/feed/FeedItem.tsx lines 171-173, 249-267
  # Evidence: fronts-client/src/util/paths.ts lines 11-12, 17-26
  # Evidence: fronts-client/src/components/feed/ArticleFeedItem.tsx lines 59-71
  # Evidence: fronts-client/src/components/feed/CapiSearchContainer.tsx lines 300-313

  Scenario: Hovering an item action shows its tooltip
    Given the feed contains the article "Synthetic E2E article"
    When I hover over the Clipboard action for "Synthetic E2E article"
    Then I should see the "Clipboard" tooltip on the hovered item
    When I move the pointer away from the action
    Then I should not see the "Clipboard" tooltip on the hovered item
  # Evidence: fronts-client/src/components/inputs/HoverActionButtonWrapper.tsx lines 59-83
  # Evidence: fronts-client/src/components/inputs/HoverActionButtons.tsx lines 58-74, 77-99, 101-123

  Scenario: An event graphic shows its kind and has no View or Ophan action
    Given the feed is filtered by type "Event graphics"
    When I hover over the feed item "US general 2024 — congress"
    Then the hovered item should show the kind "Election Tracker"
    And the hovered item should offer Clipboard
    And the hovered item should not offer View or Ophan
  # Evidence: fronts-client/src/components/feed/EventGraphicFeedItem.tsx lines 27-45
  # Evidence: fronts-client/src/components/feed/FeedItem.tsx lines 171-173, 192-194, 249-267

  Scenario: A feed item can be dragged
    Given the feed contains the article "Synthetic E2E article"
    When I drag "Synthetic E2E article" over the "E2E Editorial Collection" collection
    Then the "E2E Editorial Collection" collection should show where the article can be placed
  # Evidence: fronts-client/src/components/feed/FeedItem.tsx lines 175-185
  # Evidence: fronts-client/src/components/feed/ArticleFeedItem.tsx lines 49-57, 71-72
  # Evidence: fronts-client/src/components/FrontsEdit/Collection.tsx lines 152-180
  # Evidence: fronts-client/src/components/DropZone.tsx lines 20-29, 100-113
