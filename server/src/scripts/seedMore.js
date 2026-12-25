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

function daysAgo(days, hour = 10, minute = 15) {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - days);
  d.setUTCHours(hour, minute, 0, 0);
  return d;
}

function daysAhead(days, hour = 9) {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + days);
  d.setUTCHours(hour, 0, 0, 0);
  return d;
}

const FIRST_NAMES = [
  'Maya', 'Daniel', 'Sora', 'Nadia', 'Julian', 'Mei', 'Rohan', 'Camila',
  'Sebastian', 'Freya', 'Tariq', 'Ines', 'Kiran', 'Evelyn', 'Mateo', 'Ananya',
  'Felix', 'Naomi', 'Vikram', 'Leila', 'Oscar', 'Tessa', 'Arjun', 'Clara',
  'Hugo', 'Yuki', 'Samir', 'Sienna', 'Theo', 'Zara', 'Leo', 'Amara',
  'Jasper', 'Mila', 'Rafael', 'Klara', 'Devon', 'Shreya', 'Nico', 'Gemma',
];

const LAST_NAMES = [
  'Patel', 'Mercer', 'Tanaka', 'Haddad', 'Brooks', 'Chen', 'Kapoor', 'Silva',
  'Lindqvist', 'Jensen', 'Mansoor', 'Moreau', 'Mehta', 'Carter', 'Vargas', 'Iyer',
  'Richter', 'Kowalski', 'Desai', 'Farah', 'Nolan', 'Kemp', 'Verma', 'Berg',
  'Laurent', 'Sato', 'Khoury', 'Reid', 'Weber', 'Singh', 'Diaz', 'Okafor',
  'Quinn', 'Novak', 'Costa', 'Bauer', 'Shaw', 'Joshi', 'Rossi', 'Blake',
];

const BUSINESS_PREFIXES = [
  'Lotus', 'Sacred', 'Himalayan', 'Golden', 'Stillness', 'Harmonic', 'Serene',
  'Zenith', 'Chakra', 'Resonant', 'Tranquil', 'Tibetan', 'Solstice', 'Aura',
  'Breathe', 'Nirvana', 'Echo', 'Mindful', 'Celestial', 'Puretone', 'Kundalini',
  'Veda', 'Sutra', 'Prana', 'Om', 'Amber', 'Cedar', 'Moonstone', 'Crystal', 'Lumen',
];

const BUSINESS_SUFFIXES = [
  'Sound Studio', 'Singing Bowls', 'Holistic Goods', 'Wellness Market',
  'Yoga Collective', 'Meditation Center', 'Healing Arts', 'Acoustic Craft',
  'Spirit Boutique', 'Retreat Supply', 'Ritual Store', 'Balance Imports',
  'Frequency Lab', 'Mindfulness Hub', 'Artisan Emporium',
];

