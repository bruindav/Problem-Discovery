// fix-31: module Business Analyse — projectenoverzicht, nieuw project met
// opslagkeuze (cloud of lokaal bestand), openen van een lokaal bestand en het
// projectdashboard met AI-kosten.
// fix-36: stap Requirements (verzamelen en analyseren).
// fix-44: stap Business rules beschikbaar; open punten van de regels op het dashboard.
// fix-41: requirements krijgen de gebruiker mee voor het auditspoor; nummering vervolgstappen bijgewerkt.
// fix-32: stappen Doel en succes en Stakeholders werkend, AI-gesprek per stap, open punten op het dashboard.

const BA_STAPPEN = [
  { id: "doel", naam: { nl: "Doel en succes", en: "Goal and success" }, fix: null,
    uitleg: { nl: "De drie doelvragen, kerndoelen met nulmeting en streefwaarde.", en: "The three goal questions, key goals with baseline and target." } },
  { id: "stakeholders", naam: { nl: "Stakeholders", en: "Stakeholders" }, fix: null,
    uitleg: { nl: "Identificeren in drie rondes, typeren en de RACI-matrix.", en: "Identify in three rounds, classify and the RACI matrix." } },
  { id: "requirements", naam: { nl: "Requirements", en: "Requirements" }, fix: null,
    uitleg: { nl: "Verzamelen, analyseren, SMART maken en goedkeuren; met begrippenlijst en CSV-export (fix-41).", en: "Gather, analyse, make SMART and approve; with glossary and CSV export (fix-41)." } },
  { id: "rules", naam: { nl: "Business rules", en: "Business rules" }, fix: null, // fix-44
    uitleg: { nl: "Regels in Als/Dan-vorm met eigenaar, gekoppeld aan requirements; conflictcheck en bevestiging.", en: "Rules in If/Then form with owner, linked to requirements; conflict check and confirmation." } },
  { id: "businesscase", naam: { nl: "Business case", en: "Business case" }, fix: "fix-45 t/m fix-47",
    uitleg: { nl: "Analyse, go/no-go, opties, schrijven, review en presenteren.", en: "Analysis, go/no-go, options, writing, review and presenting." } },
];

function BaWachtwoordDialoog({ modus, lang, onKlaar }) {
  const t = (nl, en) => (lang === "nl" ? nl : en);
  const [ww, setWw] = useState("");
  const [ww2, setWw2] = useState("");
  const [fout, setFout] = useState("");
  const bevestig = () => {
    if (modus === "instellen") {
      if (ww.length < 10) return setFout(t("Gebruik minimaal 10 tekens.", "Use at least 10 characters."));
      if (ww !== ww2) return setFout(t("De wachtwoorden zijn niet gelijk.", "The passwords do not match."));
    }
    if (!ww) return setFout(t("Vul een wachtwoord in.", "Enter a password."));
    onKlaar(ww);
  };
  return (
    <div className="ba-modal-backdrop">
      <div className="ba-modal">
        <h3>{modus === "instellen" ? t("Wachtwoord voor dit bestand", "Password for this file") : t("Wachtwoord van het bestand", "File password")}</h3>
        {modus === "instellen" && <p className="ba-hint">{t("Bewaar dit wachtwoord goed. Zonder wachtwoord is het bestand niet meer te openen.", "Keep this password safe. Without it the file cannot be opened.")}</p>}
        <input className="input" type="password" autoFocus placeholder={t("Wachtwoord", "Password")} value={ww} onChange={e => { setWw(e.target.value); setFout(""); }} onKeyDown={e => e.key === "Enter" && modus === "openen" && bevestig()} />
        {modus === "instellen" && <input className="input" style={{ marginTop: ".6rem" }} type="password" placeholder={t("Herhaal wachtwoord", "Repeat password")} value={ww2} onChange={e => { setWw2(e.target.value); setFout(""); }} onKeyDown={e => e.key === "Enter" && bevestig()} />}
        {fout && <div className="ba-fout">{fout}</div>}
        <div className="input-row">
          <button className="btn btn-primary" onClick={bevestig}>{t("Bevestigen", "Confirm")}</button>
          <button className="btn btn-ghost" onClick={() => onKlaar(null)}>{t("Annuleren", "Cancel")}</button>
        </div>
      </div>
    </div>
  );
}

