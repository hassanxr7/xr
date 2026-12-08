THE GUARDIA — ADSENSE READINESS ADD-ON
======================================

WHAT IT CONTAINS
  admin/adsense.php        Dashboard page "AdSense readiness" (new file)
  app/adsense/             The add-on code, 27 original guides and 9 policy pages (new files)
  app/views/home.php       Home page: mission, featured articles, sections, latest, about the publisher
  app/views/article.php    Articles: category, author photo, published date, author box
  app/views/page.php       Static pages without a "Last updated" line
  app/views/list.php       Author pages with photo; empty listing pages are not indexed
  app/views/contact.php    Contact page: business name, email, response time, form, social links
  app/views/layout.php     Header/footer: white by default, Dark mode button, Studio link, owner line (BACK UP the old one first)
  assets/css/guardia-theme.css  The international newspaper look (loaded after site.css)
  app/views/_ticker.php    The red Breaking bar as a moving one-line ticker (home and article pages)
It does NOT replace layout, settings, Guardia Studio or Video protection files.

INSTALL (Hostinger)
  1. Back up first: hPanel -> Files -> Backups (or download public_html/app/storage/database.sqlite).
  2. File Manager -> public_html/app/views -> rename layout.php to layout.php.bak (to undo: rename it back).
  3. File Manager -> public_html -> Upload this zip -> right-click -> Extract here. Allow it to overwrite
     the four files in app/views/.
  4. Sign in to the dashboard and open:  https://theguardia.ca/admin/adsense.php
  5. Work through steps 1-7 on that page. Every step has an Undo button.

AFTER THE STEPS
  - Stories -> Waiting for review: read, fact-check and edit each guide, then publish it. Publish a few per day.
  - Press "Refresh links between guides" after publishing.
  - Google Search Console: verify the site, submit sitemap.xml.
  - AdSense -> Privacy & messaging: turn on the consent message for the EEA, UK and Switzerland.
  - When the checklist is all green and the articles are indexed (1-3 weeks), request a new AdSense review.
