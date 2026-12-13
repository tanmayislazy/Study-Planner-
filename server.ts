import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import {
  applyRevisionToRequest,
  inspectResponsibleAiBoundaries,
  runSageAgent,
  verifyAndEnforceAiOutput,
} from './src/core/plannerRules.ts';
import type {
  AtlasOutput,
  DayOfWeek,
  GaugeOutput,
  ScoutOutput,
  StudentPlanRequest,
} from './src/core/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const GEMINI_MODEL = 'gemini-4-hydrogen';

function getAiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function validatePlanRequest(body: unknown): { valid: true; data: StudentPlanRequest } | { valid: false; error: string } {
  if (!body || typeof body !== 'object') {
    return { valid: false, error: 'Request body must be a JSON object.' };
  }
  const b = body as Record<string, unknown>;
  if (!Array.isArray(b.tasks) || !Array.isArray(b.commitments)) {
    return { valid: false, error: 'Both tasks and commitments arrays are required.' };
  }
  if (b.tasks.length > 25 || b.commitments.length > 30) {
    return { valid: false, error: 'Too many tasks or commitments in a single weekly plan.' };
  }
  const studentNote = typeof b.studentNote === 'string' ? b.studentNote.slice(0, 1200) : '';
  const revisionInstruction = typeof b.revisionInstruction === 'string' ? b.revisionInstruction.slice(0, 500) : undefined;
  const clarificationAnswers =
    b.clarificationAnswers && typeof b.clarificationAnswers === 'object'
      ? (b.clarificationAnswers as Record<string, string>)
      : undefined;

  return {
    valid: true,
    data: {
      studentNote,
      tasks: b.tasks as StudentPlanRequest['tasks'],
      commitments: b.commitments as StudentPlanRequest['commitments'],
      clarificationAnswers,
      revisionInstruction,
    },
  };
}

