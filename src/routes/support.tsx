import { createFileRoute } from "@tanstack/react-router";
import { LegalPage, LEGAL_UPDATED, Mail, useIsSv, type LegalSection } from "@/components/legal-page";

export const Route = createFileRoute("/support")({
  head: () => ({
    meta: [
      { title: "Support — Radar Intelligence" },
      { name: "description", content: "Get help with Radar Intelligence." },
      { property: "og:title", content: "Support — Radar Intelligence" },
      { property: "og:type", content: "website" },
    ],
  }),
  component: Support,
});

function Support() {
  const sv = useIsSv();
  const sections: LegalSection[] = sv
    ? [
        { heading: "Kontakta oss", body: <p>Mejla <Mail /> så svarar vi så snart vi kan, normalt inom en till två vardagar. Ange gärna e-postadressen du loggar in med och vilken enhet du använder.</p> },
        { heading: "Vanliga frågor", body: (<><p><strong>Hur raderar jag mitt konto?</strong> I appen: Inställningar, Radera konto. Då tas dina uppgifter bort.</p><p><strong>Hur slår jag på eller av notiser?</strong> Under Inställningar i Radar, och i iOS under Inställningar, Notiser, Radar.</p><p><strong>Hur hanterar jag min prenumeration?</strong> Prenumerationer köps och hanteras på vår webbplats, inte i iOS-appen.</p><p><strong>Är Radar investeringsrådgivning?</strong> Nej. Radar är ett informationsverktyg, se våra användarvillkor.</p></>) },
        { heading: "Juridiskt", body: <p>Läs vår integritetspolicy och våra användarvillkor.</p> },
      ]
    : [
        { heading: "Contact us", body: <p>Email <Mail /> and we will reply as soon as we can, normally within one to two business days. Please include the email you sign in with and the device you use.</p> },
        { heading: "Common questions", body: (<><p><strong>How do I delete my account?</strong> In the app: Settings, Delete account. Your data is then removed.</p><p><strong>How do I turn notifications on or off?</strong> In Radar under Settings, and in iOS under Settings, Notifications, Radar.</p><p><strong>How do I manage my subscription?</strong> Subscriptions are bought and managed on our website, not in the iOS app.</p><p><strong>Is Radar investment advice?</strong> No. Radar is an information tool, see our Terms of Use.</p></>) },
        { heading: "Legal", body: <p>Read our Privacy Policy and Terms of Use.</p> },
      ];
  return <LegalPage title="Support" updatedLabel={(sv ? "Senast uppdaterad: " : "Last updated: ") + LEGAL_UPDATED} sections={sections} />;
}
