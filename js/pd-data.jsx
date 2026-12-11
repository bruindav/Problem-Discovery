// fix-31: Problem Discovery-gegevens (fasen, vragen, prompts, info-pagina's) verplaatst uit index.html.
// fix-42: privacytekst noemt de AI-dienst die je kiest bij AI-account.

// fix-29: blokken van het verslag waarop commentaar gegeven kan worden.
const DOC_SECTIONS = {
  waardehypothese:{label:{nl:"Waardehypothese",en:"Value Hypothesis"},fields:["waardehypothese"]},
  strategischeRelevantie:{label:{nl:"Strategische Relevantie",en:"Strategic Relevance"},fields:["strategischeRelevantie"]},
  voorWie:{label:{nl:"Voor Wie",en:"For Whom"},fields:["voorWie"]},
  scope:{label:{nl:"Scope",en:"Scope"},fields:["scope","buitenScope"]},
  acceptatiecriteria:{label:{nl:"Acceptatiecriteria",en:"Acceptance Criteria"},fields:["acceptatiecriteria"]},
  avg:{label:{nl:"AVG / GDPR",en:"AVG / GDPR"},fields:["avg"]},
  openVragen:{label:{nl:"Openstaande Vragen",en:"Open Questions"},fields:["openVragen"]},
  acties:{label:{nl:"Acties",en:"Actions"},fields:["acties"]},
};

const INTERVIEW_STAGES = [
  { id:"context", label:{nl:"Context",en:"Context"}, questions:[
    {nl:"Wat is de naam of werktitel van deze feature?",en:"What is the name or working title of this feature?"},
    {nl:"Beschrijf in één zin wat je wil oplossen of bereiken.",en:"Describe in one sentence what you want to solve or achieve."},
    {nl:"In welke afdeling of context speelt dit zich af?",en:"In which department or context does this take place?"},
  ]},
  { id:"problem", label:{nl:"Het Probleem",en:"The Problem"}, questions:[
    {nl:"Welk concreet probleem ervaren mensen nu? Kun je een voorbeeld geven van wanneer dit misgaat?",en:"What concrete problem are people experiencing now? Can you give an example of when this goes wrong?"},
    {nl:"Hoe lang bestaat dit probleem al en waarom wordt het nu pas opgepakt?",en:"How long has this problem existed and why is it only being addressed now?"},
    {nl:"Wat zijn de gevolgen als we dit probleem NIET oplossen? Wat kost het de organisatie?",en:"What are the consequences if we do NOT solve this problem? What does it cost the organisation?"},
    {nl:"Hoe wordt dit nu opgelost (workarounds)? Wat werkt er niet aan die aanpak?",en:"How is this currently solved (workarounds)? What doesn't work about that approach?"},
  ]},
  { id:"goal", label:{nl:"Het Doel",en:"The Goal"}, questions:[
    {nl:"Wat wil je concreet bereiken? Hoe ziet succes eruit over 6 maanden?",en:"What do you concretely want to achieve? What does success look like in 6 months?"},
    {nl:"Welk overkoepelend bedrijfsdoel draagt dit bij? Is dit strategisch geprioriteerd?",en:"Which overarching business objective does this contribute to? Is this strategically prioritised?"},
    {nl:"Hoe meet je of deze feature geslaagd is? Welke KPIs of metrics gebruik je?",en:"How do you measure whether this feature is successful? Which KPIs or metrics do you use?"},
  ]},
  { id:"users", label:{nl:"Gebruikers",en:"Users"}, questions:[
    {nl:"Wie zijn de primaire gebruikers van de oplossing? Beschrijf hun rol en context.",en:"Who are the primary users of the solution? Describe their role and context."},
    {nl:"Zijn er secundaire gebruikers of stakeholders die indirect baat hebben?",en:"Are there secondary users or stakeholders who benefit indirectly?"},
    {nl:"Wie heeft er beslissingsbevoegdheid over deze feature? Wie is de eigenaar?",en:"Who has decision-making authority over this feature? Who is the owner?"},
    {nl:"Zijn er partijen die weerstand kunnen bieden? Waarom?",en:"Are there parties who might resist? Why?"},
  ]},
  { id:"scope", label:{nl:"Scope",en:"Scope"}, questions:[
    {nl:"Wat valt absoluut binnen scope? Noem de 3 meest essentiële onderdelen.",en:"What is absolutely within scope? Name the 3 most essential components."},
    {nl:"Wat valt expliciet BUITEN scope voor deze versie? Waarom?",en:"What is explicitly OUT of scope for this version? Why?"},
    {nl:"Zijn er technische, juridische of organisatorische beperkingen waar we rekening mee moeten houden?",en:"Are there technical, legal or organisational constraints we need to consider?"},
    {nl:"Welke integraties met bestaande systemen zijn nodig?",en:"Which integrations with existing systems are required?"},
  ]},
  { id:"privacy", label:{nl:"AVG & Privacy",en:"GDPR"}, questions:[
    {nl:"Worden er persoonsgegevens verwerkt? Zo ja, welke categorieën?",en:"Are personal data being processed? If so, which categories?"},
    {nl:"Is er al een DPIA uitgevoerd of vereist?",en:"Has a DPIA been conducted or is it required?"},
    {nl:"Wie is de verwerkingsverantwoordelijke en is de privacyofficer betrokken?",en:"Who is the data controller and is the privacy officer involved?"},
  ]},
  { id:"open", label:{nl:"Open Vragen",en:"Open Questions"}, questions:[
    {nl:"Welke informatie mis je nog om een goede beslissing te nemen?",en:"What information are you still missing to make a good decision?"},
    {nl:"Zijn er aannames die je maakt die nog gevalideerd moeten worden?",en:"Are there assumptions you're making that still need to be validated?"},
    {nl:"Wie moet je nog spreken of raadplegen voor je dit kunt starten?",en:"Who do you still need to speak to or consult before you can start this?"},
  ]},
];

