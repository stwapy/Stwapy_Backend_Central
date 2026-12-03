import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';

function requiredSecret(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`${name} must be set in the environment`);
  }
  return value;
}

// Try loading root .env first, then local .env
const rootEnvPath = path.resolve(process.cwd(), '../.env');
const currentEnvPath = path.resolve(process.cwd(), '.env');

if (fs.existsSync(rootEnvPath)) {
  dotenv.config({ path: rootEnvPath });
} else if (fs.existsSync(currentEnvPath)) {
  dotenv.config({ path: currentEnvPath });
} else {
  dotenv.config();
}

export const config = {
  port: parseInt(process.env.CENTRAL_PORT || '4000', 10),
  jwtSecret: requiredSecret('CENTRAL_JWT_SECRET'),
  jwtExpiresIn: '24h',
  internalServiceSecret: requiredSecret('CENTRAL_INTERNAL_SERVICE_SECRET'),
  companyName: process.env.NEXT_PUBLIC_COMPANY_NAME || 'Stwapy Technologies Pvt LTD',
  corsOrigin: process.env.CORS_ORIGIN || '*',

  // Google Sheets
  googleSheetsEnabled: process.env.GOOGLE_SHEETS_ENABLED === 'true',
  googleSheetsSpreadsheetId: process.env.GOOGLE_SHEETS_SPREADSHEET_ID || '',
  googleSheetsWebAppUrl: process.env.GOOGLE_SHEETS_WEB_APP_URL || '',
  googleSheetsWebhookToken: process.env.GOOGLE_SHEETS_WEBHOOK_TOKEN || '',
  googleSheetsWorksheet: process.env.GOOGLE_SHEETS_WORKSHEET || 'Transactions',

  // Database files
  dataFile: path.resolve(process.cwd(), 'data/central.db.json'),
  legacyDbFile: path.resolve(process.cwd(), 'central.db')
};
