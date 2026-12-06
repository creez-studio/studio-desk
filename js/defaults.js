/* Studio Desk — default profile, service catalogue and hosting library.
   Everything here is only the starting point: it is copied into browser storage
   on first run and edited from the Profile / Services / Hosting screens. */

const DEFAULT_PROFILE = {
  name: '',
  studio: 'creeze studio',
  email: '',
  phone: '',
  location: '',
  website: '',
  upi: '',
  bank: '',
  bankNote: 'Account details on request',
  accountName: '',
  accountNo: '',
  ifsc: '',
  showAccount: false,
  gstin: '',
  prefix: 'CZ',
  validDays: 30,
  accent: '#e53935',
  logo: '',
  thanks: 'Thank you for working with me.'
};

const DEFAULT_CATALOG = {
  intro: 'I design and build clean, fast, hand-coded websites for creatives, architects and studios — from single-person portfolios to full firm websites with project archives and content-editing panels. Every site is fully responsive, deployed to a live URL, and built to present work professionally.',
  whatIBuild: [
    { title: 'Portfolio Websites', desc: 'For editors, photographers, designers and students. A focused personal site with a work gallery, profile and contact — built to bring in enquiries.' },
    { title: 'Architectural Showcase', desc: 'For architects and designers. Project-driven sites with detail pages for plans, renders, galleries and walkthrough videos, with filtering and lightbox viewing.' },
    { title: 'Studio / Firm Sites', desc: 'For firms, studios and agencies. Multi-page sites with team, services and a project archive, plus content-editing windows so staff can update work without code.' }
  ],
  packages: [
    {
      id: 'pk-essential', name: 'Essential', tagline: 'Individual portfolio', price: 8000,
      features: ['Up to 5 responsive pages', 'Custom dark or light theme', 'Work / portfolio gallery', 'Profile & contact form', 'WhatsApp, email & social links', 'GitHub Pages deployment', '2 rounds of revisions']
    },
    {
      id: 'pk-professional', name: 'Professional', tagline: 'Rich visual showcase', price: 10000,
      features: ['Up to 8 responsive pages', 'Project showcase with detail pages', 'Category filters + modal / lightbox', 'Image & video embeds', 'Enhanced UI animations', 'Basic SEO setup', '3 rounds of revisions']
    },
    {
      id: 'pk-studio', name: 'Studio / Firm', tagline: 'Firm / studio setup', price: 12000,
      features: ['8+ structured pages', 'Team, services & project archive', 'Content-editing panel (admin windows)', 'Enquiry workflow + map + careers', 'Performance & SEO optimised', 'Priority delivery support', '3 rounds of revisions']
    }
  ],
  rangeNote: 'All projects fall between ₹8,000 and ₹12,000 depending on scope and complexity. Final fee is fixed on confirmed scope.',
  /* mode: fixed = priced, included = shown as "Included", tbd = "Additional charge" (quoted later) */
  addons: [
    { id: 'ad-dummy', name: 'Dummy website', desc: 'created & delivered for your review first', price: 0, unit: '', mode: 'included' },
    { id: 'ad-mobileui', name: 'Mobile UI design', desc: 'separate app-style screens for phones', price: 3000, unit: '', mode: 'tbd' },
    { id: 'ad-page', name: 'Additional page', desc: 'beyond the package', price: 1000, unit: 'page', mode: 'fixed' },
    { id: 'ad-cms', name: 'Content-editing / CMS panel', desc: 'if not in your tier', price: 3000, unit: '', mode: 'fixed' },
    { id: 'ad-video', name: 'Video hosting / CDN setup', desc: 'for heavy reels or walkthroughs', price: 2000, unit: '', mode: 'fixed' },
    { id: 'ad-anim', name: 'Advanced animation / 3D', desc: 'interactive elements', price: 4000, unit: '', mode: 'fixed' },
    { id: 'ad-logo', name: 'Logo & brand identity', desc: 'logo, colours and type', price: 3000, unit: '', mode: 'fixed' },
    { id: 'ad-copy', name: 'Copywriting & content', desc: 'content preparation', price: 2000, unit: '', mode: 'fixed' },
    { id: 'ad-rev', name: 'Extra revision round', desc: 'beyond the included rounds', price: 500, unit: 'round', mode: 'fixed' },
    { id: 'ad-maint', name: 'Maintenance & updates', desc: 'monthly retainer', price: 1000, unit: 'month', mode: 'fixed' },
    { id: 'ad-setup', name: 'Domain & hosting setup', desc: 'on your own account', price: 0, unit: '', mode: 'included' }
  ],
  included: [
    'Fully responsive design — desktop, tablet & mobile.',
    'Hand-coded, performance-optimised frontend.',
    'Contact / enquiry form with WhatsApp, email & social actions.',
    'SSL / HTTPS where supported by the hosting.',
    'Git repository setup and live deployment.',
    'Cross-device and cross-browser testing.'
  ],
  notIncluded: [
    'Domain name — paid by client (registrar charges).',
    'Hosting / server — paid by client (server / hosting charges).',
    "Accounts are kept in the client's name; setup and configuration are handled by me."
  ],
  steps: [
    { title: 'Brief', desc: 'Content, photos, scope' },
    { title: 'Dummy website', desc: 'Created & delivered to you' },
    { title: 'Build & review', desc: 'Final site, up to 3 rounds' },
    { title: 'Launch', desc: 'Live on your domain, handover' }
  ],
  paymentTerms: [
    'Fixed project fee based on the chosen package and confirmed scope.',
    '50% advance to confirm and begin work · 50% on final handover and deployment.',
    'Domain and server charges are paid by the client before purchase / setup.',
    'Two to three revision rounds included per package; extra rounds are quoted separately.',
    'Any work outside the agreed scope is quoted separately.'
  ],
  splitPresets: [
    { name: '50 / 50', stages: [{ label: 'Advance to start', pct: 50 }, { label: 'On handover', pct: 50 }] },
    { name: '40 / 30 / 30', stages: [{ label: 'Advance to start', pct: 40 }, { label: 'On design approval', pct: 30 }, { label: 'On handover', pct: 30 }] },
    { name: '30 / 40 / 30', stages: [{ label: 'Advance to start', pct: 30 }, { label: 'On dummy website approval', pct: 40 }, { label: 'On handover', pct: 30 }] },
    { name: '100% upfront', stages: [{ label: 'Full payment', pct: 100 }] }
  ],
  /* stage: 'first' | 'last'  ·  timing: delivered 'before' or 'after' that payment */
  deliverables: [
    { name: 'Dummy website for review', stage: 'first', timing: 'before' },
    { name: 'Final design & full build', stage: 'first', timing: 'after' },
    { name: 'Review rounds on the final site', stage: 'last', timing: 'before' },
    { name: 'Live launch on your domain', stage: 'last', timing: 'after' },
    { name: 'Source code, logins & handover', stage: 'last', timing: 'after' }
  ]
};

