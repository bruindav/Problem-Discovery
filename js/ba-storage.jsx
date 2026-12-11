// fix-31: opslaglaag voor Business Analyse-projecten.
// Twee varianten met dezelfde projectvorm:
//  - Cloud: Firestore-collectie "ba_projects" (deelbaar tussen de geautoriseerde accounts).
//  - Lokaal: één JSON-bestand per project, op een plek die de gebruiker kiest,
//    optioneel versleuteld met een wachtwoord (AES-GCM, sleutel via PBKDF2).
// Browseropslag (localStorage/IndexedDB) wordt bewust NIET gebruikt voor projectgegevens.

const BA_FORMAAT = "business-analyse-project";
const BA_VERSIE = 1;
const BA_PBKDF2_ITERATIES = 310000;
const BA_MAX_TEKST = 20000;

// Vorm van een project (zelfde voor cloud en lokaal):
// { id, naam, omschrijving, opslag: "cloud"|"lokaal", vertrouwelijk, versleuteld,
//   fase, aangemaakt, gewijzigd, eigenaar, members[],
//   aiTotaal: { vragen, inputTokens, outputTokens, kostenEur },
//   aiGebruik: [ { model, inputTokens, outputTokens, kostenUsd, kostenEur, stap, datum } ],
//   data: { doel, stakeholders, identificatie, gesprekken, requirements, reqAnalyse, begrippen, activiteit, rules, rulesAnalyse } }   (fix-32, fix-36, fix-41, fix-44)

// fix-32: inhoud van de stappen. Zelfde vorm in de cloud (veld "data") en in het bestand.
function baLeegData() {
  return {
    doel: { waarom: "", doelenEnRendement: "", succesVraag: "", kerndoelen: [] },
    stakeholders: [],
    identificatie: { ronde1: {}, ronde2Gedaan: false, ronde2Notities: "" },
    gesprekken: {},
    requirements: [],            // fix-36
    reqAnalyse: null,            // fix-36: laatste AI-analyse van de set
    begrippen: [],               // fix-41: begrippenlijst
    activiteit: [],              // fix-41: auditspoor (alleen toevoegen)
    rules: [],                   // fix-44: business rules
    rulesAnalyse: null,          // fix-44: laatste conflictcheck
  };
}

