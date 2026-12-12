import { createFileRoute } from "@tanstack/react-router";
import { LegalPage, LEGAL_UPDATED, Mail, useIsSv, type LegalSection } from "@/components/legal-page";

export const Route = createFileRoute("/privacy")({
  head: () => ({
    meta: [
      { title: "Privacy Policy — Radar Intelligence" },
      { name: "description", content: "How Radar Intelligence handles your personal data." },
      { property: "og:title", content: "Privacy Policy — Radar Intelligence" },
      { property: "og:type", content: "website" },
    ],
  }),
  component: Privacy,
});

function Privacy() {
  const sv = useIsSv();
  const sections: LegalSection[] = sv
    ? [
        { heading: "Vem ansvarar för dina uppgifter?", body: <p>Personuppgiftsansvarig är Lucas Can (privatperson, Sverige) tills ett bolag har bildats för tjänsten. Kontakt: <Mail />. När bolaget är bildat uppdaterar vi den här sidan med bolagets namn och organisationsnummer.</p> },
        { heading: "Vilka uppgifter vi behandlar", body: (<><p><strong>Konto:</strong> e-postadress och, om du loggar in med Google eller Apple, den e-postadress och det namn som leverantören delar med oss. Lösenord lagras krypterat (hash) hos vår inloggningstjänst, aldrig i klartext.</p><p><strong>Innehåll du skapar:</strong> dina radars (det du skriver att du vill bevaka), inställningar, sparade och avfärdade larm samt din återkoppling på larm.</p><p><strong>Push-notiser:</strong> om du slår på notiser sparar vi en enhetstoken från Apple för att kunna skicka dem till din telefon.</p><p><strong>Betalning:</strong> köp görs på vår webbplats via Stripe. Kortuppgifter hanteras av Stripe och når aldrig oss. Vi får uppgift om din prenumerationsstatus och betalningshistorik.</p><p><strong>Användning och fel:</strong> enkla händelser (till exempel att du skapat en radar eller öppnat ett larm) och tekniska felrapporter, för att förbättra tjänsten.</p></>) },
        { heading: "Varför och på vilken rättslig grund", body: <p>Vi behandlar uppgifterna för att tillhandahålla tjänsten du beställt (avtal), för att skicka notiser du själv slagit på (samtycke, som du kan återkalla i inställningarna eller i iOS), för att hantera betalningar och bokföring (rättslig förpliktelse) samt för att skydda och förbättra tjänsten (berättigat intresse).</p> },
        { heading: "Supportchatt", body: <p>Meddelanden du skriver i supportchatten skickas till en AI-leverantör för att få svar och sparas inte av oss. Skriv inte lösenord, kortnummer eller andra känsliga uppgifter där.</p> },
        { heading: "Vilka vi delar med", body: (<><p>Vi använder underleverantörer som behandlar uppgifter för vår räkning: Lovable (hosting och databas), Stripe (betalningar), Apple (push-notiser och Inloggning med Apple), Google (Inloggning med Google) samt leverantörer av AI-analys och nyhetssökning. Text du skriver in när du skapar en radar kan skickas till AI- och söktjänsterna för att tolka och bevaka ämnet. Skriv därför inte in känsliga personuppgifter i en radar.</p><p>Vi säljer inte dina uppgifter och använder dem inte för riktad reklam.</p></>) },
        { heading: "Överföring utanför EU/EES", body: <p>Några underleverantörer kan behandla uppgifter i USA. Överföringar sker med stöd av standardavtalsklausuler eller annan giltig skyddsmekanism enligt GDPR.</p> },
        { heading: "Hur länge vi sparar uppgifterna", body: <p>Kontouppgifter och innehåll sparas så länge du har ett konto. När du raderar kontot tas dina uppgifter bort, med undantag för sådant vi är skyldiga att spara, till exempel bokföringsunderlag för betalningar (normalt sju år).</p> },
        { heading: "Dina rättigheter", body: <p>Du har rätt att begära tillgång till, rättelse och radering av dina uppgifter, att begränsa eller invända mot behandling samt få ut dina uppgifter (dataportabilitet). Du kan radera ditt konto i appen under Inställningar. Övriga önskemål skickar du till <Mail />. Du har också rätt att klaga hos Integritetsskyddsmyndigheten (IMY), imy.se.</p> },
        { heading: "Ingen finansiell rådgivning", body: <p>Radar är ett informationsverktyg. Innehållet är inte investeringsrådgivning och är ingen uppmaning att köpa eller sälja något. Se våra användarvillkor.</p> },
        { heading: "Ändringar", body: <p>Vi kan uppdatera policyn. Datumet ovan visar senaste ändring. Vid väsentliga ändringar informerar vi i tjänsten eller via e-post.</p> },
      ]
    : [
        { heading: "Who is responsible for your data?", body: <p>The data controller is Lucas Can (private individual, Sweden) until a company is formed for the service. Contact: <Mail />. Once the company exists, this page will be updated with its name and registration number.</p> },
        { heading: "What data we process", body: (<><p><strong>Account:</strong> your email address and, if you sign in with Google or Apple, the email and name the provider shares with us. Passwords are stored hashed by our authentication service, never in plain text.</p><p><strong>Content you create:</strong> your radars (what you ask us to monitor), settings, saved and dismissed alerts, and your feedback on alerts.</p><p><strong>Push notifications:</strong> if you turn them on, we store an Apple device token so we can deliver notifications to your phone.</p><p><strong>Payments:</strong> purchases are made on our website through Stripe. Card details are handled by Stripe and never reach us. We receive your subscription status and payment history.</p><p><strong>Usage and errors:</strong> simple product events (for example creating a radar or opening an alert) and technical error reports, to improve the service.</p></>) },
        { heading: "Why we process it (legal basis)", body: <p>To provide the service you requested (contract); to send notifications you turned on (consent, which you can withdraw in settings or iOS); to handle payments and accounting (legal obligation); and to secure and improve the service (legitimate interest).</p> },
        { heading: "Support chat", body: <p>Messages you type in the support chat are sent to an AI provider to produce a reply and are not stored by us. Do not enter passwords, card numbers or other sensitive details there.</p> },
        { heading: "Who we share it with", body: (<><p>We use processors that handle data on our behalf: Lovable (hosting and database), Stripe (payments), Apple (push notifications and Sign in with Apple), Google (Sign in with Google), and providers of AI analysis and news search. Text you enter when creating a radar may be sent to these AI and search services to interpret and monitor the topic, so please don't put sensitive personal data in a radar.</p><p>We do not sell your data and do not use it for targeted advertising.</p></>) },
        { heading: "Transfers outside the EU/EEA", body: <p>Some processors may handle data in the United States. Transfers rely on standard contractual clauses or another valid safeguard under the GDPR.</p> },
        { heading: "How long we keep it", body: <p>Account data and content are kept while you have an account. When you delete your account your data is removed, except what we are required to keep, such as accounting records for payments (normally seven years).</p> },
        { heading: "Your rights", body: <p>You can request access to, correction or deletion of your data, restrict or object to processing, and receive your data in a portable format. You can delete your account in the app under Settings. For anything else email <Mail />. You may also complain to the Swedish Authority for Privacy Protection (IMY), imy.se.</p> },
        { heading: "No financial advice", body: <p>Radar is an information tool. Content is not investment advice and is not a recommendation to buy or sell anything. See our Terms of Use.</p> },
        { heading: "Changes", body: <p>We may update this policy. The date above shows the latest change. For material changes we will notify you in the service or by email.</p> },
      ];
  return <LegalPage title={sv ? "Integritetspolicy" : "Privacy Policy"} updatedLabel={(sv ? "Senast uppdaterad: " : "Last updated: ") + LEGAL_UPDATED} sections={sections} />;
}
