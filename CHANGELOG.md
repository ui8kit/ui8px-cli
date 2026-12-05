# Changelog

## 0.5.0 (2026-12-05)

- Go `html/template` views (`.gohtml`, `.tmpl`, and `.html` in Go template syntax: `{{ . }}`, `{{if}}`, `{{end}}`, `{{/* */}}`, no `{%`/`{#`): a class value is read action by action (quotes and backticks inside `{{ }}` no longer end the attribute); `{{/* … */}}` comments are not markup; control actions (`{{if …}}`, `{{else}}`, `{{end}}`, `{{range}}`, `{{with}}`) separate static tokens like whitespace, so `{{if .A}}p-4{{end}}` lints `p-4` while the condition (`eq .Size "lg"`) is data; output actions are dynamic (`pre-{{ .X }}` skipped) except their class literals: the whole literal (`{{"p-4"}}`) and the arguments of `ui8kit_cn`; in `ui8kit_dict` / `dict` calls only the value of a `"Class"` key is a class list (also outside class attributes, `{{ui8kit_render "button" (ui8kit_dict "Class" "px-4" "Variant" "primary")}}`), other values are data.
- Scanned extensions: `.gohtml`, `.tmpl` besides `.templ`, `.html`, `.j2`, `.jinja`, `.twig`, `.css`, `.go`; `validate aria` reads `.html`, `.gohtml`, `.tmpl`, `.templ`, `.go`.

## 0.4.0 (2026-12-04)

- Jinja expressions in class attributes (Jinja2, MiniJinja, Twig templates): `{# … #}` comments are skipped; in a class value
  with `{{ … }}` / `{% … %}` the static text is tokenized as before (a token glued to an expression, `pre-{{ x }}`, is dynamic and
  skipped) and the string literals inside the expressions are linted (`{{ 'p-4' if wide else 'p-2' }}`, `{% if on %}px-4{% endif %}`,
  `ui_cn([p['Class'], 'gap-4'])`); variables, subscripts (`p['Class']`) and mapping literals (`{'Tag': 'div'}`) are not classes.
  Before, `class="{{ cls }}"` gave the false tokens `{{`, `cls`, `}}`.
- Scanned extensions: `.j2`, `.jinja`, `.twig` besides `.templ`, `.html`, `.css`, `.go` (MiniJinja templates are `.html`).

## 0.3.0 (2026-11-19)

- `validate grid` is scope-aware on class maps and compiled CSS: layout = multiples of 8px, control = multiples of 4px
  (`scopes.json` `selectors` match a CSS rule or a class-map entry; `--scope` forces one). Stylesheets are walked through
  nested rules and at-rules; `var(--x, fallback)`, `rem` and `calc(var(--spacing) * N)` resolve to px.
- Presets and `extends`: a policy file may write `"extends": "ui8kit"` and keep only its local deltas;
  `ui8px init --preset ui8kit` writes extends-only files.
- The `ui8kit` preset (the one UI8Kit policy): the 8+4 grid; hairlines; fractions; `min-h-screen`, `aspect-4/3`,
  `aspect-21/9`; logical `text-start` / `text-end` and `self-start` / `self-center` / `self-end` / `self-stretch`; the
  keyword sizes `size-full` / `max-w-full`; what the kit primitives draw (`inset-ring` in semantic colours,
  `bg-primary/90`, `bg-secondary/80`, `transition-colors`, `list-none`).
- Denied: physical `text-left` / `text-right` (UI8PX003, suggestion `text-start` / `text-end`), raw palette colours,
  gradients. A denied utility is denied under any modifier (`md:text-left`), and the suggestion keeps the modifiers.
- Class grammar: logical spacing prefixes (`ps`, `pe`, `ms`, `me`, `start`, `end`, `inset-s`, `inset-e`), `size-*`,
  `space-x/y-*`, the `rtl:` / `ltr:` modifiers; `z-*` and `inset-ring` / `inset-shadow` are not spacing.
- An error code table in the README (UI8PX001–005, GRID).

## 0.2.5

- See the git history up to tag `v0.2.5`.
