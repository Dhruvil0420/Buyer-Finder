import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import mongoose from 'mongoose';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

import connectDB from '../config/db.js';
import Buyer from '../models/Buyer.js';
import Lead from '../models/Lead.js';
import Template from '../models/Template.js';
import Campaign from '../models/Campaign.js';
import EmailLog from '../models/EmailLog.js';

function daysAgo(days, hour = 10) {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - days);
  d.setUTCHours(hour, 15, 0, 0);
  return d;
}

function daysAhead(days, hour = 9) {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + days);
  d.setUTCHours(hour, 0, 0, 0);
  return d;
}

const SEED_BUYERS = [
  { name: 'Elena Vance', email: 'elena@sedonasound.example', company: 'Sedona Sound Sanctuary', role: 'Founder & Buyer', status: 'qualified', notes: 'Interested in 7-chakra hand-hammered sets (MOQ 25 sets).' },
  { name: 'Marcus Chen', email: 'marcus@harmoniawellness.example', company: 'Harmonia Wellness Co.', role: 'Procurement Lead', status: 'replied', notes: 'Requested FOB pricing and shipping timeline to Seattle.' },
  { name: 'Priya Nair', email: 'priya@lotusmarket.example', company: 'Lotus Living Market', role: 'Category Manager', status: 'qualified', notes: 'Carries home ritual goods in 6 California locations.' },
  { name: 'Liam Gallagher', email: 'liam@celticsound.example', company: 'Celtic Sound Studio', role: 'Director', status: 'contacted', notes: 'Sent catalog PDF; awaiting feedback.' },
  { name: 'Sophia Müller', email: 'sophia@klangraum-berlin.example', company: 'Klangraum Berlin', role: 'Managing Partner', status: 'replied', notes: 'Wants custom engraved bronze bowls for workshops.' },
  { name: 'Noah Bennett', email: 'noah@austinzen.example', company: 'Austin Zen Supply', role: 'Owner', status: 'new', notes: 'Strong Google reviews, 2 retail stores in Texas.' },
  { name: 'Aoi Takahashi', email: 'aoi@kyotoresonance.example', company: 'Kyoto Resonance Gallery', role: 'Curator', status: 'qualified', notes: 'Prefers artisan antique-finish full moon bowls.' },
  { name: 'Chloe Dubois', email: 'chloe@maisonzen-lyon.example', company: 'Maison Zen Lyon', role: 'Head Buyer', status: 'contacted', notes: 'Follow up scheduled after trade show.' },
  { name: 'Oliver Wright', email: 'oliver@melbournemindful.example', company: 'Melbourne Mindful Gifts', role: 'Merchandising Lead', status: 'new', notes: 'Expanding into acoustic meditation tools.' },
  { name: 'Hannah Brooks', email: 'hannah@boulderstillness.example', company: 'Boulder Stillness Collective', role: 'Studio Lead', status: 'replied', notes: 'Buying monthly starter kits for sound bath trainees.' },
  { name: 'David Kim', email: 'david@pacificretreats.example', company: 'Pacific Retreats Supply', role: 'Vendor Manager', status: 'contacted', notes: 'Outfits boutique retreat centers across Oregon.' },
  { name: 'Grace Taylor', email: 'grace@oldshop.example', company: 'Old Shop Imports', role: 'Owner', status: 'archived', notes: 'Closed storefront earlier this year.' },
];