const LOCATIONS = [
  { city: 'Sedona', state: 'AZ', country: 'United States', phonePrefix: '+1 928 555 ' },
  { city: 'Austin', state: 'TX', country: 'United States', phonePrefix: '+1 512 555 ' },
  { city: 'Boulder', state: 'CO', country: 'United States', phonePrefix: '+1 303 555 ' },
  { city: 'Los Angeles', state: 'CA', country: 'United States', phonePrefix: '+1 310 555 ' },
  { city: 'San Diego', state: 'CA', country: 'United States', phonePrefix: '+1 619 555 ' },
  { city: 'Portland', state: 'OR', country: 'United States', phonePrefix: '+1 503 555 ' },
  { city: 'Seattle', state: 'WA', country: 'United States', phonePrefix: '+1 206 555 ' },
  { city: 'Asheville', state: 'NC', country: 'United States', phonePrefix: '+1 828 555 ' },
  { city: 'New York', state: 'NY', country: 'United States', phonePrefix: '+1 212 555 ' },
  { city: 'Miami', state: 'FL', country: 'United States', phonePrefix: '+1 305 555 ' },
  { city: 'Toronto', state: 'ON', country: 'Canada', phonePrefix: '+1 416 555 ' },
  { city: 'Vancouver', state: 'BC', country: 'Canada', phonePrefix: '+1 604 555 ' },
  { city: 'London', state: 'England', country: 'United Kingdom', phonePrefix: '+44 20 7946 ' },
  { city: 'Bristol', state: 'England', country: 'United Kingdom', phonePrefix: '+44 117 496 ' },
  { city: 'Berlin', state: 'Berlin', country: 'Germany', phonePrefix: '+49 30 5550 ' },
  { city: 'Hamburg', state: 'Hamburg', country: 'Germany', phonePrefix: '+49 40 5550 ' },
  { city: 'Amsterdam', state: 'NH', country: 'Netherlands', phonePrefix: '+31 20 555 ' },
  { city: 'Paris', state: 'IDF', country: 'France', phonePrefix: '+33 1 55 50 ' },
  { city: 'Zurich', state: 'ZH', country: 'Switzerland', phonePrefix: '+41 44 555 ' },
  { city: 'Vienna', state: 'Vienna', country: 'Austria', phonePrefix: '+43 1 5550 ' },
  { city: 'Barcelona', state: 'Catalonia', country: 'Spain', phonePrefix: '+34 93 555 ' },
  { city: 'Milan', state: 'Lombardy', country: 'Italy', phonePrefix: '+39 02 5550 ' },
  { city: 'Sydney', state: 'NSW', country: 'Australia', phonePrefix: '+61 2 9555 ' },
  { city: 'Melbourne', state: 'VIC', country: 'Australia', phonePrefix: '+61 3 9555 ' },
  { city: 'Auckland', state: 'Auckland', country: 'New Zealand', phonePrefix: '+64 9 555 ' },
  { city: 'Tokyo', state: 'Tokyo', country: 'Japan', phonePrefix: '+81 3 5555 ' },
  { city: 'Singapore', state: 'Central', country: 'Singapore', phonePrefix: '+65 6555 ' },
  { city: 'Kathmandu', state: 'Bagmati', country: 'Nepal', phonePrefix: '+977 1 555 ' },
  { city: 'Pokhara', state: 'Gandaki', country: 'Nepal', phonePrefix: '+977 61 555 ' },
  { city: 'Jaipur', state: 'Rajasthan', country: 'India', phonePrefix: '+91 141 555 ' },
  { city: 'Rishikesh', state: 'Uttarakhand', country: 'India', phonePrefix: '+91 135 555 ' },
  { city: 'Mumbai', state: 'Maharashtra', country: 'India', phonePrefix: '+91 22 5555 ' },
  { city: 'Bengaluru', state: 'Karnataka', country: 'India', phonePrefix: '+91 80 5555 ' },
  { city: 'Dubai', state: 'Dubai', country: 'United Arab Emirates', phonePrefix: '+971 4 555 ' },
];

const SOURCES = ['openstreetmap', 'google_places', 'csv', 'manual', 'linkedin', 'referral', 'website'];
const TYPES = ['business', 'business', 'business', 'retailer', 'wholesaler', 'distributor', 'individual', 'unknown'];
const EMAIL_STATUSES = ['valid', 'valid', 'valid', 'valid', 'valid', 'unknown', 'catch-all', 'pending', 'invalid', 'missing'];
const BUYER_STATUSES = ['new', 'contacted', 'replied', 'qualified', 'archived'];
const ROLES = ['Founder & Owner', 'Head Buyer', 'Procurement Manager', 'Studio Director', 'Merchandising Lead', 'Sound Practitioner', 'Import Coordinator'];

function slugify(str) {
  return str.toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 22);
}

