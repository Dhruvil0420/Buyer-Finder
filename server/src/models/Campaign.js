import mongoose from 'mongoose';

const CAMPAIGN_STATUSES = ['draft', 'scheduled', 'active', 'paused', 'completed'];

const sequenceStepSchema = new mongoose.Schema(
  {
    stepNumber: {
      type: Number,
      required: true,
      min: 1,
    },
    delayDays: {
      type: Number,
      default: 0,
      min: 0,
      max: 365,
    },
    subject: {
      type: String,
      required: [true, 'Step subject is required'],
      trim: true,
      maxlength: [240, 'Subject cannot exceed 240 characters'],
    },
    body: {
      type: String,
      required: [true, 'Step body is required'],
      trim: true,
      maxlength: [10000, 'Body cannot exceed 10000 characters'],
    },
    templateId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Template',
      default: null,
    },
    sentCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    attemptedLeadIds: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Lead',
      },
    ],
    lastSentAt: {
      type: Date,
      default: null,
    },
  },
  { _id: true }
);

const campaignAttachmentSchema = new mongoose.Schema(
  {
    filename: { type: String, default: '' },
    originalname: { type: String, required: true },
    contentType: { type: String, default: 'application/pdf' },
    size: { type: Number, default: 0 },
    // Stored in MongoDB so PDFs persist across Vercel serverless cold starts & redeploys
    data: { type: Buffer, select: false, default: null },
    uploadedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const campaignSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Campaign name is required'],
      trim: true,
      maxlength: [160, 'Campaign name cannot exceed 160 characters'],
    },
    description: {
      type: String,
      trim: true,
      default: '',
      maxlength: [1000, 'Description cannot exceed 1000 characters'],
    },
    status: {
      type: String,
      enum: {
        values: CAMPAIGN_STATUSES,
        message: `Status must be one of: ${CAMPAIGN_STATUSES.join(', ')}`,
      },
      default: 'draft',
      index: true,
    },
    attachment: {
      type: campaignAttachmentSchema,
      default: null,
    },
    steps: {
      type: [sequenceStepSchema],
      default: [],
    },
    currentStep: {
      type: Number,
      default: 1,
      min: 1,
    },
    targetFilter: {
      emailStatus: { type: String, default: 'valid', trim: true },
      type: { type: String, default: 'all', trim: true },
      classification: { type: String, default: 'all', trim: true },
      source: { type: String, default: 'all', trim: true },
      country: { type: String, default: 'all', trim: true },
    },
    recipientIds: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Lead',
      },
    ],
    scheduledAt: {
      type: Date,
      default: null,
      index: true,
    },
    nextRunAt: {
      type: Date,
      default: null,
      index: true,
    },
    lastRunAt: {
      type: Date,
      default: null,
    },
    stats: {
      totalRecipients: { type: Number, default: 0 },
      sent: { type: Number, default: 0 },
      skipped: { type: Number, default: 0 },
      failed: { type: Number, default: 0 },
    },
  },
  {
    timestamps: true,
  }
);

campaignSchema.index({ status: 1, nextRunAt: 1 });
campaignSchema.index({ createdAt: -1 });

const Campaign = mongoose.model('Campaign', campaignSchema);

export { CAMPAIGN_STATUSES };
export default Campaign;
