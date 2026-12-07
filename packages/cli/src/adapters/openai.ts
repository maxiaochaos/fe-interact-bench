import fs from 'node:fs';
import path from 'node:path';
import type { GenerationMeta } from '@fe-interact-bench/evaluator';

export interface ModelAdapterOptions {
  model: string;
  baseUrl?: string;
  apiKey?: string;
  temperature?: number;
  maxTokens?: number;
  skillContent?: string;
}

export interface GeneratedFilesResult {
  files: Record<string, string>;
  rawResponse: string;
  meta: GenerationMeta;
}

const TEST_FILE_RE = /\.(spec|test)\.[cm]?[jt]sx?$/i;

const PROTECTED_CANDIDATE_FILES = new Set([
  'mock-api.mjs', 'mock-api.js', 'mock-api.ts', 'eval.spec.ts', 'meta.json',
  'package.json', 'package-lock.json', 'pnpm-lock.yaml', 'vite.config.ts',
  'vite.config.js', 'tsconfig.json', 'index.html',
]);

const FORBIDDEN_PROMPT_DIRS = new Set([
  'node_modules', 'dist', '.git', 'solution', 'broken',
]);

const FORBIDDEN_PROMPT_FILES = new Set([
  'mock-api.mjs', 'eval.spec.ts', 'meta.json', 'package-lock.json', 'pnpm-lock.yaml',
]);

const ALLOWED_STARTER_EXTS = new Set([
  '.ts', '.tsx', '.js', '.jsx', '.css', '.scss', '.html', '.json', '.md', '.txt', '.svg',
]);