function BaNieuwProject({ lang, onAnnuleer, onMaak }) {
  const t = (nl, en) => (lang === "nl" ? nl : en);
  const [naam, setNaam] = useState("");
  const [omschrijving, setOmschrijving] = useState("");
  const [opslag, setOpslag] = useState("cloud");
  const [vertrouwelijk, setVertrouwelijk] = useState(false);
  const [versleuteld, setVersleuteld] = useState(false);
  return (
    <div className="new-session-form ba-form">
      <label className="ba-label">{t("Naam van het project", "Project name")}</label>
      <input className="input" autoFocus placeholder={t("bv. Digitale klantenservice", "e.g. Digital customer service")} value={naam} onChange={e => setNaam(e.target.value)} />
      <label className="ba-label">{t("Korte omschrijving (optioneel)", "Short description (optional)")}</label>
      <AutoGrow className="textarea-edit" value={omschrijving} onChange={e => setOmschrijving(e.target.value)} />

      <label className="ba-label">{t("Waar worden de gegevens opgeslagen?", "Where is the data stored?")}</label>
      <div className="ba-keuzes">
        <label className={`ba-keuze ${opslag === "cloud" ? "actief" : ""}`}>
          <input type="radio" name="opslag" checked={opslag === "cloud"} onChange={() => setOpslag("cloud")} />
          <span><strong>☁️ {t("Cloud (deelbaar)", "Cloud (shareable)")}</strong><br />{t("In de database van de app. Te openen met al je geautoriseerde accounts.", "In the app's database. Available from all your authorised accounts.")}</span>
        </label>
        <label className={`ba-keuze ${opslag === "lokaal" ? "actief" : ""}`}>
          <input type="radio" name="opslag" checked={opslag === "lokaal"} onChange={() => setOpslag("lokaal")} />
          <span><strong>💾 {t("Lokaal bestand", "Local file")}</strong><br />{t("Eén JSON-bestand op een plek die jij kiest. Er gaat niets naar de clouddatabase.", "One JSON file in a place you choose. Nothing goes to the cloud database.")}</span>
        </label>
      </div>
      {opslag === "lokaal" && (
        <label className="ba-check">
          <input type="checkbox" checked={versleuteld} onChange={e => setVersleuteld(e.target.checked)} />
          {t("Bestand versleutelen met een wachtwoord", "Encrypt the file with a password")}
        </label>
      )}
      <label className="ba-check">
        <input type="checkbox" checked={vertrouwelijk} onChange={e => setVertrouwelijk(e.target.checked)} />
        {t("Vertrouwelijk project: alle AI-hulp staat uit, er gaat geen tekst naar de AI", "Confidential project: all AI help is off, no text is sent to the AI")}
      </label>
      {opslag === "lokaal" && !baKanDirectOpslaan && <p className="ba-hint">{t("Deze browser kan niet direct in een bestand opslaan. Bij elke keer opslaan wordt het bestand gedownload; open het later weer met 'Bestand openen'. Chrome en Edge kunnen wel direct opslaan.", "This browser cannot save directly to a file. Each save downloads the file; open it again later with 'Open file'. Chrome and Edge can save directly.")}</p>}
      <div className="input-row">
        <button className="btn btn-primary" disabled={!naam.trim()} onClick={() => onMaak({ naam, omschrijving, opslag, vertrouwelijk, versleuteld })}>{t("Project aanmaken", "Create project")}</button>
        <button className="btn btn-ghost" onClick={onAnnuleer}>{t("Annuleren", "Cancel")}</button>
      </div>
    </div>
  );
}

