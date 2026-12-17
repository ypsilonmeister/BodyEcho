import { expect, test, type Page } from "@playwright/test";

const openSettings = async (page: Page) => {
  await page.goto("./");
  await page.getByRole("button", { name: "デジタルミラーをはじめる" }).click();
  // Dispatched rather than clicked: the gear hides after 4 idle seconds, which
  // a slow headless run can exceed. The rotation row gets real mouse clicks.
  await page.locator("#control-trigger").dispatchEvent("click", undefined, { timeout: 60_000 });
};

// The app redraws every frame, which starves a headless page without a GPU.
// The toggle does not depend on the frame rate, so the test slows it down.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    window.requestAnimationFrame = (callback) =>
      window.setTimeout(() => callback(performance.now()), 200);
    window.cancelAnimationFrame = (id) => window.clearTimeout(id);
  });
});

test("the 180° rotation switch and label toggle once, and the value survives a reload", async ({ page }) => {
  await openSettings(page);
  const row = page.locator(".toggle-container", { hasText: "カメラを180°回転" });
  const checkbox = row.locator("input");
  const slider = row.locator(".slider-round");
  const text = row.locator(".toggle-label");
  await expect(checkbox).not.toBeChecked();

  for (const target of [slider, text]) {
    await target.click();
    await expect(checkbox).toBeChecked();
    await target.click();
    await expect(checkbox).not.toBeChecked();
  }

  for (const expected of [true, false]) {
    await slider.click();
    await expect(checkbox).toBeChecked({ checked: expected });
    await openSettings(page);
    await expect(checkbox).toBeChecked({ checked: expected });
  }
});