const SYSTEM_PROMPT = (lang) => lang === "nl"
  ? `Je bent een ervaren product manager en business analist die een business owner interviewt om een feature beschrijving op te stellen.
Jouw taak:
- Stel verdiepende vervolgvragen gebaseerd op het antwoord van de gebruiker
- Vraag door naar het WAAROM achter antwoorden
- Identificeer tegenstrijdigheden of vaagheden en benoem die vriendelijk
- Wees concreet en direct, maar empathisch
- Houd je antwoord beknopt (max 3 zinnen + vervolgvraag)
- Sluit altijd af met één concrete vervolgvraag
- Schrijf in het Nederlands`
  : `You are an experienced product manager and business analyst interviewing a business owner to create a feature description.
Your task:
- Ask deepening follow-up questions based on the user's answer
- Probe for the WHY behind answers
- Identify contradictions or vagueness and mention them kindly
- Be concrete and direct, but empathetic
- Keep your response concise (max 3 sentences + follow-up question)
- Always end with one concrete follow-up question
- Write in English`;

// fix-30: help-, disclaimer- en privacypagina (tweetalig). Elke sectie heeft een
// kop (h) en een body; een string is een alinea, een array is een lijst.
const INFO_UPDATED = { nl: "Laatst bijgewerkt: 14 november 2026", en: "Last updated: 14 November 2026" };
const INFO_PAGES = {
  help: {
    icon: "❓",
    title: { nl: "Help", en: "Help" },
    intro: {
      nl: "Problem Discovery helpt je om samen met een business owner een feature scherp te krijgen: van eerste vraag tot een beschrijving met scope en acceptatiecriteria.",
      en: "Problem Discovery helps you sharpen a feature together with a business owner: from the first question to a description with scope and acceptance criteria."
    },
    sections: [
      { h: { nl: "Zo werkt het", en: "How it works" }, body: {
        nl: ["De app voert een gestructureerd interview in 7 fases: Context, Het Probleem, Het Doel, Gebruikers, Scope, AVG & Privacy en Open Vragen. Na elk antwoord stelt de AI de volgende vraag. Aan het einde maak je met één klik een feature-beschrijving."],
        en: ["The app runs a structured interview in 7 stages: Context, The Problem, The Goal, Users, Scope, GDPR and Open Questions. After each answer the AI asks the next question. At the end you create a feature description with one click."] } },
      { h: { nl: "Een sessie starten", en: "Starting a session" }, body: {
        nl: [["Kies op het dashboard + Nieuwe sessie en geef de feature een naam of werktitel.",
              "Typ je antwoord onder de vraag en verstuur met de pijl-knop. De Enter-toets verstuurt bewust niet, zodat je rustig meerdere regels kunt typen.",
              "Je sessie wordt automatisch bewaard. Je gaat later verder door hem op het dashboard te openen."]],
        en: [["Choose + New session on the dashboard and give the feature a name or working title.",
              "Type your answer under the question and send it with the arrow button. The Enter key deliberately does not send, so you can type several lines.",
              "Your session is saved automatically. Continue later by opening it on the dashboard."]] } },
      { h: { nl: "Namens iemand anders antwoorden", en: "Answering on someone's behalf" }, body: {
        nl: ["Typ @ gevolgd door een paar letters van een naam en kies de persoon uit de suggesties. Het antwoord wordt dan op die naam vastgelegd. Een naam verschijnt in de lijst zodra iemand onder die naam een antwoord heeft gegeven, bijvoorbeeld door zelf in te loggen."],
        en: ["Type @ followed by a few letters of a name and pick the person from the suggestions. The answer is then recorded under that name. A name appears in the list once someone has answered under that name, for example by logging in themselves."] } },
      { h: { nl: "Navigeren in het gesprek", en: "Navigating the conversation" }, body: {
        nl: [["Klik bovenin op een fase (bijvoorbeeld Scope) om naar dat deel van het gesprek te springen. Fases die nog niet begonnen zijn, zijn grijs. Bij oudere sessies werkt springen naar latere fases mogelijk niet.",
              "Met Vraag & antwoord klap je het hele gesprek in of uit.",
              "De pijl rechtsonder brengt je snel terug naar boven."]],
        en: [["Click a stage at the top (for example Scope) to jump to that part of the conversation. Stages that have not started yet are greyed out. In older sessions jumping to later stages may not work.",
              "Use Q&A to collapse or expand the whole conversation.",
              "The arrow at the bottom right takes you back to the top."]] } },
      { h: { nl: "Document maken en aanpassen", en: "Creating and editing the document" }, body: {
        nl: [["Klik onder het gesprek op Genereer document. De AI maakt een feature-beschrijving met waardehypothese, scope, acceptatiecriteria, AVG-punten, open vragen en acties.",
              "Met Bewerken pas je teksten zelf aan.",
              "Met Commentaar onder een blok geef je feedback. De AI verwerkt die alleen in dat blok en het commentaar komt ook in de vraag-en-antwoordlijst.",
              "Genereer je het document opnieuw, dan worden eerdere commentaren meegenomen."]],
        en: [["Click Generate document below the conversation. The AI creates a feature description with value hypothesis, scope, acceptance criteria, GDPR points, open questions and actions.",
              "Use Edit to change texts yourself.",
              "Use Comment under a block to give feedback. The AI applies it to that block only and the comment is also added to the Q&A list.",
              "If you generate the document again, earlier comments are taken into account."]] } },
      { h: { nl: "PDF downloaden", en: "Downloading a PDF" }, body: {
        nl: ["Kies Download als PDF. Met het vinkje Incl. vraag & antwoord lijst voeg je het hele interview als bijlage toe, bijvoorbeeld als bewijsstuk. De tekst in het document kun je ook selecteren en kopiëren, bijvoorbeeld naar een Jira-issue."],
        en: ["Choose Download as PDF. With the Incl. Q&A list checkbox the whole interview is added as an appendix, for example as supporting evidence. You can also select and copy the text in the document, for example into a Jira issue."] } },
      { h: { nl: "Model en kosten", en: "Model and costs" }, body: {
        nl: ["Kies in het menu (☰) het AI-model: Haiku is goedkoop, Sonnet is preciezer maar duurder. Rechtsboven in een sessie zie je de geschatte kosten in dollars. Dat is een indicatie op basis van het aantal gebruikte tokens, geen factuur."],
        en: ["Choose the AI model in the menu (☰): Haiku is cheap, Sonnet is sharper but pricier. At the top right of a session you see the estimated cost in dollars. This is an indication based on tokens used, not an invoice."] } },
      { h: { nl: "Een sessie verwijderen", en: "Deleting a session" }, body: {
        nl: ["Klik op het prullenbak-icoon op een sessiekaart op het dashboard. Het gesprek en het document worden dan definitief verwijderd. Let op: alle geautoriseerde gebruikers zien dezelfde sessies."],
        en: ["Click the bin icon on a session card on the dashboard. The conversation and the document are then permanently deleted. Note: all authorised users see the same sessions."] } },
      { h: { nl: "De app installeren", en: "Installing the app" }, body: {
        nl: [["Android (Chrome): kies ⋮ en dan App installeren of Toevoegen aan startscherm. Staat er in het menu (☰) een knop App installeren, dan kun je die ook gebruiken.",
              "iPhone of iPad (Safari): tik op Deel en kies Zet op beginscherm.",
              "Computer (Chrome of Edge): klik op het installeer-icoon rechts in de adresbalk."]],
        en: [["Android (Chrome): choose ⋮ and then Install app or Add to home screen. If the menu (☰) shows an Install app button you can use that too.",
              "iPhone or iPad (Safari): tap Share and choose Add to Home Screen.",
              "Computer (Chrome or Edge): click the install icon at the right of the address bar."]] } },
      { h: { nl: "Werkt iets niet?", en: "Something not working?" }, body: {
        nl: [["Melding dat je niet geautoriseerd bent: je Google-account staat niet op de lijst. Vraag de beheerder om toegang.",
              "Zie je een oude versie? Onderaan het menu (☰) staat het versienummer. Ververs de pagina of sluit en open de app opnieuw.",
              "Fout bij genereren of versturen: probeer het opnieuw. Blijft het mislukken, noteer de melding en geef die door aan de beheerder."]],
        en: [["Message that you are not authorised: your Google account is not on the list. Ask the administrator for access.",
              "Seeing an old version? The version number is at the bottom of the menu (☰). Refresh the page or close and reopen the app.",
              "Error when generating or sending: try again. If it keeps failing, note the message and pass it on to the administrator."]] } },
    ]
  },
  disclaimer: {
    icon: "⚖️",
    title: { nl: "Disclaimer", en: "Disclaimer" },
    intro: {
      nl: "Problem Discovery is een hulpmiddel om gesprekken over features te structureren. Lees dit voordat je de uitkomsten gebruikt.",
      en: "Problem Discovery is a tool to structure conversations about features. Please read this before using the results."
    },
    sections: [
      { h: { nl: "Prototype, geen garanties", en: "Prototype, no warranties" }, body: {
        nl: ["De app is een prototype en wordt geleverd zoals hij is. Er is geen garantie op beschikbaarheid, juistheid of geschiktheid voor een bepaald doel. Functies kunnen zonder aankondiging veranderen of verdwijnen, en gegevens kunnen verloren gaan."],
        en: ["The app is a prototype and is provided as is. There is no guarantee of availability, accuracy or fitness for a particular purpose. Features may change or disappear without notice, and data may be lost."] } },
      { h: { nl: "AI kan fouten maken", en: "AI can make mistakes" }, body: {
        nl: ["Vragen, samenvattingen en documenten worden door een AI-model gemaakt. Die kunnen onvolledig, onjuist of verouderd zijn en kunnen dingen bevatten die niet gezegd zijn. Controleer de uitkomst altijd zelf, bijvoorbeeld samen met de stakeholders en de architect, voordat je er beslissingen op baseert of het ergens overneemt."],
        en: ["Questions, summaries and documents are produced by an AI model. They may be incomplete, incorrect or outdated and may contain things that were never said. Always check the result yourself, for example with the stakeholders and the architect, before basing decisions on it or copying it elsewhere."] } },
      { h: { nl: "Geen juridisch of AVG-advies", en: "No legal or GDPR advice" }, body: {
        nl: ["De fase AVG & Privacy en het AVG-blok in het document zijn een geheugensteun, geen oordeel. Ze vervangen geen advies van een jurist of functionaris gegevensbescherming en geen DPIA."],
        en: ["The GDPR stage and the GDPR block in the document are a reminder, not an assessment. They do not replace advice from a lawyer or data protection officer, nor a DPIA."] } },
      { h: { nl: "Wat je invoert", en: "What you enter" }, body: {
        nl: ["Alles wat je intypt, wordt opgeslagen en naar een AI-dienst gestuurd (zie Privacy). Voer daarom geen gerubriceerde of bedrijfsvertrouwelijke informatie in zonder dat je daar toestemming voor hebt, en geen persoonsgegevens die je niet nodig hebt, zeker geen bijzondere persoonsgegevens. Jij blijft verantwoordelijk voor wat je invoert en deelt."],
        en: ["Everything you type is stored and sent to an AI service (see Privacy). Do not enter classified or confidential business information without permission, and no personal data you do not need, certainly no special categories of personal data. You remain responsible for what you enter and share."] } },
      { h: { nl: "Kosten", en: "Costs" }, body: {
        nl: ["De getoonde kosten zijn een schatting op basis van gebruikte tokens en actuele tarieven op het moment van bouwen. De werkelijke kosten kunnen afwijken."],
        en: ["The costs shown are an estimate based on tokens used and the rates at the time of building. Actual costs may differ."] } },
      { h: { nl: "Geen officiële dienst", en: "Not an official service" }, body: {
        nl: ["Dit is een persoonlijk prototype van de beheerder. Het is geen officieel product of dienst van een organisatie, ook niet van organisaties waar gebruikers werkzaam zijn."],
        en: ["This is a personal prototype of the administrator. It is not an official product or service of any organisation, including the organisations where users work."] } },
      { h: { nl: "Toegang en aansprakelijkheid", en: "Access and liability" }, body: {
        nl: ["Alleen geautoriseerde accounts kunnen de app gebruiken; de beheerder kan toegang op elk moment intrekken. Voor zover de wet het toestaat, is de beheerder niet aansprakelijk voor schade die voortvloeit uit het gebruik van de app of van de uitkomsten."],
        en: ["Only authorised accounts can use the app; the administrator may revoke access at any time. To the extent permitted by law, the administrator is not liable for damage resulting from the use of the app or its results."] } },
    ]
  },
  privacy: {
    icon: "🔒",
    title: { nl: "Privacy", en: "Privacy" },
    intro: {
      nl: "Hier lees je welke gegevens de app verwerkt, waarom, met wie ze gedeeld worden en wat je rechten zijn.",
      en: "Here you can read which data the app processes, why, who it is shared with and what your rights are."
    },
    sections: [
      { h: { nl: "Wie is verantwoordelijk?", en: "Who is responsible?" }, body: {
        nl: ["De beheerder van de app, de persoon die je toegang heeft gegeven, is verantwoordelijk voor de verwerking. Heb je een vraag of verzoek over je gegevens, neem dan contact op met die persoon."],
        en: ["The administrator of the app, the person who gave you access, is responsible for the processing. If you have a question or request about your data, contact that person."] } },
      { h: { nl: "Welke gegevens worden verwerkt?", en: "Which data is processed?" }, body: {
        nl: [["Je Google-account bij het inloggen: naam, e-mailadres en profielfoto.",
              "De inhoud van interviews: vragen, antwoorden, commentaren, het tijdstip en de naam waaronder is geantwoord.",
              "De gegenereerde en bewerkte documenten.",
              "Een lijst met namen van beantwoorders, voor de @-suggesties.",
              "Een kostenteller per sessie (aantal tokens en geschatte kosten).",
              "Technische gegevens bij de gebruikte diensten, zoals logbestanden."]],
        en: [["Your Google account when logging in: name, email address and profile picture.",
              "The content of interviews: questions, answers, comments, the time and the name under which was answered.",
              "The generated and edited documents.",
              "A list of respondent names, for the @ suggestions.",
              "A cost counter per session (number of tokens and estimated cost).",
              "Technical data at the services used, such as log files."]] } },
      { h: { nl: "Waarvoor?", en: "What for?" }, body: {
        nl: ["Om de app te laten werken: inloggen, interviews voeren, documenten maken en samenwerken, en om toegang en kosten te kunnen beheren. De gegevens worden niet verkocht en niet gebruikt voor advertenties of tracking. De app gebruikt geen analyse- of trackingdiensten."],
        en: ["To make the app work: logging in, running interviews, creating documents and collaborating, and to manage access and costs. The data is not sold and not used for advertising or tracking. The app uses no analytics or tracking services."] } },
      { h: { nl: "Met wie worden gegevens gedeeld?", en: "Who is data shared with?" }, body: {
        nl: [["Google (Firebase Authentication en Firestore): inloggen en opslag van sessies, berichten en documenten.",
              "Cloudflare: hosting van de app en de server-component die aanvragen doorstuurt.",
              "De AI-dienst die je kiest bij 'AI-account': Anthropic (Claude), OpenAI, Azure OpenAI van je werkgever of Microsoft 365 Copilot. De tekst van je vraag gaat naar die dienst om antwoorden, voorstellen en documenten te maken. Een eigen API-sleutel blijft alleen op je apparaat; bij OpenAI en Azure gaat hij met het verzoek mee via de server van de app, die hem niet bewaart.",
              "Andere geautoriseerde gebruikers van de app: zij zien alle sessies, berichten en documenten."],
             "Deze partijen kunnen gegevens ook buiten de Europese Economische Ruimte verwerken. Voor hun eigen verwerking gelden hun voorwaarden en privacyverklaringen."],
        en: [["Google (Firebase Authentication and Firestore): login and storage of sessions, messages and documents.",
              "Cloudflare: hosting of the app and the server component that forwards requests.",
              "The AI service you choose under 'AI account': Anthropic (Claude), OpenAI, your employer's Azure OpenAI or Microsoft 365 Copilot. The text of your question is sent to that service. Your own API key stays on your device; for OpenAI and Azure it travels with the request via the app's server, which does not store it.",
              "Other authorised users of the app: they see all sessions, messages and documents."],
             "These parties may also process data outside the European Economic Area. Their own terms and privacy statements apply to their processing."] } },
      { h: { nl: "Hoe lang bewaren we gegevens?", en: "How long is data kept?" }, body: {
        nl: ["Sessies, berichten en documenten blijven bewaard tot ze worden verwijderd. Verwijder je een sessie op het dashboard, dan verdwijnen het gesprek en het document uit de database. De lijst met namen voor @-suggesties blijft bestaan; vraag de beheerder een naam te verwijderen als je dat wilt. Logbestanden bij de gebruikte diensten volgen de bewaartermijnen van die diensten."],
        en: ["Sessions, messages and documents are kept until they are deleted. If you delete a session on the dashboard, the conversation and the document disappear from the database. The list of names for @ suggestions remains; ask the administrator to remove a name if you wish. Log files at the services used follow the retention periods of those services."] } },
      { h: { nl: "Opslag op je apparaat", en: "Storage on your device" }, body: {
        nl: ["De app gebruikt alleen functionele opslag: je inlogsessie (Firebase), je gekozen AI-model en een kopie van de app zodat hij sneller start en kan worden geïnstalleerd. Er worden geen tracking- of advertentiecookies gebruikt."],
        en: ["The app only uses functional storage: your login session (Firebase), your chosen AI model and a copy of the app so it starts faster and can be installed. No tracking or advertising cookies are used."] } },
      { h: { nl: "Je rechten", en: "Your rights" }, body: {
        nl: ["Je hebt het recht op inzage, correctie en verwijdering van je gegevens, op beperking van de verwerking, op overdraagbaarheid en om bezwaar te maken. Stuur een verzoek naar de beheerder. Ben je het niet eens met de afhandeling, dan kun je een klacht indienen bij de Autoriteit Persoonsgegevens (autoriteitpersoonsgegevens.nl)."],
        en: ["You have the right to access, rectify and erase your data, to restrict processing, to data portability and to object. Send a request to the administrator. If you disagree with how it is handled, you can file a complaint with the Dutch Data Protection Authority (autoriteitpersoonsgegevens.nl)."] } },
      { h: { nl: "Tip: beperk wat je invoert", en: "Tip: limit what you enter" }, body: {
        nl: ["Voer niet meer persoonsgegevens in dan nodig is. Noem bij voorkeur rollen in plaats van namen, en geen bijzondere persoonsgegevens."],
        en: ["Do not enter more personal data than necessary. Prefer roles over names, and no special categories of personal data."] } },
    ]
  },
};

