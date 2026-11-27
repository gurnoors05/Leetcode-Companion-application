import { PrismAsyncLight as SyntaxHighlighter } from 'react-syntax-highlighter';
import { oneLight, vscDarkPlus } from 'react-syntax-highlighter/dist/esm/styles/prism';
import { useTheme } from '@/theme';

// LeetCode language slugs → Prism language names
const LANG: Record<string, string> = { python3: 'python', golang: 'go', 'c++': 'cpp', csharp: 'csharp' };

export default function CodeBlock({ code, language, maxHeight }: { code: string; language?: string | null; maxHeight?: string }) {
  const theme = useTheme();
  const lang = (language || 'text').toLowerCase();
  return (
    <SyntaxHighlighter
      language={LANG[lang] ?? lang}
      style={theme === 'dark' ? vscDarkPlus : oneLight}
      customStyle={{
        margin: 0,
        padding: '14px 16px',
        fontSize: '13px',
        lineHeight: 1.6,
        background: 'transparent',
        maxHeight,
      }}
      codeTagProps={{ style: { fontFamily: '"IBM Plex Mono", ui-monospace, monospace', background: 'transparent' } }}
    >
      {code}
    </SyntaxHighlighter>
  );
}
