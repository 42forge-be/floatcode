import { EditorState, Compartment } from '@codemirror/state';
import {
  EditorView, keymap, lineNumbers, highlightActiveLineGutter, highlightSpecialChars, drawSelection,
  dropCursor, rectangularSelection, crosshairCursor, highlightActiveLine,
} from '@codemirror/view';
import { defaultKeymap, history, historyKeymap, indentWithTab, undo, redo, selectAll } from '@codemirror/commands';
import {
  indentOnInput, syntaxHighlighting, defaultHighlightStyle, bracketMatching, indentUnit, StreamLanguage,
} from '@codemirror/language';
import { searchKeymap, highlightSelectionMatches } from '@codemirror/search';
import { autocompletion, completionKeymap, closeBrackets, closeBracketsKeymap } from '@codemirror/autocomplete';
import { oneDark } from '@codemirror/theme-one-dark';
import { javascript } from '@codemirror/lang-javascript';
import { python } from '@codemirror/lang-python';
import { html } from '@codemirror/lang-html';
import { css } from '@codemirror/lang-css';
import { json } from '@codemirror/lang-json';
import { markdown } from '@codemirror/lang-markdown';
import { sql, SQLite } from '@codemirror/lang-sql';
import { rust } from '@codemirror/lang-rust';
import { cpp } from '@codemirror/lang-cpp';
import { java } from '@codemirror/lang-java';
import { go } from '@codemirror/lang-go';
import { php } from '@codemirror/lang-php';
import { shell } from '@codemirror/legacy-modes/mode/shell';
import { ruby } from '@codemirror/legacy-modes/mode/ruby';
import { swift } from '@codemirror/legacy-modes/mode/swift';
import { lua } from '@codemirror/legacy-modes/mode/lua';
import { perl } from '@codemirror/legacy-modes/mode/perl';
import { kotlin, scala } from '@codemirror/legacy-modes/mode/clike';
import { powerShell } from '@codemirror/legacy-modes/mode/powershell';
import { r as rLang } from '@codemirror/legacy-modes/mode/r';
import { haskell } from '@codemirror/legacy-modes/mode/haskell';
import { clojure } from '@codemirror/legacy-modes/mode/clojure';
import { elixir } from 'codemirror-lang-elixir';

const fc = window.fc;
const $ = (id) => document.getElementById(id);
const legacy = (mode) => () => StreamLanguage.define(mode);

// run: true = runs as a program, 'preview' = opens a preview window, false = edit only
const LANGS = [
  { id: 'python', label: 'Python', ext: ['py', 'pyw'], indent: 4, run: true, repl: 'Python REPL', lang: () => python() },
  { id: 'javascript', label: 'JavaScript', ext: ['js', 'mjs', 'cjs', 'jsx'], indent: 2, run: true, repl: 'Node REPL', lang: () => javascript({ jsx: true }) },
  { id: 'typescript', label: 'TypeScript', ext: ['ts', 'mts', 'cts', 'tsx'], indent: 2, run: true, lang: () => javascript({ typescript: true, jsx: true }) },
  { id: 'html', label: 'HTML', ext: ['html', 'htm'], indent: 2, run: 'preview', lang: () => html() },
  { id: 'css', label: 'CSS', ext: ['css'], indent: 2, run: false, lang: () => css() },
  { id: 'json', label: 'JSON', ext: ['json'], indent: 2, run: false, lang: () => json() },
  { id: 'markdown', label: 'Markdown', ext: ['md', 'markdown'], indent: 2, run: false, lang: () => markdown() },
  { id: 'sql', label: 'SQL (SQLite)', ext: ['sql'], indent: 2, run: true, repl: 'sqlite3', lang: () => sql({ dialect: SQLite }) },
  { id: 'elixir', label: 'Elixir', ext: ['exs', 'ex'], indent: 2, run: true, repl: 'iex', lang: () => elixir() },
  { id: 'haskell', label: 'Haskell', ext: ['hs', 'lhs'], indent: 2, run: true, repl: 'ghci', lang: legacy(haskell) },
  { id: 'clojure', label: 'Clojure', ext: ['clj', 'cljc', 'edn'], indent: 2, run: true, repl: 'Clojure REPL', lang: legacy(clojure) },
  { id: 'shell', label: 'Shell', ext: ['sh', 'bash', 'zsh'], indent: 2, run: true, lang: legacy(shell) },
  { id: 'go', label: 'Go', ext: ['go'], indent: '\t', run: true, lang: () => go() },
  { id: 'rust', label: 'Rust', ext: ['rs'], indent: 4, run: true, lang: () => rust() },
  { id: 'c', label: 'C', ext: ['c', 'h'], indent: 4, run: true, lang: () => cpp() },
  { id: 'cpp', label: 'C++', ext: ['cpp', 'cc', 'cxx', 'hpp', 'hh'], indent: 4, run: true, lang: () => cpp() },
  { id: 'java', label: 'Java', ext: ['java', 'jsh'], indent: 4, run: true, repl: 'jshell', lang: () => java() },
  { id: 'kotlin', label: 'Kotlin', ext: ['kt', 'kts'], indent: 4, run: true, lang: legacy(kotlin) },
  { id: 'scala', label: 'Scala', ext: ['scala', 'sc'], indent: 2, run: true, repl: 'Scala REPL', lang: legacy(scala) },
  { id: 'swift', label: 'Swift', ext: ['swift'], indent: 4, run: true, lang: legacy(swift) },
  { id: 'ruby', label: 'Ruby', ext: ['rb'], indent: 2, run: true, repl: 'irb', lang: legacy(ruby) },
  { id: 'php', label: 'PHP', ext: ['php'], indent: 4, run: true, lang: () => php() },
  { id: 'lua', label: 'Lua', ext: ['lua'], indent: 2, run: true, repl: 'Lua REPL', lang: legacy(lua) },
  { id: 'perl', label: 'Perl', ext: ['pl', 'pm'], indent: 4, run: true, lang: legacy(perl) },
  { id: 'r', label: 'R', ext: ['r'], indent: 2, run: true, lang: legacy(rLang) },
  { id: 'powershell', label: 'PowerShell', ext: ['ps1'], indent: 4, run: true, lang: legacy(powerShell) },
  { id: 'text', label: 'Plain text', ext: ['txt', 'log'], indent: 2, run: false, lang: () => [] },
];
const LANG = Object.fromEntries(LANGS.map((l) => [l.id, l]));
const langOf = (id) => LANG[id] || LANG.text;
const langFromPath = (p) => {
  const ext = String(p).split(/[\\/]/).pop().split('.').pop().toLowerCase();
  const name = String(p).split(/[\\/]/).pop();
  if (name === 'runners.json') return 'json';
  return (LANGS.find((l) => l.ext.includes(ext)) || {}).id || null;
};
const basename = (p) => String(p).split(/[\\/]/).pop();