const SEED_LEADS = [
  { name: 'Elena Vance', company: 'Sedona Sound Sanctuary', email: 'elena@sedonasound.example', phone: '+1 928 555 0141', website: 'https://sedonasound.example', city: 'Sedona', state: 'AZ', country: 'United States', source: 'google_places', type: 'business', emailStatus: 'valid', contacted: true, contactedAt: daysAgo(5) },
  { name: 'Noah Bennett', company: 'Austin Zen Supply', email: 'noah@austinzen.example', phone: '+1 512 555 0192', website: 'https://austinzen.example', city: 'Austin', state: 'TX', country: 'United States', source: 'google_places', type: 'business', emailStatus: 'valid', contacted: false },
  { name: 'Maya Lin', company: 'Bay Area Sound Baths', email: 'maya@bayareasound.example', phone: '+1 415 555 0134', website: 'https://bayareasound.example', city: 'San Francisco', state: 'CA', country: 'United States', source: 'google_places', type: 'business', emailStatus: 'valid', contacted: false },
  { name: 'Jordan Morales', company: 'Desert Frequency Studio', email: 'jordan@desertfreq.example', phone: '+1 602 555 0175', website: 'https://desertfreq.example', city: 'Phoenix', state: 'AZ', country: 'United States', source: 'google_places', type: 'business', emailStatus: 'valid', contacted: false },
  { name: 'Hannah Brooks', company: 'Boulder Stillness Collective', email: 'hannah@boulderstillness.example', phone: '+1 303 555 0188', website: 'https://boulderstillness.example', city: 'Boulder', state: 'CO', country: 'United States', source: 'referral', type: 'business', emailStatus: 'valid', contacted: true, contactedAt: daysAgo(4) },
  { name: 'Ethan Parker', company: 'Cascade Holistic Goods', email: 'ethan@cascadeholistic.example', phone: '+1 206 555 0162', website: 'https://cascadeholistic.example', city: 'Seattle', state: 'WA', country: 'United States', source: 'csv', type: 'business', emailStatus: 'valid', contacted: false },
  { name: 'Aria Patel', company: 'Surya Yoga & Wellness', email: 'aria@suryayoga.example', phone: '+1 312 555 0120', website: 'https://suryayoga.example', city: 'Chicago', state: 'IL', country: 'United States', source: 'google_places', type: 'business', emailStatus: 'valid', contacted: false },
  { name: 'Caleb Foster', company: 'Hudson Valley Soundworks', email: 'caleb@hvsoundworks.example', phone: '+1 845 555 0117', website: 'https://hvsoundworks.example', city: 'Woodstock', state: 'NY', country: 'United States', source: 'linkedin', type: 'business', emailStatus: 'valid', contacted: false },
  { name: 'Zoe Ramirez', company: 'Zoe Ramirez Sound Healing', email: 'zoe@zoeramirez.example', phone: '+1 305 555 0149', website: 'https://zoeramirez.example', city: 'Miami', state: 'FL', country: 'United States', source: 'website', type: 'individual', emailStatus: 'valid', contacted: false },
  { name: 'Marcus Chen', company: 'Harmonia Wellness Co.', email: 'marcus@harmoniawellness.example', phone: '+1 503 555 0153', website: 'https://harmoniawellness.example', city: 'Portland', state: 'OR', country: 'United States', source: 'csv', type: 'business', emailStatus: 'valid', contacted: true, contactedAt: daysAgo(6) },
  { name: 'Priya Nair', company: 'Lotus Living Market', email: 'priya@lotusmarket.example', phone: '+1 310 555 0199', website: 'https://lotusmarket.example', city: 'Santa Monica', state: 'CA', country: 'United States', source: 'csv', type: 'business', emailStatus: 'valid', contacted: true, contactedAt: daysAgo(3) },
  { name: 'Rachel Green', company: 'Santa Fe Sacred Crafts', email: 'rachel@santafesacred.example', phone: '+1 505 555 0106', website: 'https://santafesacred.example', city: 'Santa Fe', state: 'NM', country: 'United States', source: 'google_places', type: 'business', emailStatus: 'valid', contacted: false },
  { name: 'Lucas Hayes', company: 'Toronto Resonance Hub', email: 'lucas@torontoresonance.example', phone: '+1 416 555 0181', website: 'https://torontoresonance.example', city: 'Toronto', state: 'ON', country: 'Canada', source: 'google_places', type: 'business', emailStatus: 'valid', contacted: false },
  { name: 'Amélie Roy', company: 'Montréal Esprit Zen', email: 'amelie@espritz.example', phone: '+1 514 555 0123', website: 'https://espritz.example', city: 'Montreal', state: 'QC', country: 'Canada', source: 'google_places', type: 'business', emailStatus: 'catch-all', contacted: false },
  { name: 'Claire Hughes', company: 'Vancouver Acoustic Sanctuary', email: 'claire@vanacoustic.example', phone: '+1 604 555 0166', website: 'https://vanacoustic.example', city: 'Vancouver', state: 'BC', country: 'Canada', source: 'linkedin', type: 'business', emailStatus: 'valid', contacted: false },
  { name: 'Liam Gallagher', company: 'Celtic Sound Studio', email: 'liam@celticsound.example', phone: '+44 20 7946 0112', website: 'https://celticsound.example', city: 'London', state: 'England', country: 'United Kingdom', source: 'google_places', type: 'business', emailStatus: 'valid', contacted: true, contactedAt: daysAgo(2) },
  { name: 'Charlotte Evans', company: 'Bath Mindfulness Shop', email: 'charlotte@bathmindful.example', phone: '+44 1225 555 019', website: 'https://bathmindful.example', city: 'Bath', state: 'England', country: 'United Kingdom', source: 'google_places', type: 'business', emailStatus: 'valid', contacted: false },
  { name: 'Owen Davies', company: 'Edinburgh Yoga Collective', email: 'owen@edinyoga.example', phone: '+44 131 555 0144', website: 'https://edinyoga.example', city: 'Edinburgh', state: 'Scotland', country: 'United Kingdom', source: 'csv', type: 'business', emailStatus: 'valid', contacted: false },
  { name: 'Sophia Müller', company: 'Klangraum Berlin', email: 'sophia@klangraum-berlin.example', phone: '+49 30 5550 1234', website: 'https://klangraum-berlin.example', city: 'Berlin', state: 'Berlin', country: 'Germany', source: 'google_places', type: 'business', emailStatus: 'valid', contacted: true, contactedAt: daysAgo(5) },
  { name: 'Lukas Weber', company: 'München Klangwelt', email: 'lukas@klangwelt-muc.example', phone: '+49 89 5550 4321', website: 'https://klangwelt-muc.example', city: 'Munich', state: 'Bavaria', country: 'Germany', source: 'website', type: 'business', emailStatus: 'valid', contacted: false },
  { name: 'Daan Bakker', company: 'Amsterdam Stillness Store', email: 'daan@amsstillness.example', phone: '+31 20 555 0178', website: 'https://amsstillness.example', city: 'Amsterdam', state: 'NH', country: 'Netherlands', source: 'google_places', type: 'business', emailStatus: 'valid', contacted: false },
  { name: 'Chloe Dubois', company: 'Maison Zen Lyon', email: 'chloe@maisonzen-lyon.example', phone: '+33 4 55 50 12 90', website: 'https://maisonzen-lyon.example', city: 'Lyon', state: 'ARA', country: 'France', source: 'google_places', type: 'business', emailStatus: 'valid', contacted: true, contactedAt: daysAgo(1) },
  { name: 'Oliver Wright', company: 'Melbourne Mindful Gifts', email: 'oliver@melbournemindful.example', phone: '+61 3 9555 0180', website: 'https://melbournemindful.example', city: 'Melbourne', state: 'VIC', country: 'Australia', source: 'google_places', type: 'business', emailStatus: 'valid', contacted: false },
  { name: 'Isla Campbell', company: 'Byron Bay Sound Temple', email: 'isla@byronsound.example', phone: '+61 2 6555 0133', website: 'https://byronsound.example', city: 'Byron Bay', state: 'NSW', country: 'Australia', source: 'referral', type: 'business', emailStatus: 'valid', contacted: false },
  { name: 'Aoi Takahashi', company: 'Kyoto Resonance Gallery', email: 'aoi@kyotoresonance.example', phone: '+81 75 555 0121', website: 'https://kyotoresonance.example', city: 'Kyoto', state: 'Kyoto', country: 'Japan', source: 'linkedin', type: 'business', emailStatus: 'valid', contacted: false },
  { name: 'Aarav Sharma', company: 'Himalayan Tone Exports', email: 'aarav@himalayantone.example', phone: '+977 1 555 0145', website: 'https://himalayantone.example', city: 'Kathmandu', state: 'Bagmati', country: 'Nepal', source: 'csv', type: 'wholesaler', emailStatus: 'valid', contacted: false },
  { name: 'Kavya Rao', company: 'Rishikesh Acoustic Crafts', email: 'kavya@rishikeshcrafts.example', phone: '+91 135 555 0188', website: 'https://rishikeshcrafts.example', city: 'Rishikesh', state: 'Uttarakhand', country: 'India', source: 'manual', type: 'distributor', emailStatus: 'unknown', contacted: false },
  { name: 'Samira Hassan', company: 'Opted Out Wellness', email: 'samira@optedout.example', phone: '+1 404 555 0110', website: 'https://optedout.example', city: 'Atlanta', state: 'GA', country: 'United States', source: 'csv', type: 'business', emailStatus: 'valid', contacted: true, contactedAt: daysAgo(6), unsubscribed: true, unsubscribedAt: daysAgo(5) },
  { name: 'Bounced Contact', company: 'Old Domain Yoga', email: 'hello@bounced-yoga.invalid', phone: '+1 214 555 0160', website: 'https://bounced-yoga.invalid', city: 'Dallas', state: 'TX', country: 'United States', source: 'google_places', type: 'unknown', emailStatus: 'invalid', contacted: false },
  { name: 'No Email Shop', company: 'Walk-In Spirit Shop', email: '', phone: '+1 720 555 0155', website: 'https://walkinspirit.example', city: 'Denver', state: 'CO', country: 'United States', source: 'google_places', type: 'retailer', emailStatus: 'missing', contacted: false },
];

