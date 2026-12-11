// fix-32: AI-gesprek per stap en AI-voorstellen (B7 van het ontwerp).
// - AI stelt de vragen uit de vragenset van de stap, één voor één, en vraagt door bij vage antwoorden.
// - 'Voorstellen maken' zet het gesprek om in voorstellen per veld; niets wordt opgeslagen zonder 'Overnemen'.
// - Bij elk AI-antwoord staan model, tokens en kosten (REQ-006).
// - Bij een vertrouwelijk project is het AI-gesprek uitgeschakeld (REQ-005).
// fix-42: kosten en modelnaam volgen het ingestelde AI-account; het paneel toont welk account wordt gebruikt.
// fix-40: 'Voorstellen maken' krijgt de projectcontext mee (o.a. bestaande stakeholders) en een
//         optionele extra instructie per stap.
// fix-35: assistent blijft bij dit project (geen uitweidingen over eerdere projecten), max. twee keer doorvragen per vraag.
// fix-34: AI als assistent in een paneel, op te roepen per vraag.
// fix-33: ruimere max_tokens, omdat het denkwerk van het model meetelt (anders bleef er geen tekst over).

const BA_MAX_BERICHTEN = 60;

// Korte samenvatting van het project tot nu toe, zodat AI niet opnieuw vraagt wat al bekend is.
function baContext(project) {
  const d = project.data || {};
  const doel = d.doel || {};
  const regels = [
    `Project: ${project.naam}`,
    project.omschrijving ? `Omschrijving: ${project.omschrijving}` : "",
    doel.waarom ? `Waarom goedgekeurd: ${doel.waarom}` : "",
    doel.doelenEnRendement ? `Doelen en rendement: ${doel.doelenEnRendement}` : "",
    doel.succesVraag ? `Wanneer een succes: ${doel.succesVraag}` : "",
    ...(doel.kerndoelen || []).map((k, i) => `Kerndoel ${i + 1}: ${k.omschrijving} (succesmaat: ${k.succesmaat || "-"}, nulmeting: ${k.nulmeting || "-"}, streefwaarde: ${k.streefwaarde || "-"})`),
    ...(d.stakeholders || []).map(s => `Stakeholder: ${s.naam || s.rol} (${s.soort}, ${s.categorie || "-"})`),
  ].filter(Boolean);
  return regels.join("\n").slice(0, 6000);
}

function baSchatKosten(model, tekst) {
  const inTok = Math.ceil((tekst || "").length / 4) + 400;
  return calcCostEur(aiEffectiefModel(model), inTok, 300);
}

function baParseJson(tekst) {
  const start = tekst.indexOf("{");
  const eind = tekst.lastIndexOf("}");
  if (start < 0 || eind < start) throw new Error("De AI gaf geen JSON terug.");
  return JSON.parse(sanitizeJsonText(tekst.slice(start, eind + 1)));
}

function BaGebruikRegel({ gebruik }) {
  if (!gebruik) return null;
  const naam = aiModelNaam(gebruik.model);
  if (PRICING.modellen[gebruik.model]?.licentie) return <div className="ba-gebruik">{naam} · kosten vallen onder je licentie</div>;
  return <div className="ba-gebruik">{naam} · {(gebruik.inputTokens + gebruik.outputTokens).toLocaleString("nl-NL")} tokens · {formatEuro(gebruik.kostenEur)}</div>;
}

// fix-34: de AI is een assistent die je oproept: via de knop 'AI-assistent' bovenaan de stap,
// of via '✨ Vraag AI' bij een vraag. Het gesprek opent in een paneel naast de vragen
// (op de telefoon als paneel onderin), in plaats van als blok onderaan de pagina.

// Kleine knop naast een vraag.
function BaVraagAi({ lang, project, onClick }) {
  if (project.vertrouwelijk) return null;
  return <button type="button" className="ba-vraag-ai" onClick={onClick} title={lang === "nl" ? "Vraag AI om hulp bij deze vraag" : "Ask AI for help with this question"}>✨ {lang === "nl" ? "Vraag AI" : "Ask AI"}</button>;
}

// Balk bovenaan een stap: knop om de assistent te openen, of melding bij een vertrouwelijk project.
function BaAiBalk({ lang, project, onOpen }) {
  const t = (nl, en) => (lang === "nl" ? nl : en);
  if (project.vertrouwelijk) return <div className="ba-ai-uit">🔒 {t("Vertrouwelijk project: de AI-assistent staat uit. Er gaat geen tekst naar de AI.", "Confidential project: the AI assistant is off. No text is sent to the AI.")}</div>;
  return (
    <div className="ba-ai-balk">
      <span>{t("Hulp nodig? Gebruik '✨ Vraag AI' bij een vraag, of laat de assistent alle vragen van deze stap met je doorlopen.", "Need help? Use '✨ Ask AI' next to a question, or let the assistant go through all questions of this step with you.")}</span>
      <button className="btn btn-primary btn-sm" onClick={() => onOpen(null)}>✨ {t("AI-assistent", "AI assistant")}</button>
    </div>
  );
}

