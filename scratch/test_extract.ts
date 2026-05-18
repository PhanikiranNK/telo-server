import { extractTasksFromTranscript } from '../src/services/claudeService';
import * as dotenv from 'dotenv';
import * as path from 'path';

dotenv.config({ path: path.join(__dirname, '../.env') });

async function run() {
  const transcript = `[10:14:02 AM] Kiran: please draft the design spec slides
[10:14:35 AM] Phanikiran: will do that by tonight`;

  try {
    console.log('Running extraction with transcript:\n', transcript);
    const res = await extractTasksFromTranscript(transcript);
    console.log('\nSUCCESS RESULT:');
    console.log(JSON.stringify(res, null, 2));
  } catch (err: any) {
    console.error('\nEXTRACTION FAILED:', err.message);
    if (err.stack) {
      console.error(err.stack);
    }
  }
}

run();