function buildLeads(count = 100) {
  const leads = [];
  for (let i = 0; i < count; i += 1) {
    const first = FIRST_NAMES[i % FIRST_NAMES.length];
    const last = LAST_NAMES[(i * 7 + 3) % LAST_NAMES.length];
    const prefix = BUSINESS_PREFIXES[(i * 5 + 1) % BUSINESS_PREFIXES.length];
    const suffix = BUSINESS_SUFFIXES[(i * 3 + 2) % BUSINESS_SUFFIXES.length];
    const loc = LOCATIONS[i % LOCATIONS.length];
    const source = SOURCES[i % SOURCES.length];
    const type = TYPES[i % TYPES.length];
    const emailStatus = EMAIL_STATUSES[i % EMAIL_STATUSES.length];

    const company = `${prefix} ${suffix} ${i + 1}`;
    const slug = `${slugify(prefix)}${slugify(last)}${i + 1}`;
    const phoneDigits = String(1000 + i * 37).slice(-4);
    const hasEmail = emailStatus !== 'missing';
    const domain = emailStatus === 'invalid' ? `${slug}.invalid` : `${slug}.example`;
    const email = hasEmail ? `${first.toLowerCase()}@${domain}` : '';

    const contacted = emailStatus === 'valid' && i % 4 === 0;
    const unsubscribed = contacted && i % 20 === 0;

    leads.push({
      name: `${first} ${last}`,
      company,
      email,
      phone: `${loc.phonePrefix}${phoneDigits}`,
      website: `https://${domain}`,
      city: loc.city,
      state: loc.state,
      country: loc.country,
      source,
      type,
      emailStatus,
      contacted,
      contactedAt: contacted ? daysAgo((i % 14) + 1, 9 + (i % 8)) : null,
      unsubscribed,
      unsubscribedAt: unsubscribed ? daysAgo(i % 7, 15) : null,
    });
  }
  return leads;
}

function buildBuyers(count = 35) {
  const buyers = [];
  for (let i = 0; i < count; i += 1) {
    const first = FIRST_NAMES[(i * 3 + 5) % FIRST_NAMES.length];
    const last = LAST_NAMES[(i * 5 + 9) % LAST_NAMES.length];
    const prefix = BUSINESS_PREFIXES[(i * 2 + 4) % BUSINESS_PREFIXES.length];
    const suffix = BUSINESS_SUFFIXES[(i * 4 + 1) % BUSINESS_SUFFIXES.length];
    const status = BUYER_STATUSES[i % BUYER_STATUSES.length];
    const slug = `${slugify(prefix)}${i + 101}`;

    buyers.push({
      name: `${first} ${last}`,
      email: `${first.toLowerCase()}.${last.toLowerCase()}@${slug}.example`,
      company: `${prefix} ${suffix}`,
      role: ROLES[i % ROLES.length],
      status,
      notes:
        status === 'qualified'
          ? 'Requested MOQ pricing for 7-chakra hand-hammered sets and antique full-moon bowls.'
          : status === 'replied'
            ? 'Asked for catalog PDF, shipping rates, and lead times.'
            : status === 'contacted'
              ? 'Initial outreach sent; waiting for response.'
              : status === 'archived'
                ? 'Not sourcing new acoustic instruments this quarter.'
                : 'Strong candidate for seasonal wholesale singing bowl collection.',
      lastContactedAt: status === 'new' ? null : daysAgo((i % 12) + 1, 11),
    });
  }
  return buyers;
}