// Het assistentpaneel voor één stap.
// props: stap {id, naam}, vragen [tekst], schema, project, model, lang, berichten, setBerichten(fn),
//        onGebruik(gebruik), onVoorstellen(obj), open, focus {tekst, n} | null, onSluit, children (voorstelkaarten)
function BaAiGesprek({ stap, vragen, schema, instructie, project, model, lang, berichten, setBerichten, onGebruik, onVoorstellen, open, focus, onSluit, children }) {
  const t = (nl, en) => (lang === "nl" ? nl : en);
  const [invoer, setInvoer] = useState("");
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState(null);
  const eindRef = useRef(null);
  const verwerkteFocus = useRef(null);

  // Verberg de naar-boven-knop zolang het paneel open is, zodat je niet per ongeluk mis-tikt.
  useEffect(() => {
    if (!open) return;
    document.body.classList.add("ba-ai-open");
    return () => document.body.classList.remove("ba-ai-open");
  }, [open]);

  useEffect(() => { if (open) eindRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }); }, [berichten.length, open, bezig]);

  const systeem = (lang === "nl"
    ? `Je bent een ervaren business analist en werkt als assistent bij de stap "${stap.naam.nl}" van een business analyse.
Projectcontext tot nu toe:
${baContext(project)}

De vragen van deze stap:
${vragen.map((v, i) => `${i + 1}. ${v}`).join("\n")}

Focus (belangrijk):
- Het gaat uitsluitend over dit project: "${project.naam}". Elke vraag die je stelt gaat over dit project en deze stap.
- Noemt de gebruiker ervaringen uit andere of eerdere projecten, erken dat dan in hooguit één zin en breng het gesprek terug naar dit project, bijvoorbeeld: "Wie is dat bij dit project?". Vraag niet door over andere projecten of over wat daar misging.
- Vraag per vraag hooguit twee keer door. Ga daarna verder met de volgende vraag van deze stap.

Regels:
- Vraagt de gebruiker hulp bij één specifieke vraag, richt je dan alleen op die vraag: leg in één zin uit wat een goed antwoord bevat en stel één concrete vervolgvraag.
- Anders stel je de vragen hierboven één voor één, in je eigen woorden.
- Elk bericht is kort: maximaal 3 zinnen en precies één vraag.
- Vraag niet opnieuw wat al in de projectcontext staat.
- Is een antwoord vaag (woorden als snel, veel, tijdig, zou, misschien, goed), vraag dan door naar een getal, termijn of concreet voorbeeld.
- Verzin geen feiten of getallen.
- Is er genoeg besproken, zeg dan dat de gebruiker op 'Voorstellen maken' kan klikken.
- Schrijf in het Nederlands.`
    : `You are an experienced business analyst acting as assistant for the step "${stap.naam.en}" of a business analysis.
Project context so far:
${baContext(project)}

The questions of this step:
${vragen.map((v, i) => `${i + 1}. ${v}`).join("\n")}

Focus: talk only about this project (${project.naam}) and this step. If the user mentions experiences from other or earlier projects, acknowledge in at most one sentence and steer back to this project; do not ask about other projects. Ask at most two follow-ups per question, then move on.
Rules: if the user asks for help with one specific question, focus on that question only (one sentence on what a good answer contains, one concrete follow-up question); otherwise ask the questions one at a time. Keep each message short (max 3 sentences, exactly one question). Do not ask what is already in the context. If an answer is vague, ask for a number, deadline or concrete example. Do not invent facts. When enough is discussed, tell the user to click 'Make proposals'. Write in English.`);

  const naarApi = lijst => {
    const m = lijst.map(b => ({ role: b.rol === "ai" ? "assistant" : "user", content: b.tekst }));
    return [{ role: "user", content: t("Start het gesprek.", "Start the conversation.") }, ...m];
  };

  const vraagAi = async lijst => {
    setBezig(true); setFout(null);
    try {
      const { text, gebruik } = await callClaude({ model, system: systeem, messages: naarApi(lijst), max_tokens: 4000 });
      onGebruik(gebruik);
      setBerichten(() => [...lijst, { rol: "ai", tekst: text, gebruik }].slice(-BA_MAX_BERICHTEN));
    } catch (e) { setFout(e.message); }
    setBezig(false);
  };

  // Bij openen: met een vraag als focus vraagt de assistent daar direct naar; anders begint hij het gesprek.
  useEffect(() => {
    if (!open || project.vertrouwelijk) return;
    if (focus && verwerkteFocus.current !== focus.n) {
      verwerkteFocus.current = focus.n;
      const lijst = [...berichten, { rol: "gebruiker", tekst: t(`Help me bij deze vraag: "${focus.tekst}"`, `Help me with this question: "${focus.tekst}"`) }];
      setBerichten(() => lijst);
      vraagAi(lijst);
    } else if (!focus && berichten.length === 0 && !bezig) {
      vraagAi([]);
    }
  }, [open, focus?.n]);

  if (!open || project.vertrouwelijk) return null;

  const verstuur = () => {
    const tekst = invoer.trim();
    if (!tekst || bezig) return;
    const lijst = [...berichten, { rol: "gebruiker", tekst: tekst.slice(0, 4000) }];
    setBerichten(() => lijst);
    setInvoer("");
    vraagAi(lijst);
  };

  const maakVoorstellen = async () => {
    setBezig(true); setFout(null);
    try {
      const transcript = berichten.map(b => `${b.rol === "ai" ? "Analist" : "Gebruiker"}: ${b.tekst}`).join("\n");
      const sys = (lang === "nl"
        ? `Zet het gesprek om in voorstellen voor de stap "${stap.naam.nl}". Antwoord uitsluitend met geldige JSON volgens dit schema, zonder toelichting:\n${schema}\nGebruik alleen informatie uit het gesprek. Laat een veld leeg ("") als het niet besproken is. Verzin geen getallen.${instructie ? "\n" + instructie : ""}`
        : `Turn the conversation into proposals for the step "${stap.naam.en}". Reply only with valid JSON following this schema, without explanation:\n${schema}\nOnly use information from the conversation. Leave a field empty ("") if not discussed. Do not invent numbers.${instructie ? "\n" + instructie : ""}`);
      const inhoud = `${lang === "nl" ? "Projectcontext" : "Project context"}:\n${baContext(project)}\n\n${lang === "nl" ? "Gesprek" : "Conversation"}:\n${transcript.slice(0, 30000)}`;
      const { text, gebruik } = await callClaude({ model, system: sys, messages: [{ role: "user", content: inhoud }], max_tokens: 8000 });
      onGebruik(gebruik);
      onVoorstellen(baParseJson(text), gebruik);
    } catch (e) { setFout(e.message); }
    setBezig(false);
  };

  return (
    <div className="ba-ai-paneel" role="dialog" aria-label={t("AI-assistent", "AI assistant")}>
      <div className="ba-ai-paneel-kop">
        <span className="ba-ai-label">AI</span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <strong>{t("AI-assistent", "AI assistant")} · {stap.naam[lang]}</strong>
          <div className="ba-schatting">{t("± per antwoord", "± per answer")} {PRICING.modellen[aiEffectiefModel(model)]?.licentie ? t("inbegrepen in licentie", "included in licence") : formatEuro(baSchatKosten(model, systeem))}</div>
          <div className="ba-ai-account">{aiAccountLabel(lang, model)}</div>
        </div>
        <button className="btn-icon" onClick={onSluit} title={t("Sluiten", "Close")}>✕</button>
      </div>
      <div className="ba-ai-paneel-body">
        {berichten.map((b, i) => (
          <div key={i} className={`msg ${b.rol === "ai" ? "assistant" : "user"}`}>
            <div className="msg-group">
              <div className="msg-bubble ba-bubble">{b.tekst}</div>
              {b.rol === "ai" && <BaGebruikRegel gebruik={b.gebruik} />}
            </div>
          </div>
        ))}
        {bezig && <div className="msg assistant"><div className="msg-bubble ba-bubble"><div className="typing"><div className="dot" /><div className="dot" /><div className="dot" /></div></div></div>}
        {fout && <div className="ba-fout">{t("Er ging iets mis:", "Something went wrong:")} {fout}</div>}
        {children}
        <div ref={eindRef} />
      </div>
      <div className="ba-ai-paneel-voet">
        <div className="ba-ai-invoer">
          <textarea className="chat-textarea" rows={2} value={invoer} disabled={bezig} placeholder={t("Typ je antwoord...", "Type your answer...")} onChange={e => setInvoer(e.target.value)} />
          <button className="send-btn" onClick={verstuur} disabled={bezig || !invoer.trim()} title={t("Versturen", "Send")}>↑</button>
        </div>
        <div className="ba-ai-knoppen">
          <button className="btn btn-primary btn-sm" onClick={maakVoorstellen} disabled={bezig || berichten.filter(b => b.rol === "gebruiker").length === 0}>✨ {t("Voorstellen maken", "Make proposals")}</button>
          {berichten.length > 0 && <button className="btn btn-ghost btn-sm" disabled={bezig} onClick={() => { if (confirm(t("Gesprek wissen en opnieuw beginnen?", "Clear conversation and start again?"))) { setBerichten(() => []); vraagAi([]); } }}>↺ {t("Opnieuw", "Restart")}</button>}
        </div>
      </div>
    </div>
  );
}

// Voorstelkaart: Overnemen of Negeren. 'Aanpassen' = overnemen en daarna in het veld bewerken.
function BaVoorstelKaart({ titel, inhoud, lang, onOvernemen, onNegeren }) {
  const t = (nl, en) => (lang === "nl" ? nl : en);
  return (
    <div className="ba-voorstel">
      <div className="ba-voorstel-titel">✨ {titel}</div>
      <div className="ba-voorstel-inhoud">{inhoud}</div>
      <div className="comment-actions">
        <button className="btn btn-primary btn-sm" onClick={onOvernemen}>{t("Overnemen", "Accept")}</button>
        <button className="btn btn-ghost btn-sm" onClick={onNegeren}>{t("Negeren", "Ignore")}</button>
      </div>
    </div>
  );
}
