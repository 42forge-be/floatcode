# FloatCode

*by 42Forge*

A tiny code editor that floats on top of whatever you're reading — an ebook, a PDF, a web
tutorial — so you can code along on a single laptop screen.

**[Read the manual](https://42forge-be.github.io/floatcode/)** for installing, running code, the REPL, shortcuts and help.

<img src="docs/screenshot.png" alt="FloatCode running a Python program that asks for your name" width="420">

- **Stays on top**, and (on macOS) also over full-screen apps such as Books or a full-screen browser.
- **Fades** slightly when you click away to read, and comes back to full strength when you hover or click it.
- **Rolls up** to just its title bar (⌘M) when you need the whole page, and back again with ⌘M.
- **Runs your code** (⌘↵) with the output underneath, including keyboard input for programs that ask
  for it (`input()`, `scanf`, `readline`…). Error lines are clickable and jump to the line.
- **REPL mode** (⌘⇧↵) for Python, JavaScript, Ruby, Elixir (iex), Haskell (ghci), Clojure, Scala,
  Java (jshell), Lua and SQLite: starts the REPL with your file already loaded, then you type below or press ⇧↵ in the
  editor to send the current line or selection.
- **Knows what's installed**: the language menu shows which languages can run on this computer, and a
  missing one gets the exact install command, with Copy & open Terminal and Check again.
- **Tabs**, syntax highlighting for 26 languages, and language detection when you paste into an empty tab.
- **Remembers everything**: tabs, unsaved scratch code, window position and size, settings.
- **Show/hide from anywhere** with ⌃⇧Space (Ctrl+Shift+Space on Windows/Linux).

## Install (macOS, Apple silicon)

Download the `.dmg` from the [latest release](https://github.com/42forge-be/floatcode/releases/latest),
open it and drag FloatCode into Applications.

FloatCode isn't notarized by Apple yet, so macOS stops the first launch. To open it anyway:

1. Open FloatCode once. macOS says it can't be opened; click **Done**.
2. Go to **System Settings → Privacy & Security**, scroll down and click **Open Anyway** next to FloatCode.

Or, in Terminal: `xattr -dr com.apple.quarantine /Applications/FloatCode.app`

The [manual](https://42forge-be.github.io/floatcode/getting-started.html) walks through this and your first program.

On an Intel Mac, or on Windows or Linux, build it from source (below).

## Run from source

```bash
npm install
npm start
```

Requires Node.js 18+. `npm run dev` also opens DevTools.

## Keyboard shortcuts

| macOS | Windows / Linux | Action |
|---|---|---|
| ⌘↵ | Ctrl+Enter | Run (re-runs if already running) |
| ⌘⇧↵ | Ctrl+Shift+Enter | Start the REPL with this file loaded (restarts it if running) |
| ⇧↵ | Shift+Enter | While a REPL runs: send the current line (or selection) from the editor |
| ⌘. | Ctrl+. | Stop |
| ⌘J / ⌘K | Ctrl+J / Ctrl+K | Toggle / clear output |
| ⌘N, ⌘W, ⌘⇧T | Ctrl+N, Ctrl+W, Ctrl+Shift+T | New tab, close tab, reopen closed tab |
| ⌘1…⌘9, ⌃Tab | Ctrl+1…9, Ctrl+Tab | Switch tabs |
| ⌘S, ⌘⇧S, ⌘O | Ctrl+S, Ctrl+Shift+S, Ctrl+O | Save, save as, open |
| ⌘M | Ctrl+M | Roll up / unroll |
| ⌘⇧P | Ctrl+Shift+P | Pin / unpin on top |
| ⌘= ⌘- ⌘0 | Ctrl+= Ctrl+- Ctrl+0 | Font size |
| ⌃⇧Space | Ctrl+Shift+Space | Show / hide from any app |
| ⌘F, ⌘/ | Ctrl+F, Ctrl+/ | Find, toggle comment |

Also: double-click a scratch tab to rename it, middle-click to close it, drag files onto the window
to open them, or drag code straight from a web page into the editor.

## Running code

FloatCode uses the tools already installed on your computer. It finds them even when launched from
Finder or the Dock, where apps normally can't see Homebrew, nvm, or conda: it reads `PATH` from your
login shell, along with `JAVA_HOME` (so Java, Scala and Clojure use the same JDK as your terminal),
`GOROOT`, `GOPATH`, `CARGO_HOME` and `RUSTUP_HOME`.

| Language | Uses (first one found) |
|---|---|
| Python | `python3`, `python`, `py -3` |
| JavaScript | `node`, or FloatCode's built-in Node.js if you have none |
| TypeScript | `tsx`, `bun`, `deno`, `node`, built-in Node.js |
| Go, Rust, C, C++ | `go run`, `rustc`, `cc`/`gcc`/`clang`, `c++`/`g++`/`clang++` |
| Java, Kotlin, Swift | `java` (single-file), `kotlinc`, `swift` |
| Elixir | `elixir` (scripts, `.exs`) |
| Haskell | `runghc`, `runhaskell`, `stack runghc` |
| Clojure | `clojure -M`, `clj -M`, `bb` |
| Scala | `scala run` (Scala 3.5+), `scala-cli run`. Scratch code without a `@main` or `def main` runs as a script, so top-level `println(...)` works |
| Ruby, PHP, Lua, Perl, R | `ruby`, `php`, `lua`, `perl`, `Rscript` |
| Shell, PowerShell | `bash`/`sh`, `pwsh`/`powershell` |
| SQL | `sqlite3` with an in-memory database |
| HTML | opens a live preview window (also stays on top) |

### When a language isn't installed

FloatCode doesn't bundle compilers or interpreters (apart from Node.js), so what runs depends on the
computer. It checks what's there and says so:

- On first launch the output lists which languages are ready and which aren't.
- The language menu (bottom-left) groups languages into **Ready to run**, **Not installed on this
  computer** and **Editing only**. A missing one shows **⚠ not installed** next to it, and its Run button is greyed.
- Running it anyway (or clicking the warning) shows how to get it: the install command for this
  system (Homebrew on macOS if you have it, `winget` on Windows, `apt` on Debian/Ubuntu), a **Copy & open
  Terminal** button, the official website, and **Check again**. C, C++, Swift and Python can also come
  from Apple's Command Line Tools, which FloatCode can start installing for you.
- **⋯ → Languages on this computer…** lists every language with the tool it uses, and what's missing.
- FloatCode looks again whenever its window comes back into focus, so after installing something in
  Terminal it's picked up on its own.

macOS has placeholder `python3`, `cc`, `swift` and `java` commands that only show an install prompt.
FloatCode checks what's behind them, so they count as installed only once the real tools are there.

A run shows only what your code prints. If it finishes without printing anything (say the tab is just
`(true? true)`), the output says so, names the print function to use, and offers to try the code in the
REPL, which shows every result.

Unsaved tabs run from a temporary folder. Saved files run in their own folder, so relative paths
like `open("data.csv")` work. They are saved automatically before each run.

## REPL mode

Press ⌘⇧↵ (or the `>_` button in the title bar) to start an interactive session with your file
already loaded, so the functions and variables you wrote are ready to use:

| Language | REPL |
|---|---|
| Python | `python3 -i` |
| JavaScript | Node's REPL (your top-level `const`/`let`/functions are kept) |
| Ruby | `irb` (your top-level local variables are kept) |
| Elixir | `iex` |
| Haskell | `ghci` (multi-line input is wrapped in `:{ … :}` for you) |
| Clojure | `clojure -M -r`, with your file's forms entered as if you typed them, so each result is shown |
| Scala | `scala repl`, with your file brought in by `:load` |
| Java | `jshell` |
| Lua | `lua -i` |
| SQL | `sqlite3` with your file run first (handy for loading a schema) |

Type in the box under the output: **Enter** sends, **⇧Enter** adds a line, **↑/↓** recall earlier
input. In the editor, **⇧↵** sends the current line (and moves to the next one) or the selected
code. Python blocks are cleaned up so blank lines inside a function don't cut it short.

The REPL runs in a pipe rather than a full terminal, so there's no tab completion or colour. Help
commands such as iex's `h Enum.map` still print their text.

Scala's REPL drops anything that arrives while it's busy, or after the first statement of a
multi-line paste. So FloatCode holds your input until the `scala>` prompt is back, and sends
multi-line code as a `:load` of a small temp file. Nothing you send gets lost, and each input
appears after its own prompt.

## Changing run commands

To change a command or add a language, use **⋯ → Edit run commands…**. It opens `runners.json`;
edit it and save, and the next run uses it. Each language has a `run` list and, where it applies,
a `repl` list. Placeholders: `{file}`, `{exe}`, `{dir}`.

## Notes

- **Float over full-screen apps** (macOS, on by default): macOS only allows this for apps without
  a Dock icon, so the Dock icon is hidden while it's on. Use the menu-bar icon or ⌃⇧Space to bring
  the window back. Turn it off under ⋯ to get the Dock icon back.
- **Opacity when not in use** (⋯ menu): set it to 100% to never fade. Fading isn't available on Linux.
- The window can be as small as 260×150. The Run button shrinks to just an icon below 360 px wide.

## Building for other platforms

```bash
npm run dist:mac     # .dmg + .zip  (add --universal or --x64 for Intel Macs)
npm run dist:win     # installer + portable .exe (best built on Windows)
npm run dist:linux   # AppImage + .deb
```

Output goes to `release/`. `npm run dist:mac` signs with the first certificate in your keychain;
`npm run dist:mac:public` uses an anonymous (ad-hoc) signature instead, which is what the GitHub
releases use, since a personal Apple Development certificate has your name or email in it.

The Windows and Linux versions use the same code and keep the window on
top. They haven't been tested on those systems yet.

## Development

```
src/main/main.js      window, pin/fade/roll-up, tray, global shortcut, files, IPC
src/main/runner.js    finds interpreters/compilers (and what's missing), runs code, streams output, stdin, stop
src/main/preload.js   the small API the UI is allowed to call
src/renderer/         UI: index.html, style.css, app.js (CodeMirror 6, bundled by esbuild)
scripts/smoke.js      end-to-end test: drives the real app, runs real programs, saves screenshots
scripts/make-icons.py draws the app and menu-bar icons
scripts/docs-shots.js makes the manual's screenshots (docs/img/)
docs/                 the manual, published with GitHub Pages
```

`npm run smoke` runs the end-to-end test (60 checks) in a throwaway profile without taking focus.
`npx electron scripts/docs-shots.js` remakes the manual's screenshots the same way.

---

FloatCode is made by **42Forge**. © 2026 42Forge.
