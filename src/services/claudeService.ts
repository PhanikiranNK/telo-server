// server/src/services/claudeService.ts
import * as dotenv from 'dotenv';

dotenv.config();

export interface ExtractedTask {
  text: string;
  assignee?: string;
  done: boolean;
}

export interface ClaudeExtractionResult {
  tasks: ExtractedTask[];
  summary: string;
}

export async function extractTasksFromTranscript(transcript: string): Promise<ClaudeExtractionResult> {
  const geminiApiKey = process.env.GEMINI_API_KEY?.replace(/['"\r]/g, '').trim();
  const anthropicApiKey = process.env.ANTHROPIC_API_KEY?.replace(/['"\r]/g, '').trim();

  // 1. GEMINI API WIRING (User-Preferred Free Tier)
  if (geminiApiKey) {
    try {
      console.log('🤖 Utilizing Gemini AI Engine for structured task extraction...');
      
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${geminiApiKey}`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            contents: [
              {
                parts: [
                  {
                    text: `You are an expert AI task parser. Analyze the following team chat transcript and extract clear, actionable tasks. For each task, identify who it is assigned to (the assignee). Respond with a JSON object matching this structure:
{
  "summary": "Short 1-sentence recap of what the chat was about",
  "tasks": [
    { "text": "Task description, starting with a verb", "assignee": "Name of the team member assigned", "done": false }
  ]
}

Here is the transcript:
${transcript}`
                  }
                ]
              }
            ],
            generationConfig: {
              responseMimeType: 'application/json'
            }
          })
        }
      );

      if (!response.ok) {
        throw new Error(`Gemini API error: ${response.status} ${response.statusText}`);
      }

      const data = await response.json() as {
        candidates?: { content?: { parts?: { text?: string }[] } }[]
      };

      const jsonText = data.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!jsonText) {
        throw new Error('Gemini returned an empty response candidate.');
      }

      const result = JSON.parse(jsonText) as ClaudeExtractionResult;
      console.log('✅ Gemini structured extraction successful!');
      return result;

    } catch (error) {
      console.error('❌ Gemini task extraction failed:', error);
      console.warn('⚠️  Falling back to other providers or local extraction.');
    }
  }

  // 2. CLAUDE API BACKUP WIRING
  if (anthropicApiKey) {
    try {
      console.log('🤖 Utilizing Anthropic Claude AI for task extraction...');
      const response = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': anthropicApiKey,
          'anthropic-version': '2023-06-01'
        },
        body: JSON.stringify({
          model: 'claude-3-5-sonnet-20241022',
          max_tokens: 1024,
          messages: [
            {
              role: 'user',
              content: `You are an expert AI task parser. Analyze the following team chat transcript and extract clear, actionable tasks. For each task, identify who it is assigned to (the assignee). Respond ONLY with a valid JSON object matching this structure:
{
  "summary": "Short 1-sentence recap of what the chat was about",
  "tasks": [
    { "text": "Task description, starting with a verb", "assignee": "Name of the team member assigned", "done": false }
  ]
}

Here is the transcript:
${transcript}`
            }
          ]
        })
      });

      if (!response.ok) {
        throw new Error(`Anthropic API error: ${response.status}`);
      }

      const data = await response.json() as { content: { text: string }[] };
      const contentText = data.content[0]?.text;
      if (!contentText) {
        throw new Error('Empty response from Anthropic API');
      }

      const jsonMatch = contentText.match(/\{[\s\S]*\}/);
      const jsonString = jsonMatch ? jsonMatch[0] : contentText;
      return JSON.parse(jsonString) as ClaudeExtractionResult;

    } catch (error) {
      console.error('❌ Claude API task extraction failed:', error);
      console.warn('⚠️  Falling back to local regex extraction.');
    }
  }

  // 3. SECURE LOCAL REGEX FALLBACK
  console.warn('⚠️  No active AI API Keys found (GEMINI_API_KEY / ANTHROPIC_API_KEY). Running local regex extractor.');
  return fallbackRegexExtractor(transcript);
}

function fallbackRegexExtractor(transcript: string): ClaudeExtractionResult {
  const tasks: ExtractedTask[] = [];
  const lines = transcript.split('\n');

  const actionKeywords = [
    /can you (.+?)(?:\?|$)/i,
    /please (.+?)(?:\.|$)/i,
    /update (.+?)(?:\.|$)/i,
    /add (.+?)(?:\.|$)/i,
    /review (.+?)(?:\.|$)/i,
    /patch (.+?)(?:\.|$)/i,
    /deploy (.+?)(?:\.|$)/i
  ];

  for (const line of lines) {
    const matchSender = line.match(/\]\s+([^:]+):/);
    const sender = matchSender ? matchSender[1]?.trim() : undefined;

    for (const pattern of actionKeywords) {
      const matchText = line.match(pattern);
      if (matchText && matchText[1]) {
        const text = matchText[1].trim();
        if (text.length > 8) {
          const newTask: ExtractedTask = {
            text: text.charAt(0).toUpperCase() + text.slice(1),
            done: false
          };
          if (sender !== undefined) {
            newTask.assignee = sender;
          }
          tasks.push(newTask);
        }
      }
    }
  }

  return {
    summary: `Extracted ${tasks.length} task(s) from conversation history.`,
    tasks
  };
}
