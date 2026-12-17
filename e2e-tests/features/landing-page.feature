Feature: Fronts Tool landing page
  Editors can enter the Fronts Tool and choose the kind of front they want to
  manage from the priorities navigation

  Background:
    Given the application stack is running
    And I am signed in through pan-domain auth
    And I have opened the Fronts Tool landing page

  Scenario: The landing page offers editorial fronts
    Then I should see the Front priorities navigation
    And I should see a link to the editorial fronts
  # Evidence: fronts-client/src/components/App.tsx
  # Evidence: fronts-client/src/components/Home.tsx
  # Evidence: fronts-client/src/routes/routes.ts
  Scenario Outline: The landing page lists the <priority> front priority
    Then I should see "<priority>" listed among the front priorities
    Examples:
      | priority   |
      | editorial  |
      | commercial |
      | training   |
      | email      |
      | showcase   |
  # Evidence: fronts-client/src/components/Home.tsx lines 15-19, 40
  # Evidence: fronts-client/src/constants/priorities.ts lines 3-9

  Scenario: Choosing editorial opens the editorial fronts page
    When I choose the "editorial" priority
    Then I should be on the editorial fronts page
    And I should see the front named "Test Editorial Front"
  # Evidence: fronts-client/src/components/Home.tsx lines 15-19
  # Evidence: fronts-client/src/routes/routes.ts

  Scenario: The browser tab is titled Fronts Tool
    Then the browser tab should be titled "Fronts Tool"
  # Evidence: app/controllers/V2App.scala line 150

  Scenario: The home logo returns from the editorial page to the landing page
    Given I have opened the editorial fronts page
    When I follow the home logo
    Then I should be on the landing page
    And I should see the Front priorities navigation
  # Evidence: fronts-client/src/components/layout/SectionHeaderWithLogo.tsx lines 19, 45
  # Evidence: fronts-client/src/components/App.tsx