function BaAiKosten({ project, lang }) {
  const t = (nl, en) => (lang === "nl" ? nl : en);
  const tot = project.aiTotaal || {};
  const perStap = {};
  (project.aiGebruik || []).forEach(g => {
    const k = g.stap || "overig";
    perStap[k] = perStap[k] || { vragen: 0, kostenEur: 0 };
    perStap[k].vragen += 1;
    perStap[k].kostenEur += g.kostenEur || 0;
  });
  const stapNaam = id => BA_STAPPEN.find(s => s.id === id)?.naam[lang] || id;
  return (
    <div className="doc-section">
      <div className="doc-section-title">💰 {t("AI-kosten van dit project", "AI costs of this project")}</div>
      <div className="ba-kosten-rij">
        <div><div className="ba-kosten-getal">{formatEuro(tot.kostenEur)}</div><div className="ba-kosten-label">{t("totaal", "total")}</div></div>
        <div><div className="ba-kosten-getal">{tot.vragen || 0}</div><div className="ba-kosten-label">{t("AI-vragen", "AI questions")}</div></div>
        <div><div className="ba-kosten-getal">{((tot.inputTokens || 0) + (tot.outputTokens || 0)).toLocaleString("nl-NL")}</div><div className="ba-kosten-label">tokens</div></div>
      </div>
      {Object.keys(perStap).length > 0 ? (
        <table className="oq-table" style={{ marginTop: ".8rem" }}>
          <thead><tr><th>{t("Stap", "Step")}</th><th>{t("Vragen", "Questions")}</th><th>{t("Kosten", "Cost")}</th></tr></thead>
          <tbody>{Object.entries(perStap).map(([k, v]) => <tr key={k}><td>{stapNaam(k)}</td><td>{v.vragen}</td><td>{formatEuro(v.kostenEur)}</td></tr>)}</tbody>
        </table>
      ) : (
        <p className="ba-hint">{t("Nog geen AI gebruikt in dit project. Bij elke AI-vraag zie je straks wat die kost; hier staat het totaal per stap.", "No AI used in this project yet. Each AI question will show its cost; the total per step appears here.")}</p>
      )}
      <p className="ba-hint">{t("Tarieven gecontroleerd op", "Rates checked on")} {PRICING.gecontroleerd || "–"}. {t("Bedragen zijn een berekening op basis van tokens, geen factuur.", "Amounts are calculated from tokens, not an invoice.")}</p>
    </div>
  );
}

