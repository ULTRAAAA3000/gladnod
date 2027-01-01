/*! Gladnod cookie banner core. https://gladnod.cc */
(function (w, d) {
  'use strict';
  if (w.Gladnod && w.Gladnod.core) return;
  var me = d.currentScript;

  var T = {
    en: { title: 'We use cookies', body: 'Some cookies are needed for this site to work. With your OK we also use cookies to understand how the site is used and to show relevant ads. You can change your choice at any time.', accept: 'Accept all', reject: 'Reject all', custom: 'Choose', save: 'Save choices', back: 'Back', necessary: 'Necessary', necessaryD: 'Needed for the site to work, such as keeping you signed in and remembering this choice.', preferences: 'Preferences', preferencesD: 'Remember settings like language and enable features such as chat.', analytics: 'Analytics', analyticsD: 'Help us understand how visitors use the site, so we can improve it.', marketing: 'Marketing', marketingD: 'Used to show relevant ads and measure ad campaigns, here and on other sites.', always: 'Always on', policy: 'Privacy policy', oTitle: 'Your privacy choices', oBody: 'We use cookies for analytics and personalised ads. You can opt out of the sale or sharing of your personal information.', ok: 'OK', optout: 'Opt out', gpc: 'Your browser sent a Global Privacy Control signal, so marketing cookies are off.', settings: 'Cookie settings', cookies: 'Cookies', id: 'Your consent ID', name: 'Name', provider: 'Provider', purpose: 'Purpose', duration: 'Duration', by: 'Consent by Gladnod', google: 'We share data with Google to personalise and measure ads.', googleL: 'How Google uses data', embed: 'This content is from %h. It may use cookies, so it loads only with your OK.', embedBtn: 'Allow %c cookies and load' },
    de: { title: 'Wir verwenden Cookies', body: 'Einige Cookies sind für den Betrieb dieser Website nötig. Mit Ihrer Zustimmung nutzen wir außerdem Cookies, um die Nutzung der Website zu verstehen und passende Werbung zu zeigen. Sie können Ihre Wahl jederzeit ändern.', accept: 'Alle akzeptieren', reject: 'Alle ablehnen', custom: 'Auswählen', save: 'Auswahl speichern', back: 'Zurück', necessary: 'Notwendig', necessaryD: 'Für den Betrieb der Website nötig, etwa um Sie angemeldet zu halten und diese Auswahl zu speichern.', preferences: 'Präferenzen', preferencesD: 'Speichern Einstellungen wie die Sprache und ermöglichen Funktionen wie den Chat.', analytics: 'Statistik', analyticsD: 'Helfen uns zu verstehen, wie Besucher die Website nutzen, damit wir sie verbessern können.', marketing: 'Marketing', marketingD: 'Dienen dazu, passende Werbung zu zeigen und Kampagnen zu messen, hier und auf anderen Websites.', always: 'Immer aktiv', policy: 'Datenschutzerklärung', oTitle: 'Ihre Datenschutz-Optionen', oBody: 'Wir verwenden Cookies für Statistik und personalisierte Werbung. Sie können dem Verkauf oder der Weitergabe Ihrer personenbezogenen Daten widersprechen.', ok: 'OK', optout: 'Widersprechen', gpc: 'Ihr Browser hat ein Global-Privacy-Control-Signal gesendet, daher sind Marketing-Cookies deaktiviert.', settings: 'Cookie-Einstellungen', cookies: 'Cookies', id: 'Ihre Einwilligungs-ID', name: 'Name', provider: 'Anbieter', purpose: 'Zweck', duration: 'Dauer', by: 'Einwilligung mit Gladnod', google: 'Wir teilen Daten mit Google, um Werbung zu personalisieren und zu messen.', googleL: 'Wie Google Daten nutzt', embed: 'Dieser Inhalt stammt von %h. Er kann Cookies verwenden und lädt daher nur mit Ihrer Zustimmung.', embedBtn: '%c-Cookies erlauben und laden' },
    fr: { title: 'Nous utilisons des cookies', body: 'Certains cookies sont nécessaires au fonctionnement de ce site. Avec votre accord, nous utilisons aussi des cookies pour comprendre l’utilisation du site et afficher des publicités pertinentes. Vous pouvez modifier votre choix à tout moment.', accept: 'Tout accepter', reject: 'Tout refuser', custom: 'Choisir', save: 'Enregistrer mes choix', back: 'Retour', necessary: 'Nécessaires', necessaryD: 'Indispensables au fonctionnement du site, par exemple pour rester connecté et mémoriser ce choix.', preferences: 'Préférences', preferencesD: 'Mémorisent des réglages comme la langue et activent des fonctions comme le chat.', analytics: 'Mesure d’audience', analyticsD: 'Nous aident à comprendre comment les visiteurs utilisent le site, pour l’améliorer.', marketing: 'Marketing', marketingD: 'Servent à afficher des publicités pertinentes et à mesurer les campagnes, ici et sur d’autres sites.', always: 'Toujours actifs', policy: 'Politique de confidentialité', oTitle: 'Vos choix de confidentialité', oBody: 'Nous utilisons des cookies pour la mesure d’audience et la publicité personnalisée. Vous pouvez vous opposer à la vente ou au partage de vos données personnelles.', ok: 'OK', optout: 'M’opposer', gpc: 'Votre navigateur a envoyé un signal Global Privacy Control : les cookies marketing sont désactivés.', settings: 'Paramètres des cookies', cookies: 'Cookies', id: 'Votre identifiant de consentement', name: 'Nom', provider: 'Fournisseur', purpose: 'Finalité', duration: 'Durée', by: 'Consentement par Gladnod', google: 'Nous partageons des données avec Google pour personnaliser et mesurer les publicités.', googleL: 'Comment Google utilise les données', embed: 'Ce contenu provient de %h. Il peut utiliser des cookies et ne se charge donc qu’avec votre accord.', embedBtn: 'Autoriser les cookies %c et charger' },
    es: { title: 'Usamos cookies', body: 'Algunas cookies son necesarias para que este sitio funcione. Con tu permiso, también usamos cookies para entender cómo se usa el sitio y mostrar anuncios relevantes. Puedes cambiar tu elección en cualquier momento.', accept: 'Aceptar todas', reject: 'Rechazar todas', custom: 'Elegir', save: 'Guardar selección', back: 'Volver', necessary: 'Necesarias', necessaryD: 'Imprescindibles para que el sitio funcione, por ejemplo para mantener tu sesión y recordar esta elección.', preferences: 'Preferencias', preferencesD: 'Recuerdan ajustes como el idioma y activan funciones como el chat.', analytics: 'Analíticas', analyticsD: 'Nos ayudan a entender cómo se usa el sitio para poder mejorarlo.', marketing: 'Marketing', marketingD: 'Sirven para mostrar anuncios relevantes y medir campañas, aquí y en otros sitios.', always: 'Siempre activas', policy: 'Política de privacidad', oTitle: 'Tus opciones de privacidad', oBody: 'Usamos cookies para analítica y publicidad personalizada. Puedes oponerte a la venta o cesión de tus datos personales.', ok: 'OK', optout: 'Me opongo', gpc: 'Tu navegador envió una señal Global Privacy Control, así que las cookies de marketing están desactivadas.', settings: 'Configuración de cookies', cookies: 'Cookies', id: 'Tu ID de consentimiento', name: 'Nombre', provider: 'Proveedor', purpose: 'Finalidad', duration: 'Duración', by: 'Consentimiento con Gladnod', google: 'Compartimos datos con Google para personalizar y medir anuncios.', googleL: 'Cómo usa Google los datos', embed: 'Este contenido es de %h. Puede usar cookies, así que solo se carga con tu permiso.', embedBtn: 'Permitir cookies de %c y cargar' },
    it: { title: 'Usiamo i cookie', body: 'Alcuni cookie sono necessari per il funzionamento del sito. Con il tuo consenso usiamo anche cookie per capire come viene usato il sito e mostrare annunci pertinenti. Puoi cambiare la tua scelta in qualsiasi momento.', accept: 'Accetta tutti', reject: 'Rifiuta tutti', custom: 'Scegli', save: 'Salva le scelte', back: 'Indietro', necessary: 'Necessari', necessaryD: 'Indispensabili per il funzionamento del sito, ad esempio per mantenere l’accesso e ricordare questa scelta.', preferences: 'Preferenze', preferencesD: 'Ricordano impostazioni come la lingua e attivano funzioni come la chat.', analytics: 'Statistiche', analyticsD: 'Ci aiutano a capire come i visitatori usano il sito, per migliorarlo.', marketing: 'Marketing', marketingD: 'Servono a mostrare annunci pertinenti e a misurare le campagne, qui e su altri siti.', always: 'Sempre attivi', policy: 'Informativa sulla privacy', oTitle: 'Le tue scelte sulla privacy', oBody: 'Usiamo cookie per statistiche e pubblicità personalizzata. Puoi opporti alla vendita o alla condivisione dei tuoi dati personali.', ok: 'OK', optout: 'Mi oppongo', gpc: 'Il tuo browser ha inviato un segnale Global Privacy Control, quindi i cookie di marketing sono disattivati.', settings: 'Impostazioni cookie', cookies: 'Cookie', id: 'Il tuo ID di consenso', name: 'Nome', provider: 'Fornitore', purpose: 'Finalità', duration: 'Durata', by: 'Consenso con Gladnod', google: 'Condividiamo dati con Google per personalizzare e misurare gli annunci.', googleL: 'Come Google usa i dati', embed: 'Questo contenuto proviene da %h. Può usare cookie, quindi si carica solo con il tuo consenso.', embedBtn: 'Consenti i cookie %c e carica' },
    nl: { title: 'Wij gebruiken cookies', body: 'Sommige cookies zijn nodig om deze site te laten werken. Met uw toestemming gebruiken we ook cookies om te begrijpen hoe de site wordt gebruikt en om relevante advertenties te tonen. U kunt uw keuze altijd wijzigen.', accept: 'Alles accepteren', reject: 'Alles weigeren', custom: 'Kiezen', save: 'Keuze opslaan', back: 'Terug', necessary: 'Noodzakelijk', necessaryD: 'Nodig om de site te laten werken, bijvoorbeeld om u ingelogd te houden en deze keuze te onthouden.', preferences: 'Voorkeuren', preferencesD: 'Onthouden instellingen zoals taal en maken functies zoals chat mogelijk.', analytics: 'Statistieken', analyticsD: 'Helpen ons te begrijpen hoe bezoekers de site gebruiken, zodat we hem kunnen verbeteren.', marketing: 'Marketing', marketingD: 'Worden gebruikt om relevante advertenties te tonen en campagnes te meten, hier en op andere sites.', always: 'Altijd aan', policy: 'Privacybeleid', oTitle: 'Uw privacykeuzes', oBody: 'Wij gebruiken cookies voor statistieken en gepersonaliseerde advertenties. U kunt bezwaar maken tegen de verkoop of het delen van uw persoonsgegevens.', ok: 'OK', optout: 'Bezwaar maken', gpc: 'Uw browser stuurde een Global Privacy Control-signaal, dus marketingcookies staan uit.', settings: 'Cookie-instellingen', cookies: 'Cookies', id: 'Uw toestemmings-ID', name: 'Naam', provider: 'Aanbieder', purpose: 'Doel', duration: 'Duur', by: 'Toestemming via Gladnod', google: 'We delen gegevens met Google om advertenties te personaliseren en te meten.', googleL: 'Hoe Google gegevens gebruikt', embed: 'Deze inhoud komt van %h. Die kan cookies gebruiken en laadt daarom alleen met uw toestemming.', embedBtn: '%c-cookies toestaan en laden' },
    pl: { title: 'Używamy plików cookie', body: 'Niektóre pliki cookie są niezbędne do działania tej strony. Za Twoją zgodą używamy też plików cookie, aby zrozumieć, jak korzystasz ze strony, i wyświetlać trafne reklamy. Swój wybór możesz zmienić w każdej chwili.', accept: 'Akceptuj wszystkie', reject: 'Odrzuć wszystkie', custom: 'Wybierz', save: 'Zapisz wybór', back: 'Wstecz', necessary: 'Niezbędne', necessaryD: 'Potrzebne do działania strony, np. do utrzymania logowania i zapamiętania tego wyboru.', preferences: 'Preferencje', preferencesD: 'Zapamiętują ustawienia, takie jak język, i włączają funkcje, np. czat.', analytics: 'Analityczne', analyticsD: 'Pomagają nam zrozumieć, jak odwiedzający korzystają ze strony, abyśmy mogli ją ulepszać.', marketing: 'Marketingowe', marketingD: 'Służą do wyświetlania trafnych reklam i mierzenia kampanii, tutaj i na innych stronach.', always: 'Zawsze włączone', policy: 'Polityka prywatności', oTitle: 'Twoje wybory dotyczące prywatności', oBody: 'Używamy plików cookie do analityki i reklam spersonalizowanych. Możesz sprzeciwić się sprzedaży lub udostępnianiu Twoich danych osobowych.', ok: 'OK', optout: 'Sprzeciwiam się', gpc: 'Twoja przeglądarka wysłała sygnał Global Privacy Control, więc marketingowe pliki cookie są wyłączone.', settings: 'Ustawienia cookie', cookies: 'Pliki cookie', id: 'Twój identyfikator zgody', name: 'Nazwa', provider: 'Dostawca', purpose: 'Cel', duration: 'Okres', by: 'Zgoda przez Gladnod', google: 'Udostępniamy dane Google, aby personalizować i mierzyć reklamy.', googleL: 'Jak Google wykorzystuje dane', embed: 'Ta treść pochodzi z %h. Może używać plików cookie, więc wczyta się tylko za Twoją zgodą.', embedBtn: 'Zezwól na cookie: %c i wczytaj' },
    cs: { title: 'Používáme cookies', body: 'Některé cookies jsou nezbytné pro fungování tohoto webu. S vaším souhlasem používáme cookies také k pochopení toho, jak web používáte, a k zobrazování relevantní reklamy. Svou volbu můžete kdykoli změnit.', accept: 'Přijmout vše', reject: 'Odmítnout vše', custom: 'Vybrat', save: 'Uložit volbu', back: 'Zpět', necessary: 'Nezbytné', necessaryD: 'Potřebné pro fungování webu, například pro udržení přihlášení a zapamatování této volby.', preferences: 'Předvolby', preferencesD: 'Pamatují si nastavení, jako je jazyk, a umožňují funkce, jako je chat.', analytics: 'Analytické', analyticsD: 'Pomáhají nám pochopit, jak návštěvníci web používají, abychom ho mohli zlepšovat.', marketing: 'Marketingové', marketingD: 'Slouží k zobrazování relevantní reklamy a měření kampaní, zde i na jiných webech.', always: 'Vždy zapnuto', policy: 'Zásady ochrany osobních údajů', oTitle: 'Vaše volby soukromí', oBody: 'Používáme cookies pro analytiku a personalizovanou reklamu. Můžete odmítnout prodej nebo sdílení svých osobních údajů.', ok: 'OK', optout: 'Odmítnout', gpc: 'Váš prohlížeč odeslal signál Global Privacy Control, proto jsou marketingové cookies vypnuté.', settings: 'Nastavení cookies', cookies: 'Cookies', id: 'Vaše ID souhlasu', name: 'Název', provider: 'Poskytovatel', purpose: 'Účel', duration: 'Doba', by: 'Souhlas přes Gladnod', google: 'Sdílíme údaje s Googlem kvůli personalizaci a měření reklam.', googleL: 'Jak Google používá údaje', embed: 'Tento obsah pochází z %h. Může používat cookies, proto se načte jen s vaším souhlasem.', embedBtn: 'Povolit cookies: %c a načíst' },
    pt: { title: 'Usamos cookies', body: 'Alguns cookies são necessários para este site funcionar. Com a sua autorização, também usamos cookies para perceber como o site é usado e mostrar anúncios relevantes. Pode alterar a sua escolha a qualquer momento.', accept: 'Aceitar todos', reject: 'Rejeitar todos', custom: 'Escolher', save: 'Guardar escolhas', back: 'Voltar', necessary: 'Necessários', necessaryD: 'Essenciais para o site funcionar, por exemplo para manter a sessão iniciada e lembrar esta escolha.', preferences: 'Preferências', preferencesD: 'Lembram definições como o idioma e ativam funcionalidades como o chat.', analytics: 'Estatísticos', analyticsD: 'Ajudam-nos a perceber como os visitantes usam o site, para o podermos melhorar.', marketing: 'Marketing', marketingD: 'Servem para mostrar anúncios relevantes e medir campanhas, aqui e noutros sites.', always: 'Sempre ativos', policy: 'Política de privacidade', oTitle: 'As suas escolhas de privacidade', oBody: 'Usamos cookies para estatísticas e publicidade personalizada. Pode opor-se à venda ou partilha dos seus dados pessoais.', ok: 'OK', optout: 'Opor-me', gpc: 'O seu navegador enviou um sinal Global Privacy Control, por isso os cookies de marketing estão desligados.', settings: 'Definições de cookies', cookies: 'Cookies', id: 'O seu ID de consentimento', name: 'Nome', provider: 'Fornecedor', purpose: 'Finalidade', duration: 'Duração', by: 'Consentimento com Gladnod', google: 'Partilhamos dados com a Google para personalizar e medir anúncios.', googleL: 'Como a Google utiliza os dados', embed: 'Este conteúdo é de %h. Pode usar cookies, por isso só carrega com o seu consentimento.', embedBtn: 'Permitir cookies de %c e carregar' },
    sv: { title: 'Vi använder cookies', body: 'Vissa cookies behövs för att webbplatsen ska fungera. Med ditt samtycke använder vi också cookies för att förstå hur webbplatsen används och visa relevanta annonser. Du kan ändra ditt val när som helst.', accept: 'Godkänn alla', reject: 'Neka alla', custom: 'Välj', save: 'Spara val', back: 'Tillbaka', necessary: 'Nödvändiga', necessaryD: 'Behövs för att webbplatsen ska fungera, till exempel för att hålla dig inloggad och komma ihåg detta val.', preferences: 'Inställningar', preferencesD: 'Kommer ihåg inställningar som språk och möjliggör funktioner som chatt.', analytics: 'Statistik', analyticsD: 'Hjälper oss att förstå hur besökare använder webbplatsen så att vi kan förbättra den.', marketing: 'Marknadsföring', marketingD: 'Används för att visa relevanta annonser och mäta kampanjer, här och på andra webbplatser.', always: 'Alltid på', policy: 'Integritetspolicy', oTitle: 'Dina integritetsval', oBody: 'Vi använder cookies för statistik och personanpassade annonser. Du kan invända mot att dina personuppgifter säljs eller delas.', ok: 'OK', optout: 'Invänd', gpc: 'Din webbläsare skickade en Global Privacy Control-signal, så marknadsföringscookies är avstängda.', settings: 'Cookie-inställningar', cookies: 'Cookies', id: 'Ditt samtyckes-ID', name: 'Namn', provider: 'Leverantör', purpose: 'Syfte', duration: 'Lagringstid', by: 'Samtycke via Gladnod', google: 'Vi delar data med Google för att anpassa och mäta annonser.', googleL: 'Hur Google använder data', embed: 'Det här innehållet kommer från %h. Det kan använda cookies och laddas därför bara med ditt samtycke.', embedBtn: 'Tillåt %c-cookies och ladda' },
    da: { title: 'Vi bruger cookies', body: 'Nogle cookies er nødvendige for, at hjemmesiden virker. Med dit samtykke bruger vi også cookies til at forstå, hvordan hjemmesiden bruges, og til at vise relevante annoncer. Du kan altid ændre dit valg.', accept: 'Accepter alle', reject: 'Afvis alle', custom: 'Vælg', save: 'Gem valg', back: 'Tilbage', necessary: 'Nødvendige', necessaryD: 'Kræves for at hjemmesiden virker, fx for at holde dig logget ind og huske dette valg.', preferences: 'Præferencer', preferencesD: 'Husker indstillinger som sprog og muliggør funktioner som chat.', analytics: 'Statistik', analyticsD: 'Hjælper os med at forstå, hvordan besøgende bruger hjemmesiden, så vi kan forbedre den.', marketing: 'Marketing', marketingD: 'Bruges til at vise relevante annoncer og måle kampagner, her og på andre hjemmesider.', always: 'Altid aktiv', policy: 'Privatlivspolitik', oTitle: 'Dine privatlivsvalg', oBody: 'Vi bruger cookies til statistik og personaliserede annoncer. Du kan gøre indsigelse mod salg eller deling af dine personoplysninger.', ok: 'OK', optout: 'Gør indsigelse', gpc: 'Din browser sendte et Global Privacy Control-signal, så marketingcookies er slået fra.', settings: 'Cookie-indstillinger', cookies: 'Cookies', id: 'Dit samtykke-ID', name: 'Navn', provider: 'Udbyder', purpose: 'Formål', duration: 'Varighed', by: 'Samtykke via Gladnod', google: 'Vi deler data med Google for at tilpasse og måle annoncer.', googleL: 'Sådan bruger Google data', embed: 'Dette indhold kommer fra %h. Det kan bruge cookies og indlæses derfor kun med dit samtykke.', embedBtn: 'Tillad %c-cookies og indlæs' },
    uk: { title: 'Ми використовуємо cookies', body: 'Деякі cookies потрібні для роботи цього сайту. З вашої згоди ми також використовуємо cookies, щоб розуміти, як користуються сайтом, і показувати доречну рекламу. Ви можете змінити свій вибір будь-коли.', accept: 'Прийняти всі', reject: 'Відхилити всі', custom: 'Вибрати', save: 'Зберегти вибір', back: 'Назад', necessary: 'Необхідні', necessaryD: 'Потрібні для роботи сайту, наприклад щоб ви залишалися в обліковому записі і щоб запам’ятати цей вибір.', preferences: 'Налаштування', preferencesD: 'Запам’ятовують налаштування, як-от мову, і вмикають функції, як-от чат.', analytics: 'Аналітика', analyticsD: 'Допомагають нам зрозуміти, як відвідувачі користуються сайтом, щоб ми могли його покращувати.', marketing: 'Маркетинг', marketingD: 'Потрібні, щоб показувати доречну рекламу й вимірювати кампанії тут і на інших сайтах.', always: 'Завжди увімкнені', policy: 'Політика конфіденційності', oTitle: 'Ваші налаштування приватності', oBody: 'Ми використовуємо cookies для аналітики та персоналізованої реклами. Ви можете відмовитися від продажу або передачі ваших персональних даних.', ok: 'OK', optout: 'Відмовитися', gpc: 'Ваш браузер надіслав сигнал Global Privacy Control, тому маркетингові cookies вимкнено.', settings: 'Налаштування cookies', cookies: 'Cookies', id: 'Ваш ID згоди', name: 'Назва', provider: 'Постачальник', purpose: 'Мета', duration: 'Строк', by: 'Згода через Gladnod', google: 'Ми передаємо дані Google для персоналізації та вимірювання реклами.', googleL: 'Як Google використовує дані', embed: 'Цей вміст надходить з %h. Він може використовувати cookies, тому завантажиться лише з вашої згоди.', embedBtn: 'Дозволити cookies «%c» і завантажити' },
    ru: { title: 'Мы используем cookies', body: 'Некоторые cookies нужны для работы этого сайта. С вашего согласия мы также используем cookies, чтобы понимать, как используется сайт, и показывать подходящую рекламу. Вы можете изменить свой выбор в любое время.', accept: 'Принять все', reject: 'Отклонить все', custom: 'Выбрать', save: 'Сохранить выбор', back: 'Назад', necessary: 'Необходимые', necessaryD: 'Нужны для работы сайта, например чтобы вы оставались в аккаунте и чтобы запомнить этот выбор.', preferences: 'Настройки', preferencesD: 'Запоминают настройки, например язык, и включают функции, например чат.', analytics: 'Аналитика', analyticsD: 'Помогают нам понять, как посетители пользуются сайтом, чтобы мы могли его улучшать.', marketing: 'Маркетинг', marketingD: 'Нужны, чтобы показывать подходящую рекламу и измерять кампании здесь и на других сайтах.', always: 'Всегда включены', policy: 'Политика конфиденциальности', oTitle: 'Ваши настройки приватности', oBody: 'Мы используем cookies для аналитики и персонализированной рекламы. Вы можете отказаться от продажи или передачи ваших персональных данных.', ok: 'OK', optout: 'Отказаться', gpc: 'Ваш браузер отправил сигнал Global Privacy Control, поэтому маркетинговые cookies отключены.', settings: 'Настройки cookies', cookies: 'Cookies', id: 'Ваш ID согласия', name: 'Название', provider: 'Поставщик', purpose: 'Цель', duration: 'Срок', by: 'Согласие через Gladnod', google: 'Мы передаём данные Google для персонализации и измерения рекламы.', googleL: 'Как Google использует данные', embed: 'Этот контент загружается с %h. Он может использовать cookies, поэтому загрузится только с вашего согласия.', embedBtn: 'Разрешить cookies «%c» и загрузить' }
  };
  var CATS = ['preferences', 'analytics', 'marketing'];
  var SHORT = { preferences: 'p', analytics: 'a', marketing: 'm' };
  var COOKIE = 'gn_consent';
  // Automatic mode: opt-in where the law asks for consent before optional cookies (EU/EEA, UK,
  // Switzerland: GDPR, UK GDPR + PECR, ePrivacy; Brazil: LGPD), the opt-out notice elsewhere.
  var OPTIN_TZ = /^(Europe\/|Atlantic\/(Reykjavik|Canary|Madeira|Azores|Faroe|Faeroe)|Arctic\/Longyearbyen|Asia\/(Nicosia|Famagusta)|America\/(Sao_Paulo|Bahia|Fortaleza|Recife|Maceio|Belem|Araguaina|Santarem|Manaus|Cuiaba|Campo_Grande|Porto_Velho|Boa_Vista|Rio_Branco|Eirunepe|Noronha)|Brazil\/)/;

  var NOTICE_TZ = /^(America\/|US\/|Canada\/|Pacific\/Honolulu|Brazil\/)/;

  // The face is built with DOM calls, not innerHTML, so sites that enforce
  // Trusted Types (require-trusted-types-for 'script') can still show it.
  var FACE = [['circle', { cx: 20, cy: 20, r: 18, fill: '#FFD23F', stroke: 'currentColor', 'stroke-width': 2.5 }],
    ['path', { d: 'M11.5 17.5q3 -3.4 6 0M22.5 17.5q3 -3.4 6 0', fill: 'none', stroke: 'currentColor', 'stroke-width': 2.5, 'stroke-linecap': 'round' }],
    ['path', { d: 'M14 24.5q6 5.5 12 0', fill: 'none', stroke: 'currentColor', 'stroke-width': 2.5, 'stroke-linecap': 'round' }]];
  function faceSvg() {
    var NS = 'http://www.w3.org/2000/svg', svg = d.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 40 40'); svg.setAttribute('aria-hidden', 'true'); svg.setAttribute('focusable', 'false');
    FACE.forEach(function (p) { var e = d.createElementNS(NS, p[0]); for (var k in p[1]) e.setAttribute(k, p[1][k]); svg.appendChild(e); });
    return svg;
  }

  var CSS = [
    ':host{all:initial}',
    '*{box-sizing:border-box}',
    '[hidden]{display:none!important}',
    '.gn{--w:400px;--off:16px;--bw:1.5px;--dim:.45;--bg:#fff;--fg:#1F1D3A;--mu:#5D5A7A;--ln:#E4E1EE;--tr:#D9D6E6;font:var(--fs,15px)/1.5 var(--ff,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif);color:var(--fg);position:fixed;z-index:2147483000;-webkit-font-smoothing:antialiased}',
    '.gn.dark{--bg:#17162B;--fg:#F4F3FF;--mu:#B8B5D6;--ln:#2E2C4B;--tr:#3B395C}',
    '.gn.yolk{--bg:#FFD23F;--fg:#1D1A5C;--mu:#3F3B73;--ln:#1D1A5C;--tr:#E8B800}',
    '.gn.preview{position:absolute}',
    '.panel{background:var(--bg);border:var(--bw) solid var(--ln);border-radius:var(--r);box-shadow:var(--sh,0 18px 50px -12px rgba(29,26,92,.35));padding:20px;max-height:min(640px,calc(100vh - 32px));overflow:auto;animation:gn-in .35s cubic-bezier(.2,.9,.3,1.2)}',
    '.yolk .panel{border-width:2px;box-shadow:6px 6px 0 var(--fg)}',
    '.gn.cs .panel{box-shadow:var(--sh)}.gn.cb .panel{border-width:var(--bw)}',
    '.box{bottom:var(--off);width:min(var(--w),calc(100vw - 32px))}.box.left{left:var(--off)}.box.right{right:var(--off)}.box.top{top:var(--off);bottom:auto}',
    '.bar{left:0;right:0;bottom:0}.bar.top{top:0;bottom:auto}.bar .panel{border-radius:var(--r) var(--r) 0 0;border-bottom:0;padding:18px max(20px,calc((100% - 1080px)/2))}.bar.top .panel{border-radius:0 0 var(--r) var(--r);border-bottom:var(--bw) solid var(--ln);border-top:0}',
    '.bar .main{display:flex;gap:24px;align-items:center}.bar .txt{flex:1}.bar .btns{flex:none;margin-top:0}',
    '.modal{inset:0;display:grid;place-items:center;background:rgba(23,22,43,var(--dim));padding:16px}.modal .panel{width:min(var(--w),100%)}',
    '.head{display:flex;gap:12px;align-items:center;margin:0 0 6px}',
    '.face{width:36px;height:36px;flex:none;color:#1D1A5C;transform-origin:50% 85%}.face svg{width:100%;height:100%;display:block}',
    '.nod .face,.face:hover{animation:gn-nod .7s ease-in-out}',
    'h2{font:700 1.133em/1.3 inherit;margin:0;letter-spacing:-.01em}',
    'p{margin:0;color:var(--mu);font-size:.933em}',
    'a{color:inherit;text-underline-offset:2px}',
    '.btns{display:flex;flex-wrap:wrap;gap:8px;margin-top:16px}',
    'button{font:600 .933em/1 inherit;cursor:pointer;border-radius:calc(var(--r) * .6 + 4px);padding:11px 16px;border:1.5px solid var(--ac);min-height:42px;transition:transform .12s}',
    'button:active{transform:translateY(1px)}',
    'button:focus-visible,input:focus-visible,summary:focus-visible,a:focus-visible{outline:3px solid #FFB800;outline-offset:2px}',
    '.pri{background:var(--ac);color:var(--on)}',
    '.sec{background:transparent;color:var(--fg);border-color:var(--tr)}',
    '.gn.bo .pri{background:transparent;color:var(--ac)}',
    '.gn.ct .main,.gn.ct .txt,.gn.ct .head{text-align:center}.gn.ct .head,.gn.ct .btns{justify-content:center}.gn.ct .foot{justify-content:center}',
    '.gn.st .btns{flex-direction:column}.gn.st .btns button{width:100%}.gn.st.bar .main{display:block}.gn.st.bar .btns{margin-top:14px}',
    '.gn.na .panel{animation:none}',
    '.box .btns button,.modal .btns button{flex:1 1 auto}',
    '.cats{margin:14px 0 0;display:grid;gap:8px}',
    '.cat{border:1.5px solid var(--tr);border-radius:calc(var(--r) * .6 + 2px);padding:10px 12px}',
    '.row{display:flex;align-items:center;justify-content:space-between;gap:12px}',
    '.row label{font-weight:650;font-size:14px}',
    '.cat p{font-size:13px;margin-top:2px}',
    '.sw{appearance:none;-webkit-appearance:none;width:42px;height:24px;border-radius:99px;background:var(--tr);position:relative;cursor:pointer;flex:none;margin:0;transition:background .15s}',
    '.sw::after{content:"";position:absolute;top:3px;left:3px;width:18px;height:18px;border-radius:50%;background:#fff;box-shadow:0 1px 2px rgba(0,0,0,.25);transition:left .15s}',
    '.sw:checked{background:var(--ac)}.sw:checked::after{left:21px}.sw:disabled{opacity:.6;cursor:default}',
    '.on{font-size:12px;color:var(--mu)}',
    'details{margin-top:6px;font-size:12.5px;color:var(--mu)}summary{cursor:pointer}',
    'ul{margin:6px 0 0;padding-left:18px}li{margin:2px 0}code{font:12px ui-monospace,SFMono-Regular,Menlo,monospace}',
    '.gg{margin-top:6px;font-size:12.5px}',
    '.gpc{margin-top:10px;font-size:12.5px;padding:8px 10px;border-radius:8px;background:var(--tr);color:var(--fg)}',
    '.foot{margin-top:12px;display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;font-size:11.5px;color:var(--mu)}',
    '.foot a{color:var(--mu)}',
    '.cid{margin-top:14px;padding:9px 12px;border:1.5px dashed var(--tr);border-radius:calc(var(--r) * .6 + 2px);font-size:11.5px;color:var(--mu)}',
    '.cid code{display:block;margin-top:2px;font-size:12.5px;color:var(--fg);overflow-wrap:anywhere;user-select:all;-webkit-user-select:all}',
    '.reopen{position:fixed;bottom:16px;z-index:2147482999;width:46px;height:46px;padding:5px;border-radius:50%;background:#fff;border:2px solid #1D1A5C;color:#1D1A5C;box-shadow:3px 3px 0 #1D1A5C;display:grid;place-items:center}',
    '.reopen.left{left:16px}.reopen.right{right:16px}.reopen svg{width:32px;height:32px;transform-origin:50% 85%;animation:gn-nod-idle 8s ease-in-out 3s infinite}',
    '.reopen:hover svg,.reopen:focus-visible svg{animation:gn-nod .7s ease-in-out}',
    '@keyframes gn-in{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:none}}',
    '@keyframes gn-nod{0%,100%{transform:none}30%{transform:translateY(3px) rotate(-6deg) scaleY(.9)}60%{transform:translateY(-1px) rotate(3deg)}}',
    // The collapsed face nods once every 8s: the nod takes the first 0.7s, then it rests.
    '@keyframes gn-nod-idle{0%,9%,100%{transform:none}3%{transform:translateY(3px) rotate(-6deg) scaleY(.9)}6%{transform:translateY(-1px) rotate(3deg)}}',
    '@media (max-width:640px){.bar .main{display:block}.bar .btns{margin-top:14px}.btns button{flex:1 1 auto}.box{left:8px!important;right:8px!important;bottom:8px;width:auto}}',
    '@media (prefers-reduced-motion:reduce){.panel,.nod .face,.face:hover,.reopen svg,.reopen:hover svg,.reopen:focus-visible svg{animation:none}button{transition:none}}'
  ].join('\n');

  /* ---------- helpers ---------- */
  function el(tag, attrs, kids) {
    var e = d.createElement(tag);
    if (attrs) for (var k in attrs) {
      var v = attrs[k];
      if (v == null || v === false) continue;
      if (k === 'text') e.textContent = v;
      else if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2), v);
      else e.setAttribute(k, v === true ? '' : v);
    }
    (kids || []).forEach(function (c) { if (c) e.appendChild(typeof c === 'string' ? d.createTextNode(c) : c); });
    return e;
  }
  function face() { var f = el('span', { 'class': 'face' }); f.appendChild(faceSvg()); return f; }
  function rid() {
    var a = new Uint8Array(18); (w.crypto || w.msCrypto).getRandomValues(a);
    return btoa(String.fromCharCode.apply(null, a)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function onColor(hex) {
    var n = parseInt(hex.slice(1), 16), r = n >> 16 & 255, g = n >> 8 & 255, b = n & 255;
    var L = function (c) { c /= 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
    return 0.2126 * L(r) + 0.7152 * L(g) + 0.0722 * L(b) > 0.4 ? '#1D1A5C' : '#FFFFFF';
  }
  /* Optional look settings (colours, font, size, shadow, border, width, offset, ...). Unset = the theme's own look. */
  var FONTS = { serif: 'Georgia,"Times New Roman",serif', rounded: 'ui-rounded,"Nunito","Varela Round","Segoe UI",system-ui,sans-serif', mono: 'ui-monospace,SFMono-Regular,Menlo,Consolas,monospace' };
  function hex3(h) { var n = parseInt(h.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
  function mix(a, b, t) { var x = hex3(a), y = hex3(b); return '#' + [0, 1, 2].map(function (i) { return ('0' + Math.round(x[i] * (1 - t) + y[i] * t).toString(16)).slice(-2); }).join(''); }
  function look(root, cfg) {
    var st = root.style, c = root.classList;
    if (cfg.bg || cfg.fg) {
      var bg = cfg.bg || (c.contains('dark') ? '#17162B' : c.contains('yolk') ? '#FFD23F' : '#FFFFFF');
      var fg = cfg.fg || (cfg.bg ? onColor(cfg.bg) : (c.contains('dark') ? '#F4F3FF' : c.contains('yolk') ? '#1D1A5C' : '#1F1D3A'));
      st.setProperty('--bg', bg); st.setProperty('--fg', fg);
      st.setProperty('--mu', mix(fg, bg, .3)); st.setProperty('--ln', mix(fg, bg, .68)); st.setProperty('--tr', mix(fg, bg, .72));
    }
    if (FONTS[cfg.font]) st.setProperty('--ff', FONTS[cfg.font]);
    if (cfg.size && cfg.size !== 15) st.setProperty('--fs', cfg.size + 'px');
    if (cfg.shadow && cfg.shadow !== 'auto') { c.add('cs'); st.setProperty('--sh', cfg.shadow === 'none' ? 'none' : cfg.shadow === 'hard' ? '6px 6px 0 var(--fg)' : '0 12px 36px -10px rgba(0,0,0,.28)'); }
    if (cfg.border && cfg.border !== 'auto') { c.add('cb'); st.setProperty('--bw', { none: '0px', thin: '1px', thick: '3px' }[cfg.border]); }
    if (cfg.width) st.setProperty('--w', cfg.width + 'px'); else if (cfg.layout === 'modal') st.setProperty('--w', '520px');
    if (cfg.offset != null && cfg.offset !== 16) st.setProperty('--off', cfg.offset + 'px');
    if (cfg.dim != null && cfg.dim !== 45) st.setProperty('--dim', cfg.dim / 100);
    if (cfg.vpos === 'top' && cfg.layout !== 'modal') c.add('top');
    if (cfg.btn === 'outline') c.add('bo');
    if (cfg.stack) c.add('st');
    if (cfg.align === 'center') c.add('ct');
    if (cfg.anim === false) c.add('na');
  }
  function pickLang(cfg) {
    if (cfg.lang && cfg.lang !== 'auto' && T[cfg.lang]) return cfg.lang;
    var cands = [d.documentElement.lang].concat(navigator.languages || [navigator.language]);
    for (var i = 0; i < cands.length; i++) { var l = String(cands[i] || '').slice(0, 2).toLowerCase(); if (T[l]) return l; }
    return 'en';
  }
  /* Our own cookie policy page (/policy/<key>) opens in the language this banner is showing, not the browser's. */
  function policyHref(url, lang) {
    if (!/^https?:\/\/[^/?#]+\/policy\/[A-Za-z0-9_-]+$/.test(url)) return url;
    return url + '?lang=' + lang;
  }
  function resolveMode(cfg) {
    if (cfg.mode !== 'auto') return cfg.mode;
    var tz = '';
    try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) { /* old browser */ }
    if (!tz || OPTIN_TZ.test(tz)) return 'optin';
    // Optional: no banner outside Europe, Brazil and the Americas (the US and Canada have notice and opt-out laws).
    if (cfg.elsewhere === 'none' && !NOTICE_TZ.test(tz)) return 'none';
    return 'optout';
  }
  function strings(cfg, lang) {
    var s = {}, base = T[lang], o = (cfg.texts && cfg.texts[lang]) || {};
    for (var k in base) s[k] = base[k];
    if (o.title) s.title = o.title;
    if (o.body) s.body = o.body;
    if (o.oTitle) s.oTitle = o.oTitle;
    if (o.oBody) s.oBody = o.oBody;
    return s;
  }
  function enabledCats(cfg) { return CATS.filter(function (c) { return cfg.categories[c]; }); }

  /* ---------- UI (shared by live banner and dashboard preview) ---------- */
  function buildUI(cfg, opts) {
    var lang = opts.lang || pickLang(cfg), s = strings(cfg, lang), mode = opts.mode || resolveMode(cfg);
    var cats = enabledCats(cfg), state = opts.initial || {};
    var root = el('div', { 'class': 'gn ' + cfg.layout + ' ' + (cfg.layout === 'box' ? cfg.position : '') + ' ' + cfg.theme + (opts.preview ? ' preview' : ''), lang: lang });
    root.style.setProperty('--ac', cfg.accent);
    root.style.setProperty('--on', onColor(cfg.accent));
    root.style.setProperty('--r', cfg.radius + 'px');
    look(root, cfg);
    var panel = el('div', { 'class': 'panel', role: 'dialog', 'aria-modal': cfg.layout === 'modal' ? 'true' : null, 'aria-labelledby': 'gn-t', 'aria-describedby': 'gn-b' });
    root.appendChild(panel);

    function finish(choice) {
      root.classList.add('nod');
      opts.onChoice(choice);
    }
    function all(v) { var c = {}; cats.forEach(function (k) { c[k] = v; }); return c; }

    function footer() {
      var f = el('div', { 'class': 'foot' });
      if (cfg.policyUrl) f.appendChild(el('a', { href: policyHref(cfg.policyUrl, lang), target: '_blank', rel: 'noopener', text: s.policy }));
      if (cfg.badge) f.appendChild(el('a', { href: (cfg.home || 'https://gladnod.cc') + '/?ref=banner', target: '_blank', rel: 'noopener', text: s.by }));
      return f.childNodes.length ? f : null;
    }

    function mainView() {
      panel.textContent = '';
      var optout = mode === 'optout';
      var gpcOn = cfg.gpc && opts.gpc;
      var txt = el('div', { 'class': 'txt' }, [
        el('div', { 'class': 'head' }, [cfg.icon ? face() : null, el('h2', { id: 'gn-t', text: optout ? s.oTitle : s.title })]),
        el('p', { id: 'gn-b', text: optout ? s.oBody : s.body }),
        // Google's EU user consent policy: the first layer says that data goes to Google for ads, with a link to how Google uses it.
        cfg.google ? el('p', { 'class': 'gg' }, [s.google + ' ', el('a', { href: 'https://business.safety.google/privacy/', target: '_blank', rel: 'noopener', text: s.googleL })]) : null,
        gpcOn && optout ? el('p', { 'class': 'gpc', text: s.gpc }) : null
      ]);
      var btns = optout
        ? el('div', { 'class': 'btns' }, [
          el('button', { type: 'button', 'class': 'sec', text: s.custom, onclick: prefsView }),
          el('button', { type: 'button', 'class': 'pri', text: s.optout, 'data-gn-act': 'reject', onclick: function () { finish(all(false)); } }),
          el('button', { type: 'button', 'class': 'pri', text: s.ok, 'data-gn-act': 'accept', onclick: function () { var c = all(true); if (gpcOn) c.marketing = false; finish(c); } })
        ])
        : el('div', { 'class': 'btns' }, [
          el('button', { type: 'button', 'class': 'sec', text: s.custom, onclick: prefsView }),
          el('button', { type: 'button', 'class': 'pri', text: s.reject, 'data-gn-act': 'reject', onclick: function () { finish(all(false)); } }),
          el('button', { type: 'button', 'class': 'pri', text: s.accept, 'data-gn-act': 'accept', onclick: function () { finish(all(true)); } })
        ]);
      panel.appendChild(el('div', { 'class': 'main' }, [txt, btns]));
      var f = footer(); if (f) panel.appendChild(f);
      if (cfg.layout === 'modal' && !opts.preview) setTimeout(function () { btns.lastChild.focus(); }, 30);
    }

    function prefsView() {
      panel.textContent = '';
      var gpcOn = cfg.gpc && opts.gpc;
      var list = el('div', { 'class': 'cats' });
      var inputs = {};
      function cookiesFor(cat) {
        var cs = (cfg.cookies || []).filter(function (c) { return c[1] === cat; });
        if (!cs.length) return null;
        return el('details', null, [el('summary', { text: s.cookies + ' (' + cs.length + ')' }),
          el('ul', null, cs.map(function (c) { return el('li', null, [el('code', { text: c[0] }), c[2] ? ' ' + c[2] : '', c[3] ? '. ' + c[3] : '']); }))]);
      }
      list.appendChild(el('div', { 'class': 'cat' }, [
        el('div', { 'class': 'row' }, [el('label', { 'for': 'gn-necessary', text: s.necessary }),
          el('span', { 'class': 'on' }, [s.always + ' ', el('input', { type: 'checkbox', 'class': 'sw', id: 'gn-necessary', role: 'switch', checked: true, disabled: true })])]),
        el('p', { text: s.necessaryD }), cookiesFor('necessary')
      ]));
      cats.forEach(function (c) {
        var checked = state[c] !== undefined ? state[c] : (mode === 'optout' && !(c === 'marketing' && gpcOn));
        var inp = el('input', { type: 'checkbox', 'class': 'sw', id: 'gn-' + c, role: 'switch', 'data-gn-cat': c, checked: !!checked });
        inputs[c] = inp;
        list.appendChild(el('div', { 'class': 'cat' }, [
          el('div', { 'class': 'row' }, [el('label', { 'for': 'gn-' + c, text: s[c] }), inp]),
          el('p', { text: s[c + 'D'] }), cookiesFor(c)
        ]));
      });
      panel.appendChild(el('div', { 'class': 'head' }, [cfg.icon ? face() : null, el('h2', { id: 'gn-t', text: s.settings })]));
      panel.appendChild(list);
      if (gpcOn) panel.appendChild(el('p', { 'class': 'gpc', text: s.gpc }));
      panel.appendChild(el('div', { 'class': 'btns' }, [
        el('button', { type: 'button', 'class': 'sec', text: s.back, onclick: mainView }),
        el('button', { type: 'button', 'class': 'pri', text: s.reject, 'data-gn-act': 'reject', onclick: function () { finish(all(false)); } }),
        el('button', { type: 'button', 'class': 'pri', text: s.save, 'data-gn-act': 'save', onclick: function () {
          var c = {}; cats.forEach(function (k) { c[k] = inputs[k].checked; }); finish(c);
        } })
      ]));
      if (opts.consentId) panel.appendChild(el('div', { 'class': 'cid' }, [el('span', { text: s.id }), el('code', { text: opts.consentId })]));
      var f = footer(); if (f) panel.appendChild(f);
      var first = list.querySelector('input:not([disabled])'); if (first && !opts.preview) first.focus();
    }

    panel.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && panel.querySelector('.cats')) { e.preventDefault(); mainView(); }
      if (e.key === 'Tab' && cfg.layout === 'modal') {
        var f = panel.querySelectorAll('button,input:not([disabled]),a,summary');
        if (!f.length) return;
        if (e.shiftKey && (root.getRootNode().activeElement === f[0])) { e.preventDefault(); f[f.length - 1].focus(); }
        else if (!e.shiftKey && root.getRootNode().activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
      }
    });
    if (opts.view === 'prefs') prefsView(); else mainView();
    return { root: root, lang: lang, mode: mode, prefs: prefsView };
  }

  /* The site's own CSS (cfg.css) comes after ours, inside the banner's shadow root, so it styles the banner and nothing else. */
  function attachStyles(shadow, extra) {
    var text = CSS + (extra ? '\n' + extra : '');
    try {
      var sheet = new CSSStyleSheet(); sheet.replaceSync(text); shadow.adoptedStyleSheets = [sheet];
    } catch (e) {
      var st = shadow.querySelector('style.gn-css') || d.createElement('style');
      st.className = 'gn-css'; st.textContent = text;
      if (!st.parentNode) shadow.insertBefore(st, shadow.firstChild);
    }
  }

  /* ---------- Dashboard / landing preview ---------- */
  function preview(mount, cfg, opts) {
    opts = opts || {};
    var host = mount.querySelector(':scope > .gn-preview-host');
    if (!host) { host = d.createElement('div'); host.className = 'gn-preview-host'; mount.appendChild(host); }
    var shadow = host.shadowRoot || host.attachShadow({ mode: 'open' });
    if (host.__gnCss !== (cfg.css || '')) {
      host.__gnCss = cfg.css || '';
      attachStyles(shadow, cfg.css);
    }
    Array.prototype.slice.call(shadow.childNodes).forEach(function (n) { if (n.tagName !== 'STYLE') shadow.removeChild(n); });
    var ui = buildUI(cfg, { preview: true, lang: opts.lang, mode: opts.mode, gpc: opts.gpc, view: opts.view, onChoice: function (c) {
      if (opts.onChoice) opts.onChoice(c);
    } });
    shadow.appendChild(ui.root);
    return ui;
  }

  /* ---------- Live banner on the customer's site ---------- */
  /* How the banner was installed (plugin, GTM, npm...) and which site builder the page runs on.
     Sent with each answer so the operator can see which integrations are used. No visitor data. */
  var VIA = ['wordpress', 'gtm', 'npm', 'joomla', 'drupal', 'framer', 'webflow', 'shopify', 'snippet'];
  function installedVia() {
    if (typeof w.__gladnodGtm === 'function') return 'gtm';
    var v = (me && me.getAttribute && me.getAttribute('data-gn-via')) || w.__gladnodVia;
    if (VIA.indexOf(v) >= 0) return v;
    return 'snippet';
  }
  function platform() {
    try {
      var g = d.querySelector('meta[name="generator" i]');
      g = g ? (g.getAttribute('content') || '').toLowerCase() : '';
      var names = ['wordpress', 'joomla', 'drupal', 'ghost', 'framer', 'wix', 'squarespace', 'webflow', 'tilda', 'hubspot', 'shopify'];
      for (var i = 0; i < names.length; i++) if (g.indexOf(names[i]) >= 0) return names[i];
      var de = d.documentElement;
      if (de.getAttribute('data-wf-site')) return 'webflow';
      if (w.Shopify && w.Shopify.shop) return 'shopify';
      if (d.getElementById('allrecords') || w.tildaBrowserLang) return 'tilda';
      if (w.wixBiSession || w.wixEmbedsAPI) return 'wix';
      if (w.Static && w.Static.SQUARESPACE_CONTEXT) return 'squarespace';
      if (d.getElementById('__framer-badge-container') || w.__framer_importFromPackage) return 'framer';
      if (d.querySelector('link[href*="/wp-content/"],script[src*="/wp-content/"],script[src*="/wp-includes/"]')) return 'wordpress';
      if (d.getElementById('__next') || w.__NEXT_DATA__) return 'nextjs';
    } catch (e) { /* ignore */ }
    return 'other';
  }

  function readCookie() {
    // A host-only and a domain cookie can both exist (older versions, a changed site domain): the newest answer wins.
    var re = /(?:^|;\s*)gn_consent=([^;]+)/g, m, best = null;
    while ((m = re.exec(d.cookie))) {
      try { var v = JSON.parse(decodeURIComponent(m[1])); if (v && v.i && (!best || (+v.t || 0) > (+best.t || 0))) best = v; } catch (e) { /* skip */ }
    }
    return best;
  }

  function live(cfg) {
    var dl = w.dataLayer = w.dataLayer || [];
    function gtag() { dl.push(arguments); }
    var gpc = navigator.globalPrivacyControl === true;
    var mode = resolveMode(cfg);
    var cats = enabledCats(cfg);
    var stored = readCookie();
    if (stored && (stored.r !== cfg.rev)) stored = null;
    var current = null, listeners = [], ui = null, shadow = null, reopenBtn = null;

    function gcmState(c) {
      var g = function (v) { return v ? 'granted' : 'denied'; };
      return {
        ad_storage: g(c.marketing), ad_user_data: g(c.marketing), ad_personalization: g(c.marketing),
        analytics_storage: g(c.analytics), functionality_storage: g(c.preferences), personalization_storage: g(c.preferences), security_storage: 'granted'
      };
    }
    function defaults() {
      var c = {};
      cats.forEach(function (k) { c[k] = (mode === 'optout' || mode === 'none') && !(k === 'marketing' && gpc && cfg.gpc); });
      CATS.forEach(function (k) { if (c[k] === undefined) c[k] = false; });
      return c;
    }
    function fromStored(v) { var c = {}; CATS.forEach(function (k) { c[k] = !!(v.c && v.c[SHORT[k]]); }); return c; }

    /* Google Tag Manager template: it sets the Consent Mode defaults itself and gives us a callback
       for updates, so we don't send gtag('consent', ...) twice. */
    var gtm = typeof w.__gladnodGtm === 'function' ? w.__gladnodGtm : null;
    if (cfg.gcm && !gtm) {
      var def = gcmState(stored ? fromStored(stored) : defaults());
      def.wait_for_update = 500;
      gtag('consent', 'default', def);
      gtag('set', 'ads_data_redaction', true);
    }

    /* Microsoft: UET consent mode (Microsoft Advertising) and the Clarity Consent API v2. Same idea as Google:
       a default before the tags load, then an update when the visitor answers. Pushing to queues is harmless on
       sites without these tags. The Clarity stub matches Clarity's own snippet, which keeps it and replays its queue. */
    function msUet(kind, c) {
      var q = w.uetq = w.uetq || [];
      try { q.push('consent', kind, { ad_storage: c.marketing ? 'granted' : 'denied' }); } catch (e) { /* never break the host page */ }
    }
    function msClarity(c) {
      if (typeof w.clarity !== 'function') w.clarity = function () { (w.clarity.q = w.clarity.q || []).push(arguments); };
      try { w.clarity('consentv2', { ad_Storage: c.marketing ? 'granted' : 'denied', analytics_Storage: c.analytics ? 'granted' : 'denied' }); } catch (e) { /* never break the host page */ }
    }
    if (cfg.ms) {
      var msDef = stored ? fromStored(stored) : defaults();
      msUet('default', msDef);
      msClarity(msDef);
    }

    /* Optional: hold back known trackers (cfg.bl lists their script addresses by category) until the visitor
       allows the category. A held script is marked like one the site marked itself (type text/plain, data-gn),
       and activate() starts it later. Only external scripts are held: the stubs that the vendors' snippets
       define (fbq, hj, clarity...) keep running and queue their calls for when the real script arrives.
       Whatever goes wrong, the script is let through. */
    var heldLate = [];
    function holdBack() {
      var P = w.HTMLScriptElement && w.HTMLScriptElement.prototype, nativeSet = w.Element && w.Element.prototype.setAttribute;
      if (gtm || !cfg.bl || !cfg.bl.length || !P || !nativeSet || !w.MutationObserver || !w.URL) return;
      var sd = Object.getOwnPropertyDescriptor(P, 'src'), td = Object.getOwnPropertyDescriptor(P, 'type');
      if (!sd || !sd.set || !td || !td.set) return;
      var groups = cfg.bl.map(function (g) {
        return [g[0], g[1].map(function (p) { return new RegExp('^' + p.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '[^?#]*') + '$'); })];
      });
      function category(src) {
        try {
          var c = current || (stored ? fromStored(stored) : defaults());
          var u = new URL(String(src), d.baseURI);
          if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
          var key = u.hostname.toLowerCase() + u.pathname;
          for (var i = 0; i < groups.length; i++) {
            if (c[groups[i][0]]) continue;
            for (var j = 0; j < groups[i][1].length; j++) if (groups[i][1][j].test(key)) return groups[i][0];
          }
        } catch (e) { /* let it run */ }
        return null;
      }
      function skip(n) { return n.hasAttribute('data-gn') || n.hasAttribute('data-gn-allow'); }
      function mark(n, cat) {
        var t = n.getAttribute('type');
        if (t) nativeSet.call(n, 'data-gn-type', t);
        nativeSet.call(n, 'data-gn-auto', '1');
        nativeSet.call(n, 'data-gn', cat);
        nativeSet.call(n, 'type', 'text/plain');
      }
      function check(n) {
        if (!n.src || skip(n)) return;
        var cat = category(n.src);
        if (cat) mark(n, cat);
      }
      function scan(n) {
        if (n.nodeType !== 1) return;
        if (n.tagName === 'SCRIPT') return check(n);
        if (n.firstElementChild) { var ss = n.getElementsByTagName('script'); for (var i = 0; i < ss.length; i++) check(ss[i]); }
      }
      /* Scripts that the site's own code creates: decide before the browser reads the type, which happens when they are inserted. */
      Object.defineProperty(P, 'src', { configurable: true, enumerable: sd.enumerable, get: sd.get, set: function (v) {
        try { if (!skip(this)) { var cat = category(v); if (cat) mark(this, cat); } } catch (e) { /* let it run */ }
        sd.set.call(this, v);
      } });
      Object.defineProperty(P, 'type', { configurable: true, enumerable: td.enumerable, get: td.get, set: function (v) {
        try { if (this.getAttribute('data-gn-auto')) { nativeSet.call(this, 'data-gn-type', String(v)); return; } } catch (e) { /* let it run */ }
        td.set.call(this, v);
      } });
      Object.defineProperty(P, 'setAttribute', { configurable: true, writable: true, value: function (k, v) {
        try {
          var name = String(k).toLowerCase();
          if (name === 'src') { if (!skip(this)) { var cat = category(v); if (cat) mark(this, cat); } }
          else if (name === 'type' && this.getAttribute('data-gn-auto')) { nativeSet.call(this, 'data-gn-type', String(v)); return; }
        } catch (e) { /* let it run */ }
        return nativeSet.apply(this, arguments);
      } });
      var nativeSetNS = w.Element.prototype.setAttributeNS;
      if (nativeSetNS) Object.defineProperty(P, 'setAttributeNS', { configurable: true, writable: true, value: function (ns, k, v) {
        try {
          var name = String(k).toLowerCase();
          if (name === 'src' && !skip(this)) { var cat = category(v); if (cat) mark(this, cat); }
          else if (name === 'type' && this.getAttribute('data-gn-auto')) { nativeSet.call(this, 'data-gn-type', String(v)); return; }
        } catch (e) { /* let it run */ }
        return nativeSetNS.apply(this, arguments);
      } });
      /* Tracking pixels fired as plain images (new Image().src = ...) and iframes built from a srcdoc string that contains a held tracker.
         They are not fetched until the category is allowed; then the same address is set again. A 'load' event is sent at once so code that waits for the pixel carries on. */
      var gi = (cfg.bi || []).map(function (g) {
        return [g[0], g[1].map(function (p) { return new RegExp('^' + p.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '[^?#]*') + '$'); })];
      });
      function imgCat(src) {
        try {
          var c = current || (stored ? fromStored(stored) : defaults());
          var u = new URL(String(src), d.baseURI);
          if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
          var key = u.hostname.toLowerCase() + u.pathname;
          for (var i = 0; i < gi.length; i++) {
            if (c[gi[i][0]]) continue;
            for (var j = 0; j < gi[i][1].length; j++) if (gi[i][1][j].test(key)) return gi[i][0];
          }
        } catch (e) { /* let it run */ }
        return null;
      }
      function docCat(html) {
        try {
          var m = String(html).match(/(?:https?:)?\/\/[a-z0-9.-]+\.[a-z]{2,}\/[^\s"'<>\\)]*/gi) || [];
          for (var i = 0; i < m.length; i++) { var cat = category(m[i]); if (cat) return cat; }
        } catch (e) { /* let it run */ }
        return null;
      }
      function later(el, setter, v, cat) {
        heldLate.push({ el: el, set: setter, v: v, cat: cat });
        try { setTimeout(function () { try { el.dispatchEvent(new w.Event('load')); } catch (e) { /* ok */ } }, 0); } catch (e) { /* ok */ }
      }
      var I = w.HTMLImageElement && w.HTMLImageElement.prototype, isd = I && Object.getOwnPropertyDescriptor(I, 'src');
      if (gi.length && isd && isd.set) {
        Object.defineProperty(I, 'src', { configurable: true, enumerable: isd.enumerable, get: isd.get, set: function (v) {
          try { if (!skip(this)) { var cat = imgCat(v); if (cat) return later(this, function (x) { isd.set.call(this, x); }, v, cat); } } catch (e) { /* let it run */ }
          isd.set.call(this, v);
        } });
        Object.defineProperty(I, 'setAttribute', { configurable: true, writable: true, value: function (k, v) {
          try { if (String(k).toLowerCase() === 'src' && !skip(this)) { var cat = imgCat(v); if (cat) return later(this, function (x) { nativeSet.call(this, 'src', x); }, v, cat); } } catch (e) { /* let it run */ }
          return nativeSet.apply(this, arguments);
        } });
      }
      var F = w.HTMLIFrameElement && w.HTMLIFrameElement.prototype, fsd = F && Object.getOwnPropertyDescriptor(F, 'srcdoc');
      if (fsd && fsd.set) {
        Object.defineProperty(F, 'srcdoc', { configurable: true, enumerable: fsd.enumerable, get: fsd.get, set: function (v) {
          try { if (!skip(this)) { var cat = docCat(v); if (cat) return later(this, function (x) { fsd.set.call(this, x); }, v, cat); } } catch (e) { /* let it run */ }
          fsd.set.call(this, v);
        } });
        Object.defineProperty(F, 'setAttribute', { configurable: true, writable: true, value: function (k, v) {
          try { if (String(k).toLowerCase() === 'srcdoc' && !skip(this)) { var cat = docCat(v); if (cat) return later(this, function (x) { nativeSet.call(this, 'srcdoc', x); }, v, cat); } } catch (e) { /* let it run */ }
          return nativeSet.apply(this, arguments);
        } });
      }
      /* HTML fragments (Range.createContextualFragment) run their scripts when inserted, before an observer could see them. */
      var R = w.Range && w.Range.prototype, ccf = R && R.createContextualFragment;
      if (ccf) Object.defineProperty(R, 'createContextualFragment', { configurable: true, writable: true, value: function () {
        var f = ccf.apply(this, arguments);
        try { var ss = f.querySelectorAll('script'); for (var i = 0; i < ss.length; i++) check(ss[i]); } catch (e) { /* let it run */ }
        return f;
      } });
      /* Scripts written in the page's HTML. */
      new MutationObserver(function (ms) {
        try { for (var i = 0; i < ms.length; i++) for (var j = 0; j < ms[i].addedNodes.length; j++) scan(ms[i].addedNodes[j]); } catch (e) { /* let it run */ }
      }).observe(d.documentElement, { childList: true, subtree: true });
      d.addEventListener('beforescriptexecute', function (e) {
        try { var n = e.target; if (n && n.src && !skip(n)) { var cat = category(n.src); if (cat) { mark(n, cat); e.preventDefault(); } } } catch (x) { /* let it run */ }
      }, true);
      try {
        if ((me && (me.async || me.defer)) || d.readyState !== 'loading') {
          console.warn('Gladnod: trackers are held back only if they load after this script. Put the Gladnod snippet first in <head>, without async or defer.');
        }
      } catch (e) { /* no console */ }
    }
    try { holdBack(); } catch (e) { /* never break the host page */ }

    /* Activate scripts and iframes that the site marked with data-gn="<category>".
       Scripts start in page order: after an external script without async, the rest waits until it has loaded
       (or failed), so an inline script that uses a held library never runs before it. */
    var waiting = null;
    function allowed(cat, c) { return cat === 'necessary' || (CATS.indexOf(cat) >= 0 && c[cat] === true); }
    /* Only web addresses are loaded into a held embed: never javascript: or data:, which would run in the page's own origin. */
    function webUrl(v) {
      try { var u = new URL(String(v), d.baseURI); return (u.protocol === 'https:' || u.protocol === 'http:') ? u.href : null; } catch (e) { return null; }
    }
    function releaseLate(c) {
      var rest = [];
      for (var i = 0; i < heldLate.length; i++) {
        var h = heldLate[i];
        if (allowed(h.cat, c)) { try { h.set.call(h.el, h.v); } catch (e) { /* skip */ } } else rest.push(h);
      }
      heldLate = rest;
    }
    function activate(c) {
      try { releaseLate(c); } catch (e) { /* never break the host page */ }
      if (waiting) { waiting.c = c; return; }
      var nodes = d.querySelectorAll('script[type="text/plain"][data-gn],iframe[data-gn-src][data-gn],img[data-gn-src][data-gn]');
      for (var i = 0; i < nodes.length; i++) {
        var n = nodes[i], cat = n.getAttribute('data-gn');
        if (!allowed(cat, c)) continue;
        try {
          if (n.tagName === 'SCRIPT') {
            var s = d.createElement('script');
            for (var j = 0; j < n.attributes.length; j++) {
              var a = n.attributes[j];
              if (a.name === 'type' || a.name === 'data-gn' || a.name === 'data-gn-auto') continue;
              s.setAttribute(a.name === 'data-gn-type' ? 'type' : a.name, a.value);
            }
            if (n.nonce) s.nonce = n.nonce;
            if (!n.src) s.text = n.text;
            var ordered = n.src && !n.hasAttribute('async');
            if (ordered) {
              // Scripts added from code are async unless told otherwise; a tag from the page's HTML is not.
              s.async = false;
              var wt = waiting = { c: c };
              var go = function () { if (waiting !== wt) return; waiting = null; activate(wt.c); };
              s.addEventListener('load', go); s.addEventListener('error', go); setTimeout(go, 5000);
            }
            n.parentNode.replaceChild(s, n);
            if (ordered) return;
          } else {
            var src = webUrl(n.getAttribute('data-gn-src'));
            if (!src) continue;
            if (n.__gnPh) { if (n.__gnPh.parentNode) n.__gnPh.parentNode.removeChild(n.__gnPh); n.style.display = n.__gnDisp || ''; n.__gnPh = null; }
            n.setAttribute('src', src);
            n.removeAttribute('data-gn-src');
          }
        } catch (e) { /* one tag that cannot start must not stop the others */ }
      }
      try { placeholders(c); } catch (e) { /* never break the host page */ }
    }

    /* A held embed (iframe with data-gn-src) gets a placeholder of the same size that says where it comes from,
       with a button that allows its category and loads it. */
    var PH_CSS = ':host{all:initial;display:block;max-width:100%}' +
      '.ph{box-sizing:border-box;width:100%;height:100%;min-height:150px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;text-align:center;padding:16px;' +
      'background:#F4F3FF;border:1.5px dashed #C9C5DD;border-radius:12px;font:14px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:#1F1D3A}' +
      'p{margin:0;max-width:460px}button{font:600 14px/1 inherit;cursor:pointer;border-radius:10px;padding:11px 16px;min-height:42px;border:1.5px solid var(--ac);background:var(--ac);color:var(--on)}' +
      'button:focus-visible{outline:3px solid #FFB800;outline-offset:2px}';
    function placeholders(c) {
      var frames = d.querySelectorAll('iframe[data-gn-src][data-gn]');
      if (!frames.length) return;
      var s = strings(cfg, pickLang(cfg));
      for (var i = 0; i < frames.length; i++) (function (n) {
        var cat = n.getAttribute('data-gn');
        if (n.__gnPh || CATS.indexOf(cat) < 0 || allowed(cat, c) || !n.parentNode) return;
        var host = '';
        var src = webUrl(n.getAttribute('data-gn-src'));
        if (!src) return;
        host = new URL(src).hostname.replace(/^www\./, '');
        var wd = n.offsetWidth || parseInt(n.getAttribute('width'), 10) || 0, ht = n.offsetHeight || parseInt(n.getAttribute('height'), 10) || 0;
        var box = d.createElement('div');
        box.className = 'gladnod-embed';
        box.setAttribute('data-nosnippet', '');
        if (wd) box.style.width = wd + 'px';
        if (wd && ht) box.style.aspectRatio = wd + ' / ' + ht; else if (ht) box.style.height = ht + 'px';
        var sh = box.attachShadow({ mode: 'open' });
        var st = d.createElement('style'); st.textContent = PH_CSS; sh.appendChild(st);
        var label = pickLang(cfg) === 'de' ? s[cat] : s[cat].toLowerCase();
        var ph = el('div', { 'class': 'ph' }, [
          el('p', { text: s.embed.replace('%h', function () { return host; }) }),
          el('button', { type: 'button', text: s.embedBtn.replace('%c', function () { return label; }), onclick: function () {
            var next = {}; CATS.forEach(function (k) { next[k] = !!(current && current[k]); });
            next[cat] = true;
            save(next); apply(next, true); if (ui) { var r = ui.root; ui = null; if (r.parentNode) r.parentNode.removeChild(r); showReopen(); }
          } })
        ]);
        ph.style.setProperty('--ac', cfg.accent);
        ph.style.setProperty('--on', onColor(cfg.accent));
        sh.appendChild(ph);
        n.__gnDisp = n.style.display;
        n.style.display = 'none';
        n.__gnPh = box;
        n.parentNode.insertBefore(box, n);
      })(frames[i]);
    }

    function cookieNames() {
      return d.cookie.split(';').map(function (x) { return x.split('=')[0].trim(); }).filter(function (x) { return x && x !== COOKIE; }).slice(0, 40);
    }
    // Answers go to cfg.api with fetch. If the site's Content-Security-Policy blocks that
    // host, fetch fails and the answer is sent again as a script request to cfg.sapi, the
    // host this banner was loaded from, which the policy already allows.
    var viaScript = false, warned = false;
    function scriptBeacon(body) {
      if (!cfg.sapi) return;
      var s = d.createElement('script');
      s.async = true;
      s.src = cfg.sapi + '?d=' + encodeURIComponent(body);
      s.onload = function () { s.parentNode && s.parentNode.removeChild(s); };
      s.onerror = function () {
        s.parentNode && s.parentNode.removeChild(s);
        if (warned) return;
        warned = true;
        console.warn('Gladnod: this page could not save the visitor\'s answer. If your site sends a Content-Security-Policy header, allow ' + cfg.sapi.split('/api/')[0] + ' in script-src. See ' + (cfg.home || 'https://gladnod.cc') + '/docs#csp');
      };
      (d.head || d.documentElement).appendChild(s);
    }
    function beacon(payload) {
      try {
        var body = JSON.stringify(payload);
        if (viaScript || !w.fetch) return scriptBeacon(body);
        w.fetch(cfg.api, { method: 'POST', body: body, keepalive: true, mode: 'no-cors', credentials: 'omit', headers: { 'Content-Type': 'text/plain' } })
          .catch(function () { viaScript = true; scriptBeacon(body); });
      } catch (e) { /* never break the host page */ }
    }
    function rootDomain() {
      var h = location.hostname;
      return cfg.dom && (h === cfg.dom || h.slice(-cfg.dom.length - 1) === '.' + cfg.dom) ? cfg.dom : null;
    }
    function clearCookiesFor(lost) {
      var dom = rootDomain();
      var have = d.cookie.split(';').map(function (x) { return x.split('=')[0].trim(); }), gone = {};
      (cfg.cookies || []).forEach(function (ck) {
        if (lost.indexOf(ck[1]) < 0) return;
        if (ck[0].indexOf('*') < 0) { gone[ck[0]] = 1; return; }
        // Patterns such as _ga_* clear every cookie of that shape the browser holds.
        var re = new RegExp('^' + ck[0].replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '$');
        have.forEach(function (n) { if (re.test(n)) gone[n] = 1; });
      });
      for (var name in gone) {
        var base = name + '=; Max-Age=0; path=/';
        d.cookie = base;
        if (dom) d.cookie = base + '; domain=.' + dom;
      }
    }

    /* Shopify stores: pass the visitor's choice to Shopify's Customer Privacy API, so Shopify's own
       analytics and pixels follow it. Only called after the visitor has answered (now or on an earlier visit). */
    function shopify(c, onlyIfUnset) {
      var S = w.Shopify;
      if (!S || typeof S.loadFeatures !== 'function') return;
      try {
        S.loadFeatures([{ name: 'consent-tracking-api', version: '1.0' }], function (err) {
          var cp = w.Shopify && w.Shopify.customerPrivacy;
          if (err || !cp || typeof cp.setTrackingConsent !== 'function') return;
          if (onlyIfUnset && typeof cp.currentVisitorConsent === 'function') {
            var cur = cp.currentVisitorConsent() || {};
            if (cur.analytics || cur.marketing || cur.preferences) return;
          }
          cp.setTrackingConsent({ analytics: !!c.analytics, marketing: !!c.marketing, preferences: !!c.preferences }, function () {});
        });
      } catch (e) { /* never break the host page */ }
    }

    function emit() {
      var detail = { id: stored && stored.i, categories: { necessary: true, preferences: current.preferences, analytics: current.analytics, marketing: current.marketing } };
      dl.push({ event: 'gladnod_consent', gladnod: detail.categories });
      try { w.dispatchEvent(new CustomEvent('gladnod:consent', { detail: detail })); } catch (e) { /* IE */ }
      listeners.forEach(function (fn) { try { fn(detail); } catch (e) { /* listener error */ } });
    }

    function apply(c, isNew) {
      var prev = current;
      current = c;
      if (gtm) { try { gtm(gcmState(c)); } catch (e) { /* never break the host page */ } }
      else if (cfg.gcm) gtag('consent', 'update', gcmState(c));
      if (cfg.ms) { msUet('update', c); msClarity(c); }
      activate(c);
      emit();
      if (isNew && prev) {
        var lost = CATS.filter(function (k) { return prev[k] && !c[k]; });
        if (lost.length) { clearCookiesFor(lost); setTimeout(function () { location.reload(); }, 150); }
      }
    }

    function save(c) {
      var id = (stored && stored.i) || rid();
      var short = {}; CATS.forEach(function (k) { short[SHORT[k]] = c[k] ? 1 : 0; });
      stored = { i: id, r: cfg.rev, c: short, t: Date.now() };
      var dom = rootDomain();
      if (dom) d.cookie = COOKIE + '=; Max-Age=0; path=/'; // an older host-only copy would hide this answer
      d.cookie = COOKIE + '=' + encodeURIComponent(JSON.stringify(stored)) + '; Max-Age=' + (cfg.expiryDays * 86400) + '; path=/; SameSite=Lax' +
        (location.protocol === 'https:' ? '; Secure' : '') + (dom ? '; domain=' + dom : '');
      var lang = ui ? ui.lang : pickLang(cfg);
      shopify(c, false);
      beacon({ k: cfg.key, id: id, c: short, mode: mode === 'none' ? 'optout' : mode, lang: lang, h: cfg.hash, r: cfg.rev, u: location.pathname, hn: location.hostname, gpc: gpc ? 1 : 0, ck: cookieNames(), via: installedVia(), pf: platform() });
      // Report cookies that tracking scripts set after consent, so the dashboard learns them.
      if (c.analytics || c.marketing || c.preferences) {
        var before = cookieNames().join(',');
        setTimeout(function () { var after = cookieNames(); if (after.join(',') !== before) beacon({ k: cfg.key, id: id, o: 1, ck: after }); }, 8000);
      }
    }

    function mount() {
      if (shadow) return shadow;
      var host = d.createElement('div');
      host.id = 'gladnod';
      host.setAttribute('data-nosnippet', '');
      (d.body || d.documentElement).appendChild(host);
      shadow = host.attachShadow({ mode: 'open' });
      attachStyles(shadow, cfg.css);
      return shadow;
    }

    function close() {
      if (!ui) return;
      var r = ui.root; ui = null;
      setTimeout(function () { if (r.parentNode) r.parentNode.removeChild(r); showReopen(); }, 650);
    }

    function show(view) {
      mount();
      if (ui && ui.root.parentNode) ui.root.parentNode.removeChild(ui.root);
      if (reopenBtn) reopenBtn.hidden = true;
      ui = buildUI(cfg, {
        mode: mode === 'none' ? 'optout' : mode, gpc: gpc, view: view, consentId: stored && stored.i, initial: current || undefined,
        onChoice: function (c) { CATS.forEach(function (k) { if (c[k] === undefined) c[k] = false; }); save(c); apply(c, true); close(); }
      });
      shadow.appendChild(ui.root);
    }

    function showReopen() {
      if (!cfg.reopen) return;
      mount();
      if (!reopenBtn) {
        // US visitors get the label US laws use for this link ("Your privacy choices").
        var rs = strings(cfg, pickLang(cfg)), rl = mode === 'optout' ? rs.oTitle : rs.settings;
        reopenBtn = el('button', { type: 'button', 'class': 'reopen ' + (cfg.layout === 'box' && cfg.position === 'right' ? 'right' : 'left'),
          'aria-label': rl, title: rl, onclick: function () { show('prefs'); } });
        reopenBtn.appendChild(faceSvg());
        shadow.appendChild(reopenBtn);
      }
      reopenBtn.hidden = false;
    }

    function start() {
      if (stored) { apply(fromStored(stored), false); shopify(current, true); showReopen(); }
      // 'none': Automatic mode with no banner where the visitor is. Nothing is asked or logged; data-gn-open still opens the settings.
      else if (mode === 'none') apply(defaults(), false);
      else { current = defaults(); activate(current); show('main'); }
      d.addEventListener('click', function (e) {
        var t = e.target && e.target.closest && e.target.closest('[data-gn-open]');
        if (t) { e.preventDefault(); show('prefs'); }
      });
      // Link from the site's cookie policy page ("Open cookie settings on <site>"): https://site/#gladnod-settings
      function fromHash() { if (location.hash === '#gladnod-settings') show('prefs'); }
      fromHash();
      w.addEventListener('hashchange', fromHash);
      renderDeclaration();
    }

    function renderDeclaration() {
      var box = d.getElementById('gladnod-declaration');
      if (!box) return;
      var s = strings(cfg, pickLang(cfg));
      box.textContent = '';
      ['necessary'].concat(cats).forEach(function (cat) {
        var rows = (cfg.cookies || []).filter(function (c) { return c[1] === cat; });
        box.appendChild(el('h3', { 'class': 'gn-decl-h', text: s[cat] }));
        box.appendChild(el('p', { 'class': 'gn-decl-p', text: s[cat + 'D'] }));
        if (!rows.length) return;
        box.appendChild(el('table', { 'class': 'gn-decl' }, [
          el('thead', null, [el('tr', null, [s.name, s.provider, s.purpose, s.duration].map(function (h) { return el('th', { text: h }); }))]),
          el('tbody', null, rows.map(function (r) { return el('tr', null, [r[0], r[2], r[3], r[4]].map(function (v) { return el('td', { text: v || '' }); })); }))
        ]));
      });
      // Free plan: the same small credit as in the banner, under the table on the site's own cookie policy page.
      if (cfg.badge) box.appendChild(el('p', { 'class': 'gn-decl-by' }, [el('a', { href: (cfg.home || 'https://gladnod.cc') + '/?ref=declaration', text: s.by })]));
    }

    w.Gladnod = {
      core: true,
      open: function () { show('prefs'); },
      get: function () { return current ? { necessary: true, preferences: current.preferences, analytics: current.analytics, marketing: current.marketing } : null; },
      on: function (fn) { listeners.push(fn); if (stored && current) try { fn({ id: stored.i, categories: w.Gladnod.get() }); } catch (e) { /* listener error */ } },
      consentId: function () { return stored ? stored.i : null; },
      reset: function () { d.cookie = COOKIE + '=; Max-Age=0; path=/'; if (rootDomain()) d.cookie = COOKIE + '=; Max-Age=0; path=/; domain=' + rootDomain(); stored = null; show('main'); }
    };
    if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', start); else start();
    // Scripts added later (single-page apps) are activated too.
    var queued = false;
    if (w.MutationObserver) new MutationObserver(function () {
      if (!current || queued) return;
      queued = true;
      setTimeout(function () { queued = false; activate(current); }, 50);
    }).observe(d.documentElement, { childList: true, subtree: true });
  }

  var cfg = w.__gn_cfg;
  if (cfg) { try { delete w.__gn_cfg; } catch (e) { w.__gn_cfg = undefined; } live(cfg); }
  else w.GladnodPreview = { render: preview, langs: Object.keys(T), strings: T };
})(window, document);
