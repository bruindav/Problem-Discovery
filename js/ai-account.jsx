// fix-42: instelbaar AI-account per gebruiker.
// - "app":       Claude via de Worker met het account van de eigenaar (alleen voor OWNER_EMAILS).
// - "anthropic": Claude met je eigen API-sleutel, rechtstreeks vanuit de browser naar Anthropic.
// - "openai":    OpenAI met je eigen sleutel, via het doorgeefluik /api/relay (sleutel wordt niet bewaard).
// - "azure":     Azure OpenAI (vaak wat een werkgever met Copilot heeft), idem via /api/relay.
// - "copilot":   Microsoft 365 Copilot via de Graph Chat API (preview), aanmelden met je werkaccount.
// De instelling en de sleutel staan ALLEEN op dit apparaat (localStorage), nooit in Firestore.

const AI_OPSLAG_SLEUTEL = "ai_account_v1";
const AI_AANBIEDERS = [
  { id: "app", nl: "Claude via de app (account van de eigenaar)", en: "Claude via the app (owner's account)" },
  { id: "anthropic", nl: "Claude met je eigen API-sleutel", en: "Claude with your own API key" },
  { id: "openai", nl: "OpenAI met je eigen API-sleutel", en: "OpenAI with your own API key" },
  { id: "azure", nl: "Azure OpenAI (werkgever)", en: "Azure OpenAI (employer)" },
  { id: "copilot", nl: "Microsoft 365 Copilot (preview)", en: "Microsoft 365 Copilot (preview)" },
];
const AI_STANDAARD = { aanbieder: "app", anthropicSleutel: "", openaiSleutel: "", openaiModel: "gpt-6-luna", azureEndpoint: "", azureDeployment: "", azureSleutel: "", azureTarief: "gpt-6-luna", copilotClientId: "", copilotTenantId: "" };

function aiInstelling() {
  try {
    const v = JSON.parse(localStorage.getItem(AI_OPSLAG_SLEUTEL) || "{}");
    const uit = { ...AI_STANDAARD };
    Object.keys(AI_STANDAARD).forEach(k => { if (typeof v?.[k] === "string") uit[k] = v[k].slice(0, 500); });
    if (!AI_AANBIEDERS.some(a => a.id === uit.aanbieder)) uit.aanbieder = "app";
    return uit;
  } catch { return { ...AI_STANDAARD }; }
}
function aiBewaar(v) {
  try { localStorage.setItem(AI_OPSLAG_SLEUTEL, JSON.stringify(v)); } catch {}
  window.dispatchEvent(new Event("ai-account"));
}
function aiWis() {
  try { localStorage.removeItem(AI_OPSLAG_SLEUTEL); } catch {}
  try { sessionStorage.clear(); } catch {} // MSAL-tokens van Copilot
  window.dispatchEvent(new Event("ai-account"));
}
// Welk model telt voor kosten en weergave, gegeven de Claude-keuze in het menu.
function aiEffectiefModel(claudeModel, inst = aiInstelling()) {
  if (inst.aanbieder === "openai") return inst.openaiModel;
  if (inst.aanbieder === "azure") return inst.azureTarief;
  if (inst.aanbieder === "copilot") return "m365-copilot";
  return claudeModel;
}
function aiModelNaam(model) { return PRICING.modellen[model]?.naam || model; }
const aiAzureHost = endpoint => {
  try { const u = new URL(endpoint.trim()); return u.protocol === "https:" ? u.hostname.toLowerCase() : ""; } catch { return ""; }
};

async function aiFirebaseToken() { return window._fbAuth.currentUser.getIdToken(); }
const aiFout = (data, status) => new Error(data?.error?.message || data?.error || `Onverwacht antwoord (status ${status}): ${JSON.stringify(data).slice(0, 300)}`);
const aiAfgebroken = () => new Error("Het AI-antwoord was te lang en is afgebroken voordat er tekst kwam. Probeer het opnieuw of stel een kortere vraag.");

