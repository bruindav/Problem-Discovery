// fix-10: Cloudflare Worker die als proxy dient naar de Anthropic API.
// Voorkomt CORS-blokkade die ontstond doordat de browser rechtstreeks
// api.anthropic.com aanriep (zie sendMessage / generateDocument in index.html).
//
// fix-22: /api/claude accepteert alleen aanroepen met een geldig Firebase
// ID-token van een geautoriseerd e-mailadres. Dit voorkomt dat iemand die de
// Worker-URL kent (ook zonder in te loggen in de app) rechtstreeks de
// Anthropic API aanroept op jouw kosten.
//
// fix-42: het AI-account van de app (ANTHROPIC_API_KEY) is alleen voor de eigenaar(s) in het
// secret OWNER_EMAILS. Is OWNER_EMAILS niet gezet, dan geldt ALLOWED_EMAILS (zoals vóór fix-42).
// Nieuw: /api/relay stuurt een verzoek met de EIGEN sleutel van de gebruiker door naar OpenAI of
// Azure OpenAI (die blokkeren rechtstreekse browseraanroepen). De sleutel wordt niet bewaard of gelogd;
// alleen vaste, toegestane adressen zijn bereikbaar (geen open proxy).
const FIREBASE_PROJECT_ID = "problemanalyses";
const MAX_BODY_BYTES = 400 * 1024;
const AZURE_HOST = /^[a-z0-9][a-z0-9-]{1,62}\.(openai\.azure\.com|cognitiveservices\.azure\.com|services\.ai\.azure\.com)$/;

const json = (obj, status) => new Response(JSON.stringify(obj), { status, headers: corsHeaders() });
const lijst = v => (v || "").split(",").map(s => s.trim().toLowerCase()).filter(Boolean);

// Controleert het Firebase-token en de toegangslijst. Geeft { email } of een Response met de fout.
async function controleerToegang(request, env) {
  const idToken = (request.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "").trim();
  if (!idToken) return { fout: json({ error: "Niet ingelogd." }, 401) };
  let claims;
  try { claims = await verifyFirebaseIdToken(idToken, FIREBASE_PROJECT_ID); }
  catch (err) { return { fout: json({ error: "Ongeldige of verlopen login: " + err.message }, 401) }; }
  const email = (claims.email || "").toLowerCase();
  const toegestaan = lijst(env.ALLOWED_EMAILS);
  if (toegestaan.length > 0 && !toegestaan.includes(email)) return { fout: json({ error: `Dit account (${claims.email}) is niet geautoriseerd voor deze app.` }, 403) };
  return { email };
}
async function leesBody(request) {
  if (Number(request.headers.get("Content-Length") || 0) > MAX_BODY_BYTES) return { fout: json({ error: "Verzoek is te groot." }, 413) };
  const body = await request.text();
  if (body.length > MAX_BODY_BYTES) return { fout: json({ error: "Verzoek is te groot." }, 413) };
  return { body };
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if ((url.pathname === "/api/claude" || url.pathname === "/api/relay") && request.method === "OPTIONS") {
      return new Response(null, { headers: corsHeaders() });
    }

    if (url.pathname === "/api/claude" && request.method === "POST") {
      if (!env.ANTHROPIC_API_KEY) return json({ error: "ANTHROPIC_API_KEY ontbreekt in de Worker-configuratie." }, 500);
      const t = await controleerToegang(request, env);
      if (t.fout) return t.fout;
      // fix-42: alleen de eigenaar mag het AI-account van de app gebruiken.
      const eigenaren = lijst(env.OWNER_EMAILS);
      if (eigenaren.length > 0 && !eigenaren.includes(t.email)) {
        return json({ error: "Het AI-account van de app is alleen voor de eigenaar. Kies in het menu bij 'AI-account' je eigen account.", code: "geen_eigenaar" }, 403);
      }
      // fix-31: begrens de grootte; het antwoord (met "usage") gaat ongewijzigd terug. De Worker logt geen inhoud.
      const b = await leesBody(request);
      if (b.fout) return b.fout;
      try {
        const upstream = await fetch("https://api.anthropic.com/v1/messages", {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-api-key": env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01" },
          body: b.body,
        });
        return new Response(await upstream.text(), { status: upstream.status, headers: corsHeaders() });
      } catch (err) {
        return json({ error: "Proxy-fout: " + err.message }, 502);
      }
    }

    // fix-42: doorgeefluik voor OpenAI en Azure OpenAI met de eigen sleutel van de gebruiker.
    if (url.pathname === "/api/relay" && request.method === "POST") {
      const t = await controleerToegang(request, env);
      if (t.fout) return t.fout;
      const sleutel = (request.headers.get("X-AI-Key") || "").trim();
      if (!sleutel || sleutel.length > 500) return json({ error: "Geen geldige API-sleutel meegegeven." }, 400);
      const doel = url.searchParams.get("doel");
      let doelUrl, headers;
      if (doel === "openai") {
        doelUrl = "https://api.openai.com/v1/chat/completions";
        headers = { "Content-Type": "application/json", "Authorization": "Bearer " + sleutel };
      } else if (doel === "azure") {
        const host = (url.searchParams.get("host") || "").toLowerCase();
        if (!AZURE_HOST.test(host)) return json({ error: "Ongeldig Azure-adres. Gebruik https://<naam>.openai.azure.com." }, 400);
        doelUrl = `https://${host}/openai/v1/chat/completions`;
        headers = { "Content-Type": "application/json", "api-key": sleutel };
      } else {
        return json({ error: "Onbekende AI-dienst." }, 400);
      }
      const b = await leesBody(request);
      if (b.fout) return b.fout;
      try {
        const upstream = await fetch(doelUrl, { method: "POST", headers, body: b.body, redirect: "manual" });
        return new Response(await upstream.text(), { status: upstream.status, headers: corsHeaders() });
      } catch (err) {
        return json({ error: "Doorgeven mislukt: " + err.message }, 502);
      }
    }

    // Alle overige requests: serveer de statische bestanden (index.html etc.)
    return env.ASSETS.fetch(request);
  },
};