const SEED_TEMPLATES = [
  {
    name: 'Wholesale Intro — Hand-Hammered Bowls',
    category: 'intro',
    isDefault: true,
    subject: 'Hand-hammered singing bowls for {{company}}',
    body: 'Hi {{name}},\n\nI noticed {{company}} offers curated sound and mindfulness products. We partner with studios and retail buyers to supply hand-hammered bronze and 7-chakra singing bowl sets directly from artisans.\n\nWould you like me to send over our current wholesale catalog and MOQ sheet?\n\nWarm regards,',
  },
  {
    name: 'Follow-Up #1 — Quick Check-In',
    category: 'follow_up',
    isDefault: true,
    subject: 'Re: Singing bowl catalog for {{company}}',
    body: 'Hi {{name}},\n\nJust following up on my earlier note in case it got buried during a busy week. Happy to share a short video sound sample or pricing tiers tailored for {{company}}.\n\nLet me know if that would be helpful.\n\nBest,',
  },
  {
    name: 'Follow-Up #2 — Closing the Loop',
    category: 'follow_up',
    isDefault: false,
    subject: 'Should I keep {{company}} on our seasonal list?',
    body: 'Hi {{name}},\n\nI do not want to crowd your inbox, so this will be my last follow-up for now. If {{company}} ever plans to add singing bowls or acoustic instruments next season, just reply here and I will send fresh stock availability.\n\nWishing you all the best,',
  },
  {
    name: 'Retail Store Catalog Drop',
    category: 'catalog',
    isDefault: false,
    subject: 'New seasonal singing bowl collection for {{company}}',
    body: 'Hello {{name}},\n\nWe just released our new retail-ready singing bowl gift sets—complete with hand-stitched cushions and suede mallets. Retail stores like {{company}} typically see strong margin and repeat gifting demand.\n\nReply if you would like the PDF lookbook and wholesale pricing.\n\nCheers,',
  },
  {
    name: 'Sound Healing Studio Partnership',
    category: 'partnership',
    isDefault: false,
    subject: 'Studio partner pricing for {{company}}',
    body: 'Hi {{name}},\n\nFor sound bath facilitators and studios like {{company}}, we offer studio-tuned sets matched by harmonic frequency along with practitioner discount tiers.\n\nWould you be open to a 10-minute chat to hear what sizes and notes you use most?\n\nWarmly,',
  },
  {
    name: 'Bulk Wholesale Inquiry',
    category: 'wholesale',
    isDefault: false,
    subject: 'Bulk wholesale rates & custom engraving — {{company}}',
    body: 'Hi {{name}},\n\nIf {{company}} sources singing bowls in bulk, we offer custom logo engraving, insured air freight, and flexible MOQ tiers starting at 15 sets.\n\nHappy to quote your target assortment whenever you are ready.\n\nBest regards,',
  },
];