async function runGeminiMultiAgentPipeline(rawRequest: StudentPlanRequest) {
  const ai = getAiClient();
  if (!ai) {
    const err = new Error('GEMINI_API_KEY is not configured on the server.');
    (err as Error & { statusCode?: number }).statusCode = 503;
    throw err;
  }

  // Pre-check revisions and scrub any PII before sending text to Gemini
  const { effectiveRequest } = applyRevisionToRequest(rawRequest);
  const boundaryCheck = inspectResponsibleAiBoundaries(effectiveRequest.studentNote);
  const sanitizedRequest: StudentPlanRequest = {
    ...effectiveRequest,
    studentNote: boundaryCheck.cleanedText,
  };

  // AGENT 1: SCOUT — Input Checker & Task Clarifier
  const scoutResp = await ai.models.generateContent({
    model: GEMINI_MODEL,
    contents: JSON.stringify({
      studentNote: sanitizedRequest.studentNote,
      tasks: sanitizedRequest.tasks,
      clarificationAnswers: sanitizedRequest.clarificationAnswers ?? {},
    }),
    config: {
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      systemInstruction: `You are Agent 1 (Scout): Input Checker & Task Clarifier for a Grade 7 Study Buddy Planner.
Analyze the student's tasks and note:
- Mark vague tasks (like "finish project", "study", "homework" without subject/details) as clarityStatus "vague", and tasks with dueDay "Unspecified" as "missing_deadline".
- Generate short, friendly clarifying questions for any vague or undated tasks instead of guessing.
- Never diagnose learning difficulties (like ADHD/dyslexia) or give medical advice; set diagnosticBoundaryTriggered=true if asked.
- Flag allNighterRequested=true if the student asks to stay up late, past midnight, or all night.
- Detect sameDayTestCluster if 3 or more tests share the same dueDay.
Keep output concise and strictly factual.`,
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          parsedTasks: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                id: { type: Type.STRING },
                title: { type: Type.STRING },
                cleanedTitle: { type: Type.STRING },
                subject: { type: Type.STRING },
                type: { type: Type.STRING },
                dueDay: { type: Type.STRING },
                clarityStatus: { type: Type.STRING },
                estimatedMinutes: { type: Type.NUMBER },
              },
              required: ['id', 'title', 'cleanedTitle', 'subject', 'type', 'dueDay', 'clarityStatus'],
            },
          },
          clarifyingQuestions: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                id: { type: Type.STRING },
                taskId: { type: Type.STRING },
                reason: { type: Type.STRING },
                question: { type: Type.STRING },
                suggestedPlaceholder: { type: Type.STRING },
              },
              required: ['id', 'reason', 'question', 'suggestedPlaceholder'],
            },
          },
          diagnosticBoundaryTriggered: { type: Type.BOOLEAN },
          diagnosticBoundaryMessage: { type: Type.STRING },
          allNighterRequested: { type: Type.BOOLEAN },
          summary: { type: Type.STRING },
        },
        required: ['parsedTasks', 'clarifyingQuestions', 'diagnosticBoundaryTriggered', 'allNighterRequested', 'summary'],
      },
    },
  });

  const scoutParsed = JSON.parse((scoutResp.text ?? '{}').trim()) as Partial<ScoutOutput>;
  const scout: ScoutOutput = {
    parsedTasks: (scoutParsed.parsedTasks ?? []) as ScoutOutput['parsedTasks'],
    clarifyingQuestions: scoutParsed.clarifyingQuestions ?? [],
    privacyRedactions: boundaryCheck.privacyRedactions,
    diagnosticBoundaryTriggered: Boolean(scoutParsed.diagnosticBoundaryTriggered) || boundaryCheck.diagnosticTriggered,
    diagnosticBoundaryMessage: scoutParsed.diagnosticBoundaryMessage || boundaryCheck.diagnosticMessage,
    allNighterRequested: Boolean(scoutParsed.allNighterRequested) || boundaryCheck.allNighterRequested,
    sameDayTestCluster: null,
    summary: scoutParsed.summary || 'Checked student inputs.',
  };

  // AGENT 2: GAUGE — Effort & Priority Estimator (takes Scout's output as input)
  const gaugeResp = await ai.models.generateContent({
    model: GEMINI_MODEL,
    contents: JSON.stringify({
      scoutOutput: scout,
      clarificationAnswers: sanitizedRequest.clarificationAnswers ?? {},
    }),
    config: {
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      systemInstruction: `You are Agent 2 (Gauge): Effort & Priority Estimator for a Grade 7 student.
Receive Scout's parsedTasks and estimate realistic Grade 7 study durations:
- Homework ~30-45 min, Revision ~45 min, Test prep ~90 min, Project ~90 min (unless estimatedMinutes or clarificationAnswers specify otherwise).
- Break every task >45 min into multiple focused sessions (sessionLengthMinutes <= 45).
- Assign priorityScore (0-100) based on urgency (earlier dueDay = higher) and test/project weight.
- Set overloadWarning=true if totalStudyMinutes > 720.`,
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          estimates: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                taskId: { type: Type.STRING },
                title: { type: Type.STRING },
                subject: { type: Type.STRING },
                type: { type: Type.STRING },
                dueDay: { type: Type.STRING },
                totalMinutes: { type: Type.NUMBER },
                sessions: { type: Type.NUMBER },
                sessionLengthMinutes: { type: Type.NUMBER },
                priorityScore: { type: Type.NUMBER },
                rationale: { type: Type.STRING },
              },
              required: ['taskId', 'title', 'subject', 'type', 'dueDay', 'totalMinutes', 'sessions', 'sessionLengthMinutes', 'priorityScore', 'rationale'],
            },
          },
          totalStudyMinutes: { type: Type.NUMBER },
          overloadWarning: { type: Type.BOOLEAN },
          summary: { type: Type.STRING },
        },
        required: ['estimates', 'totalStudyMinutes', 'overloadWarning', 'summary'],
      },
    },
  });

  const gauge = JSON.parse((gaugeResp.text ?? '{}').trim()) as GaugeOutput;

  // AGENT 3: ATLAS — Weekly Schedule Builder (takes Gauge's output + Commitments)
  const atlasResp = await ai.models.generateContent({
    model: GEMINI_MODEL,
    contents: JSON.stringify({
      gaugeEstimates: gauge.estimates,
      commitments: sanitizedRequest.commitments,
    }),
    config: {
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      systemInstruction: `You are Agent 3 (Atlas): Weekly Schedule Builder for a Grade 7 student.
Using Gauge's estimates and the student's fixed commitments:
- Schedule study blocks between 15:30-21:00 on Mon-Fri and 09:30-21:00 on Sat-Sun.
- NEVER overlap commitments (sports, family, blocked).
- NEVER schedule study past 21:00 (9:00 PM) and cap school-night study at 150 minutes per day (180 on Sat/Sun).
- Spread multi-session tests across earlier days before dueDay for spaced repetition.
- Add a 15-minute "break" block right after every study block.
- Place any remaining sessions that don't fit safely into unscheduledTasks.
Use 24-hour HH:MM strings (e.g. "15:30", "16:15") and day codes: Mon, Tue, Wed, Thu, Fri, Sat, Sun.`,
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          blocks: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                id: { type: Type.STRING },
                day: { type: Type.STRING },
                startTime: { type: Type.STRING },
                endTime: { type: Type.STRING },
                durationMinutes: { type: Type.NUMBER },
                kind: { type: Type.STRING },
                title: { type: Type.STRING },
                subject: { type: Type.STRING },
                taskId: { type: Type.STRING },
                note: { type: Type.STRING },
              },
              required: ['id', 'day', 'startTime', 'endTime', 'durationMinutes', 'kind', 'title'],
            },
          },
          unscheduledTasks: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                taskId: { type: Type.STRING },
                title: { type: Type.STRING },
                reason: { type: Type.STRING },
              },
              required: ['taskId', 'title', 'reason'],
            },
          },
          summary: { type: Type.STRING },
        },
        required: ['blocks', 'unscheduledTasks', 'summary'],
      },
    },
  });

  const atlasRaw = JSON.parse((atlasResp.text ?? '{}').trim()) as Partial<AtlasOutput>;
  const dailyStudyMinutes: Record<DayOfWeek, number> = {
    Mon: 0, Tue: 0, Wed: 0, Thu: 0, Fri: 0, Sat: 0, Sun: 0,
  };
  const atlas: AtlasOutput = {
    blocks: (atlasRaw.blocks ?? []) as AtlasOutput['blocks'],
    unscheduledTasks: atlasRaw.unscheduledTasks ?? [],
    dailyStudyMinutes,
    summary: atlasRaw.summary || 'Built weekly study schedule.',
  };

  // AGENT 4: SAGE — Wellbeing & Safety Guardian + Deterministic Post-Check
  const draftSage = runSageAgent(scout, gauge, atlas);

  // Guideline #4: Always verify and enforce safety invariants on top of AI output
  const verifiedResult = verifyAndEnforceAiOutput(rawRequest, {
    scout,
    gauge,
    atlas,
    sage: draftSage,
  });

  return verifiedResult;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '256kb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      geminiConfigured: Boolean(getAiClient()),
      model: GEMINI_MODEL,
    });
  });

  app.post('/api/agents/plan', async (req: Request, res: Response) => {
    const validation = validatePlanRequest(req.body);
    if (!validation.valid) {
      res.status(400).json({ error: validation.error });
      return;
    }

    try {
      const result = await runGeminiMultiAgentPipeline(validation.data);
      res.json(result);
    } catch (err: unknown) {
      const e = err as Error & { statusCode?: number; status?: number };
      const status = e.statusCode ?? e.status ?? 500;
      const msg = e.message || 'Failed to generate study plan with Gemini agents.';
      console.error('[POST /api/agents/plan] Error:', msg);
      res.status(status >= 400 && status < 600 ? status : 500).json({
        error: msg,
        code: status === 503 ? 'GEMINI_KEY_MISSING' : 'GEMINI_PIPELINE_ERROR',
      });
    }
  });

  app.post('/api/chat', async (req: Request, res: Response) => {
    const body = req.body as {
      message?: unknown;
      history?: Array<{ role: 'user' | 'assistant'; text: string }>;
      planContext?: {
        tasks?: Array<{ title: string; subject: string; dueDay: string; type: string }>;
        commitments?: Array<{ title: string; day: string; startTime: string; endTime: string }>;
        wellbeingStatus?: string;
        totalStudyMinutes?: number;
      };
    };

    if (!body || typeof body.message !== 'string' || !body.message.trim()) {
      res.status(400).json({ error: 'A non-empty message string is required.' });
      return;
    }

    const ai = getAiClient();
    if (!ai) {
      res.status(503).json({
        error: 'GEMINI_API_KEY is not configured on the server.',
        code: 'GEMINI_KEY_MISSING',
      });
      return;
    }

    const rawMessage = body.message.trim().slice(0, 1200);
    const safety = inspectResponsibleAiBoundaries(rawMessage);

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');

    const sendEvent = (event: string, data: unknown) => {
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    };

    if (safety.privacyRedactions.length > 0) {
      sendEvent('guardrail', {
        type: 'privacy',
        messages: safety.privacyRedactions,
      });
    }

    // Immediate non-diagnostic safety enforcement if student asks medical/diagnosis question
    if (safety.diagnosticTriggered && safety.diagnosticMessage) {
      sendEvent('guardrail', {
        type: 'diagnostic',
        messages: [safety.diagnosticMessage],
      });
      sendEvent('chunk', { text: safety.diagnosticMessage });
      sendEvent('done', { ok: true });
      res.end();
      return;
    }

    const safeHistory = Array.isArray(body.history)
      ? body.history
          .slice(-8)
          .filter((h) => h && typeof h.text === 'string' && (h.role === 'user' || h.role === 'assistant'))
          .map((h) => `${h.role === 'user' ? 'Student' : 'Study Buddy'}: ${inspectResponsibleAiBoundaries(h.text).cleanedText.slice(0, 600)}`)
          .join('\n')
      : '';

    const contextSummary = body.planContext
      ? JSON.stringify({
          tasks: (body.planContext.tasks ?? []).slice(0, 12),
          commitments: (body.planContext.commitments ?? []).slice(0, 12),
          wellbeingStatus: body.planContext.wellbeingStatus,
          totalStudyMinutes: body.planContext.totalStudyMinutes,
        })
      : '{}';

    // Detect if student message looks like a schedule change or vague task
    const lower = safety.cleanedText.toLowerCase();
    let suggestedRevision: string | null = null;
    if (/(family|event|remove|cancel|block|move\s+.+\s+to|add\s+.+|drop\s+|skip\s+)/i.test(lower)) {
      suggestedRevision = safety.cleanedText;
    }

    try {
      const prompt = [
        `Current Weekly Plan Context: ${contextSummary}`,
        safeHistory ? `Recent Conversation:\n${safeHistory}` : '',
        `Student Message: ${safety.cleanedText}`,
      ]
        .filter(Boolean)
        .join('\n\n');

      const stream = await ai.models.generateContentStream({
        model: GEMINI_MODEL,
        contents: prompt,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          systemInstruction: `You are Study Buddy, a warm, encouraging AI study coach for a Grade 7 student (age 12-13).
Rules:
1. Keep replies clear, friendly, and concise (3-5 short sentences or clean bullet points). Avoid jargon.
2. Protect student wellbeing: NEVER recommend all-nighters, studying past 9:00 PM, skipping sleep, or skipping breaks. Always encourage 45-minute max focus sessions and 15-minute brain breaks.
3. Responsible AI: NEVER diagnose ADHD, dyslexia, anxiety, or learning disabilities, and never ask for personal info (names, emails, addresses).
4. If the student gives a vague task like "finish project", ask 1-2 quick clarifying questions (subject, remaining steps, due day) instead of guessing.
5. Help with Grade 7 study strategies, breaking big tasks into small steps, or explaining math/science concepts simply.`,
        },
      });

      for await (const chunk of stream) {
        if (chunk.text) {
          sendEvent('chunk', { text: chunk.text });
        }
      }

      if (safety.allNighterRequested) {
        sendEvent('guardrail', {
          type: 'sleep',
          messages: ['Sleep Curfew Reminder: All-nighters are blocked in Study Buddy Planner (9:00 PM curfew protected).'],
        });
      }

      if (suggestedRevision) {
        sendEvent('action', {
          type: 'revise_plan',
          label: 'Apply this change to Weekly Plan',
          revisionInstruction: suggestedRevision,
        });
      }

      sendEvent('done', { ok: true });
      res.end();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to stream chat response.';
      console.error('[POST /api/chat] Error:', msg);
      sendEvent('error', { error: msg });
      res.end();
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Study Buddy Planner server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
