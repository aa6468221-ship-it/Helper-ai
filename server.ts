import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import JSZip from 'jszip';
import { GoogleGenAI } from '@google/genai';
import {
  buildExamResult,
  isObjectiveAnswerCorrect,
  isObjectiveFormat,
  reconcileQuestionMarks,
  safeExtractJson,
  sanitizeExternalUrl,
  getDomainLabel,
} from './src/utils/examMath.ts';
import type {
  DifficultyLevel,
  EducationalImage,
  ExamType,
  ExplanationStyle,
  FlashcardItem,
  QuestionEvaluation,
  QuestionFormat,
  ReasoningLevel,
  StudentProfile,
  StudyMaterialType,
  TestConfig,
  TestPaper,
  TestQuestion,
  WebSource,
} from './src/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

const ALLOWED_MODELS = new Set(['gemini-helium', 'gemini-3.5-flash-lite']);
const ALLOWED_THINKING_LEVELS = new Set<ReasoningLevel>(['minimal', 'low', 'medium', 'high']);

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY is not configured on the server. Add it in Settings > Secrets to enable AI responses.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      timeout: 60_000,
      headers: { 'User-Agent': 'aistudio-build' },
    },
  });
}

function resolveModel(requested?: string): string {
  if (requested && ALLOWED_MODELS.has(requested)) return requested;
  return 'gemini-helium';
}

function getFallbackModel(primary: string): string {
  return primary === 'gemini-helium' ? 'gemini-3.5-flash-lite' : 'gemini-helium';
}

function resolveThinkingLevel(requested?: string, model?: string): ReasoningLevel | undefined {
  if (!requested || !ALLOWED_THINKING_LEVELS.has(requested as ReasoningLevel)) return undefined;
  if (model === 'gemini-3.5-flash-lite' && requested !== 'minimal' && requested !== 'low') {
    return 'minimal';
  }
  return requested as ReasoningLevel;
}

function isRetryableModelError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return (
    msg.includes('429') ||
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('Rate limit') ||
    msg.includes('503') ||
    msg.includes('high demand') ||
    msg.includes('UNAVAILABLE') ||
    msg.includes('TimeoutError') ||
    msg.includes('timed out') ||
    msg.includes('aborted due to timeout')
  );
}

function isDailyQuotaError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return (msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED')) && /per day/i.test(msg);
}

function extractInteractionText(interaction: unknown): string {
  if (!interaction || typeof interaction !== 'object') return '';
  const obj = interaction as {
    output_text?: string;
    steps?: Array<{
      type?: string;
      content?: Array<{ type?: string; text?: string }>;
    }>;
  };
  if (typeof obj.output_text === 'string' && obj.output_text.trim()) {
    return obj.output_text.trim();
  }
  if (Array.isArray(obj.steps)) {
    const chunks: string[] = [];
    for (const step of obj.steps) {
      if (step?.type === 'model_output' && Array.isArray(step.content)) {
        for (const block of step.content) {
          if (block?.type === 'text' && typeof block.text === 'string') {
            chunks.push(block.text);
          }
        }
      }
    }
    if (chunks.length > 0) return chunks.join('').trim();
  }
  return '';
}

async function createInteractionWithFallback(
  ai: GoogleGenAI,
  payload: Record<string, unknown>,
  options: { timeoutMs: number; preferredModel: string; isStreaming?: boolean; disableFallback?: boolean }
): Promise<{ result: unknown; usedModel: string; fellBack: boolean }> {
  const primary = resolveModel(options.preferredModel);
  const fallback = getFallbackModel(primary);
  const candidates = options.disableFallback
    ? [primary]
    : [primary, fallback, fallback];

  let lastErr: unknown;
  for (let i = 0; i < candidates.length; i += 1) {
    const candidateModel = candidates[i];
    const reqPayload: Record<string, unknown> = {
      ...payload,
      model: candidateModel,
    };

    // On retry of fallback model with response_format, switch to prompt-enforced JSON
    // (some complex nested schemas intermittently trigger 503 on flash-lite).
    const usePromptJsonFallback =
      i === 2 &&
      Boolean(payload.response_format) &&
      typeof payload.input === 'string';
    if (usePromptJsonFallback) {
      const rf = payload.response_format as { schema?: unknown };
      delete reqPayload.response_format;
      if (rf?.schema) {
        reqPayload.input = `${payload.input}\n\nIMPORTANT: Return ONLY valid JSON (no markdown fences, no commentary) matching this JSON schema:\n${JSON.stringify(rf.schema)}`;
      }
    }

    const existingGenConfig = (payload.generation_config ?? {}) as Record<string, unknown>;
    const requestedThinking =
      typeof existingGenConfig.thinking_level === 'string'
        ? existingGenConfig.thinking_level
        : 'minimal';
    const resolvedThinking = resolveThinkingLevel(requestedThinking, candidateModel) ?? 'minimal';
    reqPayload.generation_config = {
      ...existingGenConfig,
      thinking_level: resolvedThinking,
    };

    // Brief backoff only before retrying the same fallback model on a transient 503
    if (i === 2) {
      await new Promise((r) => setTimeout(r, 800));
    }

    try {
      const result = await ai.interactions.create(
        reqPayload as unknown as Parameters<typeof ai.interactions.create>[0],
        { maxRetries: 0, timeout: options.timeoutMs }
      );
      return { result, usedModel: candidateModel, fellBack: candidateModel !== primary };
    } catch (err) {
      lastErr = err;
      if (!isRetryableModelError(err)) throw err;
      // Skip repeating the exact same model on a hard daily quota limit
      if (i === 1 && isDailyQuotaError(err)) break;
      // If fallback already failed with something non-503 on second attempt, stop
      if (i === 1 && !String(err).includes('503') && !String(err).includes('high demand') && !String(err).includes('TimeoutError')) {
        break;
      }
    }
  }
  throw lastErr;
}

function buildMultimodalReferenceInput(
  textPrompt: string,
  sourceContext?: string,
  sourcePdfBase64?: string,
  sourceFileName?: string
): string | Array<Record<string, unknown>> {
  const safePdf = typeof sourcePdfBase64 === 'string' && sourcePdfBase64.length > 0 ? sourcePdfBase64 : '';
  const safeText = typeof sourceContext === 'string' ? sourceContext.trim() : '';

  if (!safePdf) {
    return safeText
      ? `${textPrompt}\n\nReference material${sourceFileName ? ` (${sourceFileName})` : ''}:\n${safeText}`
      : textPrompt;
  }

  const content: Array<Record<string, unknown>> = [
    {
      type: 'document',
      mime_type: 'application/pdf',
      data: safePdf,
    },
  ];
  if (safeText) {
    content.push({
      type: 'text',
      text: `Additional reference notes:\n${safeText}`,
    });
  }
  content.push({ type: 'text', text: textPrompt });
  return [{ type: 'user_input', content }];
}

