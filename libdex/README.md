# Libdex Ltd — company website & admin panel (libdexltd.com)

A full company website for **Libdex Ltd** (import, export & logistics) with its group companies
**Libdex Merchants Ltd** (Kenya), **Libdex Import and Export Ltd** (Ethiopia) and the **iTrackzen**
GPS fleet-tracking brand (itrackzen.net), plus an admin panel to run the business and produce
official company letters.

Plain **PHP 8.1+ and SQLite**: it runs on Hostinger shared hosting as-is (no Composer, no MySQL).

→ [Hage Soomaali](#hage-soomaali)

## Public website

| Page | Address |
|---|---|
| Home (services, group, iTrackzen, leadership, FAQ) | `/` |
| About Libdex (facts, mission, vision, values, structure, countries) | `/about` |
| Leadership — CEO & Directors | `/leadership` |
| A profile page for each leader (linked in the footer) | `/leadership/hassan-mohamed-mohamud`, `/leadership/liban-mire-hashi`, `/leadership/ahmed-omar-nimale` |
| Our new logo (old logo → new logo) | `/brand` |
| News & guides (articles written in the admin, RSS feed) | `/news`, `/news/{article}`, `/feed.xml` |
| Shipping routes — China/Dubai → Kenya, Ethiopia, Somalia; Djibouti → Addis; Kenya → Ethiopia | `/shipping`, `/shipping/china-to-kenya` … |
| Careers (job openings with Google Jobs data, application form) | `/careers`, `/careers/{job}` |
| Partner with Libdex (partnership proposals) | `/partners` |
| Photo credits | `/photo-credits` |
| Services + 8 service pages | `/services`, `/services/import-services` … |
| Group companies | `/group` |
| Libdex Merchants Ltd — Kenya | `/kenya` |
| Libdex Import and Export Ltd — Ethiopia | `/ethiopia` |
| iTrackzen GPS fleet tracking | `/itrackzen` |
| Shipment tracking | `/track` |
| Request a quote / Contact | `/quote`, `/contact` |
| Verify a Libdex letter (QR code) | `/verify` |
| Privacy, Terms, Sitemap | `/privacy`, `/terms`, `/sitemap`, `/sitemap.xml` |

Leadership shown on the site: **Hassan Mohamed Mohamud** (CEO & Director), **Liban Mire Hashi** (Director),
**Ahmed Omar Nimale** (Director).

**Photos**: every photo place on the site (home background, Port of Mombasa, Port of Mogadishu, ship, containers, truck, warehouse, office)
can be filled with a real photograph in **Admin → Website & company → Images**. Licensed photos can also be bundled in
`assets/img/photos/` with `photos.json` (author, licence, source); they are credited automatically on the page and on `/photo-credits`.

**Port images**: the home page and the Kenya page show the Port of Mombasa and the Port of Mogadishu.
They are vector illustrations (`assets/img/ports/*.svg`, 3840×2160, sharp at any size and marked "Illustration"),
drawn by `app/tools/port_art.py`. To use real photos instead, upload them in **Admin → Website & company → Images**.

**SEO**: every page has its own title, description, canonical URL, Open Graph image and breadcrumbs.
Google gets structured data for the Organization (with alternate names "Libdex", "Libdex Group" …),
its two subsidiaries, the iTrackzen brand, the CEO and directors (each with a profile page), the WebSite (with tracking search),
services and FAQs, plus `sitemap.xml` (with image entries) and `robots.txt`. A consistent menu and footer help Google show
the main pages under the result (sitelinks) when someone searches "Libdex".

## Admin panel (`/admin/`)

- **Dashboard**: active shipments, deliveries, enquiries, letters, staff on leave, unpaid invoices, chart of shipments per month, setup checklist.
- **Shipments**: tracking numbers (e.g. `LDX26AB123456`), status updates shown to the customer on `/track`, truck numbers for iTrackzen.
- **Clients**, **Invoices / proforma invoices / quotations** (printable on letterhead).
- **Official letters** — answer a few questions and the full letter is written on the right company's letterhead
  with reference number, date and QR verification code. Only the **signature** and **stamp** are added by hand.
  You always type the name of the person who signs and choose their rank (CEO, Director, Managing Director …, or type any title).
  Types: leave approval, leave notice (e.g. "CEO on leave, X acting"), appointment, promotion, employment confirmation,
  experience certificate, warning, termination, acceptance of resignation, authorization (e.g. customs clearance),
  introduction, business invitation (visa), board resolution (signature lines for all three directors), internal memo, general letter.
  Issued letters are locked; they can be revoked, and anyone can check them at `/verify`.
- **Staff** register and **leave register** (filled automatically from leave letters).
- **Payslips** — monthly payslips on the company letterhead: earnings, deductions, net pay in figures and words, year-to-date totals, masked bank account, authorized signature, stamp space and a QR code. *Prepare a month* makes a draft for everyone on the payroll (from the salary on the staff record or last month's payslip); issued payslips can be verified at `/verify` by banks and embassies. Issued payslips can be **emailed** to staff (one by one or the whole month) as a private link `/doc/payslip/{token}` that the employee opens, prints or saves as PDF; the link can be stopped at any time. The **payroll register** (`admin/payroll-register.php`) prints the month on one A4 landscape sheet with totals per currency and Prepared / Checked / Approved signatures, and *Download CSV* (admins) gives the same list with full account numbers for the bank or accountant. The dashboard shows the month's payroll, and the employment confirmation letter takes the salary from the staff record.
- **Enquiries & partners**: quote requests, messages, partnership proposals and job applications in one inbox, filtered by type
  and "not answered yet". Open one and **reply by email straight from the admin** — ready answers for quotes, partnerships and
  applications, your signature, optional copy to yourself; every reply and internal note is kept in the conversation. CSV export.
- **News & guides**: write articles with headings, lists, links and pictures, Google preview and character counters, schedule or publish.
  Five starter guides are included (edit or delete them). Publishing notifies Bing & others instantly (IndexNow).
- **Careers**: open positions appear on `/careers` and in Google's job search; applications arrive in Enquiries.
- **Media library**: upload pictures for articles; copy a ready snippet into an article.
- **SEO centre**: search-readiness score with what is missing, article checks, "notify search engines" button, links to Search Console, Bing, Rich Results Test and PageSpeed.
- **Search** box at the top of every admin page (shipments, containers, clients, invoices, letters, staff, enquiries, articles) and CSV export of shipments, clients and invoices.
- **Website & company**: phone, WhatsApp, addresses, registration numbers and tax PINs per company, photos, bios and full profiles of the CEO and directors, all website photos (Images tab), company mailbox for replies (Email tab: Hostinger `smtp.hostinger.com`, port 465, SSL — the password is stored encrypted), date of the logo change, Google Search Console / Bing codes, Google Analytics, social media, texts.
- **Admin users** (admin / staff roles) and **activity log**.
- **Customer portal** (`/portal`, new in v1.2): in **Clients**, tick *Customer portal access* and click *Give access & email an invite*.
  The client signs in with a one-time link sent to their email (no password) and sees their shipments with the full history,
  the documents you mark as visible, and their invoices. Requests for a link give the same answer whether or not the address
  has an account, and are rate-limited.
- **Shipment documents** (v1.2): upload the bill of lading, packing list, customs entry, delivery note … (PDF, JPG, PNG, up to 10 MB)
  on the shipment page. Files are kept in `app/storage/docs`, outside the public web; each one is *Client sees it* or *Internal*.
- **Status emails** (v1.2): when you add a status update, tick *Email the client* — they get an email with the new status,
  location, note, ETA and a tracking button.
- **Email invoices** (v1.2): on an invoice, *Send by email* sends a secure link (`/doc/invoice/…`, not indexed by Google)
  that opens the invoice ready to print or save as PDF. The link can be copied or turned off.
- **Two-step sign-in** (v1.2): *Profile → Set up two-step sign-in*, scan the QR code with Google Authenticator,
  Microsoft Authenticator or Authy. An administrator can reset it for a user who lost their phone.
- **Backups** (v1.2, administrators): one compressed database backup every day (made the first time the admin is opened that day,
  no cron needed; 14 daily + 10 manual are kept), *Make a backup now*, download, and restore instructions.
- **Somali page** (`/so`, v1.2): the home page in Somali, linked to the English home page with `hreflang` and in the sitemap,
  so Google shows it to Somali-speaking searchers.

Security: bcrypt passwords, optional two-step sign-in (TOTP), CSRF tokens, login throttling, prepared SQL, `app/` and the database
blocked from the web, uploads re-encoded, documents served only after an access check, secrets (SMTP password, 2FA keys) encrypted.

## Install on Hostinger

1. hPanel → **Websites** → libdexltd.com → **Advanced → PHP Configuration** → PHP **8.2** or 8.3.
2. **Security → SSL**: make sure SSL is active (the site sends everyone to `https://libdexltd.com`).
3. **Files → File Manager → `public_html`**: back up and remove the old site files, upload **`libdex.zip`** and **Extract** it,
   so `index.php`, `.htaccess`, `admin/`, `app/`, `assets/` sit directly in `public_html/`.
4. Open **https://libdexltd.com** → the installer opens. Enter the address `https://libdexltd.com`, your name, email and a password → **Install now**.
5. Delete the **`install/`** folder in File Manager.
6. Sign in at **https://libdexltd.com/admin/** and complete the "Finish setting up" list (phone, registration numbers, addresses, photos).
7. **Google**: Admin → Website & company → *SEO & Google*: add the site in Google Search Console, paste the code, then submit
   `https://libdexltd.com/sitemap.xml`. Also create a Google Business Profile "Libdex Ltd" and link libdexltd.com from all social pages.

Local test: `php -S localhost:8000 router.php` inside this folder.

---

## Hage Soomaali

**Websaydhka** wuxuu muujinayaa Libdex Ltd, shirkadaha hoos yimaada — **Libdex Merchants Ltd** (Kenya) iyo
**Libdex Import and Export Ltd** (Itoobiya) — iyo **iTrackzen** (GPS fleet tracking, itrackzen.net, oo hoos timaada Kenya).
Bogga **Leadership** waxaa ku qoran: Hassan Mohamed Mohamud (CEO & Director), Liban Mire Hashi (Director), Ahmed Omar Nimale (Director).
Qof kasta wuxuu leeyahay **bog gaar ah** (tusaale `libdexltd.com/leadership/hassan-mohamed-mohamud`), waxaana xiriirkooda ku yaal footer-ka.
Bogga **`/brand`** ("Our new logo") wuxuu sharxayaa in Libdex ka guurtay logadii hore oo u guurtay logada cusub.
Sawirrada **dekedda Mombasa iyo Muqdisho** waa sawirro gacan-ku-sameys ah (vector, way fiican yihiin cabbir kasta oo 8K ah);
haddii aad haysato sawirro dhab ah, ku soo geli **Admin → Website & company → Images**.

**Admin panel-ka** (`libdexltd.com/admin/`):
- **Official letters → New letter**: dooro nooca warqadda (tusaale: *Leave approval letter* marka fasax la siinayo).
- **Payslips**: marka hore geli mushaharka bishii qof kasta (Staff → *Pay*). Kadib *Payslips → Prepare a month*, fur draft kasta, ku dar allowances/deductions, riix *Save & issue* oo daabac. Bangiga ama safaaraddu waxay ku xaqiijin karaan QR code-ka. Payslip la bixiyay: *Email to the employee* (mid mid) ama *Email to staff* (bisha oo dhan) — shaqaaluhu wuxuu helaa link gaar ah oo uu ku daabaco ama PDF ka dhigo. *Payroll register* = warqad A4 jiif ah oo bisha oo dhan iyo wadarta ku jirto (daabac + saxiix), *Download CSV* = faylka bangiga/xisaabiyaha. Warqadda *Employment confirmation*: marka aad shaqaale doorato mushaharka si toos ah ayuu u buuxsamaa.
  Dooro qofka ama qor magaciisa, dooro **darajadiisa** (CEO, Director …), geli taariikhaha, kadib **qor magaca saxiixaha**
  iyo darajadiisa. Riix **Write the letter** — warqadda oo dhan ayaa laguu qorayaa. Hubi qoraalka, beddel haddii aad rabto,
  kadib riix **Issue & print** → **Print / Save as PDF**. Waxaa ka dhiman oo keliya **saxiixa** iyo **shaabadda (stamp)**.
- Warqad kasta waxay leedahay lambar tixraac iyo **QR code**; qof walba wuxuu ku hubin karaa `libdexltd.com/verify`.
- **Shipments**: shixnad cusub → lambarka raadraaca (tracking) ayaa la sameynayaa; macmiilku wuxuu ku eegayaa `libdexltd.com/track`.
- **Website & company**: geli lambarka taleefanka, WhatsApp, ciwaannada, lambarada diiwaangelinta (Kenya, Itoobiya),
  sawirrada iyo taariikh-nololeedka CEO-ga iyo agaasimayaasha, sawirrada dekedaha, iyo koodhka Google Search Console.

**Cusub (v1.1)**:
- **Partners** (`libdexltd.com/partners`): shirkadaha doonaya inay la shaqeeyaan Libdex (heshiis, wakaalad, maalgashi) halkan ayay ka soo diraan. Fariintu waxay si toos ah ugu dhacdaa **Admin → Enquiries & partners**.
- Fariin kasta (quote, partner, codsi shaqo) waxaad uga **jawaabi kartaa admin-ka**; jawaabtu waxay si toos ah ugu dhacdaa email-ka qofka. Marka hore geli sanduuqa email-ka shirkadda: **Website & company → Email** (Hostinger: `smtp.hostinger.com`, 465, SSL), kadib riix *Save and send me a test email*.
- **News & guides**: qor maqaallo — waa habka ugu xooggan ee Google uu kuugu keeno macaamiil.
- **Careers**: shaqooyin bannaan ku dhaji; codsiyadu waxay yimaadaan Enquiries.
- **Images**: ku soo geli sawirro dhab ah (dekedaha, gawaarida, xafiiska) — meel kasta oo website-ka ah.
- **SEO centre**: wuxuu ku tusayaa waxa ka dhiman si Libdex Google ugu soo baxdo.

**Cusub (v1.2)**:
- **Bogga macaamiisha** (`libdexltd.com/portal`): **Clients** → fur macmiilka → calaamadee *Customer portal access* → riix
  *Give access & email an invite*. Macmiilku wuxuu helayaa email leh link uu ku galo (password ma jiro). Wuxuu arkayaa
  shixnadihiisa, taariikhda shixnad kasta, dukumentiyada iyo qaansheegyadiisa.
- **Dukumentiyada shixnadda**: bogga shixnadda → *Documents* → soo geli bill of lading, packing list, iwm. (PDF/JPG/PNG).
  *Client sees it* = macmiilka ayaa arka; *Internal* = shaqaalaha oo keliya.
- **Email marka status-ku isbeddelo**: marka aad ku darto *status update*, calaamadee *Email the client* — macmiilka ayaa email helaya.
- **Qaansheeg email ku dir**: bogga invoice-ka → *Send by email*. Macmiilku wuxuu helayaa link ammaan ah oo uu ku arko, daabaco ama PDF ka dhigto.
- **Ammaanka (two-step sign-in)**: *Profile* → *Set up two-step sign-in* → ku sawir QR code-ka app-ka Google Authenticator.
  Markaas kadib gelitaanka admin-ka wuxuu u baahan yahay password + code 6 god ah oo telefoonka ka yimaada.
- **Backups**: maalin kasta si toos ah ayaa kaydka xogta (database) loo sameeyaa; **Admin → Backups** ka soo dejiso.
- **Bogga Af-Soomaaliga** (`libdexltd.com/so`): Google wuxuu u muujinayaa dadka Soomaaliga ku raadiya.

**Rakibidda Hostinger**: eeg qaybta *Install on Hostinger* ee kor ku qoran (soo geli `libdex.zip` → Extract → fur libdexltd.com → buuxi foomka → tirtir galka `install`).
