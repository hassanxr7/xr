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
- **Enquiries** from the quote and contact forms (with email notification).
- **Website & company**: phone, WhatsApp, addresses, registration numbers and tax PINs per company, photos, bios and full profiles of the CEO and directors, port photos (Images tab), date of the logo change, Google Search Console / Bing codes, Google Analytics, social media, texts.
- **Admin users** (admin / staff roles) and **activity log**.

Security: bcrypt passwords, CSRF tokens, login throttling, prepared SQL, `app/` and the database blocked from the web, uploads re-encoded.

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
  Dooro qofka ama qor magaciisa, dooro **darajadiisa** (CEO, Director …), geli taariikhaha, kadib **qor magaca saxiixaha**
  iyo darajadiisa. Riix **Write the letter** — warqadda oo dhan ayaa laguu qorayaa. Hubi qoraalka, beddel haddii aad rabto,
  kadib riix **Issue & print** → **Print / Save as PDF**. Waxaa ka dhiman oo keliya **saxiixa** iyo **shaabadda (stamp)**.
- Warqad kasta waxay leedahay lambar tixraac iyo **QR code**; qof walba wuxuu ku hubin karaa `libdexltd.com/verify`.
- **Shipments**: shixnad cusub → lambarka raadraaca (tracking) ayaa la sameynayaa; macmiilku wuxuu ku eegayaa `libdexltd.com/track`.
- **Website & company**: geli lambarka taleefanka, WhatsApp, ciwaannada, lambarada diiwaangelinta (Kenya, Itoobiya),
  sawirrada iyo taariikh-nololeedka CEO-ga iyo agaasimayaasha, sawirrada dekedaha, iyo koodhka Google Search Console.

**Rakibidda Hostinger**: eeg qaybta *Install on Hostinger* ee kor ku qoran (soo geli `libdex.zip` → Extract → fur libdexltd.com → buuxi foomka → tirtir galka `install`).
