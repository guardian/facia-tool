Feature: Seeded editorial front
  Editors can open the seeded editorial front and see its configured collection
  and synthetic article card

  Background:
    Given the application stack is running
    And I am signed in through pan-domain auth
    And I have opened the editorial fronts page

  Scenario: The seeded front displays its collection and card
    Then I should see the front named "Test Editorial Front"
    And I should see the collection named "E2E Editorial Collection"
    And I should see the article card named "Synthetic E2E article"
  # Evidence: fronts-client/src/components/FrontsEdit/Edit.tsx
  # Evidence: fronts-client/src/components/FrontsEdit/FrontSection/FrontSection.tsx
  # Evidence: fronts-client/src/components/CollectionDisplay.tsx
  # Evidence: fronts-client/src/components/card/article/ArticleBody.tsx
  # Evidence: fronts-client/src/index.tsx
  
  Scenario: The front opens beside the feed and the clipboard toggle
    Then I should see the feed beside the open front
    And I should see the front named "Test Editorial Front"
    And I should see the clipboard toggle
  # Evidence: fronts-client/src/components/FrontsEdit/Edit.tsx lines 63-80
  # Evidence: fronts-client/src/components/feed/FeedSection.tsx

  Scenario: The seeded collection shows its card count
    Then the "E2E Editorial Collection" collection should show "1 item"
  # Evidence: fronts-client/src/components/CollectionDisplay.tsx lines 277, 390-398

  Scenario: The open front persists across a reload
    When I reload the page
    Then I should be on the editorial fronts page
    And I should see the front named "Test Editorial Front"
    And I should see the article card named "Synthetic E2E article" in the collection
  # Evidence: fronts-client/src/components/FrontsEdit/Edit.tsx lines 118-122
  # Evidence: e2e-tests/fixtures/dynamodb/user-data-e2e.json