function corsHeaders() {
  return {
    "Content-Type": "application/json",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization, X-AI-Key", // fix-42
  };
}

function base64UrlDecode(str) {
  str = str.replace(/-/g, "+").replace(/_/g, "/");
  while (str.length % 4) str += "=";
  const bin = atob(str);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

function base64UrlDecodeToString(str) {
  return new TextDecoder().decode(base64UrlDecode(str));
}

// Verifieert een Firebase Auth ID-token zelf, met Web Crypto en Google's
// publieke sleutels (JWK-formaat) — zonder een Firebase Admin SDK nodig te
// hebben, wat in een Cloudflare Worker niet beschikbaar is.
async function verifyFirebaseIdToken(idToken, projectId) {
  const parts = idToken.split(".");
  if (parts.length !== 3) throw new Error("malformed token");
  const [headerB64, payloadB64, sigB64] = parts;

  const header = JSON.parse(base64UrlDecodeToString(headerB64));
  const payload = JSON.parse(base64UrlDecodeToString(payloadB64));

  const now = Math.floor(Date.now() / 1000);
  if (payload.exp < now) throw new Error("token verlopen");
  if (payload.iat > now + 300) throw new Error("token iat in de toekomst");
  if (payload.aud !== projectId) throw new Error("verkeerde audience");
  if (payload.iss !== `https://securetoken.google.com/${projectId}`) throw new Error("verkeerde issuer");
  if (!payload.sub) throw new Error("geen subject");

  const jwksResp = await fetch(
    "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com"
  );
  if (!jwksResp.ok) throw new Error("kon Google's sleutels niet ophalen");
  const jwks = await jwksResp.json();
  const jwk = (jwks.keys || []).find(k => k.kid === header.kid);
  if (!jwk) throw new Error("geen passende sleutel gevonden");

  const key = await crypto.subtle.importKey(
    "jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]
  );
  const data = new TextEncoder().encode(`${headerB64}.${payloadB64}`);
  const signature = base64UrlDecode(sigB64);
  const valid = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, signature, data);
  if (!valid) throw new Error("ongeldige handtekening");

  return payload;
}
