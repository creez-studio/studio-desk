# Studio Desk

Quotations, bills, invoices and domain/hosting sheets for web-design clients, in a clean A4 layout.

**Open:** double-click `index.html` (Chrome, Edge or Safari). It needs an internet connection the first time for the font and the Excel library.

**Where data lives:** in your browser and, when you are signed in, in your online account, so every device shows the same projects. Without signing in (local copy only) it stays in that browser.

## Sign-in & sync
- **Admin (you):** the first account is created from a private one-time setup link. Later, sign in on any phone or computer with your **name or email** and password.
- The first signed-in device that has data uploads it. An empty device downloads it. If both have different data, the app asks which copy to keep, and the replaced copy can be downloaded under *My profile → Account & sync*.
- Changes sync a few seconds after you make them. Offline changes are sent when the connection returns.
- **Sign out** removes the data from that device; it stays in your account.
- **Passwords** are never stored as typed. There is no email reset: change it under *My profile* while signed in.

## Live status link (one per project)
- Project → *Tracking & payments* → **Client status link** → *Create status link*, then Copy or WhatsApp it. The message template *Live status link* uses `{statuslink}`.
- The client opens it with **no sign-in** and sees a live visual page: work and payment progress rings, the stage journey, a schedule line (start → today → delivery), a timeline of what is done and coming, payments per stage, deliveries with late days, and every delay or new date.
- It shows only that project. Private notes, messages, reviews and the reason for a date change are never shown. It refreshes on its own.
- Anyone with the link can open it. **New link** stops the old one; **Turn off** stops it completely.

## Client logins
- *Clients* → pick a client → **Create invite link**, then Copy or WhatsApp. The link works once and expires in 14 days.
- The client creates an account and sees **only their own** projects: quotation, bills, invoice, payments, progress and links. They can view and download, not edit.
- They never see other clients, your private notes, messages or reviews. Repository and file links appear only once the project is paid in full.
- Untick *Show this project in the client's own login* to hide a project. Projects still marked *Lead* are never shown.
- **Remove access** signs the client out. A new invite replaces their old login.

## Automatic backups (My profile → Data & backup)
- **Select folder** (Chrome or Edge on a computer), and a backup is written there every 5 hours. The interval can be changed, and *Back up now* saves one at once.
- Files are named by date, day and time: `Studio-Desk-backup_2026-12-04_Friday_14-45-09.json`.
- Safari, Firefox and phones can't write into a chosen folder; backups go to **Downloads** instead.
- The timer runs **only while the app is open**. A backup that came due while it was closed is saved when you next open it.
- After reopening the browser it may ask for folder access again: click **Resume backups** (choose *Allow on every visit* if offered).
- Each browser and address (live site, local copy) has its own data and backup settings. Old backup files are never deleted by the app.

**Moving existing data in:** sign in, open *My profile → Restore backup* and choose your backup file. It syncs to your account. Nothing is ever sent to GitHub.

## Apps (Mac, Android, Windows)
The apps open the same online Studio Desk in their own window, so every website update reaches them without reinstalling. Sign in once; projects sync with every device.
- **Mac:** `apps/mac/build.sh` → `dist/Four Fold.dmg`. Open it and drag Four Fold to Applications (then delete the old Studio Desk app; your sign-in carries over). PDFs and backups save to Downloads; Print opens the Mac print dialog (PDF → Save as PDF).
- **Android:** `VERSION_CODE=3 VERSION_NAME=1.2 apps/android/build.sh` → `dist/Four-Fold.apk` (Android 10 or later; raise the numbers for each new build). Files save to Downloads/Four Fold; *Share PDF + text* opens the phone's share sheet. The signing key is in `private/`: keep it, because updates must use the same key.
- **Windows:** built by GitHub Actions (*Build Windows app*) → artifact *Four-Fold-Windows* (`StudioDesk.exe`, shown as Four Fold). Needs Windows 10 or 11.
- Without the apps, the site can also be installed from the browser: Chrome/Edge → *Install Four Fold*, iPhone Safari → Share → *Add to Home Screen*.

