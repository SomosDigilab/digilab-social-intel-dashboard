import path from "node:path";
import { expect, test } from "@playwright/test";

const contentCsv = path.resolve(__dirname, "../../public/samples/content-sample.csv");
const benchmarkCsv = path.resolve(__dirname, "../../public/samples/benchmark-sample.csv");

test.describe("digilab-social-intel smoke", () => {
  test("load sample data", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Load sample" }).click();
    await expect(page.getByText("Sample data loaded.")).toBeVisible();
    await expect(
      page.locator("article").filter({ hasText: /^Total engagements/ }).first()
    ).toBeVisible();
  });

  test("upload content CSV", async ({ page }) => {
    await page.goto("/");
    const uploadInputs = page.locator('input[type="file"]');
    await uploadInputs.nth(0).setInputFiles(contentCsv);
    await expect(page.getByText("Loaded 4 rows from content-sample.csv.")).toBeVisible();
    await expect(page.getByText("Available date range: 03/03/2026 → 10/03/2026")).toBeVisible();
  });

  test("upload benchmark CSV", async ({ page }) => {
    await page.goto("/");
    const uploadInputs = page.locator('input[type="file"]');
    await uploadInputs.nth(1).setInputFiles(benchmarkCsv);
    await expect(page.getByText("Loaded 2 benchmark rows from benchmark-sample.csv.")).toBeVisible();
  });

  test("toggle dark/light mode", async ({ page }) => {
    await page.goto("/");

    const toggle = page.getByRole("button", { name: "Modo oscuro" });
    await toggle.click();
    await expect(page.getByRole("button", { name: "Modo claro" })).toBeVisible();
    await expect(page.locator("html")).toHaveClass(/dark/);

    await page.getByRole("button", { name: "Modo claro" }).click();
    await expect(page.getByRole("button", { name: "Modo oscuro" })).toBeVisible();
  });

  test("printable report action", async ({ page }) => {
    await page.goto("/");
    await page.evaluate(() => {
      (window as unknown as { __printed: boolean }).__printed = false;
      window.print = () => {
        (window as unknown as { __printed: boolean }).__printed = true;
      };
    });

    await page.getByRole("button", { name: "Print report" }).click();
    const printed = await page.evaluate(
      () => (window as unknown as { __printed?: boolean }).__printed
    );
    expect(printed).toBe(true);
  });
});
