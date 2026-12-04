// fix-32: startstap Doel en succes (B3 startstap, REQ-004).
// fix-34: AI-assistent op te roepen per vraag ('✨ Vraag AI') en via de balk bovenaan.
// Drie doelvragen aan de opdrachtgever, en per kerndoel een succesmaat met nulmeting en streefwaarde.

const BA_DOEL_VRAGEN = {
  nl: [
    "Waarom is dit project goedgekeurd en waarom is er budget voor?",
    "Wat zijn de doelen, en waar zit het rendement?",
    "Wanneer is het project een succes, en hoe wordt dat gemeten? Wat is de huidige waarde (nulmeting) en wat moet het worden (streefwaarde)?",
  ],
  en: [
    "Why was this project approved and why is there budget for it?",
    "What are the goals, and where is the return?",
    "When is the project a success, and how is that measured? What is the current value (baseline) and what should it become (target)?",
  ],
};

const BA_DOEL_SCHEMA = `{"waarom": "tekst", "doelenEnRendement": "tekst", "succesVraag": "tekst", "kerndoelen": [{"omschrijving": "tekst", "succesmaat": "tekst", "nulmeting": "tekst", "streefwaarde": "tekst"}]}`;

// REQ-004: een kerndoel telt als het een omschrijving en succesmaat heeft, plus een
// nulmeting en streefwaarde — of een vastgelegde reden waarom de nulmeting ontbreekt.
function baKerndoelCompleet(k) {
  return !!(k.omschrijving?.trim() && k.succesmaat?.trim() && k.streefwaarde?.trim() && (k.nulmeting?.trim() || k.redenGeenNulmeting?.trim()));
}
function baDoelCompleet(data) {
  return (data?.doel?.kerndoelen || []).some(baKerndoelCompleet);
}
function baDoelOntbreekt(data, lang) {
  const t = (nl, en) => (lang === "nl" ? nl : en);
  const k = data?.doel?.kerndoelen || [];
  if (k.length === 0) return t("Er is nog geen kerndoel vastgelegd.", "No key goal has been recorded yet.");
  const eerste = k[0];
  const mist = [];
  if (!eerste.omschrijving?.trim()) mist.push(t("omschrijving", "description"));
  if (!eerste.succesmaat?.trim()) mist.push(t("succesmaat", "success measure"));
  if (!eerste.streefwaarde?.trim()) mist.push(t("streefwaarde", "target"));
  if (!eerste.nulmeting?.trim() && !eerste.redenGeenNulmeting?.trim()) mist.push(t("nulmeting (of reden waarom die ontbreekt)", "baseline (or reason it is missing)"));
  return t("Bij het eerste kerndoel ontbreekt: ", "The first key goal is missing: ") + mist.join(", ") + ".";
}

