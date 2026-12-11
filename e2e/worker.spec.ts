// fix-42: de Worker — het AI-account van de app alleen voor de eigenaar, en een veilig doorgeefluik voor eigen sleutels.
// Draait zonder browser: de Worker wordt in Node geladen met een nagebootste fetch en een zelf ondertekend Firebase-token.
import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const HIER = dirname(fileURLToPath(import.meta.url));
const b64u = (b: ArrayBuffer | Uint8Array | string) => Buffer.from(typeof b === "string" ? b : new Uint8Array(b as ArrayBuffer)).toString("base64url");

async function opzet() {
  const { privateKey, publicKey } = await crypto.subtle.generateKey({ name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, true, ["sign", "verify"]);
  const jwk: any = { ...(await crypto.subtle.exportKey("jwk", publicKey)), kid: "k1" };
  const token = async (email: string) => {
    const nu = Math.floor(Date.now() / 1000);
    const kop = b64u(JSON.stringify({ alg: "RS256", kid: "k1" }));
    const inhoud = b64u(JSON.stringify({ aud: "problemanalyses", iss: "https://securetoken.google.com/problemanalyses", sub: "u1", email, iat: nu, exp: nu + 600 }));
    const sig = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", privateKey, new TextEncoder().encode(`${kop}.${inhoud}`));
    return `${kop}.${inhoud}.${b64u(sig)}`;
  };
  const verzonden: { url: string; headers: any; body: string }[] = [];
  (globalThis as any).fetch = async (url: string, init: any = {}) => {
    if (url.includes("googleapis.com")) return new Response(JSON.stringify({ keys: [jwk] }));
    verzonden.push({ url, headers: init.headers, body: init.body });
    return new Response(JSON.stringify({ ok: true }), { status: 200 });
  };
  const bron = readFileSync(join(HIER, "..", "worker.js"), "utf8");
  const worker = (await import("data:text/javascript;base64," + Buffer.from(bron).toString("base64"))).default;
  const env = { ANTHROPIC_API_KEY: "sleutel-van-dave", ALLOWED_EMAILS: "dave@x.nl,collega@x.nl", OWNER_EMAILS: "dave@x.nl", ASSETS: { fetch: async () => new Response("") } };
  const roep = async (pad: string, email: string, headers: Record<string, string> = {}) =>
    worker.fetch(new Request("https://app.test" + pad, { method: "POST", headers: { "Authorization": "Bearer " + await token(email), "Content-Type": "application/json", ...headers }, body: "{}" }), env);
  return { roep, verzonden, env, worker, token };
}

test.describe("fix-42: Worker", () => {
  test("het AI-account van de app is alleen voor de eigenaar", async () => {
    const { roep, verzonden } = await opzet();
    const collega = await roep("/api/claude", "collega@x.nl");
    expect(collega.status).toBe(403);
    expect((await collega.json()).error).toContain("alleen voor de eigenaar");
    expect(verzonden.length).toBe(0);
    const dave = await roep("/api/claude", "dave@x.nl");
    expect(dave.status).toBe(200);
    expect(verzonden[0].headers["x-api-key"]).toBe("sleutel-van-dave");
  });

  test("zonder OWNER_EMAILS geldt de toegangslijst (zoals vóór fix-42)", async () => {
    const { roep, env } = await opzet();
    delete (env as any).OWNER_EMAILS;
    expect((await roep("/api/claude", "collega@x.nl")).status).toBe(200);
  });

  test("het doorgeefluik stuurt de eigen sleutel door naar OpenAI en nooit de sleutel van de app", async () => {
    const { roep, verzonden } = await opzet();
    const r = await roep("/api/relay?doel=openai", "collega@x.nl", { "X-AI-Key": "sk-collega" });
    expect(r.status).toBe(200);
    expect(verzonden[0].url).toBe("https://api.openai.com/v1/chat/completions");
    expect(verzonden[0].headers["Authorization"]).toBe("Bearer sk-collega");
    expect(JSON.stringify(verzonden)).not.toContain("sleutel-van-dave");
  });

  test("het doorgeefluik is geen open proxy: alleen Azure OpenAI-adressen en een geldige login", async () => {
    const { roep, verzonden, worker, env } = await opzet();
    for (const host of ["evil.com", "x.openai.azure.com.evil.com", "169.254.169.254", ""]) {
      expect((await roep(`/api/relay?doel=azure&host=${encodeURIComponent(host)}`, "collega@x.nl", { "X-AI-Key": "k" })).status).toBe(400);
    }
    expect((await roep("/api/relay?doel=onbekend", "collega@x.nl", { "X-AI-Key": "k" })).status).toBe(400);
    expect((await roep("/api/relay?doel=openai", "vreemde@y.nl", { "X-AI-Key": "k" })).status).toBe(403);
    const zonderLogin = await worker.fetch(new Request("https://app.test/api/relay?doel=openai", { method: "POST", headers: { "X-AI-Key": "k" }, body: "{}" }), env);
    expect(zonderLogin.status).toBe(401);
    expect(verzonden.length).toBe(0);
    const ok = await roep("/api/relay?doel=azure&host=mijn-res.openai.azure.com", "collega@x.nl", { "X-AI-Key": "az" });
    expect(ok.status).toBe(200);
    expect(verzonden[0].url).toBe("https://mijn-res.openai.azure.com/openai/v1/chat/completions");
    expect(verzonden[0].headers["api-key"]).toBe("az");
  });
});