// fix-32: controleert en begrenst alles in "data" (security by design: ingelezen bestanden zijn niet te vertrouwen).
function baNormaliseerData(d) {
  const str = (v, max) => (typeof v === "string" ? v.slice(0, max) : "");
  const een = (v, toegestaan, standaard) => (toegestaan.includes(v) ? v : standaard);
  const leeg = baLeegData();
  if (!d || typeof d !== "object") return leeg;
  const doel = d.doel || {};
  const kerndoelen = Array.isArray(doel.kerndoelen) ? doel.kerndoelen.slice(0, 20).map(k => ({
    id: str(k?.id, 80) || crypto.randomUUID(),
    omschrijving: str(k?.omschrijving, 2000), succesmaat: str(k?.succesmaat, 2000),
    nulmeting: str(k?.nulmeting, 500), streefwaarde: str(k?.streefwaarde, 500),
    redenGeenNulmeting: str(k?.redenGeenNulmeting, 1000),
  })) : [];
  const niveaus = ["laag", "midden", "hoog"];
  const letters = ["", "R", "A", "RA", "C", "I"]; // fix-39: RA = R+A
  const stakeholders = Array.isArray(d.stakeholders) ? d.stakeholders.slice(0, 200).map(x => {
    const raci = {};
    if (x?.raci && typeof x.raci === "object") Object.entries(x.raci).slice(0, 20).forEach(([k, v]) => { if (/^[a-zA-Z]{1,20}$/.test(k) && letters.includes(v)) raci[k] = v; });
    return {
      id: str(x?.id, 80) || crypto.randomUUID(),
      naam: str(x?.naam, 200), rol: str(x?.rol, 200), organisatie: str(x?.organisatie, 200),
      soort: een(x?.soort, ["stakeholder", "klant", "gebruiker"], "stakeholder"),
      categorie: str(x?.categorie, 100),
      invloed: een(x?.invloed, niveaus, "midden"), belang: een(x?.belang, niveaus, "midden"),
      houding: een(x?.houding, ["onbekend", "voorstander", "neutraal", "tegenstander"], "onbekend"),
      behoeften: str(x?.behoeften, 5000), communicatie: str(x?.communicatie, 2000),
      raci,
      laatstGeraadpleegd: /^\d{4}-\d{2}-\d{2}$/.test(x?.laatstGeraadpleegd || "") ? x.laatstGeraadpleegd : "",
      sneeuwbalGesteld: x?.sneeuwbalGesteld === true, sneeuwbalResultaat: str(x?.sneeuwbalResultaat, 2000),
      ondersteuner: x?.ondersteuner === true,
      ronde: [1, 2, 3].includes(x?.ronde) ? x.ronde : 1,
    };
  }) : [];
  const id = d.identificatie || {};
  const ronde1 = {};
  if (id.ronde1 && typeof id.ronde1 === "object") Object.entries(id.ronde1).slice(0, 10).forEach(([k, v]) => { if (/^[a-z]{1,20}$/.test(k)) ronde1[k] = str(v, 2000); });
  const gesprekken = {};
  if (d.gesprekken && typeof d.gesprekken === "object") Object.entries(d.gesprekken).slice(0, 10).forEach(([k, lijst]) => {
    if (!/^[a-zA-Z]{1,20}$/.test(k) || !Array.isArray(lijst)) return;
    gesprekken[k] = lijst.slice(-60).map(b => ({
      rol: b?.rol === "ai" ? "ai" : "gebruiker",
      tekst: str(b?.tekst, 8000),
      ...(b?.gebruik ? { gebruik: { model: str(b.gebruik.model, 80), inputTokens: Number(b.gebruik.inputTokens) || 0, outputTokens: Number(b.gebruik.outputTokens) || 0, kostenEur: Number(b.gebruik.kostenEur) || 0 } } : {}),
    }));
  });
  // fix-36: requirements
  const shIds = new Set(stakeholders.map(x => x.id));
  const kdIds = new Set(kerndoelen.map(k => k.id));
  const requirements = Array.isArray(d.requirements) ? d.requirements.slice(0, 1000).map(r => ({
    id: str(r?.id, 80) || crypto.randomUUID(),
    code: /^REQ-\d{3,4}$/.test(r?.code || "") ? r.code : "",
    titel: str(r?.titel, 300),
    beschrijving: str(r?.beschrijving, 5000),
    soort: een(r?.soort, ["functioneel", "niet-functioneel"], "functioneel"),
    prioriteit: een(r?.prioriteit, ["", "Must", "Should", "Could", "Won't"], ""),
    status: een(r?.status, ["verzameld", "in analyse", "gespecificeerd", "ter goedkeuring", "goedgekeurd", "afgewezen"], "verzameld"), // fix-41: alle statussen
    // fix-41: acceptatiecriteria, SMART-beoordeling, geaccepteerde taalmarkeringen, versie en goedkeuring
    acceptatiecriteria: str(r?.acceptatiecriteria, 5000),
    smart: (() => {
      const uit = {};
      ["S", "M", "A", "R", "T"].forEach(l => { const o = r?.smart?.[l]; if (o && typeof o === "object" && ["groen", "oranje"].includes(o.kleur)) uit[l] = { kleur: o.kleur, toelichting: str(o.toelichting, 1000), bron: een(o.bron, ["ai", "handmatig"], "handmatig"), hash: str(o.hash, 20) }; });
      return uit;
    })(),
    taalGeaccepteerd: Array.isArray(r?.taalGeaccepteerd) ? r.taalGeaccepteerd.slice(0, 100).map(a => ({ sleutel: str(a?.sleutel, 100).toLowerCase(), reden: str(a?.reden, 500) })).filter(a => a.sleutel) : [],
    versie: Math.max(1, Math.min(9999, Math.floor(Number(r?.versie)) || 1)),
    goedkeuring: r?.goedkeuring && typeof r.goedkeuring === "object" ? {
      uitkomst: een(r.goedkeuring.uitkomst, ["goedgekeurd", "afgewezen"], "goedgekeurd"),
      door: shIds.has(r.goedkeuring.door) ? r.goedkeuring.door : "",
      doorNaam: str(r.goedkeuring.doorNaam, 200), datum: str(r.goedkeuring.datum, 40), opmerking: str(r.goedkeuring.opmerking, 2000),
      versie: Math.max(1, Math.floor(Number(r.goedkeuring.versie)) || 1), vastgelegdDoor: str(r.goedkeuring.vastgelegdDoor, 200),
    } : null,
    bronStakeholders: Array.isArray(r?.bronStakeholders) ? r.bronStakeholders.filter(id => shIds.has(id)).slice(0, 50) : [],
    kerndoelId: kdIds.has(r?.kerndoelId) ? r.kerndoelId : "",
    bron: str(r?.bron, 200),
    aangemaakt: str(r?.aangemaakt, 40),
  })) : [];
  let volgnr = 0;
  requirements.forEach(r => { const n = Number((r.code || "").slice(4)); if (n > volgnr) volgnr = n; });
  requirements.forEach(r => { if (!r.code) r.code = "REQ-" + String(++volgnr).padStart(3, "0"); });
  const ra = d.reqAnalyse;
  const reqAnalyse = ra && typeof ra === "object" ? {
    datum: str(ra.datum, 40),
    bevindingen: Array.isArray(ra.bevindingen) ? ra.bevindingen.slice(0, 50).map(b => ({ soort: str(b?.soort, 40), tekst: str(b?.tekst, 1000), requirements: Array.isArray(b?.requirements) ? b.requirements.filter(c => typeof c === "string").slice(0, 20).map(c => c.slice(0, 12)) : [] })) : [],
  } : null;

  // fix-41: begrippenlijst en auditspoor
  const begrippen = baNormaliseerBegrippen(d.begrippen);
  const activiteit = Array.isArray(d.activiteit) ? d.activiteit.slice(-5000).map(a => ({ id: str(a?.id, 80) || crypto.randomUUID(), datum: str(a?.datum, 40), wie: str(a?.wie, 200), object: str(a?.object, 100), wat: str(a?.wat, 500) })) : [];

  // fix-44: business rules
  const reqIds = new Set(requirements.map(r => r.id));
  const rules = Array.isArray(d.rules) ? d.rules.slice(0, 500).map(r => ({
    id: str(r?.id, 80) || crypto.randomUUID(),
    code: /^BR-\d{3,4}$/.test(r?.code || "") ? r.code : "",
    naam: str(r?.naam, 200), regel: str(r?.regel, 3000),
    type: een(r?.type, ["beperking", "actievoorwaarde", "berekening", "afleiding"], "beperking"),
    bron: str(r?.bron, 300), voorbeeld: str(r?.voorbeeld, 2000),
    eigenaarId: shIds.has(r?.eigenaarId) ? r.eigenaarId : "",
    requirementIds: Array.isArray(r?.requirementIds) ? r.requirementIds.filter(id => reqIds.has(id)).slice(0, 200) : [],
    status: een(r?.status, ["concept", "bevestigd", "vervallen"], "concept"),
    versie: Math.max(1, Math.min(9999, Math.floor(Number(r?.versie)) || 1)),
    bevestiging: r?.bevestiging && typeof r.bevestiging === "object" ? {
      door: shIds.has(r.bevestiging.door) ? r.bevestiging.door : "", doorNaam: str(r.bevestiging.doorNaam, 200), datum: str(r.bevestiging.datum, 40),
      versie: Math.max(1, Math.floor(Number(r.bevestiging.versie)) || 1), vastgelegdDoor: str(r.bevestiging.vastgelegdDoor, 200),
    } : null,
    taalGeaccepteerd: Array.isArray(r?.taalGeaccepteerd) ? r.taalGeaccepteerd.slice(0, 100).map(a => ({ sleutel: str(a?.sleutel, 100).toLowerCase(), reden: str(a?.reden, 500) })).filter(a => a.sleutel) : [],
    aangemaakt: str(r?.aangemaakt, 40),
  })) : [];
  rules.forEach(r => { if (r.status === "bevestigd" && !r.bevestiging) r.status = "concept"; });
  let brNr = 0;
  rules.forEach(r => { const n = Number((r.code || "").slice(3)); if (n > brNr) brNr = n; });
  rules.forEach(r => { if (!r.code) r.code = "BR-" + String(++brNr).padStart(3, "0"); });
  const rla = d.rulesAnalyse;
  const rulesAnalyse = rla && typeof rla === "object" ? {
    datum: str(rla.datum, 40),
    bevindingen: Array.isArray(rla.bevindingen) ? rla.bevindingen.slice(0, 50).map(b => ({ soort: str(b?.soort, 40), tekst: str(b?.tekst, 1000), rules: Array.isArray(b?.rules) ? b.rules.filter(c => typeof c === "string").slice(0, 20).map(c => c.slice(0, 12)) : [] })) : [],
  } : null;

  return {
    rules,
    rulesAnalyse,
    requirements,
    reqAnalyse,
    begrippen,
    activiteit,
    doel: { waarom: str(doel.waarom, BA_MAX_TEKST), doelenEnRendement: str(doel.doelenEnRendement, BA_MAX_TEKST), succesVraag: str(doel.succesVraag, BA_MAX_TEKST), kerndoelen },
    stakeholders,
    identificatie: { ronde1, ronde2Gedaan: id.ronde2Gedaan === true, ronde2Notities: str(id.ronde2Notities, 4000) },
    gesprekken,
  };
}

