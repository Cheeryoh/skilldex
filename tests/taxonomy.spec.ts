import { expect, test } from "@playwright/test";

test("finds real-shaped taxonomy concepts and traverses a source relationship", async ({ page }) => {
  await page.goto("/taxonomy");
  await page.getByRole("searchbox", { name: "Search concepts" }).fill("15-1252.00");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await page.getByRole("link", { name: /Software Developers/ }).click();
  await expect(page.getByRole("heading", { name: "Software Developers" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Source relationships" })).toBeVisible();
  await page.getByRole("link", { name: /Fixture task statement/ }).click();
  await expect(page.getByRole("heading", { name: "Fixture task statement" })).toBeVisible();
  await expect(page.getByRole("link", { name: /Incoming.*Has task.*Software Developers/ })).toBeVisible();

  await page.getByRole("navigation", { name: "Taxonomy sources" }).getByRole("link", { name: "NIST NICE" }).click();
  await page.getByRole("link", { name: /Incident Response/ }).click();
  await expect(page.getByRole("heading", { name: "Incident Response" })).toBeVisible();
  await expect(page.getByRole("link", { name: /Projection.*Fixture skill statement/ })).toBeVisible();
});
