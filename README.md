# Studio Desk

Quotations, bills, invoices and domain/hosting sheets for web-design clients, in a clean A4 layout.

**Open:** double-click `index.html` (Chrome, Edge or Safari). It needs an internet connection the first time for the font and the Excel library.

**Where data lives:** in this browser only. *Restore backup* moves it to another computer or browser.

## Automatic backups (My profile → Data & backup)
- **Select folder** (Chrome or Edge on a computer), and a backup is written there every 5 hours. The interval can be changed, and *Back up now* saves one at once.
- Files are named by date, day and time: `Studio-Desk-backup_2026-12-04_Friday_14-45-09.json`.
- Safari, Firefox and phones can't write into a chosen folder; backups go to **Downloads** instead.
- The timer runs **only while the app is open**. A backup that came due while it was closed is saved when you next open it.
- After reopening the browser it may ask for folder access again: click **Resume backups** (choose *Allow on every visit* if offered).
- Each browser and address (live site, local copy) has its own data and backup settings. Old backup files are never deleted by the app.

**Online copy:** the hosted page starts empty. Open *My profile → Restore backup* and choose your backup file. Data stays in that browser only and is never sent to GitHub.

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
- **WhatsApp** opens the chat with the text ready. **Email** opens Gmail or your email app.
- **The PDF:** on a phone, *Share PDF + text* sends the file and message together. On a computer, *Download PDF*, then drag the file into the chat or email (browsers can't attach files to these links).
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
