import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import mongoose from 'mongoose';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

import connectDB from '../config/db.js';
import Buyer from '../models/Buyer.js';
import Lead from '../models/Lead.js';
import EmailLog from '../models/EmailLog.js';
import Campaign from '../models/Campaign.js';

// Removes synthetic .example / .invalid test records created by seed.js / seedMore.js
// Keeps real user-added records and reusable email templates intact.
const TEST_DOMAIN_REGEX = /\.(example|invalid)$/i;

const SEEDED_CAMPAIGN_NAMES = [
  'Q4 North America Sound Studios',
  'US Holistic Retailers Outreach',
  'UK & EU Yoga Studios Wave 1',
  'APAC Distributors Re-engagement',
  'New Year Wholesale Catalog Drop',
  'Europe Boutique Spas — Spring Launch',
  'Canada Yoga Teacher Trainings',
  'Australia & NZ Mindful Retailers',
  'India & Nepal Artisan Wholesalers',
  'US Private-Label Gift Boutiques',
  'Luxury Retreat Centers — Global',
  'Countertop Mini Bowl Flash Offer',
  'Japan & Singapore Gallery Outreach',
];

async function runCleanup() {
  try {
    await connectDB();

    const testLeads = await Lead.find(
      {
        $or: [
          { email: TEST_DOMAIN_REGEX },
          { website: /\.example\/?$|\.invalid\/?$/i },
          { name: 'No Email Shop' },
        ],
      },
      { _id: 1 }
    ).lean();
    const testLeadIds = testLeads.map((l) => l._id);

    const [leadRes, buyerRes, logRes, campRes] = await Promise.all([
      Lead.deleteMany({ _id: { $in: testLeadIds } }),
      Buyer.deleteMany({ email: TEST_DOMAIN_REGEX }),
      EmailLog.deleteMany({
        $or: [
          { to: TEST_DOMAIN_REGEX },
          { messageId: /@buyerfinder\.local>$/i },
          ...(testLeadIds.length ? [{ lead: { $in: testLeadIds } }] : []),
        ],
      }),
      Campaign.deleteMany({ name: { $in: SEEDED_CAMPAIGN_NAMES } }),
    ]);

    console.log('Test data cleanup complete:');
    console.log(`  Deleted test Leads:     ${leadRes.deletedCount}`);
    console.log(`  Deleted test Buyers:    ${buyerRes.deletedCount}`);
    console.log(`  Deleted test EmailLogs: ${logRes.deletedCount}`);
    console.log(`  Deleted test Campaigns: ${campRes.deletedCount}`);

    const [remainingLeads, remainingBuyers, remainingLogs, remainingCamps] = await Promise.all([
      Lead.countDocuments(),
      Buyer.countDocuments(),
      EmailLog.countDocuments(),
      Campaign.countDocuments(),
    ]);

    console.log('Remaining real records:');
    console.log(`  Leads:     ${remainingLeads}`);
    console.log(`  Buyers:    ${remainingBuyers}`);
    console.log(`  EmailLogs: ${remainingLogs}`);
    console.log(`  Campaigns: ${remainingCamps}`);
  } finally {
    await mongoose.disconnect();
  }
}

runCleanup().catch((err) => {
  console.error('Cleanup failed:', err.message);
  process.exit(1);
});
