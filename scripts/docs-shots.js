// Makes the screenshots used by the manual (docs/img/). Launches FloatCode with a throwaway profile,
// sets up one clean tab per shot, runs real code and captures the window.
// Usage: npx electron scripts/docs-shots.js
const path = require('path');
const fs = require('fs');
const os = require('os');

const outDir = path.join(__dirname, '..', 'docs', 'img');
fs.mkdirSync(outDir, { recursive: true });
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'floatcode-docs-'));
process.argv.push(`--profile=${profile}`, '--background');

const { app, BrowserWindow } = require('electron');
require('../src/main/main.js');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function waitFor(fn, ms = 30000) {
  const t = Date.now();
  while (Date.now() - t < ms) { if (await fn()) return true; await sleep(100); }
  return false;
}

app.whenReady().then(async () => {
  let failed = false;
  try {
    await waitFor(() => BrowserWindow.getAllWindows().length > 0);
    const win = BrowserWindow.getAllWindows()[0];
    const wc = win.webContents;
    await waitFor(() => !wc.isLoading());
    await sleep(800);
    const js = (code) => wc.executeJavaScript(code);
    const out = () => js(`document.getElementById('outBody').innerText`);
    const outHas = (t, ms) => waitFor(async () => (await out()).includes(t), ms);
    const running = () => js(`document.getElementById('runBtn').classList.contains('running')`);
    const size = (w, h) => { win.setSize(w, h); return sleep(300); };
    // outPx: make the output pane taller just for this shot (the app resets it on run).
    const shot = async (name, outPx) => {
      if (outPx) {
        await js(`(() => { document.getElementById('output').style.height = '${outPx}px';
          const b = document.getElementById('outBody'); b.scrollTop = b.scrollHeight; })()`);
      }
      await sleep(400);
      fs.writeFileSync(path.join(outDir, `${name}.png`), (await win.capturePage()).toPNG());
      console.log(`saved ${name}.png`);
    };

    // A fresh tab with this code and name, and no other tabs around it.
    const tab = async (lang, title, code) => {
      await js(`document.getElementById('newTab').click()`);
      await sleep(150);
      await js(`[...document.querySelectorAll('.tab:not(.active) .x')].forEach((b) => b.click())`);
      await sleep(150);
      await js(`(() => { const s = document.getElementById('langSelect'); s.value = ${JSON.stringify(lang)}; s.dispatchEvent(new Event('change')); })()`);
      await js(`document.querySelector('.cm-content').focus(); document.execCommand('insertText', false, ${JSON.stringify(code)})`);
      await js(`document.querySelector('.tab.active').dispatchEvent(new MouseEvent('dblclick', { bubbles: true }))`);
      await js(`(() => { const i = document.querySelector('.tab.active input.rename'); i.value = ${JSON.stringify(title)};
        i.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); })()`);
      await sleep(200);
    };
    const run = async (ms = 60000) => {
      await js(`document.getElementById('runBtn').click()`);
      await sleep(300);
      await waitFor(async () => !(await running()), ms);
    };
    const send = (text) => js(`(() => { const i = document.getElementById('stdinInput'); i.value = ${JSON.stringify(text)}; document.getElementById('stdinRow').requestSubmit(); })()`);
    const blurAll = () => js(`document.activeElement && document.activeElement.blur()`);

    await size(460, 560);

    // The front-page shot: a loop from a "chapter", run.
    await tab('python', 'loops.py', [
      '# Chapter 4: going round in loops',
      'total = 0',
      'for n in range(1, 6):',
      '    total += n',
      '    print(f"{n}: running total is {total}")',
      'print("Done!")',
      '',
    ].join('\n'));
    await run();
    await blurAll();
    await shot('run');

    // A program that asks for input.
    await tab('python', 'hello.py', 'name = input("What\'s your name? ")\nprint(f"Nice to meet you, {name}!")\n');
    await js(`document.getElementById('runBtn').click()`);
    await outHas("What's your name?");
    await sleep(600);
    await send('Ada');
    await waitFor(async () => !(await running()));
    await shot('input');

    // An error with a clickable line number.
    await tab('python', 'prices.py', 'prices = [3.50, 2.25, "4.10"]\ntotal = sum(prices)\nprint(total)\n');
    await run();
    await blurAll();
    await shot('error');

    // Clojure REPL: the file's results, then typed input.
    await tab('clojure', 'heroes.clj', '(def heroes\n  ["Ada" "Grace" "Linus"])\nheroes\n');
    await js(`document.getElementById('replBtn').click()`);
    await outHas('["Ada" "Grace" "Linus"]');
    await send('(count heroes)');
    await outHas('3\nuser=>');
    await send('(map clojure.string/upper-case heroes)');
    await outHas('("ADA" "GRACE" "LINUS")');
    await shot('repl', 260);
    await js(`document.getElementById('runBtn').click()`); // stop
    await waitFor(async () => !(await running()), 5000);

    // A language that isn't installed (Kotlin isn't, on the machine these were made on).
    await tab('kotlin', 'Main.kt', 'fun main() {\n    println("Hello from Kotlin")\n}\n');
    await run();
    await waitFor(() => js(`!!document.querySelector('#outBody .help')`), 5000);
    await blurAll();
    await shot('not-installed', 220);

    // The languages panel.
    await js(`document.getElementById('menuBtn').click()`);
    await sleep(200);
    await js(`document.querySelector('#menu [data-cmd="langs"]').click()`);
    await sleep(600);
    await shot('languages');
    await js(`document.getElementById('langPanelClose').click()`);
    await sleep(200);

    // The ⋯ menu.
    await tab('python', 'loops.py', 'for n in range(3):\n    print(n)\n');
    await run();
    await js(`document.getElementById('menuBtn').click()`);
    await sleep(300);
    await shot('settings');
    await js(`document.getElementById('menuBtn').click()`);
    await sleep(200);

    // Rolled up to the title bar.
    await js(`document.getElementById('shadeBtn').click()`);
    await sleep(700);
    await shot('rolled-up');
    await js(`document.getElementById('shadeBtn').click()`);
    await sleep(500);
  } catch (e) {
    failed = true;
    console.error(e);
  }
  fs.rmSync(profile, { recursive: true, force: true });
  app.exit(failed ? 1 : 0);
});