function BusinessAnalyse({ user, lang, model, setFbError }) {
  const t = (nl, en) => (lang === "nl" ? nl : en);
  const [cloudProjecten, setCloudProjecten] = useState([]);
  const [toonNieuw, setToonNieuw] = useState(false);
  const [project, setProject] = useState(null);
  const [handle, setHandle] = useState(null);
  const [wachtwoord, setWachtwoord] = useState(null);
  const [gewijzigd, setGewijzigd] = useState(false);
  const [bezig, setBezig] = useState(false);
  const [melding, setMelding] = useState(null);
  const [wwDialoog, setWwDialoog] = useState(null);
  const [stap, setStap] = useState(null);
  const [, setPrijsVersie] = useState(0);

  useEffect(() => {
    const h = () => setPrijsVersie(v => v + 1);
    window.addEventListener("pricing-ready", h);
    return () => window.removeEventListener("pricing-ready", h);
  }, []);

  useEffect(() => baCloud.abonneerLijst(setCloudProjecten, err => {
    console.error("ba_projects onSnapshot error:", err);
    setFbError(`${t("Projecten laden mislukt", "Failed to load projects")}: ${err.message || err.code}`);
  }), []);

  // Waarschuw bij het sluiten van het tabblad als een lokaal project niet is opgeslagen.
  useEffect(() => {
    if (!gewijzigd) return;
    const h = e => { e.preventDefault(); e.returnValue = ""; };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [gewijzigd]);

  const vraagWachtwoord = modus => new Promise(resolve => setWwDialoog({ modus, resolve }));
  const toonMelding = tekst => { setMelding(tekst); setTimeout(() => setMelding(null), 6000); };
  const fout = (e, wat) => {
    if (e && e.name === "AbortError") return; // gebruiker annuleerde de bestandskeuze
    console.error(e);
    setFbError(`${wat}: ${e.message || e}`);
  };

  const maakProject = async form => {
    setBezig(true);
    try {
      let ww = null;
      if (form.opslag === "lokaal" && form.versleuteld) {
        ww = await vraagWachtwoord("instellen");
        if (!ww) { setBezig(false); return; }
      }
      const p = baNieuwProject(form, user);
      if (p.opslag === "cloud") {
        await baCloud.opslaan(p);
        setHandle(null);
      } else {
        const h = await baLokaal.opslaan(p, null, ww);
        setHandle(h);
        if (!h) toonMelding(t("Het projectbestand is gedownload. Bewaar het op een veilige plek.", "The project file was downloaded. Keep it somewhere safe."));
      }
      setWachtwoord(ww);
      setProject(p);
      setGewijzigd(false);
      setToonNieuw(false);
    } catch (e) { fout(e, t("Project aanmaken mislukt", "Creating project failed")); }
    setBezig(false);
  };

  const openCloud = async p => {
    try {
      const gebruik = await baCloud.laadGebruik(p.id);
      setProject({ ...p, aiGebruik: baNormaliseer({ ...p, aiGebruik: gebruik }).aiGebruik });
      setHandle(null); setWachtwoord(null); setGewijzigd(false);
    } catch (e) { fout(e, t("Project openen mislukt", "Opening project failed")); }
  };

  const openBestand = async () => {
    try {
      const { tekst, handle: h } = await baLokaal.kiesBestand();
      const { project: p, wachtwoord: ww } = await baDeserialiseer(tekst, () => vraagWachtwoord("openen"));
      setProject(p); setHandle(h); setWachtwoord(ww); setGewijzigd(false);
    } catch (e) { fout(e, t("Bestand openen mislukt", "Opening file failed")); }
  };

  const wijzig = velden => {
    setProject(p => ({ ...p, ...velden, gewijzigd: new Date().toISOString() }));
    setGewijzigd(true);
  };

  // fix-32: wijzigt de inhoud van de stappen en houdt de fase bij (REQ-004).
  const wijzigData = fn => {
    setProject(p => {
      const data = fn(p.data);
      return { ...p, data, fase: baDoelCompleet(data) ? "stakeholders" : "doel", gewijzigd: new Date().toISOString() };
    });
    setGewijzigd(true);
  };

  // fix-32: legt het gebruik van één AI-vraag vast (REQ-006).
  const registreerAi = (gebruik, stapId) => {
    const entry = { ...gebruik, stap: stapId };
    setProject(p => {
      const t0 = p.aiTotaal || {};
      return { ...p, aiGebruik: [...(p.aiGebruik || []), entry].slice(-10000), aiTotaal: {
        vragen: (t0.vragen || 0) + 1, inputTokens: (t0.inputTokens || 0) + entry.inputTokens,
        outputTokens: (t0.outputTokens || 0) + entry.outputTokens, kostenEur: (t0.kostenEur || 0) + entry.kostenEur } };
    });
    if (project.opslag === "cloud") baCloud.logAiGebruik(project.id, entry).catch(e => fout(e, t("AI-gebruik vastleggen mislukt", "Recording AI usage failed")));
    else setGewijzigd(true);
  };

  const opslaan = async () => {
    setBezig(true);
    try {
      if (project.opslag === "cloud") {
        await baCloud.opslaan(project);
      } else {
        const h = await baLokaal.opslaan(project, handle, wachtwoord);
        setHandle(h);
        if (!h) toonMelding(t("Het bijgewerkte bestand is gedownload. Gebruik voortaan deze nieuwste versie.", "The updated file was downloaded. Use this latest version from now on."));
      }
      setGewijzigd(false);
      if (project.opslag === "cloud" || handle) toonMelding(t("Opgeslagen.", "Saved."));
    } catch (e) { fout(e, t("Opslaan mislukt", "Saving failed")); }
    setBezig(false);
  };

  const sluiten = () => {
    if (gewijzigd && !confirm(t("Er zijn wijzigingen die nog niet zijn opgeslagen. Toch sluiten?", "There are unsaved changes. Close anyway?"))) return;
    setProject(null); setHandle(null); setWachtwoord(null); setGewijzigd(false); setStap(null);
  };

  const verwijderen = async () => {
    if (!confirm(t(`Project "${project.naam}" definitief verwijderen, inclusief het AI-gebruik?`, `Permanently delete project "${project.naam}", including its AI usage?`))) return;
    try {
      await baCloud.verwijder(project.id);
      setProject(null);
    } catch (e) { fout(e, t("Verwijderen mislukt", "Deleting failed")); }
  };

  const exporteren = async () => {
    if (!project.versleuteld && !confirm(t("Het bestand wordt onversleuteld gedownload. Doorgaan?", "The file will be downloaded unencrypted. Continue?"))) return;
    try { await baExporteer(project, project.versleuteld ? wachtwoord : null); }
    catch (e) { fout(e, t("Exporteren mislukt", "Export failed")); }
  };

  const naarLokaal = async () => {
    try {
      const kopie = { ...project, opslag: "lokaal", versleuteld: false };
      await baLokaal.opslaan(kopie, null, null);
      toonMelding(t("Kopie als lokaal bestand opgeslagen. Het cloudproject bestaat nog; verwijder het zelf als dat de bedoeling is.", "Copy saved as local file. The cloud project still exists; delete it yourself if intended."));
    } catch (e) { fout(e, t("Kopiëren mislukt", "Copy failed")); }
  };

  const naarCloud = async () => {
    const waarschuwing = project.vertrouwelijk
      ? t("Dit project is als vertrouwelijk gemarkeerd. Weet je zeker dat het in de clouddatabase mag staan?", "This project is marked confidential. Are you sure it may be stored in the cloud database?")
      : t("Een kopie van dit project in de clouddatabase zetten?", "Put a copy of this project in the cloud database?");
    if (!confirm(waarschuwing)) return;
    try {
      const kopie = { ...project, opslag: "cloud", versleuteld: false };
      await baCloud.opslaan(kopie);
      for (const g of project.aiGebruik || []) {
        const { collection, addDoc } = window._fbFns;
        await addDoc(collection(window._fbDb, "ba_projects", kopie.id, "aiGebruik"), g);
      }
      toonMelding(t("Kopie staat in de cloud. Het lokale bestand blijft bestaan.", "Copy is in the cloud. The local file still exists."));
    } catch (e) { fout(e, t("Kopiëren mislukt", "Copy failed")); }
  };

  const dialoog = wwDialoog && (
    <BaWachtwoordDialoog modus={wwDialoog.modus} lang={lang} onKlaar={ww => { wwDialoog.resolve(ww); setWwDialoog(null); }} />
  );

  if (!project) return (
    <div className="dashboard">
      {dialoog}
      <div className="dashboard-header">
        <h2>{t("Mijn projecten", "My projects")}</h2>
        <div style={{ display: "flex", gap: ".5rem", flexWrap: "wrap" }}>
          <button className="btn btn-ghost" onClick={openBestand}>📂 {t("Bestand openen", "Open file")}</button>
          <button className="btn btn-primary" onClick={() => setToonNieuw(!toonNieuw)}>+ {t("Nieuw project", "New project")}</button>
        </div>
      </div>
      {melding && <div className="ba-melding">{melding}</div>}
      {toonNieuw && <BaNieuwProject lang={lang} onAnnuleer={() => setToonNieuw(false)} onMaak={maakProject} />}
      {bezig && <p className="ba-hint"><span className="spinner" />{t("Bezig...", "Working...")}</p>}
      <div className="sessions-grid">
        {cloudProjecten.length === 0 && !toonNieuw && (
          <div className="empty-state"><div className="icon">📊</div><p>{t("Nog geen cloudprojecten. Maak een nieuw project of open een lokaal projectbestand.", "No cloud projects yet. Create a new project or open a local project file.")}</p></div>
        )}
        {cloudProjecten.map(p => (
          <div key={p.id} className="session-card" onClick={() => openCloud(p)}>
            <div>
              <div className="session-title">{p.naam}</div>
              <div className="session-meta">☁️ {t("Cloud", "Cloud")}{p.vertrouwelijk ? ` · 🔒 ${t("vertrouwelijk", "confidential")}` : ""} · {t("AI-kosten", "AI cost")} {formatEuro(p.aiTotaal?.kostenEur)}</div>
            </div>
            <span className="session-badge">{BA_STAPPEN.find(s => s.id === p.fase)?.naam[lang] || p.fase}</span>
          </div>
        ))}
      </div>
      <p className="ba-hint" style={{ marginTop: "1rem" }}>{t("Lokale projecten staan niet in deze lijst, omdat hun gegevens alleen in het bestand staan. Open ze met 'Bestand openen'.", "Local projects are not listed here, because their data only lives in the file. Open them with 'Open file'.")}</p>
    </div>
  );

  const controles = [...baStakeholderControles(project.data, lang), ...baRequirementControles(project.data, lang), ...baRuleControles(project.data, lang)]; // fix-36: requirements; fix-44: business rules
  const kerndoelOpen = (project.data.doel.kerndoelen || []).filter(k => !baKerndoelCompleet(k)).length;

  if (stap) {
    const huidige = BA_STAPPEN.find(s => s.id === stap);
    return (
      <div className="doc-view">
        {dialoog}
        <div className="doc-header">
          <div style={{ flex: 1, minWidth: 0 }}>
            <button className="btn btn-ghost btn-sm" onClick={() => setStap(null)}>← {project.naam}</button>
            <div className="doc-title" style={{ marginTop: ".6rem" }}>{huidige.naam[lang]}</div>
            <div className="ba-badges">{gewijzigd && <span className="session-badge ba-niet-opgeslagen">● {t("niet opgeslagen", "not saved")}</span>}{project.vertrouwelijk && <span className="session-badge">🔒 {t("vertrouwelijk, AI uit", "confidential, AI off")}</span>}</div>
          </div>
          <button className="btn btn-primary btn-sm" onClick={opslaan} disabled={bezig}>{bezig ? "⏳" : "💾"} {t("Opslaan", "Save")}</button>
        </div>
        {melding && <div className="ba-melding">{melding}</div>}
        {stap === "doel" && <BaDoelStap project={project} lang={lang} model={model} wijzigData={wijzigData} onGebruik={registreerAi} />}
        {stap === "stakeholders" && <BaStakeholdersStap project={project} lang={lang} model={model} wijzigData={wijzigData} onGebruik={registreerAi} />}
        {stap === "requirements" && <BaRequirementsStap project={project} lang={lang} model={model} wijzigData={wijzigData} onGebruik={registreerAi} user={user} />}
        {stap === "rules" && <BaRulesStap project={project} lang={lang} model={model} wijzigData={wijzigData} onGebruik={registreerAi} user={user} />}
        <div className="input-row" style={{ marginTop: "1rem" }}>
          <button className="btn btn-primary btn-sm" onClick={opslaan} disabled={bezig}>💾 {t("Opslaan", "Save")}</button>
          {stap === "doel" && baDoelCompleet(project.data) && <button className="btn btn-ghost btn-sm" onClick={() => { setStap("stakeholders"); window.scrollTo(0, 0); }}>{t("Verder naar Stakeholders", "Continue to Stakeholders")} →</button>}
          {stap === "stakeholders" && <button className="btn btn-ghost btn-sm" onClick={() => { setStap("requirements"); window.scrollTo(0, 0); }}>{t("Verder naar Requirements", "Continue to Requirements")} →</button>}
          {stap === "requirements" && <button className="btn btn-ghost btn-sm" onClick={() => { setStap("rules"); window.scrollTo(0, 0); }}>{t("Verder naar Business rules", "Continue to Business rules")} →</button>}
          <button className="btn btn-ghost btn-sm" onClick={() => setStap(null)}>← {t("Terug naar het project", "Back to the project")}</button>
        </div>
      </div>
    );
  }

  return (
    <div className="doc-view">
      {dialoog}
      <div className="doc-header">
        <div style={{ flex: 1, minWidth: 0 }}>
          <input className="ba-titel-input" value={project.naam} onChange={e => wijzig({ naam: e.target.value.slice(0, 200) })} aria-label={t("Projectnaam", "Project name")} />
          <div className="ba-badges">
            <span className="session-badge">{project.opslag === "cloud" ? `☁️ ${t("Cloud", "Cloud")}` : `💾 ${t("Lokaal bestand", "Local file")}`}</span>
            {project.versleuteld && <span className="session-badge">🔐 {t("versleuteld", "encrypted")}</span>}
            {project.vertrouwelijk && <span className="session-badge">🔒 {t("vertrouwelijk, AI uit", "confidential, AI off")}</span>}
            {gewijzigd && <span className="session-badge ba-niet-opgeslagen">● {t("niet opgeslagen", "not saved")}</span>}
          </div>
        </div>
        <div style={{ display: "flex", gap: ".5rem", flexWrap: "wrap" }}>
          <button className="btn btn-primary btn-sm" onClick={opslaan} disabled={bezig}>{bezig ? "⏳" : "💾"} {t("Opslaan", "Save")}</button>
          <button className="btn btn-ghost btn-sm" onClick={exporteren}>⬇️ {t("Exporteren (JSON)", "Export (JSON)")}</button>
          {project.opslag === "cloud"
            ? <button className="btn btn-ghost btn-sm" onClick={naarLokaal}>💾 {t("Kopie als lokaal bestand", "Copy as local file")}</button>
            : <button className="btn btn-ghost btn-sm" onClick={naarCloud}>☁️ {t("Kopie naar cloud", "Copy to cloud")}</button>}
          {project.opslag === "cloud" && <button className="btn btn-ghost btn-sm" onClick={verwijderen}>🗑️ {t("Verwijderen", "Delete")}</button>}
          <button className="btn btn-ghost btn-sm" onClick={sluiten}>✕ {t("Sluiten", "Close")}</button>
        </div>
      </div>
      {melding && <div className="ba-melding">{melding}</div>}

      <div className="doc-section">
        <div className="doc-section-title">📝 {t("Omschrijving", "Description")}</div>
        <AutoGrow className="textarea-edit" value={project.omschrijving} placeholder={t("Waar gaat dit project over?", "What is this project about?")} onChange={e => wijzig({ omschrijving: e.target.value.slice(0, BA_MAX_TEKST) })} />
        <label className="ba-check" style={{ marginTop: ".8rem" }}>
          <input type="checkbox" checked={project.vertrouwelijk} onChange={e => wijzig({ vertrouwelijk: e.target.checked })} />
          {t("Vertrouwelijk project: alle AI-hulp staat uit", "Confidential project: all AI help is off")}
        </label>
      </div>

      <div className="doc-section">
        <div className="doc-section-title">🧭 {t("Stappen", "Steps")}</div>
        <div className="ba-stappen">
          {BA_STAPPEN.map((s, i) => {
            const beschikbaar = !s.fix;
            const geblokkeerd = s.id !== "doel" && !baDoelCompleet(project.data); // fix-36: ook requirements pas na doel en succes
            const klik = () => { if (!beschikbaar) return; if (geblokkeerd) return toonMelding(baDoelOntbreekt(project.data, lang) + " " + t("Vul eerst de startstap Doel en succes in.", "Complete the Goal and success step first.")); setStap(s.id); window.scrollTo(0, 0); };
            return (
            <div key={s.id} className={`ba-stap ${beschikbaar ? "klikbaar" : ""} ${geblokkeerd ? "geblokkeerd" : ""}`} onClick={klik}>
              <div className={`ba-stap-nr ${s.id === project.fase ? "huidig" : ""}`}>{i + 1}</div>
              <div style={{ flex: 1 }}>
                <div className="ba-stap-naam">{s.naam[lang]}</div>
                <div className="ba-stap-uitleg">{s.uitleg[lang]}</div>
              </div>
              <span className="ba-stap-status">{s.fix ? `${t("volgt in", "coming in")} ${s.fix}` : geblokkeerd ? "🔒 " + t("eerst doel en succes", "goal first") : (s.id === "doel" && baDoelCompleet(project.data)) ? "✓ " + t("compleet", "complete") : t("openen", "open") + " →"}</span>
            </div>
            );
          })}
        </div>
        <p className="ba-hint">{t("Volgorde: eerst doel en succes, dan stakeholders, dan requirements. In elke stap kun je straks het AI-gesprek inroepen.", "Order: first goal and success, then stakeholders, then requirements. In each step you will be able to call in the AI conversation.")}</p>
      </div>

      <div className="doc-section">
        <div className="doc-section-title">📌 {t("Open punten", "Open items")}</div>
        {!baDoelCompleet(project.data) && <div className="ba-controle fout">⚠️ {baDoelOntbreekt(project.data, lang)}</div>}
        {baDoelCompleet(project.data) && kerndoelOpen > 0 && <div className="ba-controle open">○ {kerndoelOpen} {t("kerndoel(en) nog onvolledig", "key goal(s) still incomplete")}</div>}
        {baDoelCompleet(project.data) && controles.map((c, i) => <div key={i} className={`ba-controle ${c.soort}`}>{c.soort === "fout" ? "⚠️" : "○"} {c.tekst}</div>)}
        {baDoelCompleet(project.data) && kerndoelOpen === 0 && controles.length === 0 && <p className="ba-ok">✓ {t("Geen open punten in de stappen tot nu toe.", "No open items in the steps so far.")}</p>}
      </div>

      <BaAiKosten project={project} lang={lang} />

      {project.opslag === "lokaal" && (
        <p className="ba-hint">{handle
          ? t("Opslaan schrijft direct naar het gekozen bestand.", "Saving writes directly to the chosen file.")
          : t("Opslaan downloadt een nieuwe versie van het bestand. Gebruik steeds de nieuwste.", "Saving downloads a new version of the file. Always use the latest one.")}</p>
      )}
    </div>
  );
}