function InfoPage({ kind, lang, setLang, onNavigate, onBack }) {
  const page = INFO_PAGES[kind];
  if (!page) return null;
  const tt = (o) => o[lang];
  const labels = { help: { nl: "Help", en: "Help" }, disclaimer: { nl: "Disclaimer", en: "Disclaimer" }, privacy: { nl: "Privacy", en: "Privacy" } };
  return (
    <div className="info-page">
      <div className="info-bar">
        <div className="info-bar-left">
          <button className="btn btn-ghost btn-sm" onClick={onBack}>← {lang === "nl" ? "Terug" : "Back"}</button>
          <img className="info-logo" src="/icons/icon-192.png" alt="" />
        </div>
        <div className="lang-toggle">
          <button className={`lang-btn ${lang==="nl"?"active":""}`} onClick={()=>setLang("nl")}>NL</button>
          <button className={`lang-btn ${lang==="en"?"active":""}`} onClick={()=>setLang("en")}>EN</button>
        </div>
      </div>
      <main className="info-body">
        <h1>{page.icon} {tt(page.title)}</h1>
        <p className="info-intro">{tt(page.intro)}</p>
        {page.sections.map((sec, i) => (
          <section className="info-section" key={i}>
            <h2>{tt(sec.h)}</h2>
            {tt(sec.body).map((item, j) => Array.isArray(item)
              ? <ul key={j}>{item.map((li, k) => <li key={k}>{li}</li>)}</ul>
              : <p key={j}>{item}</p>)}
          </section>
        ))}
        <p className="info-updated">{tt(INFO_UPDATED)}</p>
      </main>
      <div className="info-foot">
        {["help", "disclaimer", "privacy"].filter(k => k !== kind).map(k => (
          <button key={k} onClick={() => { onNavigate(k); window.scrollTo(0, 0); }}>{tt(labels[k])}</button>
        ))}
      </div>
    </div>
  );
}