const DEFAULT_HOSTING_LIBRARY = {
  plans: [
    { name: 'Cloudflare Pages', desc: 'Free SSL, fast in India, editor login included', monthly: 0, yearly: 0, renews: 0, unit: '', recommended: true, note: '' },
    { name: 'Hostinger Premium', desc: '', monthly: 149, yearly: 1788, renews: 449, unit: 'mo', recommended: false, note: '' },
    { name: 'Hostinger Business', desc: '', monthly: 249, yearly: 2988, renews: 649, unit: 'mo', recommended: false, note: '' },
    { name: 'Hostinger Cloud Startup', desc: '', monthly: 599, yearly: 7188, renews: 1599, unit: 'mo', recommended: false, note: '' }
  ],
  domainNote: '*₹1 offer needs a multi-year term. Prices + 18% GST.',
  hostingNote: 'Hostinger intro prices need a 48-month term paid upfront. Prices + 18% GST.',
  ownershipNote: "Domain and hosting are bought in the client's name, so you own them."
};

const PROJECT_STATUSES = ['Lead', 'Negotiating', 'Quoted', 'Dummy delivered', 'Advance paid', 'In progress', 'In review', 'Delivered', 'Completed', 'On hold', 'Cancelled'];
const PAY_METHODS = ['UPI', 'GPay', 'PhonePe', 'Paytm', 'Bank transfer', 'Cash', 'Cheque', 'Other'];
const LINK_KINDS = ['Dummy / preview', 'Live site', 'Editor panel', 'Repository', 'Design file', 'Drive / assets', 'Other'];
const UPDATE_KINDS = ['Milestone', 'Delivered', 'Client feedback', 'Payment', 'Message', 'Date change', 'Note'];
const CHANGE_STATUSES = ['Requested', 'In progress', 'Done', 'Declined'];

