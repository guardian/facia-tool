Feature: Feed item actions and presentation
  Editors can inspect feed items, use their hover actions, and add supported
  content to the clipboard while browsing the editorial fronts page

  Background:
    Given the application stack is running
    And I am signed in through pan-domain auth
    And I have opened the editorial fronts page

  Scenario: An article feed item shows its content details
    Then I should see the article headline and byline
    And I should see its content type, publication details, thumbnail, and audience signifier when provided
  # Evidence: fronts-client/src/components/feed/FeedItem.tsx lines 192-247
  # Evidence: fronts-client/src/components/feed/ArticleFeedItem.tsx lines 59-87

  Scenario: An article with video content is marked as containing video
    Given the feed contains an article with video content
    When I view that article in the feed
    Then I should see the video content indicator
  # Evidence: fronts-client/src/components/feed/FeedItem.tsx lines 234-246
  # Evidence: fronts-client/src/components/feed/ArticleFeedItem.tsx lines 66-70

  Scenario: A live article offers View and Ophan actions
    Given the feed contains a live article
    When I hover over the live article
    Then I should see View, Ophan, and Clipboard actions
    And the View action should link to the live article
    And the Ophan action should link to the article's Ophan information
  # Evidence: fronts-client/src/components/feed/FeedItem.tsx lines 171-173, 249-267
  # Evidence: fronts-client/src/components/inputs/HoverActionButtons.tsx lines 58-74, 77-99, 101-123
  # Evidence: fronts-client/src/util/paths.ts lines 6-12, 17-26
  # Evidence: fronts-client/src/components/feed/ArticleFeedItem.tsx lines 59-71

  Scenario: A non-live article offers a preview View action but no Ophan action
    Given the feed contains a non-live article
    When I hover over the non-live article
    Then I should see View and Clipboard actions
    And I should not see an Ophan action
    And the View action should link to the article preview
  # Evidence: fronts-client/src/components/feed/FeedItem.tsx lines 171-173, 249-267
  # Evidence: fronts-client/src/util/paths.ts lines 11-12, 17-26
  # Evidence: fronts-client/src/components/feed/ArticleFeedItem.tsx lines 59-71

  Scenario: Hovering an item action shows its tooltip
    When I hover over a feed item's action
    Then I should see the action's tooltip
    When I move the pointer away from the action
    Then I should not see the action's tooltip
  # Evidence: fronts-client/src/components/inputs/HoverActionButtonWrapper.tsx lines 59-83
  # Evidence: fronts-client/src/components/inputs/HoverActionButtons.tsx lines 58-74, 77-99, 101-123

  Scenario: An event graphic shows its kind and has no View or Ophan action
    Given the feed contains an event graphic
    When I hover over the event graphic
    Then I should see its kind and Clipboard action
    And I should not see View or Ophan actions
  # Evidence: fronts-client/src/components/feed/EventGraphicFeedItem.tsx lines 27-45
  # Evidence: fronts-client/src/components/feed/FeedItem.tsx lines 171-173, 192-194, 249-267

  Scenario: A feed item can be dragged
    When I drag a feed item into a front collection
    Then the feed item should be available to place in that collection
  # Evidence: fronts-client/src/components/feed/FeedItem.tsx lines 175-185
  # Evidence: fronts-client/src/components/feed/ArticleFeedItem.tsx lines 49-57, 71-72
  # Evidence: fronts-client/src/components/feed/EventGraphicFeedItem.tsx lines 35-39