function BaDoelStap({ project, lang, model, wijzigData, onGebruik }) {
  const t = (nl, en) => (lang === "nl" ? nl : en);
  const doel = project.data.doel;
  const [voorstellen, setVoorstellen] = useState([]);
  const [ai, setAi] = useState({ open: false, focus: null });
  const vraagAi = tekst => setAi(a => ({ open: true, focus: tekst ? { tekst, n: Date.now() } : a.focus }));
  const zet = (veld, waarde) => wijzigData(d => ({ ...d, doel: { ...d.doel, [veld]: waarde } }));
  const zetKerndoel = (i, veld, waarde) => wijzigData(d => {
    const k = [...d.doel.kerndoelen];
    k[i] = { ...k[i], [veld]: waarde };
    return { ...d, doel: { ...d.doel, kerndoelen: k } };
  });
  const nieuwKerndoel = (k = {}) => ({ id: crypto.randomUUID(), omschrijving: "", succesmaat: "", nulmeting: "", streefwaarde: "", redenGeenNulmeting: "", ...k });
  const voegKerndoelToe = k => wijzigData(d => ({ ...d, doel: { ...d.doel, kerndoelen: [...d.doel.kerndoelen, nieuwKerndoel(k)].slice(0, 20) } }));
  const verwijderKerndoel = i => {
    if (!confirm(t("Dit kerndoel verwijderen?", "Delete this key goal?"))) return;
    wijzigData(d => ({ ...d, doel: { ...d.doel, kerndoelen: d.doel.kerndoelen.filter((_, j) => j !== i) } }));
  };

  const ontvangVoorstellen = json => {
    const lijst = [];
    const s = v => (typeof v === "string" ? v.trim().slice(0, BA_MAX_TEKST) : "");
    [["waarom", t("Waarom goedgekeurd", "Why approved")], ["doelenEnRendement", t("Doelen en rendement", "Goals and return")], ["succesVraag", t("Wanneer een succes", "When a success")]].forEach(([veld, titel]) => {
      if (s(json[veld])) lijst.push({ id: crypto.randomUUID(), soort: "veld", veld, titel, waarde: s(json[veld]) });
    });
    (Array.isArray(json.kerndoelen) ? json.kerndoelen : []).slice(0, 10).forEach(k => {
      const kd = { omschrijving: s(k?.omschrijving), succesmaat: s(k?.succesmaat), nulmeting: s(k?.nulmeting), streefwaarde: s(k?.streefwaarde) };
      if (kd.omschrijving) lijst.push({ id: crypto.randomUUID(), soort: "kerndoel", titel: t("Nieuw kerndoel", "New key goal"), waarde: kd });
    });
    setVoorstellen(lijst);
  };
  const neemOver = v => {
    if (v.soort === "veld") {
      if (doel[v.veld]?.trim() && !confirm(t("Dit veld is al ingevuld. Vervangen door het voorstel?", "This field already has a value. Replace with the proposal?"))) return;
      zet(v.veld, v.waarde);
    } else voegKerndoelToe(v.waarde);
    setVoorstellen(l => l.filter(x => x.id !== v.id));
  };

  return (
    <div>
      <BaAiBalk lang={lang} project={project} onOpen={() => setAi(a => ({ ...a, open: true }))} />
      <div className="doc-section">
        <div className="doc-section-title">🎯 {t("De drie doelvragen", "The three goal questions")}</div>
        <p className="ba-hint" style={{ marginTop: 0, marginBottom: ".8rem" }}>{t("Leg eerst het doel vast, nog vóór je stakeholders of gebruikers spreekt. Zo voorkom je een oplevering die goed werkt maar het hoofddoel mist.", "First record the goal, before you talk to stakeholders or users. This prevents a delivery that works well but misses the main goal.")}</p>
        <label className="ba-label ba-label-ai"><span>1. {BA_DOEL_VRAGEN[lang][0]}</span><BaVraagAi lang={lang} project={project} onClick={() => vraagAi(BA_DOEL_VRAGEN[lang][0])} /></label>
        <AutoGrow className="textarea-edit" value={doel.waarom} onChange={e => zet("waarom", e.target.value.slice(0, BA_MAX_TEKST))} />
        <label className="ba-label ba-label-ai"><span>2. {BA_DOEL_VRAGEN[lang][1]}</span><BaVraagAi lang={lang} project={project} onClick={() => vraagAi(BA_DOEL_VRAGEN[lang][1])} /></label>
        <AutoGrow className="textarea-edit" value={doel.doelenEnRendement} onChange={e => zet("doelenEnRendement", e.target.value.slice(0, BA_MAX_TEKST))} />
        <label className="ba-label ba-label-ai"><span>3. {t("Wanneer is het project een succes, en hoe wordt dat gemeten?", "When is the project a success, and how is it measured?")}</span><BaVraagAi lang={lang} project={project} onClick={() => vraagAi(BA_DOEL_VRAGEN[lang][2])} /></label>
        <AutoGrow className="textarea-edit" value={doel.succesVraag} onChange={e => zet("succesVraag", e.target.value.slice(0, BA_MAX_TEKST))} />
      </div>

      <div className="doc-section">
        <div className="doc-section-title ba-label-ai"><span>📏 {t("Kerndoelen met succesmaat", "Key goals with success measure")}</span><BaVraagAi lang={lang} project={project} onClick={() => vraagAi(t("Help me een kerndoel te formuleren met een succesmaat, nulmeting en streefwaarde.", "Help me formulate a key goal with a success measure, baseline and target."))} /></div>
        <p className="ba-hint" style={{ marginTop: 0, marginBottom: ".8rem" }}>{t("Bijvoorbeeld: afhandeltijd van een klantvraag — nulmeting 72 uur, streefwaarde binnen 24 uur. Elk kerndoel moet straks minstens één Must-requirement hebben.", "For example: handling time of a customer request — baseline 72 hours, target within 24 hours. Each key goal will need at least one Must requirement.")}</p>
        {doel.kerndoelen.map((k, i) => (
          <div key={k.id} className={`ba-kaart ${baKerndoelCompleet(k) ? "compleet" : ""}`}>
            <div className="ba-kaart-kop">
              <strong>{t("Kerndoel", "Key goal")} {i + 1}</strong>
              <span className="ba-status">{baKerndoelCompleet(k) ? "✓ " + t("compleet", "complete") : t("onvolledig", "incomplete")}</span>
              <button className="session-delete-btn" onClick={() => verwijderKerndoel(i)} title={t("Verwijderen", "Delete")}>🗑️</button>
            </div>
            <label className="ba-label">{t("Omschrijving", "Description")}</label>
            <AutoGrow className="input-edit" value={k.omschrijving} onChange={e => zetKerndoel(i, "omschrijving", e.target.value.slice(0, 2000))} />
            <label className="ba-label">{t("Succesmaat (wat meet je?)", "Success measure (what do you measure?)")}</label>
            <AutoGrow className="input-edit" value={k.succesmaat} onChange={e => zetKerndoel(i, "succesmaat", e.target.value.slice(0, 2000))} />
            <div className="ba-twee">
              <div>
                <label className="ba-label">{t("Nulmeting (huidige waarde)", "Baseline (current value)")}</label>
                <AutoGrow className="input-edit" value={k.nulmeting} onChange={e => zetKerndoel(i, "nulmeting", e.target.value.slice(0, 500))} />
              </div>
              <div>
                <label className="ba-label">{t("Streefwaarde", "Target")}</label>
                <AutoGrow className="input-edit" value={k.streefwaarde} onChange={e => zetKerndoel(i, "streefwaarde", e.target.value.slice(0, 500))} />
              </div>
            </div>
            {!k.nulmeting?.trim() && (
              <>
                <label className="ba-label">{t("Reden waarom de nulmeting nog ontbreekt (optioneel)", "Reason the baseline is still missing (optional)")}</label>
                <AutoGrow className="input-edit" value={k.redenGeenNulmeting} onChange={e => zetKerndoel(i, "redenGeenNulmeting", e.target.value.slice(0, 1000))} />
              </>
            )}
          </div>
        ))}
        <button className="add-row-btn" onClick={() => voegKerndoelToe()}>+ {t("Kerndoel toevoegen", "Add key goal")}</button>
      </div>

      <BaAiGesprek
        stap={{ id: "doel", naam: { nl: "Doel en succes", en: "Goal and success" } }}
        vragen={BA_DOEL_VRAGEN[lang]}
        schema={BA_DOEL_SCHEMA}
        project={project} model={model} lang={lang}
        berichten={project.data.gesprekken.doel || []}
        setBerichten={fn => wijzigData(d => ({ ...d, gesprekken: { ...d.gesprekken, doel: fn(d.gesprekken.doel || []) } }))}
        onGebruik={g => onGebruik(g, "doel")}
        onVoorstellen={ontvangVoorstellen}
        open={ai.open} focus={ai.focus} onSluit={() => setAi({ open: false, focus: null })}
      >
        {voorstellen.length > 0 && (
          <div className="ba-ai-voorstellen">
            <div className="doc-section-title">✨ {t("Voorstellen", "Proposals")} ({voorstellen.length})</div>
            {voorstellen.map(v => (
              <BaVoorstelKaart key={v.id} titel={v.titel} lang={lang}
                inhoud={v.soort === "veld" ? v.waarde : `${v.waarde.omschrijving}\n${t("Succesmaat", "Measure")}: ${v.waarde.succesmaat || "–"} · ${t("Nulmeting", "Baseline")}: ${v.waarde.nulmeting || "–"} · ${t("Streefwaarde", "Target")}: ${v.waarde.streefwaarde || "–"}`}
                onOvernemen={() => neemOver(v)} onNegeren={() => setVoorstellen(l => l.filter(x => x.id !== v.id))} />
            ))}
          </div>
        )}
      </BaAiGesprek>
    </div>
  );
}
