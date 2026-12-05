// fix-31: gedeelde code voor alle modules (Business Analyse en Problem Discovery).
// Dit bestand wordt als eerste geladen; de andere .jsx-bestanden gebruiken de
// functies en constanten die hier staan.
const { useState, useEffect, useRef, useCallback } = React;

// Build-versielabel: handmatig bijgewerkt bij elke push, zichtbaar in het menu.
// Zo is bij elke test direct duidelijk welke fix daadwerkelijk live staat.
const APP_BUILD = "fix-40 · 2026-12-06";

// fix-31: de tarieven staan niet meer in de code maar in config/pricing.json,
// met de datum waarop ze zijn gecontroleerd. Deze waarden zijn alleen een
// terugval voor als dat bestand (nog) niet geladen is.
let PRICING = {
  gecontroleerd: null,
  usdNaarEur: 0.915,
  modellen: {
    "claude-haiku-5-5": { in: 0.10, out: 0.50, grensLangePrompt: 100000, inLang: 0.50, outLang: 2.50 },
    "claude-sonnet-5-5": { in: 2.00, out: 10.00 },
  },
};
fetch("config/pricing.json", { cache: "no-store" })
  .then(r => (r.ok ? r.json() : null))
  .then(j => {
    if (j && j.modellen && typeof j.usdNaarEur === "number") {
      PRICING = j;
      window.dispatchEvent(new Event("pricing-ready"));
    }
  })
  .catch(() => {});

// Kosten in dollars. Haiku heeft een hoger tarief voor prompts boven de grens.
function calcCost(modelId, inputTokens, outputTokens) {
  const p = PRICING.modellen[modelId] || PRICING.modellen["claude-haiku-5-5"];
  const lang = p.grensLangePrompt && inputTokens > p.grensLangePrompt;
  const pin = lang ? p.inLang : p.in;
  const pout = lang ? p.outLang : p.out;
  return (inputTokens / 1e6) * pin + (outputTokens / 1e6) * pout;
}
function calcCostEur(modelId, inputTokens, outputTokens) {
  return calcCost(modelId, inputTokens, outputTokens) * PRICING.usdNaarEur;
}
function formatEuro(bedrag) {
  return "€ " + (bedrag || 0).toFixed(4).replace(".", ",");
}

// fix-31: één plek om de AI aan te roepen via de Worker-proxy. Geeft naast de
// tekst ook het gebruik terug (model, tokens, kosten), zodat elke module de
// kosten per AI-vraag kan tonen en bewaren.
async function callClaude({ model, system, messages, max_tokens = 4000 }) {
  const idToken = await window._fbAuth.currentUser.getIdToken();
  const resp = await fetch("/api/claude", {
    method: "POST",
    headers: { "Content-Type": "application/json", "Authorization": "Bearer " + idToken },
    body: JSON.stringify({ model, max_tokens, system, messages }),
  });
  const data = await resp.json();
  const text = extractText(data);
  if (!resp.ok || !text) {
    // fix-33: duidelijke melding als het model zijn tokenbudget opmaakte aan denkwerk.
    if (resp.ok && data.stop_reason === "max_tokens") {
      throw new Error("Het AI-antwoord was te lang en is afgebroken voordat er tekst kwam. Probeer het opnieuw of stel een kortere vraag.");
    }
    throw new Error(
      data.error?.message || data.error ||
      `Onverwacht antwoord (status ${resp.status}): ${JSON.stringify(data).slice(0, 300)}`
    );
  }
  const inputTokens = data.usage?.input_tokens || 0;
  const outputTokens = data.usage?.output_tokens || 0;
  return {
    text,
    gebruik: {
      model,
      inputTokens,
      outputTokens,
      kostenUsd: calcCost(model, inputTokens, outputTokens),
      kostenEur: calcCostEur(model, inputTokens, outputTokens),
      datum: new Date().toISOString(),
    },
  };
}


// Haalt het eerste tekstblok uit een Anthropic-API-respons. Claude-modellen
// kunnen content-blokken van verschillende types teruggeven (bv. "thinking"
// vóór "text"), dus we pakken niet blind content[0] maar zoeken het eerste
// blok van het type "text".
function extractText(data) {
  const block = data?.content?.find(b => b && b.type === "text" && b.text);
  return block ? block.text : null;
}

// Modellen zetten soms een letterlijke regelovergang (newline/tab) binnen een
// JSON-stringwaarde i.p.v. de geëscapete vorm (\n), wat JSON.parse laat
// struikelen met "Unterminated string". Deze scanner loopt teken voor teken
// door de tekst, houdt bij of we ons binnen een string bevinden, en escaped
// letterlijke control characters daar alsnog — zonder de JSON-structuur zelf
// aan te raken.
function sanitizeJsonText(text) {
  let result = "";
  let inString = false;
  let escaped = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inString) {
      if (escaped) { result += ch; escaped = false; continue; }
      if (ch === "\\") { result += ch; escaped = true; continue; }
      if (ch === "\"") { inString = false; result += ch; continue; }
      if (ch === "\n") { result += "\\n"; continue; }
      if (ch === "\r") { result += "\\r"; continue; }
      if (ch === "\t") { result += "\\t"; continue; }
      result += ch;
    } else {
      if (ch === "\"") { inString = true; result += ch; continue; }
      result += ch;
    }
  }
  return result;
}

// Maakt URL's in een foutmelding klikbaar (bv. de Firestore-index-aanmaaklink
// die Firebase meegeeft bij een failed-precondition fout).
function linkify(text) {
  const parts = String(text).split(/(https?:\/\/[^\s)]+)/g);
  return parts.map((part, i) =>
    /^https?:\/\//.test(part)
      ? <a key={i} href={part} target="_blank" rel="noopener noreferrer" style={{color:"#ffd9dd",textDecoration:"underline"}}>{part}</a>
      : part
  );
}

// fix-28: tekstvak dat automatisch meegroeit met de inhoud, zodat je bij het
// bewerken van het document nooit binnen een veld hoeft te scrollen.
function AutoGrow({ value, onChange, className, style, placeholder }) {
  const ref = React.useRef(null);
  const resize = () => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = el.scrollHeight + 2 + "px";
  };
  React.useLayoutEffect(resize, [value]);
  React.useEffect(() => {
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, []);
  return <textarea ref={ref} rows={1} className={className} style={style} placeholder={placeholder} value={value} onChange={onChange} />;
}

// fix-26: eenvoudige slug voor pd_authors-document-ids, zodat dezelfde naam
// niet dubbel wordt opgeslagen (hoofdletterongevoelig, spaties -> "-").
function slugifyName(name) {
  return String(name).trim().toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "naam";
}
