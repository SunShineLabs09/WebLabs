
import dotenv from 'dotenv';
import path from 'node:path';

dotenv.config({
  path: path.resolve(process.cwd(), '.env'),
});

async function testGoogleSheets() {
  try {
    console.log('Checking Google Sheets configuration...');

    if (!process.env.GOOGLE_SPREADSHEET_ID) {
      throw new Error('GOOGLE_SPREADSHEET_ID is missing from root .env');
    }

    if (!process.env.GOOGLE_APPLICATION_CREDENTIALS) {
      throw new Error('GOOGLE_APPLICATION_CREDENTIALS is missing from root .env');
    }

    console.log('Spreadsheet ID loaded.');
    console.log('Credentials path loaded.');

    const { initializeLumivoSheets } =
      await import('./services/googleSheets.js');

    console.log('Connecting to Google Sheets...');

    await initializeLumivoSheets();

    console.log('SUCCESS: Google Sheets connected!');
  } catch (error) {
    console.error('Google Sheets connection failed:', error);
    process.exitCode = 1;
  }
}

void testGoogleSheets();