function sanitizeCandidatePath(rawPath: string): string | null {
  if (!rawPath || typeof rawPath !== 'string') return null;
  let cleaned = rawPath.trim().replace(/^["'`]+|["'`]+$/g, '');
  if (!cleaned || cleaned.includes('\u0000')) return null;

  try {
    cleaned = decodeURIComponent(cleaned);
  } catch {
    return null;
  }

  cleaned = cleaned.replace(/\\/g, '/').replace(/^\/+/, '');
  while (cleaned.startsWith('./')) {
    cleaned = cleaned.slice(2);
  }
  if (!cleaned || /^[a-zA-Z]:/.test(cleaned)) return null;

  const segments = cleaned.split('/').filter((s) => s.length > 0 && s !== '.');
  if (segments.length === 0 || segments.some((s) => s === '..')) return null;

  const base = segments[segments.length - 1].toLowerCase();
  if (
    segments.some((s) => s.startsWith('.')) ||
    PROTECTED_CANDIDATE_FILES.has(base) ||
    TEST_FILE_RE.test(base) ||
    /^tsconfig(\..+)?\.json$/i.test(base)
  ) {
    return null;
  }

  let normalized = segments.join('/');
  if (segments.length === 1 && /\.(tsx|ts|jsx|js|css|scss)$/i.test(base)) {
    normalized = `src/${normalized}`;
  }
  return normalized;
}

function extractPathFromInfo(info: string): { lang: string; filePath: string | null } {
  const trimmed = info.trim();
  if (!trimmed) return { lang: '', filePath: null };

  const attrMatch = trimmed.match(
    /(?:^|\s)(?:file|filename|path|title)=["'`]?([^\s"'`]+)["'`]?/i,
  );
  const langToken = trimmed.split(/[\s:]/)[0]?.toLowerCase() || '';
  if (attrMatch) {
    return { lang: langToken, filePath: attrMatch[1] };
  }

  const colonMatch = trimmed.match(/^([a-zA-Z0-9_-]*):([^\s"'`]+)$/);
  if (colonMatch) {
    return { lang: colonMatch[1].toLowerCase(), filePath: colonMatch[2] };
  }

  return { lang: langToken, filePath: null };
}

function extractPathFromPrecedingLine(line: string): string | null {
  const trimmed = line.trim();
  if (!trimmed) return null;

  const cleaned = trimmed
    .replace(/^#{1,6}\s+/, '')
    .replace(/^\*{1,2}|\*{1,2}$/g, '')
    .replace(/^(?:file|filename|path)\s*:\s*/i, '')
    .replace(/^\*{1,2}|\*{1,2}$/g, '')
    .replace(/^`|`$/g, '')
    .replace(/:$/, '')
    .trim();

  if (/^[\w./\\-]+\.(tsx|ts|jsx|js|css|scss|json|html|mjs)$/i.test(cleaned)) {
    return cleaned;
  }
  return null;
}

function tryExtractJsonFiles(
  text: string,
  addFile: (rawPath: string | null | undefined, content: string) => void,
): boolean {
  const trimmed = text.trim();
  if (!trimmed.startsWith('{') || !trimmed.endsWith('}')) return false;
  try {
    const parsed = JSON.parse(trimmed) as { files?: unknown };
    if (
      parsed &&
      typeof parsed === 'object' &&
      parsed.files &&
      typeof parsed.files === 'object' &&
      !Array.isArray(parsed.files)
    ) {
      let added = false;
      for (const [k, v] of Object.entries(parsed.files as Record<string, unknown>)) {
        if (typeof v === 'string') {
          addFile(k, v);
          added = true;
        }
      }
      return added;
    }
  } catch {
    // ignore invalid JSON
  }
  return false;
}

export function parseGeneratedFiles(rawResponse: string): Record<string, string> {
  const files: Record<string, string> = {};
  if (!rawResponse || typeof rawResponse !== 'string') return files;

  // Strip reasoning traces (<think>...</think>) emitted by reasoning models like DeepSeek-R1 / Qwen3
  const content = rawResponse.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();

  const addFile = (rawPath: string | null | undefined, body: string) => {
    if (!rawPath) return;
    const safePath = sanitizeCandidatePath(rawPath);
    if (!safePath) return;
    files[safePath] = body;
  };

  // 1. XML <file path="...">...</file> or <artifact path="...">...</artifact>
  const xmlRe =
    /<(file|artifact)\b[^>]*\b(?:path|file|filename|name)=["']([^"']+)["'][^>]*>\r?\n?([\s\S]*?)<\/\1>/gi;
  let xmlMatch: RegExpExecArray | null;
  while ((xmlMatch = xmlRe.exec(content)) !== null) {
    addFile(xmlMatch[2], xmlMatch[3]);
  }

  // 2. Variable-length fenced code blocks (supports file=, title=, lang:path, headings, comment headers, JSON)
  const lines = content.split(/\r?\n/);
  let i = 0;
  let lastNonEmptyLine = '';

  while (i < lines.length) {
    const openMatch = lines[i].match(/^(`{3,})(.*)$/);
    if (!openMatch) {
      if (lines[i].trim()) lastNonEmptyLine = lines[i];
      i++;
      continue;
    }

    const fenceLen = openMatch[1].length;
    const info = openMatch[2] || '';
    const closeRe = new RegExp(`^\`{${fenceLen},}\\s*$`);
    const bodyLines: string[] = [];
    i++;
    while (i < lines.length && !closeRe.test(lines[i])) {
      bodyLines.push(lines[i]);
      i++;
    }
    if (i < lines.length) i++;

    const { lang, filePath: infoPath } = extractPathFromInfo(info);
    let body = bodyLines.join('\n');
    let resolvedPath = infoPath;

    if (!resolvedPath && (lang === 'json' || lang === '')) {
      if (tryExtractJsonFiles(body, addFile)) {
        lastNonEmptyLine = '';
        continue;
      }
    }

    if (!resolvedPath && bodyLines.length > 0) {
      const commentMatch = bodyLines[0]
        .trim()
        .match(
          /^(?:\/\/|\/\*)\s*(?:file|filepath|filename|path)\s*:\s*([^\s*]+)\s*(?:\*\/)?$/i,
        );
      if (commentMatch) {
        resolvedPath = commentMatch[1];
        body = bodyLines.slice(1).join('\n');
      }
    }

    if (!resolvedPath) {
      resolvedPath = extractPathFromPrecedingLine(lastNonEmptyLine);
    }

    if (resolvedPath) {
      addFile(resolvedPath, body);
    } else if (
      (lang === 'tsx' || lang === 'typescript' || lang === 'ts' || lang === 'jsx') &&
      !files['src/App.tsx']
    ) {
      addFile('src/App.tsx', body);
    } else if (lang === 'css' && !files['src/index.css']) {
      addFile('src/index.css', body);
    }

    lastNonEmptyLine = '';
  }

  // 3. Fallback: raw JSON { "files": { ... } }
  if (Object.keys(files).length === 0) {
    tryExtractJsonFiles(content, addFile);
  }

  return files;
}

function isSafeStarterFile(name: string, absPath: string): boolean {
  const lower = name.toLowerCase();
  if (
    name.startsWith('.') ||
    FORBIDDEN_PROMPT_FILES.has(lower) ||
    TEST_FILE_RE.test(lower) ||
    /(^|[._-])(secret|key|pem|env|cred)s?(\.|$)/i.test(lower) ||
    !ALLOWED_STARTER_EXTS.has(path.extname(lower))
  ) {
    return false;
  }
  return !fs.readFileSync(absPath).includes(0);
}

function readStarterFiles(starterDir: string): Record<string, string> {
  const files: Record<string, string> = {};
  if (!fs.existsSync(starterDir)) return files;

  function walk(dir: string, relBase: string) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.name.startsWith('.') || FORBIDDEN_PROMPT_DIRS.has(entry.name)) {
        continue;
      }
      const abs = path.join(dir, entry.name);
      const rel = relBase ? `${relBase}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        walk(abs, rel);
      } else if (entry.isFile() && isSafeStarterFile(entry.name, abs)) {
        files[rel] = fs.readFileSync(abs, 'utf8');
      }
    }
  }

  walk(starterDir, '');
  return files;
}

function isLocalEndpoint(baseUrl: string): boolean {
  try {
    const parsed = new URL(baseUrl);
    return (
      parsed.hostname === 'localhost' ||
      parsed.hostname === '127.0.0.1' ||
      parsed.hostname === '::1'
    );
  } catch {
    return false;
  }
}

export async function generateSolutionWithOpenAI(options: {
  taskDir: string;
  adapter: ModelAdapterOptions;
}): Promise<GeneratedFilesResult> {
  const { taskDir, adapter } = options;
  const promptPath = path.join(taskDir, 'prompt.md');
  if (!fs.existsSync(promptPath)) {
    throw new Error(`Missing required prompt.md in ${taskDir}`);
  }

  const taskPrompt = fs.readFileSync(promptPath, 'utf8');
  const starterFiles = readStarterFiles(path.join(taskDir, 'starter'));
  const includedFiles = Object.keys(starterFiles).sort();

  const starterContext =
    includedFiles.length > 0
      ? includedFiles
          .map((file) => `### ${file}\n\`\`\`\n${starterFiles[file]}\n\`\`\``)
          .join('\n\n')
      : '(No starter files provided; implement src/App.tsx and src/index.css.)';

  const systemPrompt = [
    'You are an expert senior frontend engineer specializing in React 19, strict TypeScript, WCAG 2.1 AA accessibility, and responsive CSS (desktop 1440px and mobile 375px with zero horizontal overflow).',
    'Implement the requested application cleanly with zero TypeScript errors, zero runtime console errors, and NO external packages beyond React 19.',
    'Return ONLY the complete files to write using fenced code blocks with the file= attribute, for example:',
    '```tsx file=src/App.tsx',
    '// complete file contents',
    '```',
    '```css file=src/index.css',
    '/* complete file contents */',
    '```',
    ...(adapter.skillContent
      ? ['', '# Additional Engineering Guardrails (Skill)', adapter.skillContent]
      : []),
  ].join('\n');

  const userPrompt = [
    '# Task Specification',
    '',
    taskPrompt,
    '',
    '# Starter Files',
    '',
    starterContext,
  ].join('\n');

  const baseUrl = (
    adapter.baseUrl ||
    process.env.OPENAI_BASE_URL ||
    'https://api.openai.com/v1'
  ).replace(/\/+$/, '');
  const apiKey =
    adapter.apiKey ||
    process.env.OPENAI_API_KEY ||
    process.env.BENCH_API_KEY ||
    (isLocalEndpoint(baseUrl) ? 'ollama' : '');

  if (!apiKey) {
    throw new Error(
      'Missing API key. Set --api-key or OPENAI_API_KEY / BENCH_API_KEY (not required for localhost Ollama/vLLM).',
    );
  }

  const endpoint = `${baseUrl}/chat/completions`;
  const startMs = Date.now();
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: adapter.model,
      temperature: adapter.temperature ?? 0,
      max_tokens: adapter.maxTokens ?? 8192,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
    }),
  });

  const latencyMs = Date.now() - startMs;

  if (!response.ok) {
    const errBody = await response.text();
    throw new Error(
      `Model API error (${response.status} ${response.statusText}): ${errBody.slice(0, 500)}`,
    );
  }

  const data = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
    usage?: {
      prompt_tokens?: number;
      completion_tokens?: number;
      total_tokens?: number;
    };
  };
  const rawResponse = data.choices?.[0]?.message?.content || '';
  const files = parseGeneratedFiles(rawResponse);

  return {
    files,
    rawResponse,
    meta: {
      latencyMs,
      promptTokens: data.usage?.prompt_tokens,
      completionTokens: data.usage?.completion_tokens,
      totalTokens: data.usage?.total_tokens,
    },
  };
}