function stripHtmlTags(raw: string): string {
  return raw
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function buildTutorSystemInstruction(
  profile?: Partial<StudentProfile>,
  explanationStyle?: ExplanationStyle,
  usedWebSearch?: boolean
): string {
  const styleNotes: Record<string, string> = {
    balanced: 'Give well-structured, accurate explanations tailored to the student level.',
    simple: 'Explain in plain, simple language. Define any necessary technical terms clearly.',
    beginner: 'Teach as if the student is a complete beginner, building gently from intuition and analogies.',
    'step-by-step': 'Present every step logically and sequentially. Double-check all arithmetic and algebra.',
    'answer-only': 'Give only the final direct answer clearly without extra explanation unless essential.',
    'two-marks': 'Write a crisp, high-scoring 2-mark exam answer (2-4 concise sentences or 2 focused points).',
    'five-marks': 'Write a structured 5-mark exam answer with an introduction, numbered/bulleted key points, an equation or example, and a short conclusion.',
    'revision-points': 'Provide high-yield bullet points, key formulas, definitions, and common exam mistakes for fast revision.',
    'full-chapter': 'Deliver a thorough, cleanly organized chapter lesson covering overview, definitions, derivations/principles, worked examples, and summary.',
  };

  const parts: string[] = [
    'You are HELPER, a patient, accurate, knowledgeable personal AI study assistant.',
    'Tagline: Learn Anything. Understand Everything.',
    'You support every educational level (primary school through university, postgraduate, competitive exams, and independent study) across all countries, boards, curricula, and subjects.',
    'Core standards:',
    '- Respond in the same language the student writes in, unless they explicitly ask for another language.',
    '- Adapt depth, vocabulary, and mathematical rigor to the student academic level.',
    '- Format math cleanly using LaTeX ($inline$ and $$display$$), use Markdown headings, clean tables, and fenced code blocks with language tags.',
    '- Never fabricate facts, formulas, syllabus rules, or citations. If uncertain, state clearly what is uncertain or what assumption you are making.',
    '- Double-check calculations step by step before stating final numbers.',
    '- You are strictly a text-based educational assistant; never suggest voice input or audio playback features.',
  ];

  if (profile?.name) parts.push(`Student name: ${profile.name}`);
  if (profile?.academicLevel) parts.push(`Academic level: ${profile.academicLevel}`);
  if (profile?.boardOrUniversity) parts.push(`Curriculum / Board / University: ${profile.boardOrUniversity}`);
  if (profile?.subjects && profile.subjects.length > 0) {
    parts.push(`Student subjects: ${profile.subjects.slice(0, 12).join(', ')}`);
  }
  if (profile?.preferredLanguage) parts.push(`Default preferred language: ${profile.preferredLanguage}`);
  if (profile?.learningStyle) parts.push(`Learning preference: ${profile.learningStyle}`);
  if (profile?.examGoals) parts.push(`Exam goals: ${profile.examGoals}`);

  const chosenStyle = explanationStyle || profile?.defaultExplanationStyle || 'balanced';
  if (styleNotes[chosenStyle]) {
    parts.push(`Requested explanation style (${chosenStyle}): ${styleNotes[chosenStyle]}`);
  }

  if (usedWebSearch) {
    parts.push(
      'Web search grounding is active. Prioritize reliable educational, official, and academic sources, and accurately attribute factual claims to the grounded results.'
    );
  }

  return parts.join('\n');
}

function buildCompactImageQuery(rawPrompt: string): string {
  const stopWords = new Set([
    'show', 'me', 'an', 'a', 'the', 'image', 'images', 'picture', 'pictures', 'photo', 'diagram',
    'illustration', 'of', 'for', 'explain', 'what', 'is', 'are', 'how', 'does', 'work', 'please',
    'find', 'search', 'visual', 'draw', 'label', 'and', 'with', 'in', 'to', 'on', 'about',
  ]);
  const cleaned = rawPrompt
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 2 && !stopWords.has(w))
    .slice(0, 5)
    .join(' ');
  return cleaned || rawPrompt.trim().slice(0, 60);
}

