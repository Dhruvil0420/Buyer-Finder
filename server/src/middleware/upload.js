import path from 'node:path';
import multer from 'multer';
import ApiError from '../utils/ApiError.js';

const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB for CSV
const MAX_PDF_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB for PDF

const ALLOWED_CSV_MIME_TYPES = new Set([
  'text/csv',
  'application/csv',
  'application/vnd.ms-excel',
  'text/plain',
  'application/octet-stream',
]);

const ALLOWED_PDF_MIME_TYPES = new Set([
  'application/pdf',
  'application/x-pdf',
  'application/octet-stream',
]);

const storage = multer.memoryStorage();

function csvFileFilter(_req, file, cb) {
  const ext = path.extname(file.originalname || '').toLowerCase();
  const mime = (file.mimetype || '').toLowerCase();

  if (ext !== '.csv') {
    return cb(new ApiError(400, 'Only .csv files are allowed'));
  }

  if (mime && !ALLOWED_CSV_MIME_TYPES.has(mime)) {
    return cb(new ApiError(400, `Unsupported file type: ${mime}`));
  }

  return cb(null, true);
}

function pdfFileFilter(_req, file, cb) {
  const ext = path.extname(file.originalname || '').toLowerCase();
  const mime = (file.mimetype || '').toLowerCase();

  if (ext !== '.pdf') {
    return cb(new ApiError(400, 'Only .pdf attachments are allowed'));
  }

  if (mime && !ALLOWED_PDF_MIME_TYPES.has(mime)) {
    return cb(new ApiError(400, `Unsupported attachment type: ${mime}`));
  }

  return cb(null, true);
}

const csvUpload = multer({
  storage,
  fileFilter: csvFileFilter,
  limits: {
    fileSize: MAX_FILE_SIZE_BYTES,
    files: 1,
  },
});

const pdfUpload = multer({
  storage,
  fileFilter: pdfFileFilter,
  limits: {
    fileSize: MAX_PDF_SIZE_BYTES,
    files: 1,
  },
});

export const uploadCsvSingle = csvUpload.single('file');
export const uploadPdfSingle = pdfUpload.single('attachment');
export { MAX_FILE_SIZE_BYTES, MAX_PDF_SIZE_BYTES };
export default csvUpload;