## Every new client
1. **+ New project**: add or pick the client, tick a package and extra work, choose the payment split.
2. The **quotation** is ready on the right. Edit lines, or switch Pricing to *Type the final amount*. Click **Save PDF**.
3. **Domain & hosting**: *Copy AI prompt* and *Download Excel template*, then give both to ChatGPT or Claude. *Import Excel* with what they return. The list becomes page 2 of the quotation.
4. **Advance received**: in *Tracking & payments*, click *Record payment*. Under Deliverables, set each item to *Before payment* or *After payment*, then open the **Bill** tab and click Save PDF.
5. **Handover**: record the last payment and print the **Invoice**.

## Tracking & money
- **Project → Tracking & payments:**
  - progress steps (click to set the status)
  - links (dummy, live site, editor panel, repository)
  - payments received (part payments are fine)
  - stage due dates
  - stage-by-stage updates
  - changes and revision rounds, with extra charges you can add to the bill
  - client reviews
  - private notes
- **Payments fill the stages in order.** A ₹1,000 payment against a ₹5,500 stage shows "₹1,000 of ₹5,500" with ₹4,500 still due.
- **Money page:**
  - earnings per month and per year
  - pending and overdue amounts
  - how many days after the due date each payment arrived
- **Pending** counts only work that has started, meaning an advance was paid or the build is under way. Quoted projects are shown separately as "in discussion / quoted".

## Messages (WhatsApp & email)
- **Send message** on a project (or **Send** next to Save PDF) writes the message from a template: client name, amount, pay-by date, UPI, links and the stage's work are filled in. Edit the text freely.
- **WhatsApp** opens the chat with the text ready. In the Mac, Android and Windows apps it opens the WhatsApp app directly, with no browser page. **Email** sends from your Gmail once it is connected (see below), or opens your email app.
- **Send later:** pick a date and time in the send window.
  - **Email** goes out from your Gmail at that time by itself, with the PDF attached, even when all your devices are off (the server checks every 5 minutes, and tries a failed email 3 times).
  - **WhatsApp** can't be sent by an app on its own, so you get a reminder at that time (a notification in the Mac and Android apps, a bar inside Studio Desk elsewhere). Tap it and the chat opens with the message ready; you press send.
  - Everything waiting is listed under **Scheduled** on the Messages page, where you can cancel it. The timer starts when the message actually goes.
- **Connect Gmail** (My profile → Email from your Gmail): turn on 2-Step Verification, create an app password at myaccount.google.com/apppasswords, and paste it in. It is stored encrypted on your server and only used to send. Cancel it any time on the same Google page.
- **The PDF:** emails sent through Gmail attach it automatically. On Android, *Share PDF + text* puts the file and message straight into the client's WhatsApp chat. In the Mac app, *Share* opens the chat with the text and copies the PDF, so ⌘V attaches it. On a computer, *Download PDF*, then drag the file into the chat or email (browsers can't attach files to these links).
- Nothing is sent without you pressing send. Every message is logged with its date, and a **timer** runs to its reply-by or pay-by date.
- **Follow up** sends a reminder. **Change date** records an extension (who asked, why, old → new date) and restarts the timer.
- Deliverables have their own **submission dates**. Timers for everything show on the Dashboard and the **Messages** page, where you can also edit the templates.
- Add each client's **WhatsApp number** in Clients (if empty, Phone is used; 10-digit numbers get +91).

## Saving PDFs
In the print dialog choose **Save as PDF**, paper **A4**, margins **None**, and turn on **Background graphics**.

## Excel format
- **Domains**: Domain · Status · First Year · Per Year After · Registrar · Recommended · Note
- **Hosting**: Plan · Description · Monthly · Yearly · Renews At · Renew Unit · Recommended · Note
- **Notes**: Section (Domain / Hosting / Ownership) · Note

Prices are plain numbers. Text such as `1*` or `≈ 199` is kept as written. `Recommended` = Yes.

## Files
- `js/defaults.js`: starting packages, add-ons and hosting plans
- `private/` (not uploaded): personal profile, client data and backups
- `js/core.js`: storage and all money maths
- `js/docs.js`: the A4 document layouts
- `js/hosting.js`: Excel import/export and the AI prompt
- `js/app.js`: the screens
- `js/cloud.js`: sign-in, sync and the client view
- `js/schedule.js`: sending through Gmail, Send later, WhatsApp reminders
- `js/native.js`: what the Mac and Android apps add (saving, printing, sharing, notifications)
- `js/config.js`: address of the sync server
- `server/`: the Cloudflare Worker and database tables. Secrets (`PEPPER`, `SETUP_CODE`) are set in Cloudflare, never in this repository.