// Guess the language of code pasted into an empty scratch tab.
function guessLang(text) {
  const t = text.slice(0, 4000);
  const tests = [
    ['html', /^\s*(<!doctype html|<html[\s>])/i],
    ['php', /^\s*<\?php/],
    ['shell', /^#!.*\b(ba|z)?sh\b/],
    ['python', /^#!.*python/],
    ['javascript', /^#!.*node/],
    ['clojure', /^\s*\((ns|defn-?|def|defmacro|println|require)\s/m],
    ['elixir', /\bdefmodule\s+[A-Z]|\|>\s*[A-Z\w]|\bIO\.(puts|inspect)\b|\bdefp?\s+\w+[^\n]*,\s*do:|\bfn\s+[^\n]*->[^\n]*\bend\b/],
    ['haskell', /^(module\s+[A-Z][\w.]*(\s*\(.*\))?\s+where|import\s+(qualified\s+)?[A-Z][\w.]*)|^[a-z]\w*\s+::\s+[\w(\[]|^main\s*=\s*(do|print|putStr)/m],
    ['go', /^\s*package\s+\w+\s*$[\s\S]*\bfunc\s/m],
    ['rust', /\bfn\s+\w+\s*\(.*\)[\s\S]*?(let\s+(mut\s+)?\w|println!|->)/],
    ['java', /\bpublic\s+(static\s+)?(class|void\s+main)\b|System\.out\.print/],
    ['cpp', /#include\s*<(iostream|vector|string|map|algorithm)>|std::|cout\s*<</],
    ['c', /#include\s*<(stdio|stdlib|string|math)\.h>|\bprintf\s*\(/],
    ['scala', /@main\s+def\b|\bobject\s+\w+\s+extends\s+App\b|\bdef\s+main\s*\(\s*args\s*:\s*Array\[String\]|\bcase\s+class\s+\w+\s*\(|\bdef\s+\w+(\[[^\]]*\])?(\([^)]*\))?\s*:\s*[A-Z]\w*(\[[^\]]*\])?\s*=/],
    ['kotlin', /\bfun\s+main\s*\(|\bval\s+\w+\s*=.*\n[\s\S]*\bfun\s/],
    ['swift', /\bimport\s+(Foundation|SwiftUI|UIKit)\b|\bfunc\s+\w+\(.*\)\s*->\s*\w+\s*\{|\bguard\s+let\b/],
    ['typescript', /\b(interface|type)\s+\w+\s*(=|\{)|:\s*(string|number|boolean)\b[\s,;)=]/],
    ['sql', /^\s*(select\s[\s\S]+\sfrom\s|create\s+table\s|insert\s+into\s)/im],
    ['python', /^\s*(def\s+\w+\s*\(.*\)\s*:|import\s+\w+(\s+as\s+\w+)?\s*$|from\s+\w+(\.\w+)*\s+import\s|class\s+\w+(\(.*\))?\s*:\s*$|if\s+__name__\s*==|print\s*\(f?["'])/m],
    ['ruby', /^\s*(require\s+['"]|def\s+\w+[^:(]*$|puts\s)|\bend\s*$/m],
    ['javascript', /\b(const|let|var)\s+\w+\s*=|\bfunction\s+\w*\s*\(|console\.log\(|=>\s*[{(]|\brequire\(['"]|\bimport\s+.*\bfrom\s+['"]/],
    ['lua', /^\s*local\s+\w+\s*=|\bfunction\s+\w+\s*\(.*\)\s*$[\s\S]*\bend\b/m],
    ['css', /^\s*[.#]?[\w-]+(\s*[\w.#:-]+)*\s*\{\s*[\w-]+\s*:[^;]+;/m],
    ['json', /^\s*[{[]\s*"[^"]+"\s*:/],
  ];
  for (const [id, re] of tests) if (re.test(t)) return id;
  return null;
}

// ---------- state ----------
const platform = { mac: navigator.userAgent.includes('Mac') };
let settings = { fontSize: 13, theme: 'dark', wrap: true, outputOpen: true, outputHeight: 160 };
let winState = { pinned: true, shaded: false, floatFullscreen: true, idleOpacity: 0.9, shortcut: '' };
let tabs = [];
let active = null;
let counter = 0;
let runSeq = 0;
const closedTabs = [];
const MAX_OUT = 300000;

const langComp = new Compartment();
const indentComp = new Compartment();
const themeComp = new Compartment();
const wrapComp = new Compartment();
const fontComp = new Compartment();

const lightTheme = EditorView.theme({
  '.cm-gutters': { color: '#9aa0ab' },
  '.cm-activeLine': { backgroundColor: '#f2f5fb' },
  '.cm-activeLineGutter': { backgroundColor: '#f2f5fb', color: '#555b66' },
  '.cm-selectionBackground, &.cm-focused .cm-selectionBackground': { backgroundColor: '#cfe0fb !important' },
}, { dark: false });
const darkTweaks = EditorView.theme({
  '.cm-gutters': { color: '#545a66' },
  '.cm-activeLine': { backgroundColor: '#272b34' },
  '.cm-activeLineGutter': { backgroundColor: '#272b34', color: '#9aa1ad' },
}, { dark: true });

const themeExt = () => (settings.theme === 'light'
  ? [lightTheme, syntaxHighlighting(defaultHighlightStyle)]
  : [oneDark, darkTweaks]);
const fontExt = () => EditorView.theme({ '&': { fontSize: `${settings.fontSize}px` } });
const wrapExt = () => (settings.wrap ? EditorView.lineWrapping : []);
const indentExt = (id) => {
  const ind = langOf(id).indent;
  return ind === '\t' ? [indentUnit.of('\t'), EditorState.tabSize.of(4)] : [indentUnit.of(' '.repeat(ind)), EditorState.tabSize.of(ind)];
};

const updateListener = EditorView.updateListener.of((u) => {
  if (u.docChanged && active) {
    if (active.path && !active.dirty) { active.dirty = true; renderTabs(); }
    scheduleSave();
    const pasted = u.transactions.some((tr) => tr.isUserEvent('input.paste') || tr.isUserEvent('input.drop'));
    if (pasted && u.startState.doc.length === 0 && !active.path) {
      const guess = guessLang(u.state.doc.toString());
      const tab = active;
      if (guess && guess !== tab.lang) setTimeout(() => { setLang(tab, guess); toast(`Looks like ${langOf(guess).label}`); }, 0);
    }
  }
  if (u.docChanged || u.selectionSet) updateCursorPos();
});

function makeState(doc, tab, cursor = 0) {
  return EditorState.create({
    doc,
    selection: { anchor: Math.min(cursor, doc.length) },
    extensions: [
      lineNumbers(), highlightActiveLineGutter(), highlightSpecialChars(), history(), drawSelection(), dropCursor(),
      EditorState.allowMultipleSelections.of(true), indentOnInput(),
      syntaxHighlighting(defaultHighlightStyle, { fallback: true }),
      bracketMatching(), closeBrackets(), autocompletion(), rectangularSelection(), crosshairCursor(),
      highlightActiveLine(), highlightSelectionMatches(),
      keymap.of([...closeBracketsKeymap, ...defaultKeymap, ...searchKeymap, ...historyKeymap, ...completionKeymap, indentWithTab]),
      langComp.of(langOf(tab.lang).lang()),
      indentComp.of(indentExt(tab.lang)),
      themeComp.of(themeExt()),
      wrapComp.of(wrapExt()),
      fontComp.of(fontExt()),
      updateListener,
    ],
  });
}

const view = new EditorView({ parent: $('editor') });

// ---------- tabs ----------
function newId() { return `t${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`; }

function addTab({ content = '', lang = 'python', path = null, title = null, id = null, cursor = 0, dirty = false, focus = true } = {}) {
  const tab = {
    id: id || newId(), path, lang, dirty,
    title: title || (path ? basename(path) : `Scratch ${++counter}`),
    out: [], outLen: 0, running: false, runId: 0, exit: null, command: '', runBase: '', scroll: 0,
  };
  tab.state = makeState(content, tab, cursor);
  const idx = active ? tabs.indexOf(active) + 1 : tabs.length;
  tabs.splice(idx, 0, tab);
  if (focus) activate(tab); else renderTabs();
  scheduleSave();
  return tab;
}

function activate(tab) {
  if (!tab) return;
  if (active && active !== tab && tabs.includes(active)) {
    active.state = view.state;
    active.scroll = view.scrollDOM.scrollTop;
  }
  active = tab;
  view.setState(tab.state);
  view.dispatch({ effects: [themeComp.reconfigure(themeExt()), wrapComp.reconfigure(wrapExt()), fontComp.reconfigure(fontExt())] });
  requestAnimationFrame(() => { view.scrollDOM.scrollTop = tab.scroll || 0; });
  renderTabs();
  renderOutput();
  updateStatus();
  view.focus();
  scheduleSave();
}

function closeTab(tab) {
  if (!tab) return;
  if (tab.path && tab.dirty && !confirm(`Discard unsaved changes to ${tab.title}?`)) return;
  if (tab.running) fc.stop(tab.id);
  const state = tab === active ? view.state : tab.state;
  closedTabs.push({ content: state.doc.toString(), lang: tab.lang, path: tab.path, title: tab.title, dirty: tab.dirty });
  if (closedTabs.length > 20) closedTabs.shift();
  const idx = tabs.indexOf(tab);
  tabs.splice(idx, 1);
  if (tab === active) {
    active = null;
    if (!tabs.length) addTab({ lang: tab.lang });
    else activate(tabs[Math.min(idx, tabs.length - 1)]);
  } else renderTabs();
  scheduleSave();
}

function reopenClosed() {
  const t = closedTabs.pop();
  if (t) addTab(t); else toast('No closed tabs to reopen');
}

function cycleTab(dir) {
  if (tabs.length < 2) return;
  const i = tabs.indexOf(active);
  activate(tabs[(i + dir + tabs.length) % tabs.length]);
}

const svgX = '<svg viewBox="0 0 16 16"><path d="M4.5 4.5l7 7M11.5 4.5l-7 7"/></svg>';
function renderTabs() {
  const el = $('tabs');
  el.textContent = '';
  for (const tab of tabs) {
    const d = document.createElement('div');
    d.className = `tab${tab === active ? ' active' : ''}`;
    d.setAttribute('role', 'tab');
    d.title = tab.path || `${tab.title} (not saved to disk; double-click to rename)`;
    if (tab.running) d.appendChild(Object.assign(document.createElement('span'), { className: 'running' }));
    else if (tab.dirty) d.appendChild(Object.assign(document.createElement('span'), { className: 'dot' }));
    d.appendChild(Object.assign(document.createElement('span'), { className: 'name', textContent: tab.title }));
    const x = document.createElement('button');
    x.className = 'x';
    x.title = 'Close tab';
    x.innerHTML = svgX;
    x.addEventListener('click', (e) => { e.stopPropagation(); closeTab(tab); });
    d.appendChild(x);
    d.addEventListener('mousedown', (e) => {
      if (e.button === 1) { e.preventDefault(); closeTab(tab); } else if (e.button === 0 && tab !== active) activate(tab);
    });
    d.addEventListener('dblclick', () => { if (!tab.path) startRename(tab, d); });
    el.appendChild(d);
    if (tab === active) requestAnimationFrame(() => d.scrollIntoView({ block: 'nearest', inline: 'nearest' }));
  }
}

function startRename(tab, el) {
  const name = el.querySelector('.name');
  const input = Object.assign(document.createElement('input'), { className: 'rename', value: tab.title });
  name.replaceWith(input);
  input.focus();
  input.select();
  let done = false;
  const finish = (ok) => {
    if (done) return;
    done = true;
    if (ok && input.value.trim()) tab.title = input.value.trim().slice(0, 60);
    renderTabs();
    scheduleSave();
    view.focus();
  };
  input.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Enter') finish(true);
    if (e.key === 'Escape') finish(false);
  });
  input.addEventListener('blur', () => finish(true));
}

function setLang(tab, id) {
  tab.lang = id;
  if (tab === active) {
    view.dispatch({ effects: [langComp.reconfigure(langOf(id).lang()), indentComp.reconfigure(indentExt(id))] });
    if (!tab.out.length && !tab.running) renderOutput(); // the hint below mentions the language
  } else {
    tab.state = tab.state.update({ effects: [langComp.reconfigure(langOf(id).lang()), indentComp.reconfigure(indentExt(id))] }).state;
  }
  updateStatus();
  scheduleSave();
}

// ---------- files ----------
async function saveTab(tab, { as = false, quiet = false } = {}) {
  const content = (tab === active ? view.state : tab.state).doc.toString();
  if (!tab.path || as) {
    const ext = langOf(tab.lang).ext[0] || 'txt';
    const base = tab.path ? basename(tab.path) : `${tab.title.replace(/[^\w.-]+/g, '-').replace(/^-+|-+$/g, '').toLowerCase() || 'untitled'}`;
    const name = /\.\w+$/.test(base) ? base : `${base}.${ext}`;
    const r = await fc.saveAs(content, name);
    if (!r) return false;
    if (r.error) { toast(`Save failed: ${r.error}`); return false; }
    tab.path = r.path;
    tab.title = basename(r.path);
    const detected = langFromPath(r.path);
    if (detected && detected !== tab.lang) setLang(tab, detected);
  } else {
    const r = await fc.saveFile(tab.path, content);
    if (r.error) { toast(`Save failed: ${r.error}`); return false; }
  }
  tab.dirty = false;
  renderTabs();
  scheduleSave();
  if (!quiet) toast(`Saved ${tab.title}`);
  return true;
}

function openFiles(files) {
  for (const f of files) {
    if (f.error) { toast(`${basename(f.path)}: ${f.error}`); continue; }
    const existing = tabs.find((t) => t.path === f.path);
    if (existing) { activate(existing); continue; }
    const lang = langFromPath(f.path) || 'text';
    const blank = active && !active.path && !active.running && view.state.doc.length === 0;
    if (blank) {
      const tab = active;
      tab.path = f.path;
      tab.title = basename(f.path);
      tab.lang = lang;
      tab.dirty = false;
      tab.state = makeState(f.content, tab);
      tab.scroll = 0;
      activate(tab);
    } else {
      addTab({ content: f.content, lang, path: f.path });
    }
  }
}

async function openDialog() { openFiles(await fc.openDialog()); }

// ---------- running ----------
const outBody = $('outBody');

async function run({ restart = false, mode = 'run' } = {}) {
  const tab = active;
  if (!tab) return;
  if (tab.running && !restart) { fc.stop(tab.id); return; }
  const L = langOf(tab.lang);
  if (mode === 'repl' && !L.repl) { toast(`No REPL for ${L.label} yet`); return; }
  if (tab.running) fc.stop(tab.id);
  showOutput(true);
  if (!L.run) {
    setOutput(tab, [{ s: 'sys', t: `${L.label} isn't something FloatCode can run. Pick a language in the bottom-left corner.\n` }]);
    return;
  }
  if (tab.path && tab.dirty) {
    if (!(await saveTab(tab, { quiet: true }))) return;
  }
  const runId = ++runSeq;
  tab.runId = runId;
  tab.exit = null;
  tab.command = '';
  tab.promptFocused = false;
  tab.mode = mode;
  tab.echo = true;
  tab.starting = true; // input typed before the process exists is queued, not lost
  tab.queue = [];
  if (L.run === true || mode === 'repl') { tab.running = true; tab.started = Date.now(); }
  setOutput(tab, []);
  renderTabs();
  updateStatus();
  const res = await fc.run({
    tabId: tab.id, runId, mode, lang: tab.lang, code: (tab === active ? view.state : tab.state).doc.toString(), filePath: tab.path, title: tab.title,
  });
  if (tab.runId !== runId) return;
  tab.starting = false;
  const queued = tab.queue || [];
  tab.queue = [];
  if (res.preview) {
    appendOut(tab, [{ s: 'sys', t: 'Preview opened in its own window. Run again to refresh it.\n' }]);
    return;
  }
  if (res.error) {
    tab.running = false;
    if (res.missing) {
      appendOut(tab, [{ s: 'help', t: '', ...res.missing }]);
      refreshLangs();
    } else appendOut(tab, [{ s: 'err', t: `${res.error}\n` }]);
    renderTabs();
    updateStatus();
    return;
  }
  if (res.warning) appendOut(tab, [{ s: 'sys', t: `${res.warning}\n` }]);
  tab.command = res.command;
  tab.runBase = res.runFile;
  tab.echo = res.echo !== false;
  if (mode === 'repl') {
    appendOut(tab, [{ s: 'sys', t: `${L.repl} · type below, or press ${fmtKey('shift+Enter')} in the editor to send a line\n` }]);
  }
  for (const t of queued) fc.stdin(tab.id, t);
  updateOutMeta();
  if (mode === 'repl' && tab === active) $('stdinInput').focus();
}

function writeStdin(tab, text) {
  if (tab.starting) tab.queue.push(text); else fc.stdin(tab.id, text);
}

// ---------- REPL ----------
// Python's REPL ends a block at a blank line, so blank lines inside a pasted function would cut it
// short, and a dedented line right after a block needs a blank line before it.
function pythonForRepl(text) {
  const lines = text.replace(/\r/g, '').split('\n');
  const ind = (l) => l.match(/^\s*/)[0].length;
  const cont = /^(elif|else|except|finally)\b/;
  const out = [];
  for (const l of lines) {
    if (!l.trim() || /^\s*#/.test(l)) continue;
    const prev = out[out.length - 1];
    if (prev !== undefined && prev !== '' && ind(l) === 0 && ind(prev) > 0 && !cont.test(l.trim())) out.push('');
    out.push(l);
  }
  if (out.length && (ind(out[out.length - 1]) > 0 || /:\s*$/.test(out[out.length - 1]))) out.push('');
  return out.join('\n');
}

const REPL_SEND = {
  python: pythonForRepl,
  // ghci needs :{ ... :} around multi-line definitions
  haskell: (t) => (t.trim().includes('\n') ? `:{\n${t.replace(/\s+$/, '')}\n:}` : t),
};

function sendToRepl(tab, text, { fromEditor = false } = {}) {
  if (!tab || !tab.running) return false;
  const isRepl = tab.mode === 'repl';
  const raw = text.replace(/\s+$/, '');
  const shaped = isRepl && REPL_SEND[tab.lang] ? REPL_SEND[tab.lang](raw) : raw;
  writeStdin(tab, `${shaped}\n`);
  if (tab.echo) appendOut(tab, [{ s: 'in', t: `${raw}\n` }]);
  if (raw && !fromEditor) {
    tab.hist = tab.hist || [];
    if (tab.hist[tab.hist.length - 1] !== raw) tab.hist.push(raw);
    if (tab.hist.length > 200) tab.hist.shift();
  }
  tab.histIdx = null;
  return true;
}

// Shift+Enter in the editor: send the selection, or the current line and move to the next one.
function sendFromEditor() {
  const tab = active;
  const st = view.state;
  const sel = st.selection.main;
  if (!sel.empty) {
    sendToRepl(tab, st.sliceDoc(sel.from, sel.to), { fromEditor: true });
    // Continue after the selection, so the next Shift+Enter sends the following line.
    const endLine = st.doc.lineAt(sel.to);
    const next = sel.to === endLine.from ? sel.to
      : (endLine.number < st.doc.lines ? st.doc.line(endLine.number + 1).from : endLine.to);
    view.dispatch({ selection: { anchor: next }, scrollIntoView: true });
    return;
  }
  const line = st.doc.lineAt(sel.head);
  if (line.text.trim()) sendToRepl(tab, line.text, { fromEditor: true });
  const next = line.number < st.doc.lines ? st.doc.line(line.number + 1).from : line.to;
  view.dispatch({ selection: { anchor: next }, scrollIntoView: true });
}

fc.onRunOut(({ tabId, runId, chunks }) => {
  const tab = tabs.find((t) => t.id === tabId);
  if (!tab || tab.runId !== runId) return;
  appendOut(tab, chunks);
  // A line without a newline at the end is probably an input() prompt: jump to the input box once.
  const last = chunks[chunks.length - 1];
  if (tab === active && tab.running && tab.mode !== 'repl' && !tab.promptFocused && last.s === 'out' && !last.t.endsWith('\n')) {
    clearTimeout(tab.promptTimer);
    tab.promptTimer = setTimeout(() => {
      if (tab.running && tab === active) { tab.promptFocused = true; $('stdinInput').focus(); }
    }, 200);
  } else clearTimeout(tab.promptTimer);
});

fc.onRunExit(({ tabId, runId, code, signal, ms }) => {
  const tab = tabs.find((t) => t.id === tabId);
  if (!tab || tab.runId !== runId) return;
  tab.running = false;
  tab.exit = { code, signal, ms };
  if (tab.mode === 'repl' && tab === active && document.activeElement === stdinInput) view.focus();
  clearTimeout(tab.promptTimer);
  if (signal) appendOut(tab, [{ s: 'sys', t: `${tab.out.length ? '\n' : ''}Stopped.\n` }]);
  if (tab === active) {
    if (!tab.out.length) renderOutput();
    if (document.activeElement === $('stdinInput')) view.focus();
  }
  renderTabs();
  updateStatus();
});

function setOutput(tab, chunks) {
  tab.out = [];
  tab.outLen = 0;
  if (tab === active) outBody.textContent = '';
  appendOut(tab, chunks);
  if (tab === active) renderOutput();
}

function appendOut(tab, chunks) {
  if (!chunks.length) return;
  for (const c of chunks) { tab.out.push(c); tab.outLen += c.t.length; }
  if (tab.outLen > MAX_OUT) {
    while (tab.outLen > MAX_OUT * 0.7 && tab.out.length > 1) tab.outLen -= tab.out.shift().t.length;
    tab.out.unshift({ s: 'sys', t: '… earlier output trimmed …\n' });
    if (tab === active) renderOutput();
    return;
  }
  if (tab !== active) return;
  const ph = outBody.querySelector('.placeholder');
  if (ph) ph.remove();
  const nearBottom = outBody.scrollHeight - outBody.scrollTop - outBody.clientHeight < 40;
  const frag = document.createDocumentFragment();
  for (const c of chunks) frag.appendChild(renderChunk(tab, c));
  const card = frag.querySelector('.help');
  outBody.appendChild(frag);
  if (card) outBody.scrollTop = Math.max(0, card.offsetTop - outBody.offsetTop - 4);
  else if (nearBottom) outBody.scrollTop = outBody.scrollHeight;
}

const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function renderChunk(tab, c) {
  if (c.s === 'help') return renderHelp(c);
  const span = document.createElement('span');
  span.className = c.s;
  if (c.s === 'sys' || c.s === 'in') { span.textContent = c.t; return span; }
  // Turn "line 12" and "main.py:12:5" into links that jump to that line.
  const names = [tab.title, tab.runBase, tab.path && basename(tab.path)].filter(Boolean).map(escRe);
  const re = new RegExp(`\\bline (\\d+)|(?:${names.join('|') || '\\u0000'}):(\\d+)(?::(\\d+))?`, 'g');
  let last = 0;
  let m;
  while ((m = re.exec(c.t))) {
    if (m.index > last) span.appendChild(document.createTextNode(c.t.slice(last, m.index)));
    const a = document.createElement('a');
    a.className = 'ln';
    a.textContent = m[0];
    a.dataset.line = m[1] || m[2];
    if (m[3]) a.dataset.col = m[3];
    span.appendChild(a);
    last = m.index + m[0].length;
  }
  if (last < c.t.length) span.appendChild(document.createTextNode(c.t.slice(last)));
  return span;
}

outBody.addEventListener('click', (e) => {
  const a = e.target.closest('a.ln');
  if (!a) return;
  const doc = view.state.doc;
  const n = Math.max(1, Math.min(doc.lines, Number(a.dataset.line)));
  const line = doc.line(n);
  const col = a.dataset.col ? Math.min(line.length, Number(a.dataset.col) - 1) : 0;
  view.dispatch({ selection: { anchor: line.from + Math.max(0, col) }, scrollIntoView: true });
  view.focus();
});

function renderOutput() {
  const tab = active;
  outBody.textContent = '';
  if (tab) {
    const frag = document.createDocumentFragment();
    for (const c of tab.out) frag.appendChild(renderChunk(tab, c));
    outBody.appendChild(frag);
  }
  if (!tab || !tab.out.length) {
    const ph = document.createElement('span');
    ph.className = 'placeholder';
    if (tab && tab.exit) emptyRunNote(ph, tab);
    else if (tab && tab.running) ph.textContent = '';
    else if (tab && langState(tab.lang) === 'missing') {
      ph.append(`${langOf(tab.lang).label} isn't installed on this computer. `, linkBtn('How to get it', () => showInstallHelp(tab)));
    } else ph.textContent = `Press ${fmtKey('mod+Enter')} to run ${tab ? langOf(tab.lang).label : 'your code'}.`;
    outBody.appendChild(ph);
  }
  const card = outBody.querySelector('.help');
  outBody.scrollTop = card ? Math.max(0, card.offsetTop - outBody.offsetTop - 4) : outBody.scrollHeight;
  updateOutMeta();
}

// A run only shows what the program prints; a bare expression like (true? true) shows nothing,
// unlike in a REPL. Say so instead of a bare "(no output)".
const PRINT_HINT = {
  python: 'print(…)', javascript: 'console.log(…)', typescript: 'console.log(…)', ruby: 'puts …',
  elixir: 'IO.puts …', haskell: 'print …', clojure: '(println …)', scala: 'println(…)', go: 'fmt.Println(…)',
  rust: 'println!(…)', c: 'printf(…)', cpp: 'std::cout << …', java: 'System.out.println(…)',
  kotlin: 'println(…)', swift: 'print(…)', php: 'echo …', lua: 'print(…)', perl: 'print …', r: 'print(…)',
  shell: 'echo …', powershell: 'Write-Output …', sql: 'a SELECT',
};
function emptyRunNote(ph, tab) {
  const { code, signal } = tab.exit;
  if (tab.mode === 'repl' || signal || code !== 0) { ph.textContent = '(no output)'; return; }
  const L = langOf(tab.lang);
  const hint = PRINT_HINT[tab.lang];
  ph.append(`Finished, but nothing was printed. A run only shows what your code prints${hint ? ` (with ${hint})` : ''}.`);
  if (L.repl && langState(tab.lang, 'repl') !== 'missing') {
    ph.append(' To see each result, ', linkBtn(`try it in the REPL (${fmtKey('mod+shift+Enter')})`, () => run({ restart: true, mode: 'repl' })), '.');
  }
}

function fmtMs(ms) { return ms < 1000 ? `${ms} ms` : `${(ms / 1000).toFixed(ms < 10000 ? 2 : 1)} s`; }

function updateOutMeta() {
  const tab = active;
  const meta = $('outMeta');
  meta.textContent = '';
  if (!tab) return;
  if (tab.command) meta.appendChild(document.createTextNode(`${tab.command}  `));
  if (tab.exit) {
    const s = document.createElement('span');
    const ok = tab.exit.code === 0;
    s.className = ok ? 'ok' : 'bad';
    s.textContent = tab.exit.signal ? `stopped · ${fmtMs(tab.exit.ms)}` : `${ok ? '✓' : `✗ exit ${tab.exit.code}`} · ${fmtMs(tab.exit.ms)}`;
    meta.appendChild(s);
  }
  meta.title = meta.textContent;
}

function clearOutput() {
  if (!active) return;
  setOutput(active, []);
  if (!active.running) { active.exit = null; active.command = ''; }
  renderOutput();
}

const stdinInput = $('stdinInput');
function autosizeInput() {
  stdinInput.style.height = 'auto';
  stdinInput.style.height = `${Math.min(110, stdinInput.scrollHeight)}px`;
}
function submitInput() {
  const tab = active;
  if (!tab || !tab.running) return;
  if (tab.mode === 'repl') {
    if (stdinInput.value.trim()) sendToRepl(tab, stdinInput.value);
    else sendToRepl(tab, '');
  } else {
    writeStdin(tab, `${stdinInput.value}\n`);
    appendOut(tab, [{ s: 'in', t: `${stdinInput.value}\n` }]);
    if (stdinInput.value) { tab.hist = tab.hist || []; tab.hist.push(stdinInput.value); }
    tab.histIdx = null;
  }
  stdinInput.value = '';
  autosizeInput();
}
$('stdinRow').addEventListener('submit', (e) => { e.preventDefault(); submitInput(); });
stdinInput.addEventListener('input', autosizeInput);
stdinInput.addEventListener('keydown', (e) => {
  const tab = active;
  if (e.key === 'Enter' && !e.shiftKey && !e.metaKey && !e.ctrlKey && !e.altKey && !e.isComposing) {
    e.preventDefault();
    submitInput();
    return;
  }
  if (e.key === 'Escape') { e.preventDefault(); view.focus(); return; }
  if (!tab || !(tab.hist && tab.hist.length)) return;
  const v = stdinInput.value;
  const pos = stdinInput.selectionStart;
  const up = e.key === 'ArrowUp' && !v.slice(0, pos).includes('\n');
  const down = e.key === 'ArrowDown' && !v.slice(pos).includes('\n');
  if (!up && !down) return;
  e.preventDefault();
  if (tab.histIdx == null) { tab.histIdx = tab.hist.length; tab.draft = v; }
  tab.histIdx = Math.max(0, Math.min(tab.hist.length, tab.histIdx + (up ? -1 : 1)));
  stdinInput.value = tab.histIdx === tab.hist.length ? (tab.draft || '') : tab.hist[tab.histIdx];
  autosizeInput();
  const end = stdinInput.value.length;
  stdinInput.setSelectionRange(end, end);
});

// ---------- what's installed ----------
// FloatCode runs code with the tools already on this computer. These say how to get a missing one;
// the first option whose requirement is met is shown (Homebrew only if it's installed).
const BREW = (pkg) => ({ cmd: `brew install ${pkg}`, brew: true });
const CASK = (pkg) => ({ cmd: `brew install --cask ${pkg}`, brew: true });
const APT = (pkg) => ({ cmd: `sudo apt install ${pkg}`, label: 'On Debian or Ubuntu, run this in a terminal:' });
const WINGET = (id) => ({ cmd: `winget install -e --id ${id}` });
const CLT = { cmd: 'xcode-select --install', clt: true };
const RUSTUP = { cmd: "curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh" };
const NODE = { url: 'https://nodejs.org/', mac: [BREW('node')], win: [WINGET('OpenJS.NodeJS.LTS')], linux: [APT('nodejs')] };
const CC = {
  url: { mac: 'https://developer.apple.com/xcode/resources/', win: 'https://www.msys2.org/', linux: 'https://gcc.gnu.org/install/binaries.html' },
  mac: [CLT], linux: [APT('build-essential')],
};
const INSTALL = {
  python: { url: 'https://www.python.org/downloads/', mac: [BREW('python'), CLT], win: [WINGET('Python.Python.3.13')], linux: [APT('python3')] },
  javascript: NODE,
  typescript: NODE,
  ruby: { url: 'https://www.ruby-lang.org/en/documentation/installation/', mac: [BREW('ruby')], linux: [APT('ruby-full')] },
  elixir: { url: 'https://elixir-lang.org/install.html', mac: [BREW('elixir')], linux: [APT('elixir')] },
  haskell: { url: 'https://www.haskell.org/ghcup/', mac: [BREW('ghc')], linux: [APT('ghc')] },
  clojure: { url: 'https://clojure.org/guides/install_clojure', mac: [BREW('clojure')], needs: 'java' },
  go: { url: 'https://go.dev/dl/', mac: [BREW('go')], win: [WINGET('GoLang.Go')], linux: [APT('golang-go')] },
  rust: { url: 'https://rustup.rs/', mac: [BREW('rust'), RUSTUP], win: [WINGET('Rustlang.Rustup')], linux: [RUSTUP] },
  c: CC,
  cpp: CC,
  java: { url: 'https://adoptium.net/', mac: [CASK('temurin')], win: [WINGET('EclipseAdoptium.Temurin.21.JDK')], linux: [APT('default-jdk')] },
  kotlin: { url: 'https://kotlinlang.org/docs/command-line.html', mac: [BREW('kotlin')], needs: 'java' },
  scala: { url: 'https://www.scala-lang.org/download/', mac: [BREW('scala')] },
  swift: { url: 'https://www.swift.org/install/', mac: [CLT] },
  shell: { url: 'https://git-scm.com/downloads', win: [WINGET('Git.Git')] },
  powershell: { url: 'https://learn.microsoft.com/powershell/scripting/install/installing-powershell', mac: [CASK('powershell')], win: [WINGET('Microsoft.PowerShell')] },
  php: { url: 'https://www.php.net/downloads', mac: [BREW('php')], linux: [APT('php-cli')] },
  lua: { url: 'https://www.lua.org/download.html', mac: [BREW('lua')], linux: [APT('lua5.4')] },
  perl: { url: 'https://www.perl.org/get.html', mac: [BREW('perl')], win: [WINGET('StrawberryPerl.StrawberryPerl')], linux: [APT('perl')] },
  r: { url: 'https://cloud.r-project.org/', mac: [BREW('r')], win: [WINGET('RProject.R')], linux: [APT('r-base')] },
  sql: { url: 'https://sqlite.org/download.html', mac: [BREW('sqlite')], linux: [APT('sqlite3')] },
};

let langInfo = null; // { platform, hasBrew, langs: { python: { run: 'python3', repl: 'python3', tried: [...] } } }
let langInfoAt = 0;
const osKey = () => ({ darwin: 'mac', win32: 'win' }[langInfo && langInfo.platform] || (platform.mac ? 'mac' : 'linux'));

// 'ready' | 'missing' | 'edit' (nothing to run) | 'unknown' (not checked yet)
function langState(id, mode = 'run') {
  const L = langOf(id);
  if (!L.run) return 'edit';
  if (L.run === 'preview' && mode === 'run') return 'ready';
  const s = langInfo && langInfo.langs[id];
  if (!s) return 'unknown';
  const tool = mode === 'repl' ? s.repl : s.run;
  if (tool === undefined) return 'unknown';
  return tool ? 'ready' : 'missing';
}
const missingTools = (id, mode) => {
  const s = (langInfo && langInfo.langs[id]) || {};
  return [...new Set((mode === 'repl' ? s.replTried : s.tried) || [])].filter((t) => !t.startsWith('{'));
};
const readyLabels = () => LANGS.filter((l) => l.run && langState(l.id) === 'ready').map((l) => l.label);

async function refreshLangs({ reloadPath = false, announce = false } = {}) {
  const before = new Set(langInfo ? readyLabels() : []);
  let info;
  try { info = await fc.langStatus({ reloadPath }); } catch { return; }
  const hadInfo = !!langInfo;
  langInfo = info;
  langInfoAt = Date.now();
  buildLangSelect();
  updateStatus();
  if (!$('langPanel').classList.contains('hidden')) renderLangPanel();
  if (active && (!active.out.length || active.out.some((c) => c.s === 'help'))) renderOutput();
  const found = readyLabels().filter((l) => !before.has(l));
  if (hadInfo && found.length) toast(`${found.join(', ')} ${found.length > 1 ? 'are' : 'is'} ready to run now ✓`);
  else if (announce) toast('Nothing new found yet');
}

function buildLangSelect() {
  const sel = $('langSelect');
  const cur = (active && active.lang) || sel.value;
  sel.textContent = '';
  const opt = (l) => Object.assign(document.createElement('option'), { value: l.id, textContent: l.label });
  if (!langInfo) {
    for (const l of LANGS) sel.appendChild(opt(l));
  } else {
    for (const [label, st] of [['Ready to run', 'ready'], ['Not installed on this computer', 'missing'], ['Editing only', 'edit']]) {
      const ls = LANGS.filter((l) => { const s = langState(l.id); return s === st || (st === 'ready' && s === 'unknown'); });
      if (!ls.length) continue;
      const g = Object.assign(document.createElement('optgroup'), { label });
      for (const l of ls) g.appendChild(opt(l));
      sel.appendChild(g);
    }
  }
  if (cur) sel.value = cur;
}

const el = (tag, props = {}, ...kids) => {
  const e = Object.assign(document.createElement(tag), props);
  for (const k of kids) if (k != null && k !== false) e.append(k);
  return e;
};
const linkBtn = (text, onclick, cls = '') => el('button', { type: 'button', className: `hlink ${cls}`, textContent: text, onclick });
const hostOf = (url) => url.replace(/^https?:\/\/(www\.)?/, '').split('/')[0];

// The "how to get it" part, shared by the output card and the Languages panel.
// lead: text that comes before the instructions; extra: more buttons for the button row.
function installBlock(id, { lead = '', extra = [] } = {}) {
  const os = osKey();
  const spec = INSTALL[id] || {};
  const options = spec[os] || [];
  const hasBrew = !!(langInfo && langInfo.hasBrew);
  const pick = options.find((o) => !o.brew || hasBrew) || options[0];
  const url = typeof spec.url === 'object' ? spec.url[os] : spec.url;
  const site = url ? linkBtn(`${hostOf(url)} ↗`, () => fc.openExternal(url)) : null;
  const box = el('div', { className: 'install' });
  const buttons = el('div', { className: 'hbtns' });
  if (pick && pick.clt) {
    box.append(el('div', { className: 'dim' }, `${lead}It comes with Apple's free Command Line Tools.`));
    buttons.append(linkBtn('Install Command Line Tools…', () => {
      fc.installCLT();
      toast("Follow Apple's installer, then press Check again");
    }, 'primary'));
  } else if (pick) {
    const how = pick.label || (os === 'win' ? 'To install it, run this in PowerShell:' : 'To install it, run this in Terminal:');
    box.append(
      el('div', { className: 'dim' }, `${lead}${how}`),
      el('div', { className: 'cmd' }, el('code', { textContent: pick.cmd }), linkBtn('Copy', () => { fc.copy(pick.cmd); toast('Copied'); })),
    );
    buttons.append(linkBtn(os === 'mac' ? 'Copy & open Terminal' : 'Copy & open a terminal', () => {
      fc.copy(pick.cmd);
      fc.openTerminal();
      toast(`Copied. Paste it with ${fmtKey('mod+V')}, press Enter, then come back here`);
    }, 'primary'));
  } else {
    box.append(el('div', { className: 'dim' }, `${lead}Get the installer from ${url ? hostOf(url) : 'its website'}.`));
  }
  buttons.append(...extra);
  if (site) buttons.append(site);
  box.append(buttons);
  if (pick && pick.brew && !hasBrew) {
    box.append(el('div', { className: 'dim' }, 'That needs Homebrew, which isn\'t installed yet (',
      linkBtn('brew.sh ↗', () => fc.openExternal('https://brew.sh')), '). Or use the installer from the website.'));
  }
  if (spec.needs && langState(spec.needs) === 'missing') {
    box.append(el('div', { className: 'dim' }, `${langOf(id).label} also needs ${langOf(spec.needs).label}, which isn't installed either.`));
  }
  return box;
}

// Card shown in the output when a language (or its REPL) isn't installed.
function renderHelp(c) {
  const L = langOf(c.lang);
  const mode = c.mode || 'run';
  const what = mode === 'repl' ? (L.repl || `the ${L.label} REPL`) : L.label;
  const card = el('div', { className: 'help' });
  if (langState(c.lang, mode) === 'ready') {
    const s = langInfo.langs[c.lang];
    card.classList.add('ok');
    card.append(el('div', { className: 'htitle' }, `✓ ${what} is ready (${mode === 'repl' ? s.repl : s.run}).`),
      el('div', {}, `Press ${fmtKey(mode === 'repl' ? 'mod+shift+Enter' : 'mod+Enter')} to ${mode === 'repl' ? 'start it' : 'run your code'}.`));
    return card;
  }
  const tools = (c.tried && c.tried.length ? c.tried : missingTools(c.lang, mode)).filter((t) => !t.startsWith('{'));
  const names = [...new Set(tools)].slice(0, 2).join(' or ');
  card.append(
    el('div', { className: 'htitle' }, `${what} isn't installed on this computer`),
    installBlock(c.lang, {
      lead: `FloatCode runs code with the tools on your computer${names ? ` and couldn't find ${names}` : ''}. `,
      extra: [
        linkBtn('Check again', () => refreshLangs({ reloadPath: true, announce: true })),
        linkBtn('Installed elsewhere?', () => menuCommand('runners')),
      ],
    }),
  );
  return card;
}

function showInstallHelp(tab, mode = 'run') {
  if (!tab || tab.running) return;
  showOutput(true);
  tab.exit = null;
  tab.command = '';
  setOutput(tab, [{ s: 'help', t: '', lang: tab.lang, mode }]);
}

function renderLangPanel() {
  const list = $('langList');
  list.textContent = '';
  if (!langInfo) { list.append(el('div', { className: 'dim' }, 'Checking…')); return; }
  const runnable = LANGS.filter((l) => l.run);
  const ready = runnable.filter((l) => langState(l.id) !== 'missing');
  const missing = runnable.filter((l) => langState(l.id) === 'missing');
  $('langSummary').textContent = `${ready.length} of ${runnable.length} languages can run here.`;
  const heading = (t) => list.append(el('div', { className: 'lhead', textContent: t }));
  for (const l of [...missing, ...ready]) {
    if (l === missing[0]) heading(`Not installed (${missing.length})`);
    if (l === ready[0] && missing.length) heading(`Ready (${ready.length})`);
    const s = langInfo.langs[l.id] || {};
    const ok = langState(l.id) !== 'missing';
    const row = el('div', { className: `lrow ${ok ? 'ready' : 'missing'}` });
    const detail = el('span', { className: 'ltool' });
    if (ok) {
      detail.textContent = l.run === 'preview' ? 'preview window' : s.run;
      if (l.repl) {
        const r = langState(l.id, 'repl');
        detail.append(r === 'ready' ? ' · REPL' : el('span', { className: 'warnTxt' }, ' · no REPL'));
        if (r === 'missing') detail.title = `The REPL needs ${missingTools(l.id, 'repl').join(' or ')}`;
      }
    }
    row.append(el('span', { className: 'mark', textContent: ok ? '✓' : '–' }), el('span', { className: 'lname', textContent: l.label }), detail);
    if (!ok) {
      const more = el('div', { className: 'lmore hidden' }, installBlock(l.id, {
        extra: [linkBtn('Check again', () => refreshLangs({ reloadPath: true, announce: true }))],
      }));
      row.append(linkBtn('How to get it', () => more.classList.toggle('hidden')));
      list.append(row, more);
    } else list.append(row);
  }
  const editOnly = LANGS.filter((l) => !l.run).map((l) => l.label).join(', ');
  list.append(el('div', { className: 'dim foot' }, `Editing only: ${editOnly}.`));
}

function openLangPanel() {
  $('menu').classList.add('hidden');
  $('langPanel').classList.remove('hidden');
  renderLangPanel();
  refreshLangs();
}

// ---------- layout / status ----------
function showOutput(open) {
  settings.outputOpen = open;
  document.body.classList.toggle('no-output', !open);
  $('outToggle').classList.toggle('on', open);
  if (open) $('output').style.height = `${clampOutput(settings.outputHeight)}px`;
  scheduleSave();
}

function clampOutput(h) {
  const total = $('main').clientHeight || 400;
  return Math.max(60, Math.min(total - 50, h));
}

function updateCursorPos() {
  const s = view.state;
  const pos = s.selection.main.head;
  const line = s.doc.lineAt(pos);
  const sel = s.selection.main.to - s.selection.main.from;
  $('cursorPos').textContent = `Ln ${line.number}, Col ${pos - line.from + 1}${sel ? ` (${sel} sel)` : ''}`;
}

function updateStatus() {
  const tab = active;
  if (!tab) return;
  $('langSelect').value = tab.lang;
  updateCursorPos();
  const L = langOf(tab.lang);
  const btn = $('runBtn');
  btn.classList.toggle('running', tab.running);
  btn.classList.toggle('disabled', !L.run);
  btn.querySelector('.label').textContent = tab.running ? 'Stop' : (L.run === 'preview' ? 'Preview' : 'Run');
  btn.title = tab.running ? `Stop (${fmtKey('mod+.')})` : (L.run ? `Run (${fmtKey('mod+Enter')})` : `${L.label} can't be run`);
  const missing = !tab.running && langState(tab.lang) === 'missing';
  btn.classList.toggle('missing', missing);
  if (missing) btn.title = `${L.label} isn't installed on this computer. Click to see how to get it.`;
  const warn = $('langWarn');
  warn.classList.toggle('hidden', langState(tab.lang) !== 'missing');
  warn.title = `${L.label} isn't installed on this computer. Click to see how to get it.`;
  const inRepl = tab.running && tab.mode === 'repl';
  $('runState').textContent = inRepl ? `● ${L.repl}` : (tab.running ? '● running' : '');
  $('runState').className = tab.running ? 'running' : '';
  $('stdinRow').classList.toggle('hidden', !tab.running);
  document.body.classList.toggle('repl', inRepl);
  stdinInput.placeholder = inRepl
    ? `${L.label} › Enter runs · ⇧Enter new line · ↑ history`
    : 'Type input for your program, press Enter';
  const rb = $('replBtn');
  rb.classList.toggle('hidden', !L.repl);
  rb.classList.toggle('on', inRepl);
  const replMissing = !inRepl && L.repl && langState(tab.lang, 'repl') === 'missing';
  rb.classList.toggle('missing', !!replMissing);
  rb.title = inRepl
    ? `Restart ${L.repl} with the latest code (${fmtKey('mod+shift+Enter')}). ${fmtKey('shift+Enter')} in the editor sends the current line.`
    : (replMissing ? `${L.repl} isn't installed on this computer. Click to see how to get it.`
      : `Start ${L.repl} with this code loaded (${fmtKey('mod+shift+Enter')})`);
  updateOutMeta();
}

function applySettings() {
  document.body.classList.toggle('theme-dark', settings.theme !== 'light');
  document.body.classList.toggle('theme-light', settings.theme === 'light');
  document.body.style.setProperty('--out-size', `${Math.max(10, settings.fontSize - 1)}px`);
  outBody.style.fontSize = `${Math.max(10, settings.fontSize - 1)}px`;
  view.dispatch({ effects: [themeComp.reconfigure(themeExt()), wrapComp.reconfigure(wrapExt()), fontComp.reconfigure(fontExt())] });
  $('fontVal').textContent = settings.fontSize;
  $('themeDark').classList.toggle('on', settings.theme !== 'light');
  $('themeLight').classList.toggle('on', settings.theme === 'light');
  $('wrapToggle').checked = settings.wrap;
  scheduleSave();
}

function zoom(d) {
  settings.fontSize = d === 0 ? 13 : Math.max(9, Math.min(28, settings.fontSize + d));
  applySettings();
}

function applyWinState(s) {
  winState = { ...winState, ...s };
  $('pinBtn').classList.toggle('on', winState.pinned);
  $('pinBtn').title = winState.pinned ? `Stays on top — click to unpin (${fmtKey('mod+shift+P')})` : `Click to keep on top (${fmtKey('mod+shift+P')})`;
  $('pinToggle').checked = winState.pinned;
  $('fsToggle').checked = winState.floatFullscreen;
  $('fsToggle').disabled = !winState.pinned;
  document.body.classList.toggle('shaded', winState.shaded);
  $('shadeBtn').title = winState.shaded ? `Unroll (${fmtKey('mod+M')})` : `Roll up to the title bar (${fmtKey('mod+M')})`;
  if (typeof s.focused === 'boolean') document.body.classList.toggle('blurred', !s.focused);
  if (s.focused && langInfo && Date.now() - langInfoAt > 4000) refreshLangs();
  const pct = Math.round(winState.idleOpacity * 100);
  $('idleOpacity').value = pct;
  $('idleOpacityVal').textContent = pct === 100 ? 'never fade' : `${pct}%`;
  if (winState.shortcut) $('globalKey').textContent = fmtAccel(winState.shortcut);
}

function fmtKey(k) {
  if (platform.mac) {
    return k.replace(/mod\+/g, '⌘').replace(/shift\+/g, '⇧').replace(/alt\+/g, '⌥').replace(/ctrl\+/g, '⌃').replace('Enter', '↵');
  }
  return k.replace(/mod\+/g, 'Ctrl+').replace(/shift\+/g, 'Shift+').replace(/alt\+/g, 'Alt+').replace('Enter', 'Enter');
}
function fmtAccel(a) {
  if (!platform.mac) return a.replace('CommandOrControl', 'Ctrl').replace('Control', 'Ctrl');
  return a.replace(/CommandOrControl\+|Command\+|Cmd\+/g, '⌘').replace(/Control\+|Ctrl\+/g, '⌃')
    .replace(/Shift\+/g, '⇧').replace(/Alt\+|Option\+/g, '⌥');
}

let toastTimer = null;
function toast(msg) {
  const t = $('toast');
  t.textContent = msg;
  t.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.add('hidden'), 1800);
}

// ---------- persistence ----------
function snapshot() {
  if (active) { active.state = view.state; active.scroll = view.scrollDOM.scrollTop; }
  return {
    v: 1,
    counter,
    settings,
    activeId: active && active.id,
    tabs: tabs.map((t) => ({
      id: t.id, title: t.title, path: t.path, lang: t.lang, dirty: t.dirty,
      content: t.state.doc.toString(), cursor: t.state.selection.main.head,
    })),
  };
}
let saveTimer = null;
let restoring = true;
function scheduleSave() {
  if (restoring) return;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => fc.saveSession(snapshot()), 400);
}
window.addEventListener('beforeunload', () => { if (!restoring) fc.saveSessionSync(snapshot()); });

function welcome() {
  const rows = [
    ['mod+Enter', 'run', 'mod+.', 'stop'],
    ['mod+N', 'new tab', 'mod+W', 'close tab'],
    ['mod+S', 'save', 'mod+O', 'open file'],
    ['mod+J', 'output', 'mod+M', 'roll up'],
    ['mod+shift+Enter', 'REPL', 'shift+Enter', 'send line'],
  ].map(([k1, l1, k2, l2]) => [fmtKey(k1), l1, fmtKey(k2), l2]);
  const w = Math.max(...rows.flatMap((r) => [r[0].length, r[2].length])) + 1;
  const col = Math.max(...rows.map((r) => r[0].padEnd(w).length + r[1].length)) + 3;
  return [
    '# Welcome to FloatCode, by 42Forge!',
    '# Keep this window over your ebook or',
    '# tutorial and code along.',
    '#',
    ...rows.map((r) => `#  ${(r[0].padEnd(w) + r[1]).padEnd(col)}${r[2].padEnd(w)}${r[3]}`),
    `#  ${fmtKey('mod+shift+P')} pin / unpin on top`,
    `#  ${fmtAccel(winState.shortcut || 'Control+Shift+Space')} show / hide from anywhere`,
    '#',
    '# Paste code into an empty tab and the',
    '# language is picked for you (bottom-left).',
    '# Settings live under the ⋯ button.',
    '#',
    '# REPL: Python, JS, Ruby, Elixir (iex), Haskell',
    '# (ghci), Clojure, Scala, Java (jshell), Lua',
    '# and SQL.',
    '#',
    '# Code runs with the languages installed on',
    '# this computer. ⋯ → Languages shows which',
    '# ones are ready and how to add the others.',
    '',
    'name = input("What\'s your name? ")',
    'print(f"Hello, {name}! Happy coding.")',
    '',
  ].join('\n');
}

// ---------- UI wiring ----------
async function menuCommand(cmd) {
  if (cmd === 'open') openDialog();
  if (cmd === 'saveAs' && active) saveTab(active, { as: true });
  if (cmd === 'about') fc.about();
  if (cmd === 'langs') openLangPanel();
  if (cmd === 'runners') {
    $('langPanel').classList.add('hidden');
    const f = await fc.openRunners();
    openFiles([f]);
    toast('Edit, save, and the next run uses it');
  }
}

function setupUI() {
  const sel = $('langSelect');
  buildLangSelect();
  sel.addEventListener('change', () => { if (active) { setLang(active, sel.value); view.focus(); } });

  $('newTab').addEventListener('click', () => addTab({ lang: active ? active.lang : 'python' }));
  $('tabs').addEventListener('wheel', (e) => {
    if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) { $('tabs').scrollLeft += e.deltaY; e.preventDefault(); }
  }, { passive: false });
  $('runBtn').addEventListener('click', () => run());
  $('replBtn').addEventListener('click', () => run({ restart: true, mode: 'repl' }));
  $('pinBtn').addEventListener('click', () => fc.pin());
  $('shadeBtn').addEventListener('click', () => fc.shade());
  $('closeBtn').addEventListener('click', () => fc.close());
  $('outToggle').addEventListener('click', () => showOutput(!settings.outputOpen));
  $('outClose').addEventListener('click', () => showOutput(false));
  $('outClear').addEventListener('click', clearOutput);

  // settings popover
  const menu = $('menu');
  const closeMenu = () => menu.classList.add('hidden');
  $('menuBtn').addEventListener('click', (e) => { e.stopPropagation(); menu.classList.toggle('hidden'); });
  document.addEventListener('mousedown', (e) => {
    if (!menu.classList.contains('hidden') && !menu.contains(e.target) && !$('menuBtn').contains(e.target)) closeMenu();
  });
  $('idleOpacity').addEventListener('input', (e) => {
    const v = Number(e.target.value) / 100;
    winState.idleOpacity = v;
    $('idleOpacityVal').textContent = v >= 1 ? 'never fade' : `${Math.round(v * 100)}%`;
    fc.idleOpacity(v);
  });
  $('fontDown').addEventListener('click', () => zoom(-1));
  $('fontUp').addEventListener('click', () => zoom(1));
  $('themeDark').addEventListener('click', () => { settings.theme = 'dark'; applySettings(); });
  $('themeLight').addEventListener('click', () => { settings.theme = 'light'; applySettings(); });
  $('wrapToggle').addEventListener('change', (e) => { settings.wrap = e.target.checked; applySettings(); });
  $('pinToggle').addEventListener('change', (e) => fc.pin(e.target.checked));
  $('fsToggle').addEventListener('change', (e) => fc.floatFullscreen(e.target.checked));
  menu.querySelectorAll('button.item').forEach((b) => b.addEventListener('click', () => { closeMenu(); menuCommand(b.dataset.cmd); }));
  $('langWarn').addEventListener('click', () => showInstallHelp(active));
  const panel = $('langPanel');
  $('langPanelClose').addEventListener('click', () => panel.classList.add('hidden'));
  $('langRecheck').addEventListener('click', () => refreshLangs({ reloadPath: true, announce: true }));
  document.addEventListener('mousedown', (e) => {
    if (!panel.classList.contains('hidden') && !panel.contains(e.target) && !$('menu').contains(e.target)) panel.classList.add('hidden');
  });
  menu.querySelectorAll('kbd[data-k]').forEach((k) => { k.textContent = fmtKey(k.dataset.k); });

  // output splitter
  const splitter = $('splitter');
  splitter.addEventListener('pointerdown', (e) => {
    splitter.setPointerCapture(e.pointerId);
    splitter.classList.add('dragging');
    const mainRect = $('main').getBoundingClientRect();
    const move = (ev) => {
      settings.outputHeight = clampOutput(mainRect.bottom - ev.clientY);
      $('output').style.height = `${settings.outputHeight}px`;
    };
    const up = () => {
      splitter.classList.remove('dragging');
      splitter.removeEventListener('pointermove', move);
      splitter.removeEventListener('pointerup', up);
      scheduleSave();
    };
    splitter.addEventListener('pointermove', move);
    splitter.addEventListener('pointerup', up);
  });
  window.addEventListener('resize', () => {
    if (settings.outputOpen) $('output').style.height = `${clampOutput(settings.outputHeight)}px`;
  });

  // fade-when-idle: tell the main process when the pointer is over the window
  document.documentElement.addEventListener('mouseenter', () => fc.hover(true));
  document.documentElement.addEventListener('mouseleave', () => fc.hover(false));

  // drag files in to open them (dragging text in still pastes it into the editor)
  let dragDepth = 0;
  const hasFiles = (e) => [...(e.dataTransfer?.types || [])].includes('Files');
  window.addEventListener('dragenter', (e) => { if (hasFiles(e)) { dragDepth++; $('dropHint').classList.remove('hidden'); } });
  window.addEventListener('dragleave', (e) => { if (hasFiles(e) && --dragDepth <= 0) { dragDepth = 0; $('dropHint').classList.add('hidden'); } });
  window.addEventListener('dragover', (e) => { if (hasFiles(e)) e.preventDefault(); });
  window.addEventListener('drop', async (e) => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    e.stopPropagation();
    dragDepth = 0;
    $('dropHint').classList.add('hidden');
    const results = [];
    for (const f of e.dataTransfer.files) {
      const p = fc.pathForFile(f);
      if (p) results.push(await fc.readFile(p));
    }
    openFiles(results);
  }, true);

  // keyboard shortcuts (capture phase, so they win over the editor's own bindings)
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !menu.classList.contains('hidden')) { closeMenu(); view.focus(); e.preventDefault(); return; }
    if (e.key === 'Escape' && !$('langPanel').classList.contains('hidden')) { $('langPanel').classList.add('hidden'); view.focus(); e.preventDefault(); return; }
    const mod = platform.mac ? e.metaKey : e.ctrlKey;
    if (e.key === 'Enter' && e.shiftKey && !mod && !e.altKey && view.contentDOM.contains(document.activeElement) && active && active.running && active.mode === 'repl') {
      sendFromEditor();
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    if (!mod) {
      if (e.ctrlKey && e.key === 'Tab') { cycleTab(e.shiftKey ? -1 : 1); e.preventDefault(); e.stopPropagation(); }
      return;
    }
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    let handled = true;
    switch (k) {
      case 'Enter': run({ restart: true, mode: e.shiftKey ? 'repl' : 'run' }); break;
      case '.': if (active && active.running) fc.stop(active.id); break;
      case 's': if (active) saveTab(active, { as: e.shiftKey }); break;
      case 'o': openDialog(); break;
      case 'n': addTab({ lang: active ? active.lang : 'python' }); break;
      case 't': if (e.shiftKey) reopenClosed(); else addTab({ lang: active ? active.lang : 'python' }); break;
      case 'w': closeTab(active); break;
      case 'j': showOutput(!settings.outputOpen); break;
      case 'k': clearOutput(); break;
      case 'm': fc.shade(); break;
      case 'p': if (e.shiftKey) fc.pin(); else handled = false; break;
      case '=': case '+': zoom(1); break;
      case '-': case '_': zoom(-1); break;
      case '0': zoom(0); break;
      case 'Tab': cycleTab(e.shiftKey ? -1 : 1); break;
      case 'ArrowLeft': if (e.altKey) cycleTab(-1); else handled = false; break;
      case 'ArrowRight': if (e.altKey) cycleTab(1); else handled = false; break;
      default:
        if (/^[1-9]$/.test(k)) activate(k === '9' ? tabs[tabs.length - 1] : tabs[Number(k) - 1]);
        else handled = false;
    }
    if (handled) { e.preventDefault(); e.stopPropagation(); }
  }, true);

  // Undo/redo/select-all from the app menu
  fc.onMenuCmd((cmd) => {
    if (view.hasFocus) {
      if (cmd === 'undo') undo(view);
      if (cmd === 'redo') redo(view);
      if (cmd === 'selectAll') selectAll(view);
    } else {
      document.execCommand(cmd);
    }
  });
  fc.onWinState(applyWinState);
  fc.onOpenFiles(openFiles);
}

// ---------- boot ----------
async function boot() {
  if (platform.mac) document.body.classList.add('mac');
  setupUI();
  const data = await fc.loadSession();
  if (data.version) $('appVersion').textContent = `FloatCode ${data.version}`;
  applyWinState({ ...data.prefs, focused: document.hasFocus() });
  const s = data.session;
  if (s && s.settings) settings = { ...settings, ...s.settings };
  counter = (s && s.counter) || 0;
  if (s && Array.isArray(s.tabs) && s.tabs.length) {
    for (const t of s.tabs) {
      let { content, dirty } = t;
      if (t.path && !t.dirty) {
        const r = await fc.readFile(t.path);
        if (r && !r.error) content = r.content; else dirty = true;
      }
      addTab({ ...t, content: content || '', dirty, focus: false });
    }
    activate(tabs.find((t) => t.id === s.activeId) || tabs[0]);
  } else {
    addTab({ content: welcome(), lang: 'python', title: 'Welcome' });
    view.dispatch({ selection: { anchor: view.state.doc.length } });
  }
  applySettings();
  showOutput(settings.outputOpen);
  if (data.openFiles && data.openFiles.length) openFiles(data.openFiles);
  restoring = false;
  scheduleSave();
  await refreshLangs();
  // Once: tell people that FloatCode uses what's installed, and what that is on this computer.
  if (langInfo && !settings.langNoteShown && active && !active.running) {
    settings.langNoteShown = true;
    scheduleSave();
    const missing = LANGS.filter((l) => langState(l.id) === 'missing').map((l) => l.label);
    appendOut(active, [{
      s: 'sys',
      t: `FloatCode runs code with the languages installed on this computer.\nReady here: ${readyLabels().join(', ')}.\n${
        missing.length ? `Not installed: ${missing.join(', ')}. ⋯ → Languages shows how to add them.\n` : ''}`,
    }]);
  }
}

boot();