export async function repairSolutionWithOpenAI(options: {
  taskDir: string;
  previousFiles: Record<string, string>;
  compilerErrors: string;
  adapter: ModelAdapterOptions;
}): Promise<GeneratedFilesResult> {
  const { taskDir, previousFiles, compilerErrors, adapter } = options;
  const promptPath = path.join(taskDir, 'prompt.md');
  const taskPrompt = fs.existsSync(promptPath)
    ? fs.readFileSync(promptPath, 'utf8')
    : '';

  const prevContext = Object.entries(previousFiles)
    .map(([file, code]) => `### ${file}\n\`\`\`\n${code}\n\`\`\``)
    .join('\n\n');

  const systemPrompt = [
    'You are an expert senior frontend engineer fixing TypeScript / Vite build errors in a React 19 application.',
    'Do NOT install external packages. Keep all functional, layout, and accessibility requirements intact.',
    'Return ONLY the complete fixed files using fenced code blocks with file=<path> (for example: ```tsx file=src/App.tsx).',
  ].join('\n');

  const userPrompt = [
    '# Compiler / Build Errors to Fix',
    '```text',
    compilerErrors.slice(0, 3000),
    '```',
    '',
    '# Your Previous Files',
    prevContext,
    '',
    '# Original Task Summary',
    taskPrompt.slice(0, 3000),
  ].join('\n');

  const baseUrl = (
    adapter.baseUrl ||
    process.env.OPENAI_BASE_URL ||
    'https://api.openai.com/v1'
  ).replace(/\/+$/, '');
  const apiKey =
    adapter.apiKey ||
    process.env.OPENAI_API_KEY ||
    process.env.BENCH_API_KEY ||
    (isLocalEndpoint(baseUrl) ? 'ollama' : '');

  const endpoint = `${baseUrl}/chat/completions`;
  const startMs = Date.now();
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: adapter.model,
      temperature: adapter.temperature ?? 0,
      max_tokens: adapter.maxTokens ?? 8192,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
    }),
  });

  const latencyMs = Date.now() - startMs;
  if (!response.ok) {
    const errBody = await response.text();
    throw new Error(
      `Model API error (${response.status} ${response.statusText}): ${errBody.slice(0, 500)}`,
    );
  }

  const data = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
    usage?: {
      prompt_tokens?: number;
      completion_tokens?: number;
      total_tokens?: number;
    };
  };
  const rawResponse = data.choices?.[0]?.message?.content || '';
  const repairedFiles = parseGeneratedFiles(rawResponse);

  return {
    files: { ...previousFiles, ...repairedFiles },
    rawResponse,
    meta: {
      latencyMs,
      promptTokens: data.usage?.prompt_tokens,
      completionTokens: data.usage?.completion_tokens,
      totalTokens: data.usage?.total_tokens,
    },
  };
}

export function writeGeneratedFiles(
  targetDir: string,
  files: Record<string, string>,
): void {
  fs.mkdirSync(targetDir, { recursive: true });
  for (const [relPath, content] of Object.entries(files)) {
    const safeRel = path.normalize(relPath).replace(/^(\.\.(\/|\\|$))+/, '');
    const dest = path.join(targetDir, safeRel);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, content, 'utf8');
  }
}