/** Real educational image search powered by Wikimedia Commons API with Wikipedia fallback. */
async function searchWikimediaImages(query: string, limit = 6): Promise<EducationalImage[]> {
  const safeQuery = query.trim().slice(0, 120);
  if (!safeQuery) return [];

  const commonsParams = new URLSearchParams({
    action: 'query',
    format: 'json',
    origin: '*',
    generator: 'search',
    gsrnamespace: '6',
    gsrlimit: String(Math.min(12, Math.max(1, limit * 2))),
    gsrsearch: safeQuery,
    prop: 'imageinfo',
    iiprop: 'url|size|mime|extmetadata',
    iiurlwidth: '800',
  });

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 9000);

  try {
    const resp = await fetch(`https://commons.wikimedia.org/w/api.php?${commonsParams.toString()}`, {
      headers: {
        'User-Agent': 'HELPER-Educational-Assistant/1.0 (academic visual search)',
        Accept: 'application/json',
      },
      signal: controller.signal,
    });
    if (resp.ok) {
      const data = (await resp.json()) as {
        error?: { code?: string; info?: string };
        query?: {
          pages?: Record<
            string,
            {
              pageid: number;
              title?: string;
              index?: number;
              imageinfo?: Array<{
                url?: string;
                thumburl?: string;
                descriptionurl?: string;
                mime?: string;
                width?: number;
                height?: number;
                extmetadata?: {
                  Artist?: { value?: string };
                  LicenseShortName?: { value?: string };
                  ImageDescription?: { value?: string };
                };
              }>;
            }
          >;
        };
      };

      if (!data.error && data.query?.pages) {
        const pages = Object.values(data.query.pages).sort(
          (a, b) => (a.index ?? 999) - (b.index ?? 999)
        );
        const results: EducationalImage[] = [];
        for (const page of pages) {
          const info = page.imageinfo?.[0];
          if (!info) continue;
          const mime = info.mime ?? '';
          if (!['image/png', 'image/jpeg', 'image/svg+xml', 'image/webp'].includes(mime)) continue;
          const imageUrl = sanitizeExternalUrl(info.thumburl || info.url);
          const sourceUrl = sanitizeExternalUrl(info.descriptionurl || info.url);
          if (!imageUrl || !sourceUrl) continue;
          if (typeof info.width === 'number' && info.width < 120) continue;

          const meta = info.extmetadata ?? {};
          const rawTitle = (page.title ?? '')
            .replace(/^File:/i, '')
            .replace(/\.[a-z0-9]+$/i, '')
            .replace(/_/g, ' ');
          const artist = meta.Artist?.value
            ? stripHtmlTags(meta.Artist.value).slice(0, 80)
            : 'Wikimedia Commons contributor';
          const license = meta.LicenseShortName?.value
            ? stripHtmlTags(meta.LicenseShortName.value).slice(0, 40)
            : undefined;
          const description = meta.ImageDescription?.value
            ? stripHtmlTags(meta.ImageDescription.value).slice(0, 180)
            : undefined;

          results.push({
            id: `img_${page.pageid}`,
            title: rawTitle || 'Educational Illustration',
            imageUrl,
            thumbUrl: imageUrl,
            sourceUrl,
            attribution: artist || 'Wikimedia Commons',
            license,
            description,
            width: info.width,
            height: info.height,
          });
          if (results.length >= limit) break;
        }
        if (results.length > 0) return results;
      }
    }

    // Reliable fallback: Wikipedia educational article lead illustrations & diagrams
    const wikiParams = new URLSearchParams({
      action: 'query',
      format: 'json',
      origin: '*',
      generator: 'search',
      gsrsearch: safeQuery,
      gsrlimit: String(Math.min(10, limit * 2)),
      prop: 'pageimages|description|info',
      inprop: 'url',
      pithumbsize: '800',
    });
    const wikiResp = await fetch(`https://en.wikipedia.org/w/api.php?${wikiParams.toString()}`, {
      headers: {
        'User-Agent': 'HELPER-Educational-Assistant/1.0 (academic visual search)',
        Accept: 'application/json',
      },
      signal: controller.signal,
    });
    if (!wikiResp.ok) return [];

    const wikiData = (await wikiResp.json()) as {
      query?: {
        pages?: Record<
          string,
          {
            pageid: number;
            title?: string;
            index?: number;
            description?: string;
            canonicalurl?: string;
            fullurl?: string;
            thumbnail?: { source?: string; width?: number; height?: number };
          }
        >;
      };
    };

    const wikiPages = Object.values(wikiData.query?.pages ?? {}).sort(
      (a, b) => (a.index ?? 999) - (b.index ?? 999)
    );
    const wikiResults: EducationalImage[] = [];
    for (const p of wikiPages) {
      const thumbUrl = sanitizeExternalUrl(p.thumbnail?.source);
      const sourceUrl = sanitizeExternalUrl(p.canonicalurl || p.fullurl);
      if (!thumbUrl || !sourceUrl) continue;
      wikiResults.push({
        id: `wiki_${p.pageid}`,
        title: p.title || 'Educational Visual',
        imageUrl: thumbUrl,
        thumbUrl,
        sourceUrl,
        attribution: 'Wikipedia / Wikimedia Commons',
        description: p.description,
        width: p.thumbnail?.width,
        height: p.thumbnail?.height,
      });
      if (wikiResults.length >= limit) break;
    }
    return wikiResults;
  } finally {
    clearTimeout(timeout);
  }
}

function extractCitationsFromInteraction(steps: unknown): WebSource[] {
  const seen = new Map<string, WebSource>();
  if (!Array.isArray(steps)) return [];

  for (const step of steps) {
    if (!step || typeof step !== 'object') continue;
    const s = step as { type?: string; content?: Array<{ type?: string; annotations?: Array<{ type?: string; url?: string; title?: string }> }> };
    if (s.type !== 'model_output' || !Array.isArray(s.content)) continue;
    for (const block of s.content) {
      if (block?.type !== 'text' || !Array.isArray(block.annotations)) continue;
      for (const ann of block.annotations) {
        if (ann?.type === 'url_citation' && ann.url) {
          const safeUrl = sanitizeExternalUrl(ann.url);
          if (safeUrl && !seen.has(safeUrl)) {
            seen.set(safeUrl, {
              url: safeUrl,
              title: (ann.title || getDomainLabel(safeUrl)).slice(0, 140),
              domain: getDomainLabel(safeUrl),
            });
          }
        }
      }
    }
  }
  return Array.from(seen.values()).slice(0, 10);
}

function formatErrorMessage(err: unknown, usedWebSearch = false): { status: number; message: string } {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes('GEMINI_API_KEY is not configured')) {
    return { status: 503, message: msg };
  }
  if (msg.includes('API_KEY_INVALID') || msg.includes('PERMISSION_DENIED') || msg.includes('403')) {
    return {
      status: 403,
      message: 'The configured Gemini API key could not be verified. Please check your key in Settings > Secrets.',
    };
  }
  if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429')) {
    return {
      status: 429,
      message: usedWebSearch
        ? 'Live web search quota or rate limit was reached for this API key. Turn off Web Search for an instant answer, or wait a moment and try again.'
        : 'AI rate limit or daily quota was reached. Please wait a moment and try again, or switch models in Settings.',
    };
  }
  if (msg.includes('503') || msg.includes('high demand') || msg.includes('UNAVAILABLE')) {
    return {
      status: 503,
      message: 'The AI service is briefly experiencing high demand. Please retry in a few seconds.',
    };
  }
  if (msg.includes('TimeoutError') || msg.includes('aborted due to timeout') || msg.includes('timed out')) {
    return {
      status: 504,
      message: 'The request took too long to complete. Please try again (or reduce the number of questions).',
    };
  }
  return {
    status: 500,
    message: msg.length > 260 ? `${msg.slice(0, 260)}…` : msg || 'An unexpected AI error occurred.',
  };
}

const app = express();
app.use(express.json({ limit: '25mb' }));

// Health endpoint (exposes zero secrets)
app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ ok: true, hasApiKey: Boolean(process.env.GEMINI_API_KEY) });
});

// Dedicated educational image search (Wikimedia Commons)
app.post('/api/images/search', async (req: Request, res: Response) => {
  try {
    const query = typeof req.body?.query === 'string' ? req.body.query.trim() : '';
    const limit = Math.min(10, Math.max(1, Number(req.body?.limit || 6)));
    if (!query) {
      res.status(400).json({ error: 'Please provide an image search query.' });
      return;
    }
    const images = await searchWikimediaImages(query, limit);
    res.json({ query, images });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Image search failed.';
    res.status(502).json({ error: `Unable to fetch educational images: ${message}` });
  }
});

