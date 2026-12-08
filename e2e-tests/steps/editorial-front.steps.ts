import { Then, expect } from "./fixtures.js";
import { collection } from "./support/collection.js";
import { frontName } from "./support/front.js";

Then("I should see the front named {string}", async ({ page }, name: string) => {
  await expect(frontName(page)).toHaveText(name);
});

Then(
  "I should see the collection named {string}",
  async ({ page }, name: string) => {
    await expect(collection(page, name)).toBeVisible();
  },
);

Then(
  "I should see the article card named {string}",
  async ({ page }, name: string) => {
    await expect(
      page.getByRole("heading", { name, exact: true }),
    ).toBeVisible();
  },
);