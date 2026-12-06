// End-to-end smoke test: launches FloatCode with a throwaway profile, drives the UI,
// runs real programs, and saves screenshots.   Usage: npx electron scripts/smoke.js [outDir]
const path = require('path');
const fs = require('fs');
const os = require('os');

const outDir = path.resolve(process.argv.find((a, i) => i > 1 && !a.startsWith('-') && !a.endsWith('smoke.js')) || path.join(os.tmpdir(), 'floatcode-smoke'));
fs.mkdirSync(outDir, { recursive: true });
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'floatcode-profile-'));
process.argv.push(`--profile=${profile}`, '--background');
// Pretend Perl isn't installed, to test the "not installed" help (runners.json is re-read on every check).
const runnersFile = path.join(profile, 'runners.json');
const setRunners = (obj) => fs.writeFileSync(runnersFile, JSON.stringify(obj));
setRunners({ perl: ['definitely-not-installed-xyz {file}'] });

const { app, BrowserWindow, clipboard } = require('electron');
require('../src/main/main.js');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const check = (name, ok, detail = '') => { results.push({ name, ok }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  — ${detail}` : ''}`); };

async function waitFor(fn, ms = 8000) {
  const t = Date.now();
  while (Date.now() - t < ms) { if (await fn()) return true; await sleep(100); }
  return false;
}

