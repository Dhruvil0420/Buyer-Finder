import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '.env') });

import app from './src/app.js';
import connectDB from './src/config/db.js';
import { startCampaignScheduler, stopCampaignScheduler } from './src/services/schedulerService.js';

const PORT = process.env.PORT || 5000;

async function startServer() {
  try {
    await connectDB();
    startCampaignScheduler();
    const server = app.listen(PORT, () => {
      console.log(`Server running in ${process.env.NODE_ENV || 'development'} mode on http://localhost:${PORT}`);
    });

    const shutdown = () => {
      stopCampaignScheduler();
      server.close(() => process.exit(0));
    };
    process.on('SIGINT', shutdown);
    process.on('SIGTERM', shutdown);
  } catch (error) {
    console.error('Failed to start server:', error.message);
    process.exit(1);
  }
}

startServer();
