import mongoose from 'mongoose';

const BUYER_STATUSES = ['new', 'contacted', 'replied', 'qualified', 'archived'];

const buyerSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Buyer name is required'],
      trim: true,
      maxlength: [120, 'Name cannot exceed 120 characters'],
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^\S+@\S+\.\S+$/, 'Please provide a valid email address'],
    },
    company: {
      type: String,
      required: [true, 'Company name is required'],
      trim: true,
      maxlength: [160, 'Company name cannot exceed 160 characters'],
    },
    role: {
      type: String,
      trim: true,
      default: '',
      maxlength: [120, 'Role cannot exceed 120 characters'],
    },
    status: {
      type: String,
      enum: {
        values: BUYER_STATUSES,
        message: `Status must be one of: ${BUYER_STATUSES.join(', ')}`,
      },
      default: 'new',
      index: true,
    },
    notes: {
      type: String,
      trim: true,
      default: '',
      maxlength: [2000, 'Notes cannot exceed 2000 characters'],
    },
    lastContactedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

buyerSchema.index({ name: 'text', company: 'text', email: 'text' });

const Buyer = mongoose.model('Buyer', buyerSchema);

export { BUYER_STATUSES };
export default Buyer;
