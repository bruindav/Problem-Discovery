// fix-33: het fixnummer in het menu en het verborgen testoverzicht.
// fix-44: menu toont fix-44.
import { test, expect } from "@playwright/test";
import { openApp } from "./support/app";

test.describe("fix-33: fixnummer en testoverzicht", () => {
  test("het menu toont het fixnummer", async ({ page }) => {
    await openApp(page);
    await page.getByTitle("Menu").click();
    await expect(page.locator(".side-menu-version")).toContainText("fix-44");
  });

  test("lang drukken op het fixnummer opent het testoverzicht", async ({ page }) => {
    await openApp(page);
    await page.getByTitle("Menu").click();
    const versie = page.locator(".side-menu-version");
    const vak = await versie.boundingBox();
    await page.mouse.move(vak!.x + 10, vak!.y + 5);
    await page.mouse.down();
    await page.waitForTimeout(900);
    await page.mouse.up();
    await expect(page.getByRole("heading", { name: /Testoverzicht/ })).toBeVisible();
    await expect(page.locator(".to-fix.huidig")).toContainText("deze versie");
  });

  test("ook met het toetsenbord: Enter ingedrukt houden", async ({ page }) => {
    await openApp(page);
    await page.getByTitle("Menu").click();
    await page.locator(".side-menu-version").focus();
    for (let i = 0; i < 4; i++) await page.keyboard.down("Enter");
    await page.keyboard.up("Enter");
    await expect(page.getByRole("heading", { name: /Testoverzicht/ })).toBeVisible();
  });

  test("kort klikken opent het testoverzicht niet", async ({ page }) => {
    await openApp(page);
    await page.getByTitle("Menu").click();
    await page.locator(".side-menu-version").click();
    await expect(page.getByRole("heading", { name: /Testoverzicht/ })).toHaveCount(0);
  });

  test("elk testbestand in het overzicht bestaat in de repo", async ({ page, request }) => {
    await openApp(page);
    const overzicht = await (await request.get("/config/tests.json")).json();
    for (const fix of overzicht.fixes) for (const g of fix.groepen) {
      const r = await request.get("/" + g.bestand);
      expect(r.status(), g.bestand).toBe(200);
    }
  });
});