app.whenReady().then(async () => {
  try {
    await waitFor(() => BrowserWindow.getAllWindows().length > 0);
    const win = BrowserWindow.getAllWindows()[0];
    const wc = win.webContents;
    await waitFor(() => !wc.isLoading());
    await sleep(800);
    const js = (code) => wc.executeJavaScript(code);
    const out = () => js(`document.getElementById('outBody').innerText`);
    const shot = async (name) => fs.writeFileSync(path.join(outDir, `${name}.png`), (await win.capturePage()).toPNG());
    const typeInEditor = async (text, lang) => {
      await js(`document.getElementById('newTab').click()`);
      await sleep(150);
      if (lang) await js(`(() => { const s = document.getElementById('langSelect'); s.value = ${JSON.stringify(lang)}; s.dispatchEvent(new Event('change')); })()`);
      await js(`document.querySelector('.cm-content').focus(); document.execCommand('insertText', false, ${JSON.stringify(text)})`);
      await sleep(150);
    };
    const runAndWait = async (ms = 15000) => {
      await js(`document.getElementById('runBtn').click()`);
      await sleep(300);
      return waitFor(async () => !(await js(`document.getElementById('runBtn').classList.contains('running')`)), ms);
    };

    check('window is frameless, always on top', win.isAlwaysOnTop());
    check('welcome tab shown', (await js(`document.querySelector('.tab.active .name').textContent`)) === 'Welcome');
    const note = await waitFor(async () => (await out()).includes('Ready here:'), 4000) && await out();
    check('first run says which languages are ready and which are missing', !!note && note.includes('Python') && /Not installed: .*Perl/.test(note), JSON.stringify(note));
    await shot('1-welcome');

    // 1. Python with input()
    await js(`document.getElementById('runBtn').click()`);
    const prompted = await waitFor(async () => (await out()).includes("What's your name?"));
    check('python runs and prompts for input', prompted, JSON.stringify(await out()));
    const stdinFocused = await waitFor(() => js(`document.activeElement && document.activeElement.id === 'stdinInput'`), 2000);
    check('input box focused automatically at the prompt', stdinFocused);
    await js(`document.getElementById('stdinInput').value = 'Ada'; document.getElementById('stdinRow').requestSubmit()`);
    const greeted = await waitFor(async () => (await out()).includes('Hello, Ada! Happy coding.'));
    check('stdin reaches the program', greeted, JSON.stringify(await out()));
    await waitFor(async () => (await js(`document.getElementById('outMeta').textContent`)).includes('✓'));
    check('exit status shown', (await js(`document.getElementById('outMeta').textContent`)).includes('✓'), await js(`document.getElementById('outMeta').textContent`));
    await shot('2-python-input');

    // 2. Python error → clickable line link
    await typeInEditor('x = 1\nprint(x + "a")\n', 'python');
    await runAndWait();
    const errText = await out();
    check('python traceback shows tab name, not temp path', errText.includes('Scratch') && !errText.includes('/var/folders') && !errText.includes(os.tmpdir()), JSON.stringify(errText.slice(0, 200)));
    const link = await js(`(() => { const a = document.querySelector('#outBody a.ln'); return a ? a.dataset.line : null })()`);
    check('error line is a clickable link', link === '2', `link=${link}`);
    await js(`document.querySelector('#outBody a.ln').click()`);
    await sleep(100);
    check('clicking the link jumps to the line', (await js(`document.getElementById('cursorPos').textContent`)).startsWith('Ln 2'));
    await shot('3-python-error');

    // 3. Paste detection: real clipboard paste into an empty tab (clipboard restored afterwards)
    const savedClip = String((await clipboard.readText()) || '');
    await clipboard.writeText('const nums = [1, 2, 3];\nconsole.log(nums.map(n => n * 2));\n');
    await js(`document.getElementById('newTab').click()`);
    await sleep(150);
    await js(`document.querySelector('.cm-content').focus()`);
    wc.paste();
    await sleep(300);
    await clipboard.writeText(savedClip);
    const lang = await js(`document.getElementById('langSelect').value`);
    check('pasted JavaScript is detected', lang === 'javascript', `lang=${lang}`);
    await runAndWait();
    check('javascript runs', (await out()).includes('[ 2, 4, 6 ]'), JSON.stringify(await out()));

    // 4. A compiled language (whichever toolchain exists)
    await typeInEditor('package main\n\nimport "fmt"\n\nfunc main() {\n\tfmt.Println("go says hi")\n}\n', 'go');
    await runAndWait(60000);
    const goOut = await out();
    check('go compiles and runs (or reports missing toolchain)', goOut.includes('go says hi') || goOut.includes("isn't installed"), JSON.stringify(goOut.slice(0, 200)));

    await typeInEditor('fn main() {\n    let v: Vec<i32> = (1..=5).collect();\n    println!("sum = {}", v.iter().sum::<i32>());\n}\n', 'rust');
    await runAndWait(60000);
    const rsOut = await out();
    check('rust compiles and runs (or reports missing toolchain)', rsOut.includes('sum = 15') || rsOut.includes("isn't installed"), JSON.stringify(rsOut.slice(0, 200)));

    await typeInEditor('CREATE TABLE t(name TEXT, n INT);\nINSERT INTO t VALUES (\'a\', 1), (\'b\', 2);\nSELECT name, n * 10 AS tens FROM t;\n', 'sql');
    await runAndWait();
    const sqlOut = await out();
    check('sql runs in sqlite', sqlOut.includes('tens') || sqlOut.includes("isn't installed"), JSON.stringify(sqlOut.slice(0, 200)));

    // 4b. A language that isn't installed (Perl, faked via runners.json)
    const groups = await js(`[...document.querySelectorAll('#langSelect optgroup')].map(g => g.label + ':' + [...g.children].map(o => o.value).join(','))`);
    check('language menu groups ready / not installed / editing only', groups.length === 3 && /^Not installed.*perl/.test(groups[1]) && groups[0].includes('python'), JSON.stringify(groups));
    await typeInEditor('print "perl runs\\n";\n', 'perl');
    check('status bar warns the language is not installed', await js(`!document.getElementById('langWarn').classList.contains('hidden') && document.getElementById('runBtn').classList.contains('missing')`));
    check('output placeholder says so', (await out()).includes("Perl isn't installed on this computer"), JSON.stringify(await out()));
    await js(`document.getElementById('runBtn').click()`);
    await waitFor(() => js(`!!document.querySelector('#outBody .help .cmd code')`), 4000);
    const card = await js(`(() => { const h = document.querySelector('#outBody .help'); return h ? { title: h.querySelector('.htitle').textContent, cmd: (h.querySelector('.cmd code') || {}).textContent } : null })()`);
    check('running it shows an install card with the command', card && card.title === "Perl isn't installed on this computer" && /perl/i.test(card.cmd || ''), JSON.stringify(card));
    const clipBefore = String((await clipboard.readText()) || '');
    await js(`[...document.querySelectorAll('#outBody .help .cmd button')].find(b => b.textContent === 'Copy').click()`);
    await sleep(150);
    check('copy puts the install command on the clipboard', (await clipboard.readText()) === card.cmd, await clipboard.readText());
    await clipboard.writeText(clipBefore);
    await shot('10-not-installed-card');

    await js(`document.getElementById('menuBtn').click()`);
    await sleep(100);
    await js(`document.querySelector('#menu button[data-cmd="langs"]').click()`);
    await waitFor(() => js(`document.querySelectorAll('#langList .lrow').length > 5`), 4000);
    const panel = await js(`({ open: !document.getElementById('langPanel').classList.contains('hidden'), rows: document.querySelectorAll('#langList .lrow').length, missing: [...document.querySelectorAll('#langList .lrow.missing .lname')].map(e => e.textContent), summary: document.getElementById('langSummary').textContent })`);
    check('languages panel lists what is installed', panel.open && panel.rows >= 20 && panel.missing.includes('Perl'), JSON.stringify(panel));
    await js(`(() => { const r = [...document.querySelectorAll('#langList .lrow.missing')].find(r => r.textContent.includes('Perl')); r.querySelector('button').click(); })()`);
    await sleep(100);
    check('panel shows how to get a missing language', await js(`!!document.querySelector('#langList .lmore:not(.hidden) .install')`));
    await shot('11-languages-panel');
    await js(`document.getElementById('langPanelClose').click()`);

    setRunners({}); // "install" Perl
    await js(`[...document.querySelectorAll('#outBody .help button')].find(b => b.textContent === 'Check again').click()`);
    const nowReady = await waitFor(() => js(`!!document.querySelector('#outBody .help.ok')`), 8000);
    check('check again notices it was installed', nowReady && await js(`document.getElementById('langWarn').classList.contains('hidden') && !document.getElementById('runBtn').classList.contains('missing')`),
      await js(`document.getElementById('toast').textContent`));
    await runAndWait();
    check('…and it runs', (await out()).includes('perl runs'), JSON.stringify(await out()));

    setRunners({ lua: { repl: ['no-such-lua-repl -i {file}'] } }); // a REPL that's missing while Run works
    await typeInEditor('x = 1\n', 'lua');
    await js(`document.getElementById('langRecheck').click()`);
    await waitFor(() => js(`document.getElementById('replBtn').classList.contains('missing')`), 4000);
    await js(`document.getElementById('replBtn').click()`);
    await waitFor(() => js(`!!document.querySelector('#outBody .help')`), 4000);
    check('a missing REPL gets the same help', (await js(`(document.querySelector('#outBody .help .htitle') || {}).textContent`)) === "Lua REPL isn't installed on this computer");
    setRunners({});
    await js(`document.getElementById('langRecheck').click()`);
    await sleep(300);

    // 5. Stop a long-running program
    await typeInEditor('import time\nwhile True:\n    print("tick", flush=True)\n    time.sleep(0.1)\n', 'python');
    await js(`document.getElementById('runBtn').click()`);
    await waitFor(async () => (await out()).includes('tick'));
    await js(`document.getElementById('runBtn').click()`);
    const stopped = await waitFor(async () => !(await js(`document.getElementById('runBtn').classList.contains('running')`)), 4000);
    check('stop kills a running program', stopped && (await out()).includes('Stopped.'));
    await shot('4-stopped');

    // 6. REPL mode for each language that has one
    const outHas = (t) => waitFor(async () => (await out()).includes(t), 30000);
    const startRepl = async (code, lang, prompt) => {
      await typeInEditor(code, lang);
      const visible = await js(`!document.getElementById('replBtn').classList.contains('hidden')`);
      await js(`document.getElementById('replBtn').click()`);
      const ready = prompt ? await outHas(prompt) : true;
      return visible && ready;
    };
    const send = async (text) => {
      await js(`(() => { const i = document.getElementById('stdinInput'); i.value = ${JSON.stringify(text)}; document.getElementById('stdinRow').requestSubmit(); })()`);
    };
    const stopRepl = async () => {
      await js(`document.getElementById('runBtn').click()`);
      await waitFor(async () => !(await js(`document.getElementById('runBtn').classList.contains('running')`)), 5000);
    };
    const key = async (keyCode, modifiers = []) => {
      wc.sendInputEvent({ type: 'keyDown', keyCode, modifiers });
      wc.sendInputEvent({ type: 'keyUp', keyCode, modifiers });
      await sleep(60);
    };

    // Elixir / iex
    let ok = await startRepl('defmodule Greeter do\n  def hello(name), do: "Hello, #{name}!"\nend\n', 'elixir', 'iex(1)>');
    check('iex starts with the module loaded', ok, JSON.stringify((await out()).slice(-80)));
    check('input box is focused when the REPL starts', await js(`document.activeElement.id === 'stdinInput'`));
    await send('Greeter.hello("Ada")');
    check('iex evaluates typed expressions', await outHas('"Hello, Ada!"'), JSON.stringify((await out()).slice(-120)));
    await send('Enum.map([1, 2, 3], &(&1 * 10))');
    check('iex keeps state across inputs', await outHas('[10, 20, 30]'));
    await js(`document.getElementById('stdinInput').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }))`);
    check('up arrow recalls history', (await js(`document.getElementById('stdinInput').value`)) === 'Enum.map([1, 2, 3], &(&1 * 10))');
    await js(`document.getElementById('stdinInput').value = ''`);
    await shot('8-iex');
    await stopRepl();

    // Python: send a multi-line selection with a blank line inside, then a single line
    ok = await startRepl('def cube(n):\n    x = n * n\n\n    return x * n\nprint("loaded", cube(2))\n', 'python', '>>> ');
    check('python REPL loads the file', ok && (await out()).includes('loaded 8'));
    check('python prompt is not shown as an error', !(await js(`[...document.querySelectorAll('#outBody .err')].some(e => e.textContent.includes('>>>'))`)));
    await js(`document.querySelector('.cm-content').focus()`);
    await key('Up', ['meta']);                       // to the top of the file
    for (let i = 0; i < 4; i++) await key('Down', ['shift']); // select the 4-line function
    await key('Enter', ['shift']);                   // send it
    await send('cube(4)');
    check('multi-line selection with a blank line is sent correctly', await outHas('64'), JSON.stringify((await out()).slice(-160)));
    await key('Enter', ['shift']);                   // cursor now on the print line: send it
    check('shift+enter sends the current line', await waitFor(async () => ((await out()).match(/loaded 8/g) || []).length >= 2, 5000));
    await shot('9-python-repl');
    await stopRepl();

    // Others
    ok = await startRepl('const x = 21;\nfunction double(n) { return n * 2; }\n', 'javascript', '> ');
    await send('double(x)');
    check('node REPL sees the file\'s const and functions', ok && await outHas('42'), JSON.stringify((await out()).slice(-80)));
    await stopRepl();

    ok = await startRepl('x = 21\ndef double(n)\n  n * 2\nend\n', 'ruby');
    await send('double(x)');
    const rubyOk = await outHas('42');
    const echoes = ((await out()).match(/double\(x\)/g) || []).length;
    check('irb sees the file\'s local variables, no double echo', ok && rubyOk && echoes === 1, `echoes=${echoes} ${JSON.stringify((await out()).slice(-80))}`);
    await stopRepl();

    ok = await startRepl('double :: Int -> Int\ndouble n = n * 2\n', 'haskell', 'ghci>');
    await send('double 21');
    await send('let triple n = n * 3\n    in triple 5');
    check('ghci loads the file and evaluates', ok && await outHas('42'), JSON.stringify((await out()).slice(-120)));
    check('ghci multi-line input (wrapped in :{ :})', await outHas('15'), JSON.stringify((await out()).slice(-160)));
    await stopRepl();

    ok = await startRepl('(def names\n  ["Larry Potter" "Martin"])\nnames\n(defn double-it [n] (* n 2))\n', 'clojure', 'user=>');
    check('clojure REPL shows each result from the file', await outHas('["Larry Potter" "Martin"]') && await outHas("#'user/double-it"), JSON.stringify((await out()).slice(-160)));
    await send('(double-it 21)');
    check('clojure REPL loads the file and evaluates', ok && await outHas('42'), JSON.stringify((await out()).slice(-80)));
    await stopRepl();

    // Scala's REPL drops input that arrives while it's busy, so FloatCode feeds it after each prompt.
    ok = await startRepl('val base = 20\ndef twice(n: Int) =\n  n * 2\n', 'scala', 'def twice');
    await send('twice(base + 1)');
    await send('val words = List("a", "bb")\nval total = words.map(_.length).sum\nprintln(s"total=$total")');
    await send('total * 10');
    check('scala REPL loads the file and evaluates', ok && await outHas('= 42'), JSON.stringify((await out()).slice(-160)));
    check('scala REPL gets multi-line input and lines sent while busy', await outHas('total=3') && await outHas('= 30'), JSON.stringify((await out()).slice(-200)));
    check('scala REPL shows each input after its prompt', (await out()).includes('scala> twice(base + 1)\nval res0: Int = 42') && (await out()).includes('scala> total * 10\nval res1: Int = 30'), JSON.stringify((await out()).slice(-260)));
    check('scala REPL hides JLine\'s warning', !(await out()).includes('jline'));
    await stopRepl();

    ok = await startRepl('int x = 21;\n', 'java', 'jshell>');
    await send('x * 2');
    check('jshell loads snippets and evaluates', ok && await outHas('42'), JSON.stringify((await out()).slice(-80)));
    await stopRepl();

    ok = await startRepl('x = 21\n', 'lua', '> ');
    await send('x * 2');
    check('lua REPL evaluates', ok && await outHas('42'));
    await stopRepl();

    ok = await startRepl('CREATE TABLE t(n INT);\nINSERT INTO t VALUES (20), (22);\n', 'sql');
    await send('SELECT sum(n) AS total FROM t;');
    check('sqlite REPL runs queries against the loaded file', ok && await outHas('42'), JSON.stringify((await out()).slice(-80)));
    await stopRepl();

    // Running (not REPL) the new languages
    await typeInEditor('IO.puts("elixir runs")\n', 'elixir');
    await runAndWait(30000);
    check('elixir script runs', (await out()).includes('elixir runs'));
    await typeInEditor('main :: IO ()\nmain = putStrLn "haskell runs"\n', 'haskell');
    await runAndWait(60000);
    check('haskell program runs', (await out()).includes('haskell runs'), JSON.stringify((await out()).slice(0, 120)));
    await typeInEditor('(println "clojure runs")\n', 'clojure');
    await runAndWait(60000);
    check('clojure script runs', (await out()).includes('clojure runs'));
    await typeInEditor('(true? true)\n', 'clojure');
    await runAndWait(60000);
    check('a run that prints nothing says why and offers the REPL', /nothing was printed[\s\S]*println[\s\S]*REPL/.test(await out()), JSON.stringify(await out()));
    await typeInEditor('val who = "scala"\nprintln(s"$who script runs")\n', 'scala');
    await runAndWait(180000);
    check('scala script (top-level code) runs', (await out()).includes('scala script runs'), JSON.stringify((await out()).slice(0, 200)));
    await typeInEditor('@main def hi(): Unit =\n  println("scala program runs")\n', 'scala');
    await runAndWait(180000);
    check('scala program with @main runs, quietly', (await out()).trim() === 'scala program runs', JSON.stringify((await out()).slice(0, 200)));

    // 7. Unpin / pin, fade, light theme, roll-up
    await js(`document.getElementById('pinBtn').click()`);
    await sleep(200);
    check('unpin turns off always-on-top', !win.isAlwaysOnTop());
    await js(`document.getElementById('pinBtn').click()`);
    await sleep(200);
    check('pin turns it back on', win.isAlwaysOnTop());

    await js(`document.getElementById('menuBtn').click()`);
    await sleep(200);
    await shot('5-settings');
    await js(`document.getElementById('themeLight').click(); document.getElementById('menuBtn').click()`);
    await js(`(() => { const t = [...document.querySelectorAll('.tab')][1]; t.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0 })); })()`);
    await sleep(300);
    await shot('6-light');

    const h0 = win.getSize()[1];
    await js(`document.getElementById('shadeBtn').click()`);
    await sleep(500);
    const h1 = win.getSize()[1];
    check('roll up shrinks to the title bar', h1 <= 40, `${h0} → ${h1}`);
    await shot('7-rolled-up');
    await js(`document.getElementById('shadeBtn').click()`);
    await sleep(500);
    check('unroll restores height', Math.abs(win.getSize()[1] - h0) < 4, `${win.getSize()[1]} vs ${h0}`);

    // Fades when you click away (unless the pointer is resting on it)
    win.blur();
    await sleep(400);
    const faded = win.getOpacity();
    check('fades to idle opacity when not in use', Math.abs(faded - 0.9) < 0.02, `opacity ${faded.toFixed(2)}`);

        // 7. Session is saved
    await sleep(800);
    const session = JSON.parse(fs.readFileSync(path.join(profile, 'session.json'), 'utf8'));
    check('session saved with all tabs', session.tabs.length >= 18, `${session.tabs.length} tabs`);
  } catch (e) {
    console.error(e);
    check('no exceptions', false, e.message);
  }
  const failed = results.filter((r) => !r.ok).length;
  console.log(`\n${results.length - failed}/${results.length} passed. Screenshots in ${outDir}`);
  fs.rmSync(profile, { recursive: true, force: true });
  app.exit(failed ? 1 : 0);
});
