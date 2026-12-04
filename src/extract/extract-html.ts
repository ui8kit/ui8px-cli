import { ClassOccurrence } from './types.js';

const CLASS_ATTRIBUTE_RE = /\bclass\s*=\s*(?:"([^"]*)"|'([^']*)'|\{\s*"([^"]*)"\s*\}|\{\s*'([^']*)'\s*\})/g;

export function splitClassTokens(value: string): string[] {
  return value
    .trim()
    .split(/\s+/)
    .map((token) => token.trim())
    .filter(Boolean);
}

export function lineColumnAt(source: string, index: number): { line: number; column: number } {
  let line = 1;
  let column = 1;
  for (let i = 0; i < index; i += 1) {
    if (source[i] === '\n') {
      line += 1;
      column = 1;
    } else {
      column += 1;
    }
  }
  return { line, column };
}

const TEMPLATE_EXPR_RE = /\{\{[^]*?\}\}|\{%[^]*?%\}/g;
const CLASS_TOKEN_RE = /^[a-z0-9!@*\-][a-zA-Z0-9!@*:/_.\-\[\]()%#,'=&>+~]*$/;
const blank = (text: string) => text.replace(/[^\n]/g, ' ');

/** Jinja / MiniJinja / Twig comments `{# … #}` blanked (offsets and lines kept): they are not markup. */
export function stripTemplateComments(content: string): string {
  return content.replace(/\{#[^]*?#\}/g, blank);
}

/**
 * The class tokens of an attribute value that may hold template expressions (Jinja, MiniJinja, Twig):
 * static text outside `{{ … }}` / `{% … %}` is tokenized as usual (a token glued to an expression is dynamic and skipped);
 * inside an expression only string literals are read (`{{ 'p-4' if x else 'p-2' }}`, `{% if a %}gap-4{% endif %}`),
 * except subscripts (`p['Class']`), mapping literals (`{'Tag': 'div'}`) and literals that are not class lists.
 */
export function templateClassTokens(raw: string): string[] {
  if (!raw.includes('{{') && !raw.includes('{%')) {
    return splitClassTokens(raw);
  }
  const tokens: string[] = [];
  let last = 0;
  const statics: string[] = [];
  for (const m of raw.matchAll(TEMPLATE_EXPR_RE)) {
    statics.push(raw.slice(last, m.index));
    statics.push('\u0000');
    const expr = m[0];
    for (const lit of expr.matchAll(/'([^'\\]*)'|"([^"\\]*)"/g)) {
      const value = lit[1] ?? lit[2] ?? '';
      const before = expr.slice(0, lit.index).trimEnd();
      // inside a mapping literal ({'Tag': 'div'}): keys and values are data, not classes
      const inner = expr.slice(2, lit.index);
      const depth = (inner.match(/\{/g)?.length ?? 0) - (inner.match(/\}/g)?.length ?? 0);
      // a subscript (p['Class'], x.y["k"]): '[' right after a name, a call or another subscript
      const subscript = before.endsWith('[') && /[\w\])]$/.test(before.slice(0, -1).trimEnd());
      if (depth > 0 || subscript) continue;
      const parts = splitClassTokens(value);
      if (parts.length && parts.every((t) => CLASS_TOKEN_RE.test(t))) tokens.push(...parts);
    }
    last = (m.index ?? 0) + expr.length;
  }
  statics.push(raw.slice(last));
  for (const t of statics.join('').split(/\s+/)) {
    if (t && !t.includes('\u0000')) tokens.push(t);
  }
  return tokens;
}

export function extractHtmlClasses(file: string, source: string): ClassOccurrence[] {
  const occurrences: ClassOccurrence[] = [];
  const content = stripTemplateComments(source);
  let match: RegExpExecArray | null;
  while ((match = CLASS_ATTRIBUTE_RE.exec(content)) !== null) {
    const raw = match[1] ?? match[2] ?? match[3] ?? match[4] ?? '';
    const tokens = templateClassTokens(raw);
    if (!tokens.length) {
      continue;
    }
    const { line, column } = lineColumnAt(content, match.index);
    occurrences.push({
      file,
      line,
      column,
      raw,
      tokens,
      kind: 'class-attribute',
    });
  }
  return occurrences;
}
