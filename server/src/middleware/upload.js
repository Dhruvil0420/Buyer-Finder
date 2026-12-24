import path from 'node:path';
import multer from 'multer';
import ApiError from '../utils/ApiError.js';

const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB
const ALLOWED_MIME_TYPES = new Set([
  'text/csv',
  'application/csv',
  'application/vnd.ms-excel',
  'text/plain',
  'application/octet-stream',
]);

const storage = multer.memoryStorage();

function fileFilter(_req, file, cb) {
  const ext = path.extname(file.originalname || '').toLowerCase();
  const mime = (file.mimetype || '').toLowerCase();

  if (ext !== '.csv') {
    return cb(new ApiError(400, 'Only .csv files are allowed'));
  }

  if (mime && !ALLOWED_MIME_TYPES.has(mime)) {
    return cb(new ApiError(400, `Unsupported file type: ${mime}`));
  }

  return cb(null, true);
}

const csvUpload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: MAX_FILE_SIZE_BYTES,
    files: 1,
  },
});

export const uploadCsvSingle = csvUpload.single('file');
export { MAX_FILE_SIZE_BYTES };
export default csvUpload;
