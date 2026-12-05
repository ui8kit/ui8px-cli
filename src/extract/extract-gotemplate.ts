import { lineColumnAt, splitClassTokens } from './extract-html.js';
import { ClassOccurrence } from './types.js';

/**
 * Go html/template / text/template views (.gohtml, .tmpl, and .html files written in Go template syntax).
 * Actions `{{ … }}` may hold quotes ("…", `…`), so a class attribute value is scanned action by action.
 */

const CLASS_TOKEN_RE = /^[a-z0-9!@*\-][a-zA-Z0-9!@*:/_.\-\[\]()%#,'=&>+~]*$/;
const blank = (text: string) => text.replace(/[^\n]/g, ' ');
/** control actions: they separate static text like whitespace ({{if .X}}p-4{{end}}) */
const CONTROL_RE = /^(?:if|else|end|range|with|define|block|template|break|continue)\b/;
/** functions whose string arguments are class lists */
const CN_FUNCS = new Set(['ui8kit_cn', 'cn', 'ui8kit_classes_join']);
/** dict builders: only the value of a "Class" / "class" key is a class list */
const DICT_FUNCS = new Set(['ui8kit_dict', 'dict']);

/** Go template syntax in a .html file (Jinja / MiniJinja / Twig use {% %} and {# #}, Go never does). */
export function looksLikeGoTemplate(source: string): boolean {
  if (/\{%|\{#/.test(source)) return false;
  return /\{\{-?\s*(?:\.|\$|end\b|if\s|range\s|with\s|define\s|template\s|block\s|\/\*|ui8kit_)/.test(source);
}

/** `{{/* … *\/}}` comments (with trim markers) blanked, offsets and lines kept. */
export function stripGoTemplateComments(source: string): string {
  return source.replace(/\{\{-?\s*\/\*[^]*?\*\/\s*-?\}\}/g, blank);
}

/** End index (exclusive) of the action starting at `start` (`{{`), skipping "…" and `…` strings; -1 when unterminated. */
export function actionEnd(source: string, start: number): number {
  let i = start + 2;
  while (i < source.length) {
    const c = source[i];
    if (c === '"' || c === "'") {
      // "…" strings and '…' runes, with escapes
      i += 1;
      while (i < source.length && source[i] !== c) i += source[i] === '\\' ? 2 : 1;
      i += 1;
      continue;
    }
    if (c === '`') {
      const close = source.indexOf('`', i + 1);
      if (close < 0) return -1;
      i = close + 1;
      continue;
    }
    if (c === '}' && source[i + 1] === '}') return i + 2;
    i += 1;
  }
  return -1;
}

interface Lit { value: string; index: number }

/** The string literals ("…" and `…`) of an action body, with their offsets. */
function literals(body: string): Lit[] {
  const out: Lit[] = [];
  for (const m of body.matchAll(/"((?:[^"\\]|\\.)*)"|`([^`]*)`/g)) {
    out.push({ value: m[1] !== undefined ? m[1].replace(/\\(.)/g, '$1') : m[2]!, index: m.index ?? 0 });
  }
  return out;
}

/** The function a literal is an argument of: the identifier after the nearest unclosed '(' (or the action start). */
function callee(body: string, index: number): string {
  let depth = 0;
  for (let i = index - 1; i >= 0; i -= 1) {
    const c = body[i];
    if (c === ')') depth += 1;
    else if (c === '(') {
      if (depth === 0) return /^\s*([A-Za-z_][\w.]*)/.exec(body.slice(i + 1))?.[1] ?? '';
      depth -= 1;
    } else if (c === '|' && depth === 0) {
      return /^\s*([A-Za-z_][\w.]*)/.exec(body.slice(i + 1))?.[1] ?? '';
    }
  }
  return /^\s*([A-Za-z_][\w.]*)/.exec(body)?.[1] ?? '';
}

/** Class tokens read from the string literals of one action body (without the delimiters and trim markers). */
export function goActionClassTokens(body: string): string[] {
  const tokens: string[] = [];
  const lits = literals(body);
  const trimmed = body.trim();
  // {{"p-4 gap-2"}}: the action prints the literal
  if (lits.length === 1 && /^(?:"(?:[^"\\]|\\.)*"|`[^`]*`)$/.test(trimmed)) return classList(lits[0]!.value);
  lits.forEach((lit, i) => {
    const fn = callee(body, lit.index);
    if (CN_FUNCS.has(fn)) tokens.push(...classList(lit.value));
    else if (DICT_FUNCS.has(fn)) {
      // ui8kit_dict "Class" "p-4" "Variant" "primary": the literal right after a "Class" key literal
      const prev = lits[i - 1];
      if (prev && /^class$/i.test(prev.value) && callee(body, prev.index) === fn && /^\s*$/.test(body.slice(prev.index + prev.value.length + 2, lit.index))) {
        tokens.push(...classList(lit.value));
      }
    }
  });
  return tokens;
}

function classList(value: string): string[] {
  const parts = splitClassTokens(value);
  return parts.length && parts.every((t) => CLASS_TOKEN_RE.test(t)) ? parts : [];
}

/** Class tokens of a class attribute value with Go template actions. */
export function goTemplateClassTokens(raw: string): string[] {
  if (!raw.includes('{{')) return splitClassTokens(raw);
  const tokens: string[] = [];
  let statics = '';
  let i = 0;
  while (i < raw.length) {
    const start = raw.indexOf('{{', i);
    if (start < 0) { statics += raw.slice(i); break; }
    statics += raw.slice(i, start);
    const end = actionEnd(raw, start);
    if (end < 0) { statics += '\u0000'; break; }
    const body = raw.slice(start + 2, end - 2).replace(/^-\s/, '').replace(/\s-$/, '');
    const word = body.trim();
    if (CONTROL_RE.test(word) || word.startsWith('/*')) {
      statics += ' ';
      // {{if eq .Size "lg"}}: the condition is data; {{else if …}} too
    } else {
      statics += '\u0000';
      tokens.push(...goActionClassTokens(body));
    }
    i = end;
  }
  for (const t of statics.split(/\s+/)) if (t && !t.includes('\u0000')) tokens.push(t);
  return tokens;
}

/**
 * Class occurrences of a Go template file: class attributes (`class="…"` with actions inside) and the class props of the
 * kit calls anywhere in the template (`{{ui8kit_render "button" (ui8kit_dict "Class" "px-4")}}`); other dict values
 * ("Variant" "primary", "Href" "/x") are data. Comments `{{/* … *\/}}` are not markup.
 */
export function extractGoTemplateClasses(file: string, source: string): ClassOccurrence[] {
  const content = stripGoTemplateComments(source);
  const occurrences: ClassOccurrence[] = [];
  const inAttr: [number, number][] = [];
  const attrRe = /\bclass\s*=\s*(["'])/g;
  let m: RegExpExecArray | null;
  while ((m = attrRe.exec(content)) !== null) {
    const q = m[1]!;
    let i = m.index + m[0].length;
    const startValue = i;
    while (i < content.length && content[i] !== q) {
      if (content.startsWith('{{', i)) {
        const end = actionEnd(content, i);
        if (end < 0) { i = content.length; break; }
        i = end;
      } else i += 1;
    }
    const raw = content.slice(startValue, i);
    inAttr.push([m.index, i]);
    attrRe.lastIndex = i + 1;
    const tokens = goTemplateClassTokens(raw);
    if (!tokens.length) continue;
    const { line, column } = lineColumnAt(content, m.index);
    occurrences.push({ file, line, column, raw, tokens, kind: 'class-attribute' });
  }
  // kit calls outside class attributes
  let i = 0;
  while ((i = content.indexOf('{{', i)) >= 0) {
    const end = actionEnd(content, i);
    if (end < 0) break;
    if (!inAttr.some(([a, b]) => i >= a && i < b)) {
      const body = content.slice(i + 2, end - 2);
      const lits = literals(body);
      const tokens: string[] = [];
      lits.forEach((lit, k) => {
        const fn = callee(body, lit.index);
        const prev = lits[k - 1];
        if (DICT_FUNCS.has(fn) && prev && /^class$/i.test(prev.value) && callee(body, prev.index) === fn) tokens.push(...classList(lit.value));
      });
      if (tokens.length) {
        const { line, column } = lineColumnAt(content, i);
        occurrences.push({ file, line, column, raw: body.trim(), tokens, kind: 'class-attribute' });
      }
    }
    i = end;
  }
  return occurrences.sort((a, b) => a.line - b.line || a.column - b.column);
}
