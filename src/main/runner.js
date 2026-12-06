// Runs code for a tab: picks an interpreter/compiler that exists on this machine,
// streams stdout/stderr back, accepts stdin, and can be stopped.
const { spawn, execFile, execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const isWin = process.platform === 'win32';

// Each entry: file name used for unsaved (scratch) tabs, and candidate commands, tried in order.
// Placeholders: {file} source file, {exe} compiled binary, {dir} working folder,
// {electron-node} = this app's bundled Node.js (always available, used as a JS fallback).
const DEFAULT_RUNNERS = {
  python: {
    file: 'main.py',
    run: ['python3 -u {file}', 'python -u {file}', 'py -3 -u {file}'],
    repl: ['python3 -q -u -i {file}', 'python -q -u -i {file}', 'py -3 -q -u -i {file}'],
    stderrPrompt: '(?:>>> |\\.\\.\\. )+$', // Python prints its prompts on stderr
  },
  javascript: {
    file: 'main.js',
    run: ['node {file}', '{electron-node} {file}'],
    repl: ['node {node-repl} {file}', '{electron-node} {node-repl} {file}'],
  },
  typescript: { file: 'main.ts', run: ['tsx {file}', 'bun {file}', 'deno run -A {file}', 'node {file}', '{electron-node} {file}'] },
  ruby: {
    file: 'main.rb', run: ['ruby {file}'], repl: ['ruby {ruby-repl} {file}'],
    replEchoes: true, replNoise: '^Switch to inspect mode\\.\\n',
  },
  elixir: { file: 'main.exs', run: ['elixir {file}'], repl: ['iex {file}'] },
  haskell: {
    file: 'Main.hs',
    run: ['runghc {file}', 'runhaskell {file}', 'stack runghc {file}'],
    repl: ['ghci {file}', 'stack ghci {file}'],
  },
  clojure: {
    file: 'main.clj',
    run: ['clojure -M {file}', 'clj -M {file}', 'bb {file}'],
    // The file is typed into the REPL rather than loaded with -i, so each form's result is shown,
    // e.g. a bare `failed-names` prints its value, as in a tutorial.
    repl: ['clojure -M -r', 'clj -M -r'],
    replFeed: true,
  },
  go: { file: 'main.go', run: ['go run {file}'] },
  rust: { file: 'main.rs', run: ['rustc --edition 2021 -o {exe} {file} && {exe}'] },
  c: { file: 'main.c', run: ['cc -o {exe} {file} -lm && {exe}', 'gcc -o {exe} {file} -lm && {exe}', 'clang -o {exe} {file} -lm && {exe}'] },
  cpp: { file: 'main.cpp', run: ['c++ -std=c++17 -o {exe} {file} && {exe}', 'g++ -std=c++17 -o {exe} {file} && {exe}', 'clang++ -std=c++17 -o {exe} {file} && {exe}'] },
  java: { file: 'Main.java', run: ['java {file}'], repl: ['jshell {file}'] },
  kotlin: { file: 'main.kt', run: ['kotlinc {file} -include-runtime -d {exe}.jar && java -jar {exe}.jar'] },
  scala: {
    // Scratch code without a main method runs as a script (.sc), so top-level println(...) works.
    file: 'main.scala', scriptFile: 'main.sc', programRe: '@main\\b|\\bdef\\s+main\\s*\\(',
    run: ['scala run -q {file}', 'scala-cli run -q {file}'],
    repl: ['scala repl -q', 'scala-cli repl -q'],
    // The Scala REPL drops input that arrives while it isn't at its prompt, and everything after the
    // first statement of a multi-line write. So input waits for "scala> ", the file is brought in with
    // :load, and multi-line code is sent as a :load of a temp file.
    replPrompt: '(?:^|\\n)scala> $',
    replInit: ':load {file}',
    replLoad: ':load {file}',
    replNoise: '^.*org\\.jline\\.utils\\.Log.*\\n|^WARNING: The Parser of class .*\\n',
  },
  swift: { file: 'main.swift', run: ['swift {file}'] },
  shell: { file: 'main.sh', run: isWin ? ['bash {file}'] : ['bash {file}', 'sh {file}'] },
  powershell: { file: 'main.ps1', run: ['pwsh -NoProfile -File {file}', 'powershell -NoProfile -ExecutionPolicy Bypass -File {file}'] },
  php: { file: 'main.php', run: ['php {file}'] },
  lua: { file: 'main.lua', run: ['lua {file}'], repl: ['lua -i {file}'] },
  perl: { file: 'main.pl', run: ['perl {file}'] },
  r: { file: 'main.R', run: ['Rscript {file}'] },
  sql: {
    file: 'main.sql',
    run: ['sqlite3 -header -column :memory: < {file}'],
    repl: ['sqlite3 -interactive -header -column -init {file} :memory:'],
  },
  html: { file: 'index.html', preview: true },
};

// Small loaders so a REPL starts with your file's variables and functions already defined.
const BOOT = {
  'node-repl': ['repl-boot.js', `const fs = require('fs'), path = require('path'), vm = require('vm'), repl = require('repl');
const { createRequire } = require('module');
const file = process.argv[2];
globalThis.require = createRequire(path.resolve(file));
try {
  vm.runInThisContext(fs.readFileSync(file, 'utf8'), { filename: path.basename(file) });
} catch (e) { console.error((e && e.stack) || e); }
repl.start({ prompt: '> ', terminal: false, useGlobal: true, ignoreUndefined: true });
`],
  'ruby-repl': ['repl-boot.rb', `$stdout.sync = true
$stderr.sync = true
require "irb"
file = ARGV.shift
ARGV.clear
b = TOPLEVEL_BINDING
begin
  eval(File.read(file), b, file)
rescue Exception => e
  warn e.full_message rescue warn e.inspect
end
b.irb
`],
};

function bootFile(name) {
  const [fname, code] = BOOT[name];
  const dir = path.join(os.tmpdir(), 'floatcode', '_boot');
  fs.mkdirSync(dir, { recursive: true });
  const p = path.join(dir, fname);
  fs.writeFileSync(p, code);
  return p;
}

let userRunnersPath = null;
const procs = new Map(); // tabId -> { child, started }

function init({ userDataDir }) {
  userRunnersPath = path.join(userDataDir, 'runners.json');
  // Tidy up scratch run folders from tabs not run in the last 3 days.
  const root = path.join(os.tmpdir(), 'floatcode');
  fs.readdir(root, (err, names) => {
    if (err) return;
    const cutoff = Date.now() - 3 * 24 * 3600 * 1000;
    for (const n of names) {
      const p = path.join(root, n);
      fs.stat(p, (e, st) => { if (!e && st.mtimeMs < cutoff) fs.rm(p, { recursive: true, force: true }, () => {}); });
    }
  });
}

// ---------- PATH handling ----------
// Apps launched from Finder/Dock on macOS get a tiny PATH (/usr/bin:/bin:...), so ask the
// user's login shell for the real one; otherwise python3 from Homebrew, nvm's node, etc. are missing.
// A few toolchain variables come along too: JAVA_HOME picks the Java that `java`, Scala and Clojure
// use (Coursier's `cs setup` sets it in the shell profile), and rustup/cargo need theirs if moved.
const SHELL_VARS = ['JAVA_HOME', 'GOROOT', 'GOPATH', 'CARGO_HOME', 'RUSTUP_HOME'];
let pathReady = null;
function loadShellPath(force = false) {
  if (force) { pathReady = null; stubCache = {}; }
  if (pathReady) return pathReady;
  const extras = isWin ? [] : [
    '/opt/homebrew/bin', '/opt/homebrew/sbin', '/usr/local/bin', '/usr/bin', '/bin', '/usr/sbin', '/sbin',
    path.join(os.homedir(), '.cargo/bin'), path.join(os.homedir(), '.bun/bin'),
    path.join(os.homedir(), '.deno/bin'), path.join(os.homedir(), 'go/bin'),
    path.join(os.homedir(), '.local/bin'),
  ];
  pathReady = new Promise((resolve) => {
    if (isWin) return resolve();
    const sh = process.env.SHELL || (process.platform === 'darwin' ? '/bin/zsh' : '/bin/bash');
    const mark = '__FLOATCODE_PATH__';
    const names = ['PATH', ...SHELL_VARS];
    // ${NAME} needs the braces: "$PATH__FLOATCODE..." would be read as one (empty) variable name.
    execFile(sh, ['-ilc', `printf '%s' "${mark}${names.map((n) => `\${${n}}${mark}`).join('')}"`],
      { timeout: 5000, env: { ...process.env, DISABLE_AUTO_UPDATE: 'true', TERM: 'dumb' } },
      (_err, stdout) => {
        const m = String(stdout || '').match(new RegExp(`${mark}([\\s\\S]*)${mark}`));
        const vals = m ? m[1].split(mark) : [];
        SHELL_VARS.forEach((n, i) => {
          const v = vals[i + 1];
          // Only take values that point at something real (a JDK that was deleted would break java).
          if (v && fs.existsSync(v)) process.env[n] = v;
        });
        const parts = [
          ...(vals.length ? vals[0].split(':') : []),
          ...String(process.env.PATH || '').split(':'),
          ...extras,
        ].filter(Boolean);
        process.env.PATH = [...new Set(parts)].join(':');
        resolve();
      });
  });
  return pathReady;
}

// macOS ships placeholder commands in /usr/bin (python3, cc, swift, java, ...) that only pop up an
// "install the developer tools / a JDK" dialog. They exist on every Mac, so check what's behind them.
const MAC_STUBS = [
  {
    key: 'clt',
    bins: ['cc', 'c++', 'clang', 'clang++', 'gcc', 'g++', 'swift', 'swiftc', 'python3', 'pip3', 'make', 'git', 'lldb'],
    ok: () => {
      const dir = execFileSync('/usr/bin/xcode-select', ['-p'], { encoding: 'utf8', timeout: 4000, stdio: ['ignore', 'pipe', 'ignore'] }).trim();
      return !!dir && fs.existsSync(dir);
    },
  },
  {
    key: 'jdk',
    bins: ['java', 'javac', 'jshell', 'jar'],
    ok: () => {
      // /usr/bin/java uses $JAVA_HOME when it's set, e.g. a JDK installed by Coursier or SDKMAN.
      const jh = process.env.JAVA_HOME;
      if (jh && fs.existsSync(path.join(jh, 'bin', 'java'))) return true;
      execFileSync('/usr/libexec/java_home', [], { timeout: 4000, stdio: 'ignore' });
      return true;
    },
  },
];
let stubCache = {};
function stubOk(p) {
  if (process.platform !== 'darwin' || path.dirname(p) !== '/usr/bin') return true;
  const stub = MAC_STUBS.find((s) => s.bins.includes(path.basename(p)));
  if (!stub) return true;
  if (!(stub.key in stubCache)) {
    try { stubCache[stub.key] = stub.ok(); } catch { stubCache[stub.key] = false; }
  }
  return stubCache[stub.key];
}

function which(cmd) {
  if (!cmd) return null;
  if (path.isAbsolute(cmd)) return fs.existsSync(cmd) ? cmd : null;
  const exts = isWin ? (process.env.PATHEXT || '.EXE;.CMD;.BAT;.COM').split(';') : [''];
  for (const dir of String(process.env.PATH || '').split(path.delimiter)) {
    if (!dir) continue;
    for (const ext of exts) {
      const p = path.join(dir, cmd + ext);
      try {
        fs.accessSync(p, isWin ? fs.constants.F_OK : fs.constants.X_OK);
        if (fs.statSync(p).isFile() && stubOk(p)) return p;
      } catch { /* keep looking */ }
    }
  }
  return null;
}

// ---------- runner config ----------
function readUserRunners() {
  if (!userRunnersPath || !fs.existsSync(userRunnersPath)) return { runners: {} };
  try {
    const json = JSON.parse(fs.readFileSync(userRunnersPath, 'utf8'));
    const runners = {};
    for (const [lang, v] of Object.entries(json || {})) {
      if (lang.startsWith('_')) continue;
      if (Array.isArray(v)) runners[lang] = { run: v };
      else if (typeof v === 'string') runners[lang] = { run: [v] };
      else if (v && typeof v === 'object') runners[lang] = v;
    }
    return { runners };
  } catch (e) {
    return { runners: {}, error: `runners.json could not be read: ${e.message}` };
  }
}

function getRunner(lang) {
  const { runners, error } = readUserRunners();
  const base = DEFAULT_RUNNERS[lang];
  const user = runners[lang];
  if (!base && !user) return { error };
  return { runner: { ...(base || {}), ...(user || {}) }, error };
}

function ensureRunnersFile() {
  if (!fs.existsSync(userRunnersPath)) {
    const out = {
      _readme: 'Commands FloatCode tries, in order, when you press Run (\"run\") or start a REPL (\"repl\"). Placeholders: {file} source file, {exe} compiled binary path, {dir} working folder, {electron-node} the Node.js bundled with FloatCode. Delete this file to restore the defaults.',
    };
    for (const [lang, r] of Object.entries(DEFAULT_RUNNERS)) {
      if (!r.run) continue;
      out[lang] = r.repl ? { run: r.run, repl: r.repl } : r.run;
    }
    fs.mkdirSync(path.dirname(userRunnersPath), { recursive: true });
    fs.writeFileSync(userRunnersPath, JSON.stringify(out, null, 2) + '\n');
  }
  return userRunnersPath;
}

// ---------- helpers ----------
function quote(p) {
  if (isWin) return `"${p.replace(/"/g, '""')}"`;
  return `'${p.replace(/'/g, `'\\''`)}'`;
}

function scratchDir(tabId) {
  const safe = String(tabId).replace(/[^\w-]/g, '_');
  const dir = path.join(os.tmpdir(), 'floatcode', safe);
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function firstToken(cmd) {
  const m = cmd.trim().match(/^("[^"]+"|'[^']+'|\S+)/);
  return m ? m[1].replace(/^["']|["']$/g, '') : '';
}

function pickCommand(list) {
  const tried = [];
  for (const tmpl of list || []) {
    const tok = firstToken(tmpl);
    tried.push(tok);
    if (tok === '{electron-node}' || which(tok)) return { tmpl, tried };
  }
  return { tmpl: null, tried };
}

const toolName = (tmpl) => (firstToken(tmpl) === '{electron-node}' ? 'node (built-in)' : firstToken(tmpl));

// What can run on this computer right now: for each language, the tool that would be used
// (or null if none of the candidates is installed), for Run and for the REPL.
function status({ rescan = true } = {}) {
  if (rescan) stubCache = {};
  const { runners: user } = readUserRunners();
  const out = {};
  for (const lang of new Set([...Object.keys(DEFAULT_RUNNERS), ...Object.keys(user)])) {
    const r = { ...(DEFAULT_RUNNERS[lang] || {}), ...(user[lang] || {}) };
    if (r.preview) { out[lang] = { run: 'preview' }; continue; }
    const run = pickCommand(r.run);
    const e = { run: run.tmpl ? toolName(run.tmpl) : null, tried: run.tried };
    if (r.repl && r.repl.length) {
      const rp = pickCommand(r.repl);
      e.repl = rp.tmpl ? toolName(rp.tmpl) : null;
      e.replTried = rp.tried;
    }
    out[lang] = e;
  }
  return out;
}

// Prepare the file to run. Saved tabs run in place; scratch tabs get a temp file.
function prepareFile({ tabId, lang, code, filePath }) {
  const { runner, error } = getRunner(lang);
  if (!runner) return { error: error || `FloatCode doesn't know how to run "${lang}" yet.` };
  let file = filePath;
  let dir;
  if (file) {
    dir = path.dirname(file);
  } else {
    dir = scratchDir(tabId);
    let name = runner.file || `main.${lang}`;
    if (runner.scriptFile && runner.programRe && !new RegExp(runner.programRe).test(code)) name = runner.scriptFile;
    // Remove the other variant from an earlier run so the folder only holds what was run.
    for (const other of [runner.file, runner.scriptFile]) {
      if (other && other !== name) fs.rmSync(path.join(dir, other), { force: true });
    }
    file = path.join(dir, name);
    fs.writeFileSync(file, code, 'utf8');
  }
  return { runner, file, dir, warning: error };
}

function start({ tabId, runId, lang, code, filePath, title, mode = 'run' }, send) {
  stop(tabId);
  const prep = prepareFile({ tabId, lang, code, filePath });
  if (prep.error) return { error: prep.error };
  const { runner, file, dir } = prep;
  const repl = mode === 'repl';
  if (runner.preview && !repl) return { preview: file };
  if (repl && !(runner.repl && runner.repl.length)) {
    return { error: `There's no REPL set up for this language. You can add one via ⋯ → Edit run commands.` };
  }

  const { tmpl, tried } = pickCommand(repl ? runner.repl : runner.run);
  if (!tmpl) {
    return {
      error: `Couldn't find ${tried.map((t) => `"${t}"`).join(' or ')} on this computer.\n` +
        `Install it, or point FloatCode at it via ⋯ → Edit run commands.`,
      missing: { lang, mode, tried },
      warning: prep.warning,
    };
  }

  const base = path.basename(file).replace(/\.[^.]+$/, '');
  const exe = path.join(scratchDir(tabId), base + (isWin ? '.exe' : ''));
  const env = {
    ...process.env,
    PYTHONUNBUFFERED: '1',
    PYTHONIOENCODING: 'utf-8',
    NO_COLOR: '1',
    FORCE_COLOR: '0',
  };
  delete env.ELECTRON_RUN_AS_NODE;
  if (repl) env.TERM = 'dumb';
  let cmd = tmpl
    .replace(/\{(node-repl|ruby-repl)\}/g, (_m, name) => quote(bootFile(name)))
    .replace(/\{file\}/g, quote(file))
    .replace(/\{exe\}/g, quote(exe))
    .replace(/\{dir\}/g, quote(dir));
  if (cmd.includes('{electron-node}')) {
    cmd = cmd.replace(/\{electron-node\}/g, quote(process.execPath));
    env.ELECTRON_RUN_AS_NODE = '1';
  }

  // Make temp paths in errors readable: show the tab title instead of /var/folders/....
  const replacements = [];
  if (!filePath) {
    for (const p of new Set([file, safeRealpath(file)])) replacements.push([p, title || path.basename(file)]);
  }
  const clean = (s) => {
    for (const [from, to] of replacements) s = s.split(from).join(to);
    return s.replace(/\x1b\[[0-9;?]*[ -/]*[@-~]/g, ''); // strip ANSI escape codes
  };

  const started = Date.now();
  const child = spawn(cmd, {
    cwd: dir,
    env,
    shell: true,
    detached: !isWin, // own process group so Stop kills compilers' children too
    windowsHide: true,
  });
  // REPLs that lose input sent while they're busy get it one piece at a time, each after a prompt.
  const gate = repl && runner.replPrompt
    ? { re: new RegExp(runner.replPrompt), ready: false, queue: [], tail: '', load: runner.replLoad, n: 0 }
    : null;
  if (gate && runner.replInit) gate.queue.push({ send: `${runner.replInit.replace(/\{file\}/g, file)}\n`, show: '' });
  const proc = { child, started, gate, tabId };
  procs.set(tabId, proc);

  // Batch output so a runaway print loop doesn't flood the UI.
  let buf = [];
  let timer = null;
  const flush = () => {
    timer = null;
    if (!buf.length) return;
    send('run:out', { tabId, runId, chunks: buf });
    buf = [];
  };
  const add = (stream, text) => {
    if (!text) return;
    const last = buf[buf.length - 1];
    if (last && last.s === stream) last.t += text; else buf.push({ s: stream, t: text });
    if (!timer) timer = setTimeout(flush, 30);
  };
  // A gated REPL shows each input when it's actually sent, so it lands after the right prompt.
  if (gate) proc.echo = (t) => add('in', t);
  const promptRe = repl && runner.stderrPrompt ? new RegExp(runner.stderrPrompt) : null;
  const noiseRe = repl && runner.replNoise ? new RegExp(runner.replNoise, 'gm') : null;
  const push = (stream) => (data) => {
    let text = clean(data.toString('utf8'));
    if (noiseRe) text = text.replace(noiseRe, '');
    // A REPL prompt printed on stderr (Python's ">>> ") isn't an error: show it as normal output.
    const m = stream === 'err' && promptRe ? text.match(promptRe) : null;
    // Drop the "... " continuation prompts printed while a multi-line block is read; keep ">>> ".
    if (m) { add('err', text.slice(0, m.index)); add('out', m[0].replace(/(\.\.\. )+/g, '')); } else add(stream, text);
    if (gate && text) {
      gate.tail = (gate.tail + text).slice(-200);
      if (gate.re.test(gate.tail)) { gate.tail = ''; gate.ready = true; pump(proc); }
    }
  };
  child.stdout.on('data', push('out'));
  child.stderr.on('data', push('err'));
  child.stdin.on('error', () => {});
  if (repl && runner.replFeed && !gate) {
    const src = fs.readFileSync(file, 'utf8');
    if (src.trim()) child.stdin.write(src.endsWith('\n') ? src : `${src}\n`);
  }
  child.on('error', (e) => { push('err')(Buffer.from(String(e.message) + '\n')); });
  child.on('close', (code, signal) => {
    if (timer) clearTimeout(timer);
    flush();
    if (procs.get(tabId)?.child === child) procs.delete(tabId);
    send('run:exit', { tabId, runId, code, signal, ms: Date.now() - started });
  });

  const shown = tmpl.replace(/\{(node-repl|ruby-repl)\} /g, '').replace(/\{file\}/g, path.basename(file))
    .replace(/\{exe\}/g, base).replace(/\{dir\}/g, '.').replace(/\{electron-node\}/g, 'node (built-in)');
  return {
    ok: true, mode, command: shown, runFile: path.basename(file), warning: prep.warning,
    // Some REPLs (irb, jshell) print what you type themselves, so the UI shouldn't echo it too.
    echo: !(repl && (runner.replEchoes || gate)),
  };
}

function safeRealpath(p) {
  try { return fs.realpathSync(p); } catch { return p; }
}

function stdin(tabId, text) {
  const p = procs.get(tabId);
  if (!p || !p.child.stdin.writable) return;
  const g = p.gate;
  if (!g) { p.child.stdin.write(text); return; }
  const body = text.replace(/\s+$/, '');
  if (!body.trim()) return;
  if (g.load && body.includes('\n')) {
    // Several lines at once: hand them over as one file so none are dropped.
    const f = path.join(scratchDir(tabId), `_sent${++g.n}.sc`);
    fs.writeFileSync(f, `${body}\n`, 'utf8');
    g.queue.push({ send: `${g.load.replace(/\{file\}/g, f)}\n`, show: `${body}\n` });
  } else g.queue.push({ send: `${body}\n`, show: `${body}\n` });
  pump(p);
}

function pump(p) {
  const g = p.gate;
  if (!g || !g.ready || !g.queue.length || !p.child.stdin.writable) return;
  g.ready = false;
  const item = g.queue.shift();
  p.child.stdin.write(item.send);
  if (item.show && p.echo) p.echo(item.show);
}

function stop(tabId) {
  const p = procs.get(tabId);
  if (!p) return;
  const { child } = p;
  procs.delete(tabId);
  try {
    if (isWin) {
      spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], { windowsHide: true });
    } else {
      process.kill(-child.pid, 'SIGTERM');
      setTimeout(() => { try { process.kill(-child.pid, 'SIGKILL'); } catch { /* already gone */ } }, 800);
    }
  } catch {
    try { child.kill('SIGKILL'); } catch { /* already gone */ }
  }
}

function stopAll() {
  for (const id of [...procs.keys()]) stop(id);
}

module.exports = {
  init, loadShellPath, status, which, start, stop, stopAll, stdin, ensureRunnersFile, DEFAULT_RUNNERS,
};