function baNieuwProject({ naam, omschrijving, opslag, vertrouwelijk, versleuteld }, user) {
  const nu = new Date().toISOString();
  return {
    id: crypto.randomUUID(),
    naam: String(naam).trim().slice(0, 200),
    omschrijving: String(omschrijving || "").slice(0, BA_MAX_TEKST),
    opslag: opslag === "lokaal" ? "lokaal" : "cloud",
    vertrouwelijk: !!vertrouwelijk,
    versleuteld: opslag === "lokaal" && !!versleuteld,
    fase: "doel",
    aangemaakt: nu,
    gewijzigd: nu,
    eigenaar: user?.email || "",
    members: user?.email ? [user.email] : [],
    aiTotaal: { vragen: 0, inputTokens: 0, outputTokens: 0, kostenEur: 0 },
    aiGebruik: [],
    data: baLeegData(),
  };
}

// Neemt alleen bekende velden over en controleert hun type. Gebruikt voor alles
// wat van buiten komt (ingelezen JSON-bestand, Firestore-document).
function baNormaliseer(p) {
  if (!p || typeof p !== "object") throw new Error("Geen geldig project.");
  const str = (v, max) => (typeof v === "string" ? v.slice(0, max) : "");
  const num = v => (typeof v === "number" && isFinite(v) && v >= 0 ? v : 0);
  const naam = str(p.naam, 200).trim();
  if (!naam) throw new Error("Het project heeft geen naam.");
  const gebruik = Array.isArray(p.aiGebruik) ? p.aiGebruik.slice(0, 10000).map(g => ({
    model: str(g?.model, 80),
    inputTokens: num(g?.inputTokens),
    outputTokens: num(g?.outputTokens),
    kostenUsd: num(g?.kostenUsd),
    kostenEur: num(g?.kostenEur),
    stap: str(g?.stap, 40),
    datum: str(g?.datum, 40),
  })) : [];
  const t = p.aiTotaal || {};
  return {
    id: str(p.id, 80) || crypto.randomUUID(),
    naam,
    omschrijving: str(p.omschrijving, BA_MAX_TEKST),
    opslag: p.opslag === "lokaal" ? "lokaal" : "cloud",
    vertrouwelijk: p.vertrouwelijk === true,
    versleuteld: p.versleuteld === true,
    fase: str(p.fase, 40) || "doel",
    aangemaakt: str(p.aangemaakt, 40),
    gewijzigd: str(p.gewijzigd, 40),
    eigenaar: str(p.eigenaar, 200),
    members: Array.isArray(p.members) ? p.members.filter(m => typeof m === "string").slice(0, 50) : [],
    aiTotaal: { vragen: num(t.vragen), inputTokens: num(t.inputTokens), outputTokens: num(t.outputTokens), kostenEur: num(t.kostenEur) },
    aiGebruik: gebruik,
    data: baNormaliseerData(p.data),
  };
}

