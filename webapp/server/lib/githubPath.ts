// Where a pushed solution lands in the user's repository. Pure, so the push dialog previews the same path.

// Characters that make a path unusable when the repo is cloned (Windows) or that are control characters
const BAD_CHARS = /[\\:*?"<>|\u0000-\u001f]/;

function checkSegment(segment: string, what: string) {
  if (segment === '.' || segment === '..' || segment.toLowerCase() === '.git') throw new Error(`${what} can’t be “${segment}”.`);
  if (BAD_CHARS.test(segment)) throw new Error(`${what} can’t contain \\ : * ? " < > |`);
  if (segment.length > 100) throw new Error(`${what} is too long.`);
}

/** "dp/1d" + "70-climbing-stairs.py" → "dp/1d/70-climbing-stairs.py". Throws with a readable reason if unusable. */
export function githubFilePath(folder: string, fileName: string) {
  const segments = folder.split(/[\\/]/).map((s) => s.trim()).filter(Boolean);
  segments.forEach((s) => checkSegment(s, 'A folder name'));
  const name = fileName.trim();
  if (!name) throw new Error('Enter a file name.');
  if (/[\\/]/.test(name)) throw new Error('The file name can’t contain / — put folders in the folder field.');
  checkSegment(name, 'The file name');
  return [...segments, name].join('/');
}

const EXTENSIONS: Record<string, string> = {
  python: 'py', python3: 'py', cpp: 'cpp', 'c++': 'cpp', c: 'c', java: 'java', javascript: 'js', typescript: 'ts',
  golang: 'go', go: 'go', csharp: 'cs', rust: 'rs', kotlin: 'kt', swift: 'swift', ruby: 'rb', scala: 'scala',
  php: 'php', dart: 'dart', elixir: 'ex', erlang: 'erl', racket: 'rkt', mysql: 'sql', mssql: 'sql', postgresql: 'sql',
  oraclesql: 'sql', bash: 'sh',
};

/** File extension from the saved language, else a guess from the code. */
export function extensionFor(language: string | null | undefined, code: string) {
  const known = language && EXTENSIONS[language.toLowerCase()];
  if (known) return known;
  if (code.includes('def ') || code.includes('import sys')) return 'py';
  if (code.includes('public class ') || code.includes('System.out')) return 'java';
  if (code.includes('#include <') || code.includes('std::')) return 'cpp';
  if (code.includes('package main') || code.includes('func ')) return 'go';
  if (code.includes('function ') || code.includes('=>') || code.includes('console.log')) return 'js';
  return 'txt';
}

export const slugify = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)+/g, '');

export const defaultFileName = (number: number | null | undefined, title: string, ext: string) =>
  `${number ? `${number}-` : ''}${slugify(title)}.${ext}`;
