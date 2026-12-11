// fix-42: instelbaar AI-account per gebruiker (Claude via de app, eigen Anthropic-sleutel, OpenAI, Azure OpenAI, Copilot).
import { test, expect } from "@playwright/test";
import { openApp, nieuwCloudProject, store, AiAanroep } from "./support/app";

async function kiesAccount(page: any, label: RegExp, vul: (dlg: any) => Promise<void> = async () => {}) {
  await page.getByTitle("Menu").click();
  await page.locator(".ai-account-knop").click();
  const dlg = page.locator(".ai-account");
  await dlg.getByLabel(label).check();
  await vul(dlg);
  await dlg.getByRole("button", { name: "Opslaan" }).click();
}
async function vraagAi(page: any) {
  await nieuwCloudProject(page, "Klantenservice");
  await page.locator(".ba-stap").nth(0).click();
  await page.locator(".ba-vraag-ai").first().click();
  await expect(page.locator(".ba-ai-paneel .ba-gebruik").first()).toBeVisible();
}

test.describe("fix-42: AI-account", () => {
  test("standaard: Claude via de app, via de eigen proxy", async ({ page }) => {
    const aanroepen: AiAanroep[] = [];
    await openApp(page, aanroepen);
    await vraagAi(page);
    expect(aanroepen[0].url).toContain("/api/claude");
    await expect(page.locator(".ba-ai-account")).toContainText("Claude via de app");
  });

  test("eigen Anthropic-sleutel: rechtstreeks naar Anthropic en nooit in de database", async ({ page }) => {
    const aanroepen: AiAanroep[] = [];
    await openApp(page, aanroepen);
    await kiesAccount(page, /Claude met je eigen API-sleutel/, async d => d.locator("input[type=password]").fill("sk-ant-geheim-123"));
    await vraagAi(page);
    expect(aanroepen[0].url).toBe("https://api.anthropic.com/v1/messages");
    expect(aanroepen[0].headers!["x-api-key"]).toBe("sk-ant-geheim-123");
    expect(aanroepen[0].headers!["anthropic-dangerous-direct-browser-access"]).toBe("true");
    expect(aanroepen.some(a => a.url!.includes("/api/claude"))).toBe(false);
    expect(JSON.stringify(await store(page))).not.toContain("sk-ant-geheim-123");
    expect(await page.evaluate(() => localStorage.getItem("ai_account_v1"))).toContain("sk-ant-geheim-123");
  });

  test("OpenAI: via het doorgeefluik met eigen sleutel en model; kosten met OpenAI-tarief", async ({ page }) => {
    const aanroepen: AiAanroep[] = [];
    await openApp(page, aanroepen);
    await kiesAccount(page, /OpenAI met je eigen API-sleutel/, async d => { await d.locator("input[type=password]").fill("sk-openai-1"); await d.locator("select").selectOption("gpt-6.2-sol"); });
    await vraagAi(page);
    const a = aanroepen[0];
    expect(a.url).toContain("/api/relay?doel=openai");
    expect(a.headers!["x-ai-key"]).toBe("sk-openai-1");
    expect(a.ruw.model).toBe("gpt-6.2-sol");
    expect(a.ruw.messages[0].role).toBe("system");
    // 1000 in × $2 + 100 uit × $10 per miljoen = $0,003 → € 0,0027
    await expect(page.locator(".ba-ai-paneel .ba-gebruik").first()).toContainText("GPT-6.2 Sol");
    await expect(page.locator(".ba-ai-paneel .ba-gebruik").first()).toContainText("€ 0,0027");
    await expect(page.locator(".ba-ai-account")).toContainText("OpenAI");
    await page.locator(".ba-ai-paneel").getByTitle("Sluiten").click();
    await page.getByTitle("Menu").click();
    await expect(page.locator(".side-menu select.model-select")).toHaveCount(0);
  });

  test("Azure OpenAI: weigert een adres zonder https en gebruikt de deploymentnaam", async ({ page }) => {
    const aanroepen: AiAanroep[] = [];
    await openApp(page, aanroepen);
    await page.getByTitle("Menu").click();
    await page.locator(".ai-account-knop").click();
    const dlg = page.locator(".ai-account");
    await dlg.getByLabel(/Azure OpenAI/).check();
    const velden = dlg.locator("input.input");
    await velden.nth(0).fill("http://mijn-resource.openai.azure.com");
    await dlg.getByRole("button", { name: "Opslaan" }).click();
    await expect(dlg.locator(".ba-melding")).toContainText("https://");
    await velden.nth(0).fill("https://mijn-resource.openai.azure.com/");
    await velden.nth(1).fill("ba-gpt");
    await velden.nth(2).fill("azure-sleutel");
    await dlg.getByRole("button", { name: "Opslaan" }).click();
    await vraagAi(page);
    expect(aanroepen[0].url).toContain("/api/relay?doel=azure&host=mijn-resource.openai.azure.com");
    expect(aanroepen[0].ruw.model).toBe("ba-gpt");
    expect(aanroepen[0].headers!["x-ai-key"]).toBe("azure-sleutel");
  });

  test("Microsoft 365 Copilot: Graph Chat API zonder webzoeken, kosten onder de licentie", async ({ page }) => {
    const aanroepen: AiAanroep[] = [];
    await page.addInitScript(() => {
      (window as any).msal = { PublicClientApplication: class { async initialize() {} getAllAccounts() { return []; } async acquireTokenPopup() { return { accessToken: "graph-token" }; } } };
    });
    await openApp(page, aanroepen);
    await kiesAccount(page, /Microsoft 365 Copilot/, async d => {
      const v = d.locator("input.input");
      await v.nth(0).fill("11111111-2222-3333-4444-555555555555");
      await v.nth(1).fill("bedrijf.onmicrosoft.com");
    });
    await vraagAi(page);
    const a = aanroepen[0];
    expect(a.url).toBe("https://graph.microsoft.com/beta/copilot/conversations/gesprek-1/chat");
    expect(a.headers!["authorization"]).toBe("Bearer graph-token");
    expect(a.ruw.contextualResources.webContext.isWebEnabled).toBe(false);
    expect(a.ruw.message.text).toContain("Instructies:");
    await expect(page.locator(".ba-ai-paneel .ba-gebruik").first()).toContainText("kosten vallen onder je licentie");
  });

  test("zonder sleutel een duidelijke melding, en wissen haalt alles van het apparaat", async ({ page }) => {
    const aanroepen: AiAanroep[] = [];
    await openApp(page, aanroepen);
    await kiesAccount(page, /OpenAI met je eigen API-sleutel/);
    await nieuwCloudProject(page, "Klantenservice");
    await page.locator(".ba-stap").nth(0).click();
    await page.locator(".ba-vraag-ai").first().click();
    await expect(page.locator(".ba-ai-paneel")).toContainText("Vul bij AI-account je OpenAI API-sleutel in.");
    expect(aanroepen.length).toBe(0);
    await page.locator(".ba-ai-paneel").getByTitle("Sluiten").click();
    await page.getByTitle("Menu").click();
    await page.locator(".ai-account-knop").click();
    await page.getByRole("button", { name: /Wissen van dit apparaat/ }).click();
    expect(await page.evaluate(() => localStorage.getItem("ai_account_v1"))).toBeNull();
  });
});
