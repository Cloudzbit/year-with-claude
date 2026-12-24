#!/usr/bin/env node
/* Year with Claude, from the terminal.
   Finds the Claude Code history on this computer, counts the year and opens the recap in your browser.
   Nothing is sent anywhere: it reads local files and writes one local HTML file.

   node recap.js [--year 2026] [--dir <projects folder>] [--chats <conversations.json>] [--out <file.html>] [--no-open] */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

/* ---------- The counting logic and the page: beside this file, or built in (single-file version) ---------- */
function loadParts() {
  if (typeof __EMBED__ !== 'undefined') {
    const mod = { exports: {} };
    new Function('module', 'exports', __EMBED__.core)(mod, mod.exports);
    return { core: mod.exports, coreSource: __EMBED__.core, page: __EMBED__.page };
  }
  const coreFile = path.join(__dirname, 'core.js');
  return {
    core: require(coreFile),
    coreSource: fs.readFileSync(coreFile, 'utf8'),
    page: fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8'),
  };
}

function parseArgs(argv) {
  const now = new Date();
  const opts = { year: now.getMonth() < 2 ? now.getFullYear() - 1 : now.getFullYear(), dirs: [], chats: [], out: null, open: true };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const value = () => {
      if (i + 1 >= argv.length) stop('Missing a value after ' + a + '.');
      return argv[++i];
    };
    if (a === '--year') opts.year = parseInt(value(), 10);
    else if (a === '--dir') opts.dirs.push(path.resolve(value()));
    else if (a === '--chats') opts.chats.push(path.resolve(value()));
    else if (a === '--out') opts.out = path.resolve(value());
    else if (a === '--no-open') opts.open = false;
    else if (a === '--help' || a === '-h') {
      console.log('Usage: node ' + path.basename(process.argv[1] || 'recap.js') + ' [--year 2026] [--dir <projects folder>] [--chats <conversations.json>] [--out <file.html>] [--no-open]');
      process.exit(0);
    } else stop('Unknown option ' + a + '. Run with --help to see the options.');
  }
  if (!(opts.year >= 2020 && opts.year <= 2100)) stop('--year needs a year such as 2026.');
  return opts;
}
function stop(message) {
  console.error(message);
  process.exit(1);
}

// Where Claude Code keeps its session files.
function historyFolders() {
  const home = os.homedir();
  const places = [
    process.env.CLAUDE_CONFIG_DIR && path.join(process.env.CLAUDE_CONFIG_DIR, 'projects'),
    path.join(home, '.claude', 'projects'),
    path.join(process.env.XDG_CONFIG_HOME || path.join(home, '.config'), 'claude', 'projects'),
  ];
  const found = [];
  for (const p of places) {
    if (!p) continue;
    try { if (fs.statSync(p).isDirectory() && !found.includes(p)) found.push(p); } catch (e) {}
  }
  return found;
}

function sessionFiles(dir, cutoff, out) {
  let entries;
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { return out; }
  for (const e of entries) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) sessionFiles(p, cutoff, out);
    else if (e.name.endsWith('.jsonl')) {
      try {
        const st = fs.statSync(p);
        if (st.mtimeMs >= cutoff) out.push({ path: p, size: st.size });
      } catch (err) {}
    }
  }
  return out;
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  const { core, coreSource, page } = loadParts();
  const dirs = opts.dirs.length ? opts.dirs : historyFolders();
  if (!dirs.length && !opts.chats.length) {
    stop('No Claude Code history was found on this computer (looked for .claude/projects in your home folder).\n' +
      'If it is somewhere else, pass it with --dir. For Claude.ai chats, pass an export with --chats conversations.json.');
  }

  const agg = core.createAggregator(opts.year);
  const cutoff = new Date(opts.year, 0, 1).getTime() - 86400000;
  const files = [];
  for (const d of dirs) sessionFiles(d, cutoff, files);
  const total = files.reduce((a, f) => a + f.size, 0) || 1;
  const tty = process.stdout.isTTY;
  let done = 0, lastPaint = 0, unread = 0;
  const paint = force => {
    if (!tty) return;
    const now = Date.now();
    if (!force && now - lastPaint < 150) return;
    lastPaint = now;
    process.stdout.write('\rCounting ' + opts.year + ': ' + Math.floor(done / total * 100) + '% of ' + (total / 1e9).toFixed(1) + ' GB ');
  };

  console.log('Reading ' + files.length.toLocaleString('en-US') + ' session files from ' + (dirs.join(', ') || 'no folder'));
  for (const f of files) {
    const ingest = core.createCodeIngest(agg);
    let fd;
    try {
      fd = fs.openSync(f.path, 'r');
      for (;;) {
        const buf = Buffer.allocUnsafe(1 << 20);   // a new one each time: the scanner keeps pieces of a line
        const n = fs.readSync(fd, buf, 0, buf.length);
        if (n <= 0) break;
        ingest.push(n === buf.length ? buf : buf.subarray(0, n));
        done += n;
        paint(false);
      }
      ingest.end();
    } catch (e) { unread++; }
    finally { if (fd !== undefined) try { fs.closeSync(fd); } catch (e) {} }
  }
  paint(true);
  if (tty) process.stdout.write('\n');

  for (const file of opts.chats) {
    try {
      if (!agg.addChatExport(JSON.parse(fs.readFileSync(file, 'utf8')))) console.error('No conversations were found in ' + file);
    } catch (e) { console.error('Could not read ' + file + ': ' + e.message); }
  }

  const stats = agg.finish();
  if (!stats.prompts) {
    stop('Nothing from ' + opts.year + ' was found' + (unread ? ' (' + unread + ' files could not be read)' : '') + '. Try another year with --year.');
  }

  // One self-contained page: the counting logic inlined, the totals handed to it.
  const data = JSON.stringify({ stats, sample: false, year: opts.year }).replace(/</g, '\\u003c');
  const tag = '<script src="core.js"></script>';
  if (!page.includes(tag)) stop('The page template is not the one this script expects.');
  const html = page.replace(tag, () =>
    '<script>\n' + coreSource.replace(/<\/script/gi, '<\\/script') + '\n</script>\n<script>window.YEAR_WITH_CLAUDE = ' + data + ';</script>');
  const out = opts.out || path.join(os.homedir(), 'year-with-claude-' + opts.year + '.html');
  fs.writeFileSync(out, html);

  const n = v => Math.round(v).toLocaleString('en-US');
  console.log('\nYour ' + opts.year + ' with Claude');
  console.log('  ' + n(stats.prompts) + ' prompts in ' + n(stats.sessions) + ' sessions');
  console.log('  ' + n(stats.activeDays) + ' active days' + (stats.streak ? ', longest streak ' + stats.streak.len + ' days' : ''));
  if (stats.toolCalls) console.log('  ' + n(stats.toolCalls) + ' tool calls');
  if (unread) console.log('  (' + unread + ' files could not be read and were left out)');
  console.log('\nRecap saved to ' + out);

  if (opts.open) {
    try {
      const cmd = process.platform === 'win32' ? ['explorer.exe', [out]]
        : process.platform === 'darwin' ? ['open', [out]] : ['xdg-open', [out]];
      const child = spawn(cmd[0], cmd[1], { detached: true, stdio: 'ignore' });
      child.on('error', () => console.log('Open that file in your browser to see it.'));
      child.unref();
    } catch (e) { console.log('Open that file in your browser to see it.'); }
  }
}

main();