async function runSeed() {
  try {
    await connectDB();

    // 1. Buyers (upsert by email)
    for (const buyer of SEED_BUYERS) {
      await Buyer.updateOne({ email: buyer.email }, { $setOnInsert: buyer }, { upsert: true });
    }

    // 2. Leads (upsert by email when present, else company+city)
    for (const lead of SEED_LEADS) {
      const filter = lead.email
        ? { email: lead.email }
        : { company: lead.company, city: lead.city };
      await Lead.updateOne(filter, { $setOnInsert: lead }, { upsert: true });
    }

    // 3. Templates (upsert by name)
    const templateMap = new Map();
    for (const tpl of SEED_TEMPLATES) {
      const doc = await Template.findOneAndUpdate(
        { name: tpl.name },
        { $setOnInsert: tpl },
        { upsert: true, new: true }
      );
      templateMap.set(tpl.name, doc);
    }

    // 4. Campaigns (upsert by name)
    const introTpl = templateMap.get('Wholesale Intro — Hand-Hammered Bowls');
    const fu1Tpl = templateMap.get('Follow-Up #1 — Quick Check-In');
    const fu2Tpl = templateMap.get('Follow-Up #2 — Closing the Loop');
    const retailTpl = templateMap.get('Retail Store Catalog Drop');
    const studioTpl = templateMap.get('Sound Healing Studio Partnership');
    const bulkTpl = templateMap.get('Bulk Wholesale Inquiry');

    const seedCampaigns = [
      {
        name: 'Q4 North America Sound Studios',
        description: '3-step outreach sequence targeting verified sound bath and yoga studios in US & Canada.',
        status: 'completed',
        currentStep: 3,
        targetFilter: { emailStatus: 'valid', type: 'business', source: 'all', country: 'United States' },
        scheduledAt: daysAgo(12),
        nextRunAt: null,
        lastRunAt: daysAgo(2),
        stats: { totalRecipients: 12, sent: 18, skipped: 3, failed: 1 },
        steps: [
          { stepNumber: 1, delayDays: 0, subject: studioTpl.subject, body: studioTpl.body, templateId: studioTpl._id, sentCount: 9, lastSentAt: daysAgo(12) },
          { stepNumber: 2, delayDays: 4, subject: fu1Tpl.subject, body: fu1Tpl.body, templateId: fu1Tpl._id, sentCount: 6, lastSentAt: daysAgo(8) },
          { stepNumber: 3, delayDays: 5, subject: fu2Tpl.subject, body: fu2Tpl.body, templateId: fu2Tpl._id, sentCount: 3, lastSentAt: daysAgo(2) },
        ],
      },
      {
        name: 'US Holistic Retailers Outreach',
        description: 'Active catalog sequence introducing retail-ready singing bowl gift sets.',
        status: 'active',
        currentStep: 2,
        targetFilter: { emailStatus: 'valid', type: 'business', source: 'google_places', country: 'United States' },
        scheduledAt: daysAgo(5),
        nextRunAt: daysAhead(2, 10),
        lastRunAt: daysAgo(1),
        stats: { totalRecipients: 8, sent: 5, skipped: 1, failed: 0 },
        steps: [
          { stepNumber: 1, delayDays: 0, subject: retailTpl.subject, body: retailTpl.body, templateId: retailTpl._id, sentCount: 5, lastSentAt: daysAgo(5) },
          { stepNumber: 2, delayDays: 3, subject: fu1Tpl.subject, body: fu1Tpl.body, templateId: fu1Tpl._id, sentCount: 0 },
          { stepNumber: 3, delayDays: 6, subject: fu2Tpl.subject, body: fu2Tpl.body, templateId: fu2Tpl._id, sentCount: 0 },
        ],
      },
      {
        name: 'UK & EU Yoga Studios Wave 1',
        description: 'Scheduled morning outreach across London, Bath, Edinburgh, Berlin, Munich, and Amsterdam.',
        status: 'scheduled',
        currentStep: 1,
        targetFilter: { emailStatus: 'valid', type: 'business', source: 'all', country: 'United Kingdom' },
        scheduledAt: daysAhead(1, 9),
        nextRunAt: daysAhead(1, 9),
        lastRunAt: null,
        stats: { totalRecipients: 3, sent: 0, skipped: 0, failed: 0 },
        steps: [
          { stepNumber: 1, delayDays: 0, subject: introTpl.subject, body: introTpl.body, templateId: introTpl._id, sentCount: 0 },
          { stepNumber: 2, delayDays: 4, subject: fu1Tpl.subject, body: fu1Tpl.body, templateId: fu1Tpl._id, sentCount: 0 },
        ],
      },
      {
        name: 'APAC Distributors Re-engagement',
        description: 'Paused while updating Q1 air-freight rate cards for Australia & Japan.',
        status: 'paused',
        currentStep: 2,
        targetFilter: { emailStatus: 'valid', type: 'all', source: 'all', country: 'Australia' },
        scheduledAt: daysAgo(9),
        nextRunAt: null,
        lastRunAt: daysAgo(7),
        stats: { totalRecipients: 2, sent: 1, skipped: 0, failed: 1 },
        steps: [
          { stepNumber: 1, delayDays: 0, subject: bulkTpl.subject, body: bulkTpl.body, templateId: bulkTpl._id, sentCount: 1, lastSentAt: daysAgo(7) },
          { stepNumber: 2, delayDays: 5, subject: fu1Tpl.subject, body: fu1Tpl.body, templateId: fu1Tpl._id, sentCount: 0 },
        ],
      },
      {
        name: 'New Year Wholesale Catalog Drop',
        description: 'Draft sequence ready for review before scheduling.',
        status: 'draft',
        currentStep: 1,
        targetFilter: { emailStatus: 'valid', type: 'all', source: 'all', country: 'all' },
        scheduledAt: null,
        nextRunAt: null,
        lastRunAt: null,
        stats: { totalRecipients: 24, sent: 0, skipped: 0, failed: 0 },
        steps: [
          { stepNumber: 1, delayDays: 0, subject: retailTpl.subject, body: retailTpl.body, templateId: retailTpl._id, sentCount: 0 },
          { stepNumber: 2, delayDays: 4, subject: bulkTpl.subject, body: bulkTpl.body, templateId: bulkTpl._id, sentCount: 0 },
        ],
      },
    ];

    for (const camp of seedCampaigns) {
      await Campaign.updateOne({ name: camp.name }, { $setOnInsert: camp }, { upsert: true });
    }

    // 5. Email logs (seed only when collection is empty so reruns don't inflate history)
    const existingLogCount = await EmailLog.countDocuments();
    let logsInserted = 0;
    if (existingLogCount === 0) {
      const allLeads = await Lead.find().lean();
      const leadByEmail = new Map(allLeads.filter((l) => l.email).map((l) => [l.email, l]));

      const rawLogs = [
        { email: 'elena@sedonasound.example', status: 'sent', days: 6, subject: 'Hand-hammered singing bowls for Sedona Sound Sanctuary', attachmentName: 'wholesale-catalog-2026.pdf', messageId: '<seed-01@buyerfinder.local>' },
        { email: 'marcus@harmoniawellness.example', status: 'sent', days: 6, subject: 'Hand-hammered singing bowls for Harmonia Wellness Co.', attachmentName: 'wholesale-catalog-2026.pdf', messageId: '<seed-02@buyerfinder.local>' },
        { email: 'samira@optedout.example', status: 'skipped', days: 6, subject: 'Hand-hammered singing bowls for Opted Out Wellness', reason: 'Unsubscribed' },
        { email: 'hello@bounced-yoga.invalid', status: 'skipped', days: 6, subject: 'Hand-hammered singing bowls for Old Domain Yoga', reason: 'Email status is "invalid" (only valid emails allowed)' },
        { email: 'hannah@boulderstillness.example', status: 'sent', days: 5, subject: 'Studio partner pricing for Boulder Stillness Collective', messageId: '<seed-05@buyerfinder.local>' },
        { email: 'sophia@klangraum-berlin.example', status: 'sent', days: 5, subject: 'Hand-hammered singing bowls for Klangraum Berlin', attachmentName: 'eu-price-list.pdf', messageId: '<seed-06@buyerfinder.local>' },
        { email: 'priya@lotusmarket.example', status: 'sent', days: 4, subject: 'New seasonal singing bowl collection for Lotus Living Market', attachmentName: 'lookbook.pdf', messageId: '<seed-07@buyerfinder.local>' },
        { email: 'noah@austinzen.example', status: 'sent', days: 4, subject: 'New seasonal singing bowl collection for Austin Zen Supply', messageId: '<seed-08@buyerfinder.local>' },
        { email: 'maya@bayareasound.example', status: 'failed', days: 4, subject: 'Studio partner pricing for Bay Area Sound Baths', error: '451 Temporary local problem — try again later' },
        { email: 'jordan@desertfreq.example', status: 'sent', days: 3, subject: 'Studio partner pricing for Desert Frequency Studio', messageId: '<seed-10@buyerfinder.local>' },
        { email: 'liam@celticsound.example', status: 'sent', days: 3, subject: 'Hand-hammered singing bowls for Celtic Sound Studio', attachmentName: 'wholesale-catalog-2026.pdf', messageId: '<seed-11@buyerfinder.local>' },
        { email: 'elena@sedonasound.example', status: 'skipped', days: 3, subject: 'Duplicate outreach check', reason: 'Already contacted' },
        { email: 'chloe@maisonzen-lyon.example', status: 'sent', days: 2, subject: 'Hand-hammered singing bowls for Maison Zen Lyon', messageId: '<seed-13@buyerfinder.local>' },
        { email: 'oliver@melbournemindful.example', status: 'sent', days: 2, subject: 'Bulk wholesale rates — Melbourne Mindful Gifts', messageId: '<seed-14@buyerfinder.local>' },
        { email: 'isla@byronsound.example', status: 'failed', days: 2, subject: 'Bulk wholesale rates — Byron Bay Sound Temple', error: 'SMTP connection timed out' },
        { email: 'lucas@torontoresonance.example', status: 'sent', days: 1, subject: 'Studio partner pricing for Toronto Resonance Hub', messageId: '<seed-16@buyerfinder.local>' },
        { email: 'claire@vanacoustic.example', status: 'sent', days: 1, subject: 'Studio partner pricing for Vancouver Acoustic Sanctuary', messageId: '<seed-17@buyerfinder.local>' },
        { email: 'amelie@espritz.example', status: 'skipped', days: 1, subject: 'Studio partner pricing for Montréal Esprit Zen', reason: 'Email status is "catch-all" (only valid emails allowed)' },
        { email: 'ethan@cascadeholistic.example', status: 'sent', days: 0, subject: 'Re: Singing bowl catalog for Cascade Holistic Goods', messageId: '<seed-19@buyerfinder.local>' },
        { email: 'aria@suryayoga.example', status: 'sent', days: 0, subject: 'Studio partner pricing for Surya Yoga & Wellness', messageId: '<seed-20@buyerfinder.local>' },
        { email: 'caleb@hvsoundworks.example', status: 'sent', days: 0, subject: 'Hand-hammered singing bowls for Hudson Valley Soundworks', attachmentName: 'wholesale-catalog-2026.pdf', messageId: '<seed-21@buyerfinder.local>' },
        { email: 'rachel@santafesacred.example', status: 'sent', days: 0, subject: 'New seasonal singing bowl collection for Santa Fe Sacred Crafts', messageId: '<seed-22@buyerfinder.local>' },
        { email: 'kavya@rishikeshcrafts.example', status: 'skipped', days: 0, subject: 'Bulk wholesale inquiry', reason: 'Email status is "unknown" (only valid emails allowed)' },
      ];

      const logDocs = [];
      for (const entry of rawLogs) {
        const lead = leadByEmail.get(entry.email);
        if (!lead) continue;
        logDocs.push({
          lead: lead._id,
          to: entry.email,
          subject: entry.subject,
          body: `Hi ${lead.name},\n\nSample outreach message for ${lead.company}.\n\n---\nIf you prefer not to receive future emails from us, reply with "unsubscribe" and we will remove you immediately.`,
          attachmentName: entry.attachmentName || '',
          status: entry.status,
          reason: entry.reason || '',
          error: entry.error || '',
          messageId: entry.messageId || '',
          sentAt: daysAgo(entry.days, 9 + (logDocs.length % 7)),
        });
      }

      if (logDocs.length > 0) {
        await EmailLog.insertMany(logDocs);
        logsInserted = logDocs.length;
      }
    }

    const [buyers, leads, templates, campaigns, emailLogs] = await Promise.all([
      Buyer.countDocuments(),
      Lead.countDocuments(),
      Template.countDocuments(),
      Campaign.countDocuments(),
      EmailLog.countDocuments(),
    ]);

    console.log('Seed complete:');
    console.log(`  Buyers:    ${buyers}`);
    console.log(`  Leads:     ${leads}`);
    console.log(`  Templates: ${templates}`);
    console.log(`  Campaigns: ${campaigns}`);
    console.log(`  EmailLogs: ${emailLogs}${logsInserted ? ` (+${logsInserted} added)` : ' (already populated)'}`);
  } finally {
    await mongoose.disconnect();
  }
}

runSeed().catch((err) => {
  console.error('Seed failed:', err.message);
  process.exit(1);
});
