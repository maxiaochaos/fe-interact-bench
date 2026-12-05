import fs from 'node:fs';
import path from 'node:path';

export interface ModelAdapterOptions {
  model: string;
  baseUrl?: string;
  apiKey?: string;
  temperature?: number;
  maxTokens?: number;
}

export interface GeneratedFilesResult {
  files: Record<string, string>;
  rawResponse: string;
}

function readStarterFiles(starterDir: string): Record<string, string> {
  const files: Record<string, string> = {};
  if (!fs.existsSync(starterDir)) return files;

  function walk(dir: string, relBase: string) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.name === 'node_modules' || entry.name === 'dist') continue;
      const abs = path.join(dir, entry.name);
      const rel = relBase ? `${relBase}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        walk(abs, rel);
      } else if (entry.isFile() && entry.name !== 'mock-api.mjs') {
        files[rel] = fs.readFileSync(abs, 'utf8');
      }
    }
  }

  walk(starterDir, '');
  return files;
}

export function parseGeneratedFiles(content: string): Record<string, string> {
  const files: Record<string, string> = {};

  // Format 1: fenced code blocks with file=<path> or filename=<path>
  // e.g. ```tsx file=src/App.tsx
  const fenceRegex =
    /```[a-zA-Z0-9_-]*[ \t]+(?:file|filename|path)=["']?([^\s"'`]+)["']?[ \t]*\r?\n([\s\S]*?)```/g;
  let match: RegExpExecArray | null;
  while ((match = fenceRegex.exec(content)) !== null) {
    const filePath = match[1].replace(/^\.\//, '');
    files[filePath] = match[2];
  }
  if (Object.keys(files).length > 0) return files;

  // Format 2: fenced code block with first-line comment "// file: src/App.tsx" or "/* file: src/index.css */"
  const genericFence = /```([a-zA-Z0-9_-]*)\r?\n([\s\S]*?)```/g;
  while ((match = genericFence.exec(content)) !== null) {
    const lang = (match[1] || '').toLowerCase();
    const body = match[2];
    const firstLine = body.split('\n')[0]?.trim() || '';
    const commentMatch = firstLine.match(
      /^(?:\/\/|\/\*)\s*(?:file|path):\s*([^\s*]+)\s*(?:\*\/)?$/i,
    );
    if (commentMatch) {
      const filePath = commentMatch[1].replace(/^\.\//, '');
      files[filePath] = body.split('\n').slice(1).join('\n');
    } else if ((lang === 'tsx' || lang === 'typescript') && !files['src/App.tsx']) {
      files['src/App.tsx'] = body;
    } else if (lang === 'css' && !files['src/index.css']) {
      files['src/index.css'] = body;
    }
  }

  if (Object.keys(files).length > 0) return files;

  // Format 3: JSON object { "files": { "src/App.tsx": "..." } }
  try {
    const parsed = JSON.parse(content) as { files?: Record<string, string> };
    if (parsed && typeof parsed.files === 'object' && parsed.files) {
      for (const [k, v] of Object.entries(parsed.files)) {
        if (typeof v === 'string') {
          files[k.replace(/^\.\//, '')] = v;
        }
      }
    }
  } catch {
    // ignore
  }

  return files;
}

export async function generateSolutionWithOpenAI(options: {
  taskDir: string;
  adapter: ModelAdapterOptions;
}): Promise<GeneratedFilesResult> {
  const { taskDir, adapter } = options;
  const promptPath = path.join(taskDir, 'prompt.md');
  if (!fs.existsSync(promptPath)) {
    throw new Error(`Missing prompt.md in ${taskDir}`);
  }

  const taskPrompt = fs.readFileSync(promptPath, 'utf8');
  const starterFiles = readStarterFiles(path.join(taskDir, 'starter'));

  const starterContext = Object.entries(starterFiles)
    .map(([file, code]) => `### ${file}\n\`\`\`\n${code}\n\`\`\``)
    .join('\n\n');

  const systemPrompt = [
    'You are an expert senior frontend engineer specializing in React 19, TypeScript, accessibility (WCAG 2.1 AA), and responsive CSS.',
    'Implement the requested application cleanly with zero TypeScript errors, zero runtime console errors, and no external dependencies beyond React 19.',
    'Return ONLY the complete files to write using fenced code blocks with the file= attribute, for example:',
    '```tsx file=src/App.tsx',
    '// complete file contents',
    '```',
    '```css file=src/index.css',
    '/* complete file contents */',
    '```',
  ].join('\n');

  const userPrompt = [
    '# Task Specification',
    '',
    taskPrompt,
    '',
    '# Starter Files',
    '',
    starterContext || '(No starter files provided; implement src/App.tsx and src/index.css)',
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
    '';

  if (!apiKey) {
    throw new Error(
      'Missing API key. Set --api-key or OPENAI_API_KEY / BENCH_API_KEY environment variable.',
    );
  }

  const endpoint = `${baseUrl}/chat/completions`;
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

  if (!response.ok) {
    const errBody = await response.text();
    throw new Error(
      `Model API error (${response.status} ${response.statusText}): ${errBody.slice(0, 500)}`,
    );
  }

  const data = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const rawResponse = data.choices?.[0]?.message?.content || '';
  const files = parseGeneratedFiles(rawResponse);

  if (Object.keys(files).length === 0) {
    throw new Error(
      `Model "${adapter.model}" did not return any parseable file blocks.`,
    );
  }

  return { files, rawResponse };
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