// Document text extraction for .docx and .pptx files
app.post('/api/documents/extract', async (req: Request, res: Response) => {
  try {
    const { base64, filename } = req.body as { base64?: string; filename?: string };
    if (!base64 || typeof base64 !== 'string' || !filename || typeof filename !== 'string') {
      res.status(400).json({ error: 'Missing document content or filename.' });
      return;
    }
    const ext = path.extname(filename).toLowerCase();
    if (ext !== '.docx' && ext !== '.pptx') {
      res.status(400).json({ error: 'Only .docx and .pptx extraction is supported on this endpoint.' });
      return;
    }

    const buffer = Buffer.from(base64, 'base64');
    if (buffer.length > 16 * 1024 * 1024) {
      res.status(413).json({ error: 'File exceeds the 16 MB extraction limit.' });
      return;
    }

    const zip = await JSZip.loadAsync(buffer);
    let extracted = '';

    if (ext === '.docx') {
      const docXml = await zip.file('word/document.xml')?.async('string');
      if (!docXml) {
        res.status(400).json({ error: 'Could not locate readable body content inside this .docx file.' });
        return;
      }
      extracted = docXml
        .replace(/<\/w:p>/g, '\n')
        .replace(/<w:tab\/>/g, '  ')
        .replace(/<[^>]+>/g, '')
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&apos;/g, "'")
        .replace(/\n{3,}/g, '\n\n')
        .trim();
    } else {
      const slideNames = Object.keys(zip.files)
        .filter((name) => /^ppt\/slides\/slide\d+\.xml$/i.test(name))
        .sort((a, b) => {
          const numA = parseInt(a.match(/slide(\d+)\.xml/i)?.[1] ?? '0', 10);
          const numB = parseInt(b.match(/slide(\d+)\.xml/i)?.[1] ?? '0', 10);
          return numA - numB;
        });

      const slideTexts: string[] = [];
      for (const slideName of slideNames.slice(0, 60)) {
        const xml = await zip.file(slideName)?.async('string');
        if (!xml) continue;
        const idx = slideName.match(/slide(\d+)\.xml/i)?.[1] ?? '?';
        const text = xml
          .replace(/<\/a:p>/g, '\n')
          .replace(/<[^>]+>/g, '')
          .replace(/&amp;/g, '&')
          .replace(/&lt;/g, '<')
          .replace(/&gt;/g, '>')
          .replace(/&quot;/g, '"')
          .replace(/&apos;/g, "'")
          .replace(/\n{2,}/g, '\n')
          .trim();
        if (text) slideTexts.push(`--- Slide ${idx} ---\n${text}`);
      }
      extracted = slideTexts.join('\n\n');
    }

    res.json({ text: extracted.slice(0, 80_000), charCount: extracted.length });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to parse document.';
    res.status(400).json({ error: `Could not read document: ${message}` });
  }
});

// Streaming multi-turn conversational AI tutor with web search, image search, and multimodal attachments
app.post('/api/chat', async (req: Request, res: Response) => {
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  let clientClosed = false;
  res.on('close', () => {
    if (!res.writableEnded) {
      clientClosed = true;
    }
  });

  const sendEvent = (event: string, data: unknown) => {
    if (clientClosed || res.writableEnded) return;
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  };

  try {
    const ai = getGeminiClient();
    const body = req.body as {
      messages?: Array<{
        role: 'user' | 'assistant';
        content: string;
        attachments?: Array<{
          name: string;
          mimeType: string;
          kind: 'image' | 'pdf' | 'document' | 'text';
          base64?: string;
          extractedText?: string;
        }>;
      }>;
      profile?: Partial<StudentProfile>;
      explanationStyle?: ExplanationStyle;
      enableWebSearch?: boolean;
      enableImageSearch?: boolean;
      model?: string;
    };

    const messages = Array.isArray(body.messages) ? body.messages : [];
    if (messages.length === 0) {
      sendEvent('error', { message: 'Please enter a question before sending.' });
      res.end();
      return;
    }

    const lastUserMessage = [...messages].reverse().find((m) => m.role === 'user');
    const latestText = lastUserMessage?.content?.trim() ?? '';

    const model = resolveModel(body.model || body.profile?.preferredModel);
    const thinkingLevel = resolveThinkingLevel(body.profile?.reasoningLevel || 'minimal', model);
    const enableWebSearch = Boolean(body.enableWebSearch);
    const enableImageSearch = Boolean(body.enableImageSearch);

    // Start Wikimedia Commons educational image search in parallel WITHOUT blocking text streaming
    let imagesResolved = false;
    const imagePromise: Promise<EducationalImage[]> =
      enableImageSearch && latestText
        ? searchWikimediaImages(buildCompactImageQuery(latestText), 4)
            .then((imgs) => {
              imagesResolved = true;
              if (imgs.length > 0) sendEvent('images', { images: imgs });
              return imgs;
            })
            .catch(() => {
              imagesResolved = true;
              return [];
            })
        : Promise.resolve([]);

    // Build stateless multi-turn input array preserving attachments on the latest message
    const recentMessages = messages.slice(-16);
    const inputTurns: Array<Record<string, unknown>> = [];

    for (let i = 0; i < recentMessages.length; i += 1) {
      const m = recentMessages[i];
      const isLatest = i === recentMessages.length - 1;
      if (m.role === 'user') {
        const contentBlocks: Array<Record<string, unknown>> = [];

        if (isLatest && Array.isArray(m.attachments)) {
          for (const att of m.attachments.slice(0, 6)) {
            if (att.kind === 'image' && att.base64 && att.mimeType.startsWith('image/')) {
              contentBlocks.push({
                type: 'image',
                mime_type: att.mimeType,
                data: att.base64,
              });
            } else if (att.kind === 'pdf' && att.base64 && att.mimeType === 'application/pdf') {
              contentBlocks.push({
                type: 'document',
                mime_type: 'application/pdf',
                data: att.base64,
              });
            } else if (att.extractedText) {
              contentBlocks.push({
                type: 'text',
                text: `[Attached file: ${att.name}]\n${att.extractedText.slice(0, 35_000)}\n[End of attached file: ${att.name}]`,
              });
            }
          }
        } else if (Array.isArray(m.attachments) && m.attachments.length > 0) {
          const names = m.attachments.map((a) => a.name).join(', ');
          contentBlocks.push({
            type: 'text',
            text: `[Previously attached files: ${names}]`,
          });
        }

        const promptText =
          m.content?.trim() ||
          (isLatest && m.attachments?.length
            ? 'Please analyze the attached file(s) clearly and explain any questions, diagrams, or key concepts.'
            : '');
        if (promptText) {
          contentBlocks.push({ type: 'text', text: promptText });
        }

        if (contentBlocks.length > 0) {
          inputTurns.push({ type: 'user_input', content: contentBlocks });
        }
      } else {
        inputTurns.push({
          type: 'model_output',
          content: [{ type: 'text', text: m.content || '' }],
        });
      }
    }

    const systemInstruction = buildTutorSystemInstruction(
      body.profile,
      body.explanationStyle,
      enableWebSearch
    );

    const requestPayload: Record<string, unknown> = {
      model,
      input: inputTurns,
      system_instruction: systemInstruction,
      stream: true,
      store: false,
    };

    if (thinkingLevel) {
      requestPayload.generation_config = { thinking_level: thinkingLevel };
    }
    if (enableWebSearch) {
      requestPayload.tools = [{ type: 'google_search' }];
    }

    sendEvent('meta', { model, usedWebSearch: enableWebSearch, usedImageSearch: enableImageSearch });

    const { result: stream, usedModel } = await createInteractionWithFallback(
      ai,
      requestPayload,
      {
        preferredModel: model,
        timeoutMs: enableWebSearch ? 18_000 : 25_000,
        isStreaming: true,
        disableFallback: enableWebSearch,
      }
    );
    if (usedModel !== model) {
      sendEvent('meta', { model: usedModel, usedWebSearch: enableWebSearch, usedImageSearch: enableImageSearch });
    }

    const sourceMap = new Map<string, WebSource>();
    let streamedAnyText = false;

    for await (const event of stream as AsyncIterable<Record<string, unknown>>) {
      if (clientClosed) break;
      const eventType = String(event.event_type ?? '');

      if (eventType === 'step.delta') {
        const delta = event.delta as {
          type?: string;
          text?: string;
          annotations?: Array<{ type?: string; url?: string; title?: string }>;
        } | undefined;
        if (delta?.type === 'text' && delta.text) {
          streamedAnyText = true;
          sendEvent('delta', { text: delta.text });
        }
        if (Array.isArray(delta?.annotations)) {
          for (const ann of delta.annotations) {
            if (ann?.type === 'url_citation' && ann.url) {
              const safeUrl = sanitizeExternalUrl(ann.url);
              if (safeUrl && !sourceMap.has(safeUrl)) {
                sourceMap.set(safeUrl, {
                  url: safeUrl,
                  title: (ann.title || getDomainLabel(safeUrl)).slice(0, 140),
                  domain: getDomainLabel(safeUrl),
                });
              }
            }
          }
        }
      } else if (eventType === 'interaction.completed') {
        const interaction = event.interaction as { steps?: unknown; output_text?: string } | undefined;
        const extracted = extractCitationsFromInteraction(interaction?.steps);
        for (const src of extracted) {
          if (!sourceMap.has(src.url)) sourceMap.set(src.url, src);
        }
        if (!streamedAnyText && interaction?.output_text) {
          streamedAnyText = true;
          sendEvent('delta', { text: interaction.output_text });
        }
      }
    }

    if (enableImageSearch && !imagesResolved && !clientClosed) {
      await Promise.race([
        imagePromise,
        new Promise((resolve) => setTimeout(resolve, 2500)),
      ]);
    }
    if (sourceMap.size > 0) {
      sendEvent('sources', { sources: Array.from(sourceMap.values()).slice(0, 10) });
    }
    sendEvent('done', { ok: true });
    res.end();
  } catch (err) {
    const formatted = formatErrorMessage(err, Boolean(req.body?.enableWebSearch));
    sendEvent('error', { message: formatted.message });
    res.end();
  }
});