const EXTRA_TEMPLATES = [
  {
    name: 'Crystal Bowl vs Bronze Comparison Guide',
    category: 'catalog',
    subject: 'Hand-hammered bronze vs crystal bowls for {{company}}',
    body: 'Hi {{name}},\n\nMany buyers at studios like {{company}} ask how our hand-hammered bronze singing bowls compare with frosted quartz crystal bowls. I put together a quick 1-page buyer guide covering tone sustain, pricing tiers, and retail margins.\n\nReply "guide" and I will send it right over.\n\nWarm regards,',
  },
  {
    name: 'Yoga Teacher Training Kit Offer',
    category: 'partnership',
    subject: 'Starter singing bowl kits for {{company}} trainings',
    body: 'Hi {{name}},\n\nWe work with yoga schools and facilitator trainings like {{company}} to supply bundled mallet, cushion, and tuned bowl kits with student-pack discounts.\n\nHappy to share a sample pack quote if you have an upcoming cohort.\n\nBest,',
  },
  {
    name: 'Trade Show & Wholesale Appointment',
    category: 'wholesale',
    subject: 'Booking a quick wholesale review with {{company}}',
    body: 'Hello {{name}},\n\nWe are opening Q1 production slots for custom-engraved singing bowls and retail display sets. Would {{company}} like to reserve 15 minutes next week to review our line sheet?\n\nCheers,',
  },
  {
    name: 'Custom Engraved Gift Set Pitch',
    category: 'intro',
    subject: 'Private-label singing bowl gift boxes for {{company}}',
    body: 'Hi {{name}},\n\nIf {{company}} stocks signature wellness gifts, we offer low-MOQ private-label box printing and custom rim engraving directly from our Nepal workshop.\n\nLet me know if you want to see finish photos and samples.\n\nWarmly,',
  },
  {
    name: 'Gentle 10-Day Re-Engagement',
    category: 'follow_up',
    subject: 'Quick sample question for {{company}}',
    body: 'Hi {{name}},\n\nWanted to briefly check back in—would {{company}} prefer a small 3-piece sound-sample order before reviewing full wholesale pricing?\n\nNo pressure at all either way.\n\nBest regards,',
  },
  {
    name: 'Retreat Center Outfitting Pack',
    category: 'partnership',
    subject: 'Acoustic wellness sets for {{company}} guests',
    body: 'Hello {{name}},\n\nBoutique retreats and spas like {{company}} use our matched-harmonic bowl sets for arrival rituals and sound baths. Happy to recommend a set size based on your room capacity.\n\nWarmly,',
  },
  {
    name: 'Seasonal Restock Reminder',
    category: 'follow_up',
    subject: 'Upcoming artisan batch allocation — {{company}}',
    body: 'Hi {{name}},\n\nOur next hand-hammered full-moon batch finishes curing in two weeks. Let me know if {{company}} would like early allocation before general wholesale release.\n\nBest,',
  },
  {
    name: 'Distributor Territory Inquiry',
    category: 'wholesale',
    subject: 'Regional distribution partnership with {{company}}',
    body: 'Hi {{name}},\n\nWe are expanding regional distribution for handmade Himalayan singing bowls and gongs and thought {{company}} would be a strong fit. Are you taking on new acoustic wellness lines this quarter?\n\nBest regards,',
  },
  {
    name: 'Mini Brass Bowl Add-On Line',
    category: 'catalog',
    subject: 'High-margin checkout gift bowls for {{company}}',
    body: 'Hi {{name}},\n\nOur 3-inch pocket singing bowls make easy add-on gifts for retail counters like {{company}}. Wholesale packs start at 20 units with display cards included.\n\nWant me to share the price sheet?\n\nCheers,',
  },
  {
    name: 'Thank You & Sample Feedback',
    category: 'other',
    subject: 'Checking in on the singing bowl line sheet for {{company}}',
    body: 'Hi {{name}},\n\nThanks again for your time! Please let me know if you have any questions about bowl diameters, harmonic frequencies, or freight quotes for {{company}}.\n\nWarm regards,',
  },
];