/* A new copy starts empty. If private/my-data.js is present (local use only) it supplies the first data. */
function seedData() {
  if (typeof privateSeedData === 'function') return privateSeedData();
  return {
    version: 1,
    profile: { ...DEFAULT_PROFILE },
    catalog: JSON.parse(JSON.stringify(DEFAULT_CATALOG)),
    hostingLibrary: JSON.parse(JSON.stringify(DEFAULT_HOSTING_LIBRARY)),
    clients: [],
    projects: []
  };
}

/* Message templates for WhatsApp / email. {words} are filled in per client; a "Label: {x}" line is dropped when x is empty.
   doc = file to attach · links = which saved links to include · wait = what the timer waits for · dueDays = days given to reply / pay */
const DEFAULT_TEMPLATES = [
  { id: 't-quote', name: 'Quotation', doc: 'quote', links: 'preview', wait: 'reply', dueDays: 5, subject: 'Quotation for {project} · {no}',
    text: 'Hi {client},\n\nThank you for the opportunity. Please find the quotation for {project} attached.\n\nTotal: {total}\n{links}\n\nPlease go through it and let me know by {due}. Once you confirm, I will share the advance details and start work.\n\n{myname}\n{studio}' },
  { id: 't-dummy', name: 'Dummy website for review', doc: 'none', links: 'preview', wait: 'reply', dueDays: 3, subject: 'Dummy website for review · {project}',
    text: 'Hi {client},\n\nThe dummy website for {project} is ready for your review:\n{links}\n\nPlease check it on your phone and laptop and send me your feedback by {due}. You can list all changes in one message.\n\n{myname}' },
  { id: 't-bill', name: 'Bill · payment request', doc: 'bill', links: 'none', wait: 'payment', dueDays: 7, subject: 'Bill for {stage} · {project}',
    text: 'Hi {client},\n\nPlease find the bill for {project} attached ({stage} · stage {stageno}).\n\nAmount: {amount}\nPlease pay by: {due}\nUPI: {upi}\n\n{plan}\n\n{deliverables}\n\nKindly share the payment screenshot or reference once done. Thank you!\n\n{myname}' },
  { id: 't-reminder', name: 'Payment reminder', doc: 'bill', links: 'none', wait: 'payment', dueDays: 3, subject: 'Payment reminder · {project}',
    text: 'Hi {client},\n\nA gentle reminder about the payment for {project} ({stage}).\n\nAmount pending: {amount}\nPlease pay by: {due}\nUPI: {upi}\n\n{plan}\n\nThe bill is attached again for reference. Please ignore this if you have already paid.\n\n{myname}' },
  { id: 't-received', name: 'Payment received · thank you', doc: 'bill', links: 'none', wait: '', dueDays: 0, subject: 'Payment received · {project}',
    text: 'Hi {client},\n\nReceived {lastpaid} on {lastpaiddate} for {project}. Thank you!\n\nBalance: {balance}\n\nThe updated bill is attached.\n\n{myname}' },
  { id: 't-delivery', name: 'Final delivery', doc: 'none', links: 'final', wait: 'reply', dueDays: 5, subject: '{project} is live',
    text: 'Hi {client},\n\n{project} is complete and live:\n{links}\n\n{deliverables}\n\nPlease check everything and let me know by {due} if anything needs a fix.\n\n{myname}' },
  { id: 't-invoice', name: 'Final invoice', doc: 'invoice', links: 'final', wait: 'payment', dueDays: 7, subject: 'Invoice · {project}',
    text: 'Hi {client},\n\nPlease find the final invoice for {project} attached.\n\nTotal: {total}\nReceived: {received}\nBalance: {balance}\n{links}\n\nThank you for working with me!\n\n{myname}\n{studio}' },
  { id: 't-hosting', name: 'Domain & hosting options', doc: 'hosting', links: 'none', wait: 'reply', dueDays: 3, subject: 'Domain & hosting options · {project}',
    text: 'Hi {client},\n\nPlease find the domain and hosting options for {project} attached. The recommended choice is marked.\n\nLet me know which one you prefer by {due}, so I can set it up.\n\n{myname}' },
  { id: 't-status', name: 'Live status link', doc: 'none', links: 'none', wait: '', dueDays: 0, subject: 'Your project status · {project}',
    text: 'Hi {client},\n\nHere is your live page for {project}:\n{statuslink}\n\nIt shows the work done, what comes next, delivery dates and payments, and it updates as the work moves. Save it to check anytime.\n\n{myname}' },
  { id: 't-extension', name: 'New date confirmed', doc: 'none', links: 'none', wait: '', dueDays: 0, subject: 'New date · {project}',
    text: 'Hi {client},\n\nAs discussed, the new date for {item} is {due}.\n\n{myname}' }
];