// OpenAI-vorm (OpenAI en Azure): system als eerste bericht.
async function aiOpenAiVorm({ doel, host, sleutel, model, system, messages, max_tokens }) {
  const body = { model, max_completion_tokens: max_tokens, messages: [...(system ? [{ role: "system", content: system }] : []), ...messages.map(m => ({ role: m.role, content: typeof m.content === "string" ? m.content : extractText({ content: m.content }) }))] };
  const resp = await fetch(`/api/relay?doel=${doel}${host ? "&host=" + encodeURIComponent(host) : ""}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "Authorization": "Bearer " + await aiFirebaseToken(), "X-AI-Key": sleutel },
    body: JSON.stringify(body),
  });
  const data = await resp.json().catch(() => ({}));
  const keuze = data.choices?.[0];
  const text = typeof keuze?.message?.content === "string" ? keuze.message.content : "";
  if (!resp.ok || !text) { if (resp.ok && keuze?.finish_reason === "length") throw aiAfgebroken(); throw aiFout(data, resp.status); }
  return { text, inputTokens: data.usage?.prompt_tokens || 0, outputTokens: data.usage?.completion_tokens || 0 };
}

async function aiAnthropic({ via, sleutel, model, system, messages, max_tokens }) {
  const direct = via === "direct";
  const resp = await fetch(direct ? "https://api.anthropic.com/v1/messages" : "/api/claude", {
    method: "POST",
    headers: direct
      ? { "Content-Type": "application/json", "x-api-key": sleutel, "anthropic-version": "2023-06-01", "anthropic-dangerous-direct-browser-access": "true" }
      : { "Content-Type": "application/json", "Authorization": "Bearer " + await aiFirebaseToken() },
    body: JSON.stringify({ model, max_tokens, ...(system ? { system } : {}), messages }),
  });
  const data = await resp.json().catch(() => ({}));
  const text = extractText(data);
  if (!resp.ok || !text) { if (resp.ok && data.stop_reason === "max_tokens") throw aiAfgebroken(); throw aiFout(data, resp.status); }
  return { text, inputTokens: data.usage?.input_tokens || 0, outputTokens: data.usage?.output_tokens || 0 };
}

// ---- Microsoft 365 Copilot (Graph Chat API, preview) ----
const AI_COPILOT_SCOPES = ["Sites.Read.All", "Mail.Read", "People.Read.All", "OnlineMeetingTranscript.Read.All", "Chat.Read", "ChannelMessage.Read.All", "ExternalItem.Read.All"];
let aiMsalApp = null, aiMsalSleutel = "";
function aiLaadScript(src) {
  return new Promise((ok, nok) => { const s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = () => nok(new Error("Kon " + src + " niet laden.")); document.head.appendChild(s); });
}
async function aiCopilotToken(inst) {
  if (!/^[0-9a-f-]{36}$/i.test(inst.copilotClientId) || !/^[0-9a-z.-]{3,100}$/i.test(inst.copilotTenantId)) throw new Error("Vul bij AI-account een geldige client-ID en tenant van de app-registratie in.");
  if (!window.msal) await aiLaadScript("https://cdn.jsdelivr.net/npm/@azure/msal-browser@5.31.1/lib/msal-browser.min.js");
  const sleutel = inst.copilotClientId + "|" + inst.copilotTenantId;
  if (!aiMsalApp || aiMsalSleutel !== sleutel) {
    aiMsalApp = new window.msal.PublicClientApplication({
      auth: { clientId: inst.copilotClientId, authority: `https://login.microsoftonline.com/${inst.copilotTenantId}`, redirectUri: location.origin + "/msal-redirect.html" },
      cache: { cacheLocation: "sessionStorage" },
    });
    await aiMsalApp.initialize();
    aiMsalSleutel = sleutel;
  }
  const account = aiMsalApp.getAllAccounts()[0];
  const verzoek = { scopes: AI_COPILOT_SCOPES, account };
  try { if (account) return (await aiMsalApp.acquireTokenSilent(verzoek)).accessToken; } catch {}
  return (await aiMsalApp.acquireTokenPopup({ scopes: AI_COPILOT_SCOPES })).accessToken;
}
async function aiCopilot({ inst, system, messages }) {
  const token = await aiCopilotToken(inst);
  const graph = (pad, body) => fetch("https://graph.microsoft.com/beta/copilot/" + pad, { method: "POST", headers: { "Content-Type": "application/json", "Authorization": "Bearer " + token }, body: JSON.stringify(body) });
  const r1 = await graph("conversations", {});
  const gesprek = await r1.json().catch(() => ({}));
  if (!r1.ok || !gesprek.id) throw aiFout(gesprek, r1.status);
  // Copilot kent geen aparte systeemprompt: instructies en gesprek gaan samen in één bericht.
  const tekst = [system ? `Instructies:\n${system}` : "", messages.length > 1 ? "Gesprek tot nu toe:\n" + messages.slice(0, -1).map(m => `${m.role === "user" ? "Gebruiker" : "Assistent"}: ${typeof m.content === "string" ? m.content : ""}`).join("\n") : "",
    `Bericht van de gebruiker:\n${typeof messages[messages.length - 1]?.content === "string" ? messages[messages.length - 1].content : ""}`].filter(Boolean).join("\n\n").slice(0, 60000);
  const r2 = await graph(`conversations/${encodeURIComponent(gesprek.id)}/chat`, {
    message: { text: tekst },
    locationHint: { timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || "Europe/Amsterdam" },
    contextualResources: { webContext: { isWebEnabled: false } },
  });
  const data = await r2.json().catch(() => ({}));
  const berichten = Array.isArray(data.messages) ? data.messages : [];
  const text = berichten.length > 1 ? String(berichten[berichten.length - 1].text || "") : "";
  if (!r2.ok || !text) throw aiFout(data, r2.status);
  return { text, inputTokens: 0, outputTokens: 0 };
}

