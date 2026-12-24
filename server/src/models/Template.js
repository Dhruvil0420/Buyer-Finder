import mongoose from 'mongoose';

const TEMPLATE_CATEGORIES = ['intro', 'follow_up', 'wholesale', 'catalog', 'partnership', 'other'];

const templateSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Template name is required'],
      trim: true,
      maxlength: [120, 'Template name cannot exceed 120 characters'],
    },
    category: {
      type: String,
      enum: {
        values: TEMPLATE_CATEGORIES,
        message: `Category must be one of: ${TEMPLATE_CATEGORIES.join(', ')}`,
      },
      default: 'intro',
      index: true,
    },
    subject: {
      type: String,
      required: [true, 'Subject is required'],
      trim: true,
      maxlength: [240, 'Subject cannot exceed 240 characters'],
    },
    body: {
      type: String,
      required: [true, 'Template body is required'],
      trim: true,
      maxlength: [10000, 'Template body cannot exceed 10000 characters'],
    },
    isDefault: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
  }
);

templateSchema.index({ createdAt: -1 });

const Template = mongoose.model('Template', templateSchema);

export { TEMPLATE_CATEGORIES };
export default Template;
