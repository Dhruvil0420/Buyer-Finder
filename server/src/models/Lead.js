import mongoose from 'mongoose';

const EMAIL_STATUSES = ['valid', 'pending', 'unknown', 'catch-all', 'invalid', 'missing'];
const LEAD_SOURCES = ['manual', 'linkedin', 'apollo', 'website', 'referral', 'csv', 'other'];
const LEAD_TYPES = ['buyer', 'distributor', 'retailer', 'wholesaler', 'enterprise', 'partner', 'other'];

const leadSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Lead name is required'],
      trim: true,
      maxlength: [120, 'Name cannot exceed 120 characters'],
    },
    company: {
      type: String,
      required: [true, 'Company name is required'],
      trim: true,
      maxlength: [160, 'Company name cannot exceed 160 characters'],
    },
    email: {
      type: String,
      trim: true,
      lowercase: true,
      default: '',
      validate: {
        validator(value) {
          return !value || /^\S+@\S+\.\S+$/.test(value);
        },
        message: 'Please provide a valid email address',
      },
      index: true,
    },
    phone: {
      type: String,
      trim: true,
      default: '',
      maxlength: [40, 'Phone cannot exceed 40 characters'],
    },
    website: {
      type: String,
      trim: true,
      default: '',
      maxlength: [255, 'Website cannot exceed 255 characters'],
    },
    city: {
      type: String,
      trim: true,
      default: '',
      maxlength: [100, 'City cannot exceed 100 characters'],
    },
    state: {
      type: String,
      trim: true,
      default: '',
      maxlength: [100, 'State cannot exceed 100 characters'],
    },
    country: {
      type: String,
      trim: true,
      default: '',
      maxlength: [100, 'Country cannot exceed 100 characters'],
      index: true,
    },
    source: {
      type: String,
      trim: true,
      lowercase: true,
      default: 'manual',
      maxlength: [80, 'Source cannot exceed 80 characters'],
      index: true,
    },
    type: {
      type: String,
      trim: true,
      lowercase: true,
      default: 'buyer',
      maxlength: [80, 'Type cannot exceed 80 characters'],
      index: true,
    },
    classification: {
      type: String,
      enum: {
        values: ['', 'business', 'individual', 'unknown'],
        message: 'Classification must be business, individual, or unknown',
      },
      default: '',
      index: true,
    },
    emailStatus: {
      type: String,
      enum: {
        values: EMAIL_STATUSES,
        message: `Email status must be one of: ${EMAIL_STATUSES.join(', ')}`,
      },
      default: 'unknown',
      index: true,
    },
    contacted: {
      type: Boolean,
      default: false,
      index: true,
    },
    contactedAt: {
      type: Date,
      default: null,
    },
    unsubscribed: {
      type: Boolean,
      default: false,
      index: true,
    },
    unsubscribedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

leadSchema.index({ createdAt: -1 });
leadSchema.index({ name: 'text', company: 'text', email: 'text', city: 'text', country: 'text' });

const Lead = mongoose.model('Lead', leadSchema);

export { EMAIL_STATUSES, LEAD_SOURCES, LEAD_TYPES };
export default Lead;