// Eén ingang voor alle AI-aanroepen (via callClaude in common.jsx).
async function aiRoep({ model, system, messages, max_tokens }) {
  const inst = aiInstelling();
  const effectief = aiEffectiefModel(model, inst);
  let r;
  if (inst.aanbieder === "anthropic") {
    if (!inst.anthropicSleutel) throw new Error("Vul bij AI-account je Anthropic API-sleutel in.");
    r = await aiAnthropic({ via: "direct", sleutel: inst.anthropicSleutel, model, system, messages, max_tokens });
  } else if (inst.aanbieder === "openai") {
    if (!inst.openaiSleutel) throw new Error("Vul bij AI-account je OpenAI API-sleutel in.");
    r = await aiOpenAiVorm({ doel: "openai", sleutel: inst.openaiSleutel, model: inst.openaiModel, system, messages, max_tokens });
  } else if (inst.aanbieder === "azure") {
    const host = aiAzureHost(inst.azureEndpoint);
    if (!host || !inst.azureSleutel || !inst.azureDeployment) throw new Error("Vul bij AI-account het Azure-adres, de deploymentnaam en de sleutel in.");
    r = await aiOpenAiVorm({ doel: "azure", host, sleutel: inst.azureSleutel, model: inst.azureDeployment, system, messages, max_tokens });
  } else if (inst.aanbieder === "copilot") {
    r = await aiCopilot({ inst, system, messages });
  } else {
    r = await aiAnthropic({ via: "app", model, system, messages, max_tokens });
  }
  return {
    text: r.text,
    gebruik: { model: effectief, aanbieder: inst.aanbieder, inputTokens: r.inputTokens, outputTokens: r.outputTokens,
      kostenUsd: calcCost(effectief, r.inputTokens, r.outputTokens), kostenEur: calcCostEur(effectief, r.inputTokens, r.outputTokens), datum: new Date().toISOString() },
  };
}

