# Fixrunda 2

- [x] Steg 1 kod och rapport: stäng oskyddade monitoring-endpoints, rapportera databasfel, spärra OpenAI-fallback och verifiera tester/förhandsvisning.
- [x] Publicerat skydd, borttaget gammalt huvudjobb 2, skapat skyddat huvudjobb 4; publicerad app och cron-adress ger 401 utan/fel hemlighet.
- [x] Pausat dev-jobbet 3 reversibelt enligt godkännande.
- [x] Verifierat verkligt USD/EUR-svep från huvudjobb 4: start 14:28 UTC, återupptaget 14:29, completed 14:29:02.758; resultat läst i inloggade appen. Endast godkänd engångstidigareläggning, en ny körning, lås släppt.
- [x] Steg 2A: båda OpenAI-testverktygen är helt avstängda; enhetstester och inloggat webbläsartest verifierade 403 för ett vanligt konto. Ingen roll eller radar ändrades.
- [x] Steg 2B: `previous`-stöd tillagt och testat; endast USD/EUR-radarn 816c6e38-1fbe-4a48-afa7-7dc8beb1037f fick godkänd config. Planer, schema och övriga radars oförändrade; publicering begärd.
- [x] Steg 2: gemensamma plangränser för manuella/schemalagda/återupptagna svep, larmkvoter och påverkansfilter implementeras. Exakt tre godkända övergränsradars pausas; interna testkontot undantas och loggas. Fyra godkända completed-lås släpps utan statusändring; extern vilandradar 2c3524b3 pausas med godkännande och testkontots tio lämnas orörda. Två externa cron-starter 20:16 stoppas/pausas med godkännande; testkontots cron-start stoppas/pausas med eget godkännande.
- [x] Bekräftat publicerat steg 2; publicerad driftvy och verkliga Free-radars visar 1 440 min, tick ger 401 utan/fel hemlighet.
- [x] Pausat exakt de tio visade aktiva produktradars på interna testkontot; USD/EUR och historik orörda.
- [x] Steg 3: ägarskyddad driftstatus, beständig 12-timmarsvarning och ärlig partial-status; 335 tester gröna. Riktiga fel provocerades inte på användarradars; ingen befintlig driftmejl-funktion.
- [x] Publicerat steg 3 som 55be2e5 enligt godkännande; publicerad driftvy verifierad som Lucas och verklig ordinarie tick registrerad 23:34:01 UTC utan extrasvep.
- [x] Steg 4.1: cost_events skapad med operatörsläsning/server-skrivning; fysisk anropsloggning i båda motorerna och AI-token. 345 tester gröna, schema/åtkomst verifierade, build OK. Anropsprov använder simulerade leverantörssvar; ingen verklig svepstart eller publicering.
- [x] Steg 4.2: ändringsbar 25 USD-budget, atomiska reservationer, beständig 70 % varning/100 % stopp, båda motorer/testkonto och partial utan framflyttad lyckad kontroll. 353 tester samt återställda databasprov vid 17,50/25 USD godkända; build OK. Ingen publicering eller svepstart.
- [x] Steg 4.2 uppföljning: skrivskyddad torrkörning av samma beslut som reservationerna, konservativa rate_estimate för AI/Exa och avgiftsfria anrop utan upplåst svep. Guld/Bitcoin: 0,22 USD vardera, 13,20 USD för båda dagligen i 30 dagar. 360 tester gröna och återställda databasprov vid 17,50/25 USD; ingen publicering eller svepstart. Brave saknar godkänt pris; OpenAI fortfarande avstängd. Uppskattningar är inte verifierade fakturatak.
- [ ] Steg 4.3: förbrukning och varning i driftvyn. Inväntar användarens godkännande efter delsteg 2-rapport.

Marknadsreaktioner, dubbletter och iOS-push är uttryckligen utanför rundan.