// ---------- Cloud (Firestore) ----------

const baCloud = {
  abonneerLijst(onData, onFout) {
    const { collection, query, orderBy, onSnapshot } = window._fbFns;
    const q = query(collection(window._fbDb, "ba_projects"), orderBy("gewijzigd", "desc"));
    return onSnapshot(q, snap => {
      const lijst = [];
      snap.docs.forEach(d => { try { lijst.push(baNormaliseer({ ...d.data(), id: d.id })); } catch (e) { console.warn("Ongeldig project overgeslagen:", d.id, e); } });
      onData(lijst);
    }, onFout);
  },

  async laadGebruik(id) {
    const { collection, getDocs, query, orderBy } = window._fbFns;
    const snap = await getDocs(query(collection(window._fbDb, "ba_projects", id, "aiGebruik"), orderBy("datum", "asc")));
    return snap.docs.map(d => d.data());
  },

  async opslaan(project) {
    const { doc, setDoc } = window._fbFns;
    const { aiGebruik, ...velden } = project;
    await setDoc(doc(window._fbDb, "ba_projects", project.id), { ...velden, opslag: "cloud", versleuteld: false });
  },

  async verwijder(id) {
    const { doc, deleteDoc, collection, getDocs } = window._fbFns;
    const snap = await getDocs(collection(window._fbDb, "ba_projects", id, "aiGebruik"));
    await Promise.all(snap.docs.map(d => deleteDoc(d.ref)));
    await deleteDoc(doc(window._fbDb, "ba_projects", id));
  },

  async logAiGebruik(id, entry) {
    const { doc, collection, addDoc, updateDoc, increment } = window._fbFns;
    await addDoc(collection(window._fbDb, "ba_projects", id, "aiGebruik"), entry);
    await updateDoc(doc(window._fbDb, "ba_projects", id), {
      "aiTotaal.vragen": increment(1),
      "aiTotaal.inputTokens": increment(entry.inputTokens),
      "aiTotaal.outputTokens": increment(entry.outputTokens),
      "aiTotaal.kostenEur": increment(entry.kostenEur),
      gewijzigd: new Date().toISOString(),
    });
  },
};