// ---- Instellingenscherm ----
function AiAccountDialoog({ lang, onSluit }) {
  const t = (nl, en) => (lang === "nl" ? nl : en);
  const [v, setV] = useState(aiInstelling);
  const [melding, setMelding] = useState(null);
  const zet = (k, w) => setV(x => ({ ...x, [k]: w.slice(0, 500) }));
  const modellen = Object.entries(PRICING.modellen).filter(([, m]) => m.aanbieder === "openai");
  const bewaar = () => {
    if (v.aanbieder === "azure" && v.azureEndpoint && !aiAzureHost(v.azureEndpoint)) { setMelding(t("Het Azure-adres moet beginnen met https://", "The Azure address must start with https://")); return; }
    aiBewaar(v); onSluit();
  };
  const wis = () => { if (confirm(t("Alle AI-instellingen en sleutels op dit apparaat wissen?", "Clear all AI settings and keys on this device?"))) { aiWis(); onSluit(); } };
  const sleutelVeld = (k, label) => (
    <>
      <label className="ba-label">{label}</label>
      <input className="input" type="password" autoComplete="off" spellCheck={false} value={v[k]} placeholder={t("plak hier je sleutel", "paste your key here")} onChange={e => zet(k, e.target.value.trim())} />
    </>
  );
  return (
    <div className="ba-modal-backdrop" role="dialog" aria-modal="true" aria-label={t("AI-account", "AI account")}>
      <div className="ba-modal ai-account">
        <h3>🤖 {t("AI-account", "AI account")}</h3>
        <p className="ba-hint" style={{ marginTop: 0 }}>{t("Kies welk account de AI-vragen betaalt. Deze instelling en je sleutel blijven alleen op dit apparaat; ze gaan niet naar de database van de app.", "Choose which account pays for AI questions. This setting and your key stay on this device only; they never go to the app's database.")}</p>
        <div className="ai-keuzes">
          {AI_AANBIEDERS.map(a => (
            <label key={a.id} className="ba-check"><input type="radio" name="aanbieder" checked={v.aanbieder === a.id} onChange={() => zet("aanbieder", a.id)} />{a[lang]}</label>
          ))}
        </div>
        {v.aanbieder === "app" && <p className="ba-hint">{t("Alleen voor de eigenaar van de app. Anderen krijgen een melding en kiezen hun eigen account.", "Owner only. Others get a message and choose their own account.")}</p>}
        {v.aanbieder === "anthropic" && <>
          {sleutelVeld("anthropicSleutel", t("Anthropic API-sleutel", "Anthropic API key"))}
          <p className="ba-hint">{t("Gaat rechtstreeks van je browser naar Anthropic. Het model kies je in het menu (Haiku of Sonnet).", "Goes straight from your browser to Anthropic. Pick the model in the menu.")}</p>
        </>}
        {v.aanbieder === "openai" && <>
          {sleutelVeld("openaiSleutel", t("OpenAI API-sleutel", "OpenAI API key"))}
          <label className="ba-label">{t("Model", "Model")}</label>
          <select className="model-select" value={v.openaiModel} onChange={e => zet("openaiModel", e.target.value)}>
            {modellen.map(([id, m]) => <option key={id} value={id}>{m.naam}</option>)}
          </select>
          <p className="ba-hint">{t("OpenAI staat geen aanroepen vanuit de browser toe; de app geeft het verzoek met je sleutel door via zijn eigen server, zonder de sleutel te bewaren.", "OpenAI blocks browser calls; the app relays the request with your key via its own server without storing the key.")}</p>
        </>}
        {v.aanbieder === "azure" && <>
          <label className="ba-label">{t("Adres van de Azure OpenAI-resource", "Azure OpenAI resource address")}</label>
          <input className="input" value={v.azureEndpoint} placeholder="https://mijn-resource.openai.azure.com" onChange={e => zet("azureEndpoint", e.target.value.trim())} />
          <label className="ba-label">{t("Deploymentnaam", "Deployment name")}</label>
          <input className="input" value={v.azureDeployment} onChange={e => zet("azureDeployment", e.target.value.trim())} />
          {sleutelVeld("azureSleutel", t("API-sleutel", "API key"))}
          <label className="ba-label">{t("Welk model draait er (voor de kostenberekening)?", "Which model runs (for cost calculation)?")}</label>
          <select className="model-select" value={v.azureTarief} onChange={e => zet("azureTarief", e.target.value)}>
            {modellen.map(([id, m]) => <option key={id} value={id}>{m.naam}</option>)}
          </select>
          <p className="ba-hint">{t("De kosten zijn een schatting met de tarieven van OpenAI; je werkgever kan andere afspraken hebben.", "Costs are estimated with OpenAI's rates; your employer may have other terms.")}</p>
        </>}
        {v.aanbieder === "copilot" && <>
          <label className="ba-label">{t("Client-ID van de app-registratie", "App registration client ID")}</label>
          <input className="input" value={v.copilotClientId} placeholder="00000000-0000-0000-0000-000000000000" onChange={e => zet("copilotClientId", e.target.value.trim())} />
          <label className="ba-label">{t("Tenant (ID of domein)", "Tenant (ID or domain)")}</label>
          <input className="input" value={v.copilotTenantId} placeholder="bedrijf.onmicrosoft.com" onChange={e => zet("copilotTenantId", e.target.value.trim())} />
          <p className="ba-hint">{t("Vereist een Microsoft 365 Copilot-licentie en een app-registratie die je IT-beheerder goedkeurt. Copilot zoekt ook in je werkmail en documenten; zoeken op internet staat uit. De kosten vallen onder je licentie en worden niet per vraag getoond. De Chat API is nog een preview van Microsoft.", "Requires a Microsoft 365 Copilot licence and an app registration approved by your IT admin. Copilot also searches your work mail and documents; web search is off. Costs fall under your licence. The Chat API is a Microsoft preview.")}</p>
        </>}
        {melding && <div className="ba-melding">{melding}</div>}
        <div className="comment-actions" style={{ marginTop: "1rem" }}>
          <button className="btn btn-primary btn-sm" onClick={bewaar}>{t("Opslaan", "Save")}</button>
          <button className="btn btn-ghost btn-sm" onClick={onSluit}>{t("Annuleren", "Cancel")}</button>
          <button className="btn btn-ghost btn-sm" style={{ marginLeft: "auto" }} onClick={wis}>🗑️ {t("Wissen van dit apparaat", "Clear from this device")}</button>
        </div>
      </div>
    </div>
  );
}

// Huidige instelling als korte tekst, voor het menu en het AI-paneel.
function aiAccountLabel(lang, model) {
  const inst = aiInstelling();
  const a = AI_AANBIEDERS.find(x => x.id === inst.aanbieder);
  const m = aiModelNaam(aiEffectiefModel(model, inst));
  return `${a[lang]} · ${m}`;
}
function useAiAccount() {
  const [, setN] = useState(0);
  useEffect(() => { const h = () => setN(n => n + 1); window.addEventListener("ai-account", h); return () => window.removeEventListener("ai-account", h); }, []);
  return aiInstelling();
}
