import { Then, expect } from "./fixtures.js";
import { feedText } from "./support/feed.js";

Then("I should see {string} in the feed", async ({ page }, text: string) => {
  await expect(feedText(page, text)).toBeVisible();
});