// ---------- Lokaal bestand (JSON) ----------

const baKanDirectOpslaan = typeof window.showSaveFilePicker === "function";

function baB64(bytes) {
  let s = "";
  const arr = new Uint8Array(bytes);
  for (let i = 0; i < arr.length; i++) s += String.fromCharCode(arr[i]);
  return btoa(s);
}
function baUnB64(str) {
  const bin = atob(str);
  const arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  return arr;
}

async function baSleutel(wachtwoord, salt, iteraties) {
  const basis = await crypto.subtle.importKey("raw", new TextEncoder().encode(wachtwoord), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", salt, iterations: iteraties, hash: "SHA-256" },
    basis, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]
  );
}

// Maakt de bestandsinhoud (tekst) van een project.
async function baSerialiseer(project, wachtwoord) {
  const inhoud = { formaat: BA_FORMAAT, versie: BA_VERSIE, opgeslagen: new Date().toISOString(), project: { ...project, opslag: "lokaal" } };
  if (!project.versleuteld) return JSON.stringify(inhoud, null, 2);
  if (!wachtwoord) throw new Error("Geen wachtwoord bekend om het bestand te versleutelen.");
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const sleutel = await baSleutel(wachtwoord, salt, BA_PBKDF2_ITERATIES);
  const versleuteld = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, sleutel, new TextEncoder().encode(JSON.stringify(inhoud)));
  return JSON.stringify({
    formaat: BA_FORMAAT, versie: BA_VERSIE, versleuteld: true,
    kdf: { naam: "PBKDF2-SHA256", iteraties: BA_PBKDF2_ITERATIES, salt: baB64(salt) },
    iv: baB64(iv), inhoud: baB64(versleuteld),
  }, null, 2);
}

