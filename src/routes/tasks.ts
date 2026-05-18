// server/src/routes/tasks.ts
import { Router } from 'express';
import { extractTasksFromTranscript } from '../services/claudeService';

const router = Router();

// Endpoint: POST /api/tasks/extract
router.post('/extract', async (req, res) => {
  const { transcript } = req.body;

  if (typeof transcript !== 'string') {
    res.status(400).json({ error: 'Missing transcript string in request body.' });
    return;
  }

  if (!transcript.trim()) {
    res.status(200).json({
      summary: 'No messages to analyze.',
      tasks: [],
    });
    return;
  }

  try {
    const result = await extractTasksFromTranscript(transcript);
    res.status(200).json(result);
  } catch (error) {
    console.error('Task extraction route failed:', error);
    res.status(500).json({ error: 'Failed to extract tasks.' });
  }
});

export default router;