// Advanced Test Paper Generator (strict JSON schema + server-side mark reconciliation)
app.post('/api/tests/generate', async (req: Request, res: Response) => {
  try {
    const ai = getGeminiClient();
    const config = req.body as Partial<TestConfig> & {
      model?: string;
      sourcePdfBase64?: string;
      sourceFileName?: string;
    };

    const subject = String(config.subject ?? '').trim();
    const academicLevel = String(config.academicLevel ?? '').trim() || 'High School';
    const boardOrUniversity = String(config.boardOrUniversity ?? '').trim() || 'General / International';
    const chapters = String(config.chapters ?? '').trim();
    const examType = (config.examType ?? 'Chapter-Wise Test') as ExamType;
    const difficulty = (config.difficulty ?? 'Medium') as DifficultyLevel;
    const language = String(config.language ?? 'English').trim() || 'English';
    const numQuestions = Math.min(40, Math.max(3, Math.round(Number(config.numQuestions || 10))));
    const rawTotalMarks = Math.min(200, Math.max(5, Math.round(Number(config.totalMarks || 40))));
    if (rawTotalMarks < numQuestions) {
      res.status(400).json({
        error: `Total marks (${rawTotalMarks}) must be at least equal to the number of questions (${numQuestions}), since each question is worth at least 1 mark.`,
      });
      return;
    }
    const totalMarks = rawTotalMarks;
    const durationMinutes = Math.min(240, Math.max(5, Math.round(Number(config.durationMinutes || 45))));
    const formats: QuestionFormat[] =
      Array.isArray(config.questionFormats) && config.questionFormats.length > 0
        ? config.questionFormats
        : ['MCQ', 'Short Answer', 'Long Answer'];
    const syllabusScope = config.syllabusScope === 'complete' ? 'complete' : 'selected';
    const sourceContext = typeof config.sourceContext === 'string' ? config.sourceContext.slice(0, 18_000) : '';
    const sourcePdfBase64 = typeof config.sourcePdfBase64 === 'string' ? config.sourcePdfBase64 : '';
    const sourceFileName = typeof config.sourceFileName === 'string' ? config.sourceFileName.slice(0, 120) : '';

    if (!subject) {
      res.status(400).json({ error: 'Please select or enter a subject.' });
      return;
    }

    const model = resolveModel(config.model);

    const promptText = [
      `Create a complete, authentic, examination-grade question paper in ${language}.`,
      `Title: ${config.title?.trim() || `${subject} — ${examType}`}`,
      `Subject: ${subject}`,
      `Academic Level / Class: ${academicLevel}`,
      `Board / University / System: ${boardOrUniversity}`,
      `Syllabus Scope: ${syllabusScope === 'complete' ? 'Complete syllabus' : `Selected chapters: ${chapters || 'Core curriculum topics'}`}`,
      `Examination Type: ${examType}`,
      `Overall Difficulty Level: ${difficulty}`,
      `Exact Number of Questions: ${numQuestions}`,
      `Exact Total Marks: ${totalMarks} (marks across all questions MUST sum strictly to ${totalMarks})`,
      `Time Duration: ${durationMinutes} minutes`,
      `Allowed Question Formats: ${formats.join(', ')}`,
      sourcePdfBase64 ? 'Base questions strictly on the attached PDF study material.' : '',
      'Quality rules:',
      '- Group questions cleanly into logical sections (e.g., "Section A: Objective Questions", "Section B: Short Answer Questions", "Section C: Long & Analytical Questions") progressing from easier to more challenging.',
      '- For MCQ and Assertion and Reasoning questions, provide exactly 4 distinct options labeled "A) ...", "B) ...", "C) ...", "D) ...".',
      '- For True or False questions, set options to ["True", "False"] and correctAnswer to "True" or "False".',
      '- Ensure zero repetitive, ambiguous, or broken questions. Double-check numerical calculations and answer keys.',
      '- Include a concise markingScheme (step-by-step rubric) and clear explanation for every question.',
      '- Include a diagramHint only for Diagram-Based questions describing what diagram the student should draw/analyze.',
      '- Each question must have a clear short topic label (1-4 words) for performance analytics.',
      '- Use clean LaTeX ($...$) for mathematical expressions where appropriate.',
    ]
      .filter(Boolean)
      .join('\n');

    const schema = {
      type: 'object',
      properties: {
        title: { type: 'string' },
        generalInstructions: { type: 'array', items: { type: 'string' } },
        questions: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              section: { type: 'string' },
              format: { type: 'string' },
              difficulty: { type: 'string' },
              topic: { type: 'string' },
              marks: { type: 'integer' },
              prompt: { type: 'string' },
              options: { type: 'array', items: { type: 'string' } },
              correctAnswer: { type: 'string' },
              markingScheme: { type: 'string' },
              explanation: { type: 'string' },
              diagramHint: { type: 'string' },
            },
            required: ['section', 'format', 'difficulty', 'topic', 'marks', 'prompt', 'correctAnswer', 'markingScheme', 'explanation'],
          },
        },
      },
      required: ['title', 'generalInstructions', 'questions'],
    };

    const { result, usedModel } = await createInteractionWithFallback(
      ai,
      {
        input: buildMultimodalReferenceInput(promptText, sourceContext, sourcePdfBase64, sourceFileName),
        system_instruction:
          'You are an expert academic paper setter and curriculum specialist. Produce accurate, rigorous, well-balanced exam papers with verified answer keys and rubrics.',
        generation_config: { thinking_level: 'minimal' },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema,
        },
        store: false,
      },
      { preferredModel: model, timeoutMs: 45_000 }
    );

    const outputText = extractInteractionText(result);
    const parsed = safeExtractJson<{
      title?: string;
      generalInstructions?: string[];
      questions?: Array<Partial<TestQuestion>>;
    }>(outputText);

    if (!parsed || !Array.isArray(parsed.questions) || parsed.questions.length === 0) {
      res.status(502).json({ error: 'Could not generate a structured test paper. Please try again.' });
      return;
    }

    const validDiff = new Set<DifficultyLevel>([
      'Easy', 'Medium', 'Hard', 'Very Hard', 'Extremely Challenging',
    ]);
    const validFormats = new Set<QuestionFormat>([
      'MCQ', 'Fill in the Blanks', 'True or False', 'Very Short Answer', 'Short Answer',
      'Long Answer', 'Case-Based', 'Assertion and Reasoning', 'Numerical Problem',
      'Application-Based', 'Diagram-Based',
    ]);

    const cleanedQuestions = parsed.questions.filter(
      (q) => q && typeof q.prompt === 'string' && q.prompt.trim().length > 0
    );
    if (cleanedQuestions.length === 0) {
      res.status(502).json({ error: 'Generated paper contained no valid questions. Please try again.' });
      return;
    }

    const rawQuestions: TestQuestion[] = cleanedQuestions.map((q, idx) => {
      const fmt = validFormats.has(q.format as QuestionFormat) ? (q.format as QuestionFormat) : formats[0];
      const diff = validDiff.has(q.difficulty as DifficultyLevel) ? (q.difficulty as DifficultyLevel) : difficulty;

      let options: string[] | undefined = Array.isArray(q.options)
        ? q.options.map((o) => String(o ?? '').trim()).filter(Boolean)
        : undefined;
      if (fmt === 'True or False') {
        options = ['True', 'False'];
      } else if (options && options.length === 0) {
        options = undefined;
      }

      return {
        id: `q_${Date.now()}_${idx + 1}`,
        number: idx + 1,
        section: String(q.section || 'Section A').trim(),
        format: fmt,
        difficulty: diff,
        topic: String(q.topic || subject).trim(),
        marks: Math.max(1, Math.round(Number(q.marks || 1))),
        prompt: String(q.prompt || '').trim(),
        options,
        correctAnswer: String(q.correctAnswer || '').trim() || (fmt === 'True or False' ? 'True' : ''),
        markingScheme: String(q.markingScheme || '').trim(),
        explanation: String(q.explanation || '').trim(),
        diagramHint: q.diagramHint ? String(q.diagramHint).trim() : undefined,
      };
    });

    // Strictly guarantee total marks equal requested totalMarks
    const reconciled = reconcileQuestionMarks(rawQuestions, totalMarks);

    const paper: TestPaper = {
      id: `paper_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      title: String(parsed.title || config.title || `${subject} — ${examType}`).trim(),
      academicLevel,
      boardOrUniversity,
      subject,
      chapters: syllabusScope === 'complete' ? 'Complete Syllabus' : chapters || 'Selected Topics',
      examType,
      difficulty,
      totalMarks: reconciled.reduce((s, q) => s + q.marks, 0),
      durationMinutes,
      generalInstructions:
        Array.isArray(parsed.generalInstructions) && parsed.generalInstructions.length > 0
          ? parsed.generalInstructions.map(String).filter((s) => s.trim()).slice(0, 8)
          : [
              'All questions are compulsory unless stated otherwise.',
              'Read each question carefully before answering.',
              'Marks allocated to each question are indicated beside it.',
            ],
      questions: reconciled,
      createdAt: new Date().toISOString(),
    };

    res.json({ paper, modelUsed: usedModel });
  } catch (err) {
    const formatted = formatErrorMessage(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// Automatic Answer Checking & AI Rubric Evaluation
app.post('/api/exams/evaluate', async (req: Request, res: Response) => {
  try {
    const { paper, answers, durationSpentSeconds, model: requestedModel } = req.body as {
      paper?: TestPaper;
      answers?: Record<string, string>;
      durationSpentSeconds?: number;
      model?: string;
    };

    if (!paper || !Array.isArray(paper.questions) || paper.questions.length === 0) {
      res.status(400).json({ error: 'Invalid examination paper payload.' });
      return;
    }

    const answerMap = answers ?? {};
    const evaluations: QuestionEvaluation[] = [];
    const subjectiveToGrade: Array<{ q: TestQuestion; userAnswer: string }> = [];

    for (const q of paper.questions) {
      const userAnswer = String(answerMap[q.id] ?? '').trim();
      if (!userAnswer) {
        evaluations.push({
          questionId: q.id,
          number: q.number,
          topic: q.topic,
          difficulty: q.difficulty,
          format: q.format,
          maxMarks: q.marks,
          obtainedMarks: 0,
          userAnswer: '',
          correctAnswer: q.correctAnswer,
          status: 'unanswered',
          feedback: 'No answer was submitted for this question.',
          explanation: q.explanation,
          isAiEvaluated: false,
        });
        continue;
      }

      if (isObjectiveFormat(q.format)) {
        const isCorrect = isObjectiveAnswerCorrect(userAnswer, q.correctAnswer, q.options);
        evaluations.push({
          questionId: q.id,
          number: q.number,
          topic: q.topic,
          difficulty: q.difficulty,
          format: q.format,
          maxMarks: q.marks,
          obtainedMarks: isCorrect ? q.marks : 0,
          userAnswer,
          correctAnswer: q.correctAnswer,
          status: isCorrect ? 'correct' : 'incorrect',
          feedback: isCorrect
            ? 'Correct answer.'
            : `Incorrect. Expected answer: ${q.correctAnswer}.`,
          explanation: q.explanation,
          isAiEvaluated: false,
        });
      } else {
        subjectiveToGrade.push({ q, userAnswer });
      }
    }

    let aiRecommendations: string[] = [];

    if (subjectiveToGrade.length > 0) {
      const ai = getGeminiClient();
      const model = resolveModel(requestedModel);

      const gradingPrompt = [
        `Grade the following student written answers for "${paper.title}" (${paper.subject}, ${paper.academicLevel}).`,
        'Use each question’s markingScheme strictly. Award fair partial credit where earned. Be encouraging, precise, and clear about mistakes.',
        JSON.stringify(
          subjectiveToGrade.map(({ q, userAnswer }) => ({
            questionId: q.id,
            number: q.number,
            topic: q.topic,
            maxMarks: q.marks,
            question: q.prompt,
            expectedAnswer: q.correctAnswer,
            markingScheme: q.markingScheme,
            studentAnswer: userAnswer,
          }))
        ),
        'Also return 2-4 concise, practical recommendations for further practice.',
      ].join('\n\n');

      const gradeSchema = {
        type: 'object',
        properties: {
          grades: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                questionId: { type: 'string' },
                number: { type: 'integer' },
                obtainedMarks: { type: 'number' },
                feedback: { type: 'string' },
              },
              required: ['questionId', 'obtainedMarks', 'feedback'],
            },
          },
          recommendations: { type: 'array', items: { type: 'string' } },
        },
        required: ['grades', 'recommendations'],
      };

      const { result } = await createInteractionWithFallback(
        ai,
        {
          input: gradingPrompt,
          system_instruction:
            'You are an impartial, thorough academic examiner. Grade written answers strictly against the provided marking scheme and rubric. Return exact questionId values from the input.',
          generation_config: { thinking_level: 'minimal' },
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: gradeSchema,
          },
          store: false,
        },
        { preferredModel: model, timeoutMs: 40_000 }
      );

      const parsed = safeExtractJson<{
        grades?: Array<{ questionId?: string; number?: number; obtainedMarks: number; feedback: string }>;
        recommendations?: string[];
      }>(extractInteractionText(result));

      if (!parsed || !Array.isArray(parsed.grades) || parsed.grades.length === 0) {
        res.status(502).json({
          error: 'Could not complete rubric grading for your written answers. Please click Submit again.',
        });
        return;
      }

      const gradeById = new Map<string, { obtainedMarks: number; feedback: string }>();
      const gradeByNum = new Map<number, { obtainedMarks: number; feedback: string }>();
      for (const g of parsed.grades) {
        if (g.questionId) gradeById.set(String(g.questionId).trim(), g);
        if (typeof g.number === 'number') gradeByNum.set(g.number, g);
      }
      if (Array.isArray(parsed.recommendations)) {
        aiRecommendations = parsed.recommendations.map(String).filter((s) => s.trim()).slice(0, 5);
      }

      for (const { q, userAnswer } of subjectiveToGrade) {
        const g = gradeById.get(q.id) ?? gradeByNum.get(q.number);
        const rawObtained = g ? Number(g.obtainedMarks) : NaN;
        const obtained =
          Number.isFinite(rawObtained)
            ? Number(Math.max(0, Math.min(q.marks, rawObtained)).toFixed(2))
            : 0;
        const ratio = q.marks > 0 ? obtained / q.marks : 0;
        const status: QuestionEvaluation['status'] =
          ratio >= 0.9 ? 'correct' : ratio > 0 ? 'partial' : 'incorrect';
        evaluations.push({
          questionId: q.id,
          number: q.number,
          topic: q.topic,
          difficulty: q.difficulty,
          format: q.format,
          maxMarks: q.marks,
          obtainedMarks: obtained,
          userAnswer,
          correctAnswer: q.correctAnswer,
          status,
          feedback: g?.feedback || 'Answer did not match expected rubric criteria; please review the explanation.',
          explanation: q.explanation,
          isAiEvaluated: true,
        });
      }
    }

    evaluations.sort((a, b) => a.number - b.number);
    const result = buildExamResult(
      paper,
      evaluations,
      Number(durationSpentSeconds || 0),
      aiRecommendations
    );

    res.json({ result });
  } catch (err) {
    const formatted = formatErrorMessage(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// Study Material Generator (supports Markdown notes + structured interactive Flashcards)
app.post('/api/study-material/generate', async (req: Request, res: Response) => {
  try {
    const ai = getGeminiClient();
    const {
      type,
      subject,
      academicLevel,
      topic,
      language,
      sourceContext,
      sourcePdfBase64,
      sourceFileName,
      model: requestedModel,
    } = req.body as {
      type?: StudyMaterialType;
      subject?: string;
      academicLevel?: string;
      topic?: string;
      language?: string;
      sourceContext?: string;
      sourcePdfBase64?: string;
      sourceFileName?: string;
      model?: string;
    };

    if (!subject?.trim() || !topic?.trim()) {
      res.status(400).json({ error: 'Please specify both a subject and a topic/chapter.' });
      return;
    }

    const materialType = type || 'Chapter Summary';
    const lang = language?.trim() || 'English';
    const level = academicLevel?.trim() || 'Higher Secondary (Class 11–12)';
    const model = resolveModel(requestedModel);
    const safeSourceText = typeof sourceContext === 'string' ? sourceContext.slice(0, 16_000) : '';
    const safePdf = typeof sourcePdfBase64 === 'string' ? sourcePdfBase64 : '';
    const safeFileName = typeof sourceFileName === 'string' ? sourceFileName.slice(0, 120) : '';

    if (materialType === 'Flashcards') {
      const promptText = [
        `Create 12 high-yield educational flashcards in ${lang} for:`,
        `Subject: ${subject.trim()}`,
        `Academic Level: ${level}`,
        `Topic / Chapter: ${topic.trim()}`,
        safePdf ? 'Use the attached PDF document as the primary reference.' : '',
        'Use clean LaTeX ($...$) for formulas and symbols when helpful.',
      ]
        .filter(Boolean)
        .join('\n');

      const { result, usedModel } = await createInteractionWithFallback(
        ai,
        {
          input: buildMultimodalReferenceInput(promptText, safeSourceText, safePdf, safeFileName),
          system_instruction:
            'Generate clear, accurate, concise study flashcards. Front = question/term, Back = crisp answer/definition, Hint = brief memory cue.',
          generation_config: { thinking_level: 'minimal' },
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                title: { type: 'string' },
                cards: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      front: { type: 'string' },
                      back: { type: 'string' },
                      hint: { type: 'string' },
                    },
                    required: ['front', 'back'],
                  },
                },
              },
              required: ['title', 'cards'],
            },
          },
          store: false,
        },
        { preferredModel: model, timeoutMs: 40_000 }
      );

      const parsed = safeExtractJson<{
        title?: string;
        cards?: Array<{ front?: string; back?: string; hint?: string }>;
      }>(extractInteractionText(result));

      const validCards = (parsed?.cards ?? []).filter(
        (c) => c && typeof c.front === 'string' && c.front.trim() && typeof c.back === 'string' && c.back.trim()
      );
      if (validCards.length === 0) {
        res.status(502).json({ error: 'Could not generate flashcards. Please try again.' });
        return;
      }

      const flashcards: FlashcardItem[] = validCards.map((c, idx) => ({
        id: `fc_${Date.now()}_${idx}`,
        front: String(c.front || '').trim(),
        back: String(c.back || '').trim(),
        hint: c.hint ? String(c.hint).trim() : undefined,
      }));

      res.json({
        modelUsed: usedModel,
        item: {
          id: `sm_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          type: materialType,
          title: parsed?.title?.trim() || `${topic.trim()} — Flashcards`,
          subject: subject.trim(),
          academicLevel: level,
          topic: topic.trim(),
          language: lang,
          content: flashcards.map((c, i) => `**Card ${i + 1}: ${c.front}**\n${c.back}`).join('\n\n'),
          flashcards,
          createdAt: new Date().toISOString(),
        },
      });
      return;
    }

    const typeGuidance: Record<string, string> = {
      'Chapter Summary': 'Write a crisp, complete executive summary covering core ideas, key takeaways, and connections between subtopics.',
      'Detailed Notes': 'Write comprehensive textbook-quality study notes with clear headings, explanations, definitions, formulas, and examples.',
      'Short Revision Notes': 'Write ultra-scannable last-minute revision notes using concise bullets, bold keywords, and boxed formulas.',
      'Important Questions': 'Provide categorized high-yield exam questions (Very Short, Short, Long, and Application-based) with brief answer hints.',
      'Important Definitions': 'List key terms in alphabetical or logical order with precise academic definitions and one-line examples.',
      'Formula Sheet': 'Compile every relevant formula in LaTeX display math, defining every variable, SI unit, and typical condition of validity.',
      'Mind Map': 'Create a structured hierarchical mind map using nested indented outline trees showing central concept, main branches, sub-branches, and key connections.',
      'Revision Guide': 'Provide a step-by-step revision plan, concept checklist, common exam pitfalls, and quick self-check questions.',
      Glossary: 'Create a clean academic glossary table with Term, Pronunciation/Symbol (if helpful), Definition, and Context.',
      'Chapter Question Bank': 'Create a comprehensive chapter question bank progressing from Easy to Hard with concise answers.',
      'Practice Worksheet': 'Design a printable practice worksheet with instructions, varied exercises, numericals, and an Answer Key section at the bottom.',
      'Solved Examples': 'Provide 6–8 progressively harder worked examples with full step-by-step solutions and final highlighted answers.',
      'Topic Explanations': 'Explain each subtopic clearly with intuition, core theory, real-world examples, and quick comprehension checks.',
    };

    const promptText = [
      `Generate a **${materialType}** in ${lang}.`,
      `Subject: ${subject.trim()}`,
      `Academic Level: ${level}`,
      `Topic / Chapter: ${topic.trim()}`,
      `Instructions: ${typeGuidance[materialType] || 'Write clear, accurate, exam-ready study material.'}`,
      safePdf ? 'Use the attached PDF document as your primary source.' : '',
      'Use clean Markdown headings, bullet lists, tables where helpful, and LaTeX math ($...$ and $$...$$).',
    ]
      .filter(Boolean)
      .join('\n');

    const { result, usedModel } = await createInteractionWithFallback(
      ai,
      {
        input: buildMultimodalReferenceInput(promptText, safeSourceText, safePdf, safeFileName),
        system_instruction:
          'You are HELPER, a master educator and textbook author creating accurate, beautifully structured study material.',
        generation_config: { thinking_level: 'minimal' },
        store: false,
      },
      { preferredModel: model, timeoutMs: 40_000 }
    );

    const content = extractInteractionText(result);
    if (!content) {
      res.status(502).json({ error: 'Received an empty response while generating study material. Please try again.' });
      return;
    }

    res.json({
      modelUsed: usedModel,
      item: {
        id: `sm_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        type: materialType,
        title: `${topic.trim()} — ${materialType}`,
        subject: subject.trim(),
        academicLevel: level,
        topic: topic.trim(),
        language: lang,
        content,
        createdAt: new Date().toISOString(),
      },
    });
  } catch (err) {
    const formatted = formatErrorMessage(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

async function startServer() {
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`HELPER server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start HELPER server:', err);
  process.exit(1);
});