// Leest bestandsinhoud. vraagWachtwoord() wordt alleen aangeroepen bij een versleuteld bestand.
async function baDeserialiseer(tekst, vraagWachtwoord) {
  if (typeof tekst !== "string" || tekst.length > 20 * 1024 * 1024) throw new Error("Bestand is te groot of leeg.");
  let buiten;
  try { buiten = JSON.parse(tekst); } catch (e) { throw new Error("Dit is geen geldig JSON-bestand."); }
  if (!buiten || buiten.formaat !== BA_FORMAAT) throw new Error("Dit is geen Business Analyse-projectbestand.");
  if (typeof buiten.versie !== "number" || buiten.versie > BA_VERSIE) throw new Error("Dit bestand is gemaakt met een nieuwere versie van de app.");
  let binnen = buiten;
  let wachtwoord = null;
  if (buiten.versleuteld === true) {
    wachtwoord = await vraagWachtwoord();
    if (!wachtwoord) throw new Error("Geen wachtwoord ingevoerd.");
    try {
      const it = Number(buiten.kdf?.iteraties);
      if (!(it >= 100000 && it <= 5000000)) throw new Error("kdf");
      const sleutel = await baSleutel(wachtwoord, baUnB64(buiten.kdf.salt), it);
      const plat = await crypto.subtle.decrypt({ name: "AES-GCM", iv: baUnB64(buiten.iv) }, sleutel, baUnB64(buiten.inhoud));
      binnen = JSON.parse(new TextDecoder().decode(plat));
    } catch (e) {
      throw new Error("Onjuist wachtwoord, of het bestand is beschadigd.");
    }
    if (!binnen || binnen.formaat !== BA_FORMAAT) throw new Error("Het ontsleutelde bestand is geen geldig project.");
  }
  const project = baNormaliseer(binnen.project);
  project.opslag = "lokaal";
  project.versleuteld = buiten.versleuteld === true;
  return { project, wachtwoord };
}

function baBestandsnaam(project) {
  return (slugifyName(project.naam) || "project") + ".bajson.json";
}

function baDownload(tekst, naam) {
  const blob = new Blob([tekst], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = naam;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

const baLokaal = {
  // Schrijft het project naar het bestand. Zonder handle vraagt Chrome/Edge waar het moet komen;
  // andere browsers downloaden het bestand. Geeft de (nieuwe) handle terug, of null bij downloaden.
  async opslaan(project, handle, wachtwoord) {
    const tekst = await baSerialiseer(project, wachtwoord);
    if (baKanDirectOpslaan) {
      let h = handle;
      if (!h) {
        h = await window.showSaveFilePicker({
          suggestedName: baBestandsnaam(project),
          types: [{ description: "Business Analyse-project", accept: { "application/json": [".json"] } }],
        });
      }
      const w = await h.createWritable();
      await w.write(tekst);
      await w.close();
      return h;
    }
    baDownload(tekst, baBestandsnaam(project));
    return null;
  },

  // Laat de gebruiker een bestand kiezen. Geeft { tekst, handle } terug.
  async kiesBestand() {
    if (typeof window.showOpenFilePicker === "function") {
      const [h] = await window.showOpenFilePicker({
        types: [{ description: "Business Analyse-project", accept: { "application/json": [".json"] } }],
        multiple: false,
      });
      const f = await h.getFile();
      return { tekst: await f.text(), handle: h };
    }
    return new Promise((resolve, reject) => {
      const input = document.createElement("input");
      input.type = "file";
      input.accept = ".json,application/json";
      input.onchange = async () => {
        const f = input.files && input.files[0];
        if (!f) return reject(new Error("Geen bestand gekozen."));
        resolve({ tekst: await f.text(), handle: null });
      };
      input.click();
    });
  },
};

// Export als JSON-bestand (download), voor zowel cloud- als lokale projecten.
async function baExporteer(project, wachtwoord) {
  const tekst = await baSerialiseer({ ...project, versleuteld: !!(project.versleuteld && wachtwoord) }, wachtwoord);
  baDownload(tekst, baBestandsnaam(project));
}
