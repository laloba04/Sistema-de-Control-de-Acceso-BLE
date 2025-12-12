// Load environment variables from .env file for local development
// This file should be imported at the top of your index.ts file
import * as dotenv from 'dotenv';
import * as path from 'path';
import * as fs from 'fs';
import * as logger from 'firebase-functions/logger';

// Determine environment
const isProduction = process.env.NODE_ENV === 'production';

// Path to .env file (one directory up from functions)
const envPath = path.resolve(__dirname, '../../.env');

// Only load from .env file in development
if (!isProduction && fs.existsSync(envPath)) {
  dotenv.config({ path: envPath });
  logger.info('Loaded environment variables from .env file');
} else if (!isProduction) {
  logger.warn('No .env file found at:', envPath);
  logger.info('Using default environment variables');
} else {
  logger.info('Running in production mode, using deployed environment variables');
}