async function runSeedMore() {
  try {
    await connectDB();

    // 1. Insert 100 additional Leads (idempotent upsert)
    const leadsToSeed = buildLeads(100);
    for (const lead of leadsToSeed) {
      const filter = lead.email
        ? { email: lead.email }
        : { company: lead.company, city: lead.city };
      await Lead.updateOne(filter, { $setOnInsert: lead }, { upsert: true });
    }

    // 2. Insert 35 additional Buyers (idempotent upsert)
    const buyersToSeed = buildBuyers(35);
    for (const buyer of buyersToSeed) {
      await Buyer.updateOne({ email: buyer.email }, { $setOnInsert: buyer }, { upsert: true });
    }

    // 3. Insert 10 additional Templates (idempotent upsert)
    const templates = [];
    for (const tpl of EXTRA_TEMPLATES) {
      const doc = await Template.findOneAndUpdate(
        { name: tpl.name },
        { $setOnInsert: tpl },
        { upsert: true, new: true }
      );
      templates.push(doc);
    }

    // 4. Insert 8 additional Campaigns (idempotent upsert)
    const extraCampaigns = [
      {
        name: 'Europe Boutique Spas — Spring Launch',
        description: 'Multi-step intro and follow-up sequence across Germany, Netherlands, France, Austria, and Switzerland.',
        status: 'scheduled',
        currentStep: 1,
        targetFilter: { emailStatus: 'valid', type: 'business', source: 'all', country: 'Germany' },
        scheduledAt: daysAhead(2, 8),
        nextRunAt: daysAhead(2, 8),
        stats: { totalRecipients: 10, sent: 0, skipped: 0, failed: 0 },
        steps: [
          { stepNumber: 1, delayDays: 0, subject: templates[0].subject, body: templates[0].body, templateId: templates[0]._id },
          { stepNumber: 2, delayDays: 4, subject: templates[4].subject, body: templates[4].body, templateId: templates[4]._id },
          { stepNumber: 3, delayDays: 7, subject: templates[6].subject, body: templates[6].body, templateId: templates[6]._id },
        ],
      },
      {
        name: 'Canada Yoga Teacher Trainings',
        description: 'Bundled facilitator kit outreach for Toronto and Vancouver studios.',
        status: 'active',
        currentStep: 2,
        targetFilter: { emailStatus: 'valid', type: 'business', source: 'all', country: 'Canada' },
        scheduledAt: daysAgo(4),
        nextRunAt: daysAhead(1, 14),
        lastRunAt: daysAgo(1),
        stats: { totalRecipients: 9, sent: 7, skipped: 2, failed: 0 },
        steps: [
          { stepNumber: 1, delayDays: 0, subject: templates[1].subject, body: templates[1].body, templateId: templates[1]._id, sentCount: 7, lastSentAt: daysAgo(4) },
          { stepNumber: 2, delayDays: 5, subject: templates[4].subject, body: templates[4].body, templateId: templates[4]._id },
        ],
      },
      {
        name: 'Australia & NZ Mindful Retailers',
        description: 'Retail gift-set catalog wave across Sydney, Melbourne, Byron Bay, and Auckland.',
        status: 'active',
        currentStep: 1,
        targetFilter: { emailStatus: 'valid', type: 'retailer', source: 'all', country: 'Australia' },
        scheduledAt: daysAgo(2),
        nextRunAt: daysAhead(3, 2),
        lastRunAt: daysAgo(2),
        stats: { totalRecipients: 6, sent: 4, skipped: 1, failed: 1 },
        steps: [
          { stepNumber: 1, delayDays: 0, subject: templates[8].subject, body: templates[8].body, templateId: templates[8]._id, sentCount: 4, lastSentAt: daysAgo(2) },
          { stepNumber: 2, delayDays: 5, subject: templates[4].subject, body: templates[4].body, templateId: templates[4]._id },
        ],
      },
      {
        name: 'India & Nepal Artisan Wholesalers',
        description: 'Direct distributor & export partner outreach in Kathmandu, Pokhara, Jaipur, and Rishikesh.',
        status: 'draft',
        currentStep: 1,
        targetFilter: { emailStatus: 'valid', type: 'wholesaler', source: 'all', country: 'India' },
        stats: { totalRecipients: 5, sent: 0, skipped: 0, failed: 0 },
        steps: [
          { stepNumber: 1, delayDays: 0, subject: templates[7].subject, body: templates[7].body, templateId: templates[7]._id },
          { stepNumber: 2, delayDays: 4, subject: templates[2].subject, body: templates[2].body, templateId: templates[2]._id },
        ],
      },
      {
        name: 'US Private-Label Gift Boutiques',
        description: 'Custom engraved singing bowl gift box pitch for US boutique retailers.',
        status: 'completed',
        currentStep: 2,
        targetFilter: { emailStatus: 'valid', type: 'retailer', source: 'all', country: 'United States' },
        scheduledAt: daysAgo(15),
        nextRunAt: null,
        lastRunAt: daysAgo(6),
        stats: { totalRecipients: 14, sent: 21, skipped: 3, failed: 2 },
        steps: [
          { stepNumber: 1, delayDays: 0, subject: templates[3].subject, body: templates[3].body, templateId: templates[3]._id, sentCount: 12, lastSentAt: daysAgo(15) },
          { stepNumber: 2, delayDays: 6, subject: templates[4].subject, body: templates[4].body, templateId: templates[4]._id, sentCount: 9, lastSentAt: daysAgo(6) },
        ],
      },
      {
        name: 'Luxury Retreat Centers — Global',
        description: 'Outfitting packs for high-end wellness resorts and sound bath sanctuaries.',
        status: 'scheduled',
        currentStep: 1,
        targetFilter: { emailStatus: 'valid', type: 'business', source: 'linkedin', country: 'all' },
        scheduledAt: daysAhead(4, 11),
        nextRunAt: daysAhead(4, 11),
        stats: { totalRecipients: 15, sent: 0, skipped: 0, failed: 0 },
        steps: [
          { stepNumber: 1, delayDays: 0, subject: templates[5].subject, body: templates[5].body, templateId: templates[5]._id },
          { stepNumber: 2, delayDays: 5, subject: templates[9].subject, body: templates[9].body, templateId: templates[9]._id },
        ],
      },
      {
        name: 'Countertop Mini Bowl Flash Offer',
        description: 'Paused draft waiting on updated photography for 3-inch brass bowl packs.',
        status: 'paused',
        currentStep: 1,
        targetFilter: { emailStatus: 'valid', type: 'all', source: 'openstreetmap', country: 'all' },
        scheduledAt: daysAgo(3),
        nextRunAt: null,
        stats: { totalRecipients: 18, sent: 0, skipped: 0, failed: 0 },
        steps: [
          { stepNumber: 1, delayDays: 0, subject: templates[8].subject, body: templates[8].body, templateId: templates[8]._id },
        ],
      },
      {
        name: 'Japan & Singapore Gallery Outreach',
        description: 'Curated full-moon antique singing bowl sets for Tokyo & Singapore galleries.',
        status: 'draft',
        currentStep: 1,
        targetFilter: { emailStatus: 'valid', type: 'business', source: 'all', country: 'Japan' },
        stats: { totalRecipients: 4, sent: 0, skipped: 0, failed: 0 },
        steps: [
          { stepNumber: 1, delayDays: 0, subject: templates[3].subject, body: templates[3].body, templateId: templates[3]._id },
          { stepNumber: 2, delayDays: 5, subject: templates[6].subject, body: templates[6].body, templateId: templates[6]._id },
        ],
      },
    ];

    for (const camp of extraCampaigns) {
      await Campaign.updateOne({ name: camp.name }, { $setOnInsert: camp }, { upsert: true });
    }

    // 5. Insert 60 realistic EmailLog entries (idempotent via unique seed messageId marker)
    const sampleMarker = '<bulk-v2-001@buyerfinder.local>';
    const alreadySeededLogs = await EmailLog.exists({ messageId: sampleMarker });
    let addedLogs = 0;

    if (!alreadySeededLogs) {
      const leadsForLogs = await Lead.find().limit(60).lean();
      const logDocs = leadsForLogs.map((lead, idx) => {
        const dayOffset = idx % 7;
        const status =
          idx % 9 === 0 ? 'failed' : idx % 5 === 0 ? 'skipped' : 'sent';
        const tpl = templates[idx % templates.length];

        return {
          lead: lead._id,
          to: lead.email || `contact${idx}@missing.example`,
          subject: tpl.subject.replace('{{company}}', lead.company),
          body: tpl.body
            .replace('{{name}}', lead.name)
            .replace('{{company}}', lead.company),
          attachmentName: idx % 3 === 0 ? 'wholesale-catalog-2026.pdf' : idx % 4 === 0 ? 'sound-bowl-lookbook.pdf' : '',
          status,
          reason:
            status === 'skipped'
              ? idx % 10 === 0
                ? 'Already contacted'
                : 'Email status is "unknown" (only valid emails allowed)'
              : '',
          error: status === 'failed' ? '451 Temporary recipient deferral — retry later' : '',
          messageId: `<bulk-v2-${String(idx + 1).padStart(3, '0')}@buyerfinder.local>`,
          sentAt: daysAgo(dayOffset, 8 + (idx % 10), (idx * 7) % 60),
        };
      });

      if (logDocs.length > 0) {
        await EmailLog.insertMany(logDocs);
        addedLogs = logDocs.length;
      }
    }

    const [buyers, leads, templatesCount, campaigns, emailLogs] = await Promise.all([
      Buyer.countDocuments(),
      Lead.countDocuments(),
      Template.countDocuments(),
      Campaign.countDocuments(),
      EmailLog.countDocuments(),
    ]);

    console.log('Bulk dummy data complete:');
    console.log(`  Buyers:    ${buyers}`);
    console.log(`  Leads:     ${leads}`);
    console.log(`  Templates: ${templatesCount}`);
    console.log(`  Campaigns: ${campaigns}`);
    console.log(`  EmailLogs: ${emailLogs}${addedLogs ? ` (+${addedLogs} added)` : ' (bulk logs already present)'}`);
  } finally {
    await mongoose.disconnect();
  }
}

runSeedMore().catch((err) => {
  console.error('Seed more failed:', err.message);
  process.exit(1);
});
