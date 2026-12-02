import DOMPurify from 'dompurify';
import MarkdownIt from 'markdown-it';
import anchor from 'markdown-it-anchor';
import taskLists from 'markdown-it-task-lists';
import { highlight } from './highlight';
import { githubSlug } from './slug';

type Md = InstanceType<typeof MarkdownIt>;

const FRONT_MATTER = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/;
const HAS_MATH = /\$\$|\$[^\s$][^$\n]*\$/;

function createParser(): Md {
  const md: Md = new MarkdownIt({
    html: true,
    linkify: true,
    typographer: false,
    highlight: (code, lang) => {
      const name = lang.trim().split(/\s+/)[0] ?? '';
      const cls = name ? ` language-${md.utils.escapeHtml(name)}` : '';
      return `<pre><code class="hljs${cls}">${highlight(code, name)}</code></pre>`;
    },
  });
  md.use(taskLists, { enabled: false });
  md.use(anchor, { slugify: githubSlug, tabIndex: false });

  // Tag top-level blocks with the source line they start on, so the reading view and the
  // editor can show the same place when switching modes.
  md.core.ruler.push('source_lines', (state) => {
    const offset = (state.env as { lineOffset?: number }).lineOffset ?? 0;
    for (const token of state.tokens) {
      if (token.map && token.level === 0 && token.nesting !== -1) {
        token.attrSet('data-source-line', String(token.map[0] + offset));
        token.attrSet('data-source-end', String(token.map[1] + offset));
      }
    }
  });

  const lineAttr = (line: string | number | null, end: string | number | null) =>
    (line === null ? '' : ` data-source-line="${line}"`) + (end === null ? '' : ` data-source-end="${end}"`);
  const defaultFence = md.renderer.rules.fence!;
  md.renderer.rules.fence = (tokens, idx, options, env, self) => {
    const token = tokens[idx];
    const line = token.attrGet('data-source-line');
    const end = token.attrGet('data-source-end');
    if (token.info.trim().split(/\s+/)[0] === 'mermaid') {
      return `<pre class="mermaid"${lineAttr(line, end)}>${md.utils.escapeHtml(token.content)}</pre>\n`;
    }
    // Highlighted fences come back as a finished <pre>, without the token's attributes.
    const html = defaultFence(tokens, idx, options, env, self);
    return html.startsWith('<pre>') ? `<pre${lineAttr(line, end)}>` + html.slice(5) : html;
  };
  return md;
}

const plain = createParser();
let withMath: Md | null = null;

async function mathParser(): Promise<Md> {
  if (!withMath) {
    const [mod] = await Promise.all([import('@vscode/markdown-it-katex'), import('katex/dist/katex.min.css')]);
    // CommonJS module with `exports.default`: depending on the bundler the plugin is
    // `mod.default` or `mod.default.default`.
    const exported = mod.default as unknown as { default?: typeof mod.default };
    const katexPlugin = exported.default ?? mod.default;
    const md = createParser();
    md.use(katexPlugin);
    withMath = md;
  }
  return withMath;
}

/** Whether the KaTeX plugin has been loaded (it is only loaded for documents containing math). */
export function isMathLoaded(): boolean {
  return withMath !== null;
}

/** Markdown → sanitized HTML. */
export async function renderMarkdown(source: string): Promise<string> {
  let prefix = '';
  let body = source;
  let lineOffset = 0;
  const fm = FRONT_MATTER.exec(source);
  if (fm) {
    lineOffset = fm[0].split('\n').length - 1;
    prefix = `<pre class="front-matter" data-source-line="0" data-source-end="${lineOffset}"><code>${plain.utils.escapeHtml(fm[1])}</code></pre>\n`;
    body = source.slice(fm[0].length);
  }
  const md = HAS_MATH.test(body) ? await mathParser() : plain;
  return DOMPurify.sanitize(prefix + md.render(body, { lineOffset }), {
    USE_PROFILES: { html: true, svg: true, mathMl: true },
    ADD_ATTR: ['target'],
    // Forms could navigate the window away (and post field contents); task-list
    // checkboxes still need <input>.
    FORBID_TAGS: ['style', 'form', 'button', 'select', 'textarea'],
    FORBID_ATTR: ['formaction'],
    // Prefix ids with "user-content-" (as GitHub does) so headings like "Scripts"
    // keep their ids instead of being stripped as DOM-clobbering.
    SANITIZE_NAMED_PROPS: true,
  });
}
