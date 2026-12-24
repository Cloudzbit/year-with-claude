# Year with Claude

An unofficial recap of your year with Claude, counted from the history already on your computer.
Nothing is uploaded. Only totals are worked out, never the text of a prompt. Not made by or affiliated with Anthropic.

## One command

You need [Node.js](https://nodejs.org) 18 or newer.

```
node year-with-claude.js
```

It finds the Claude Code history folder (`.claude/projects` in your home folder), counts the current year and opens the recap in your browser. The page is saved as `year-with-claude-<year>.html` in your home folder.

| Option | What it does |
|---|---|
| `--year 2025` | Count another year |
| `--dir <folder>` | Use a history folder that is somewhere else |
| `--chats <conversations.json>` | Add a Claude.ai data export (Settings, Privacy, Export data) |
| `--out <file.html>` | Save the page somewhere else |
| `--no-open` | Do not open the browser |

`year-with-claude.js` is the single file in `dist/`: [download it](https://github.com/Cloudzbit/year-with-claude/raw/main/dist/year-with-claude.js). From this folder you can also run `node recap.js`.

## /year in Claude Code

Install once, then type `/year` in Claude Code or the Code tab of the desktop app. The recap opens by itself.

- **From the zip:** [download year-skill.zip](https://github.com/Cloudzbit/year-with-claude/raw/main/dist/year-skill.zip) and unzip it into the `skills` folder inside `.claude` in your home folder, so that `.claude/skills/year/SKILL.md` exists. Start a new session.
- **As a plugin:** run `/plugin marketplace add Cloudzbit/year-with-claude`, then `/plugin install year-recap@year-recap`.

## What it covers

- Claude Code in the terminal, the IDE extensions and the Code tab of the desktop app, on this computer only.
- Claude.ai chats only if you pass an export with `--chats`.
- Runs started by other programs through the SDK are left out, so the count is the prompts you sent.

## No Node?

Open `index.html` in a browser (or the shared artifact) and choose the folder yourself.

## Files

- `core.js` counts. It runs in the browser and in Node.
- `index.html` is the page.
- `recap.js` is the command. `node build.js` rebuilds `dist/` and the skill after a change.
- `skills/year/` is the `/year` skill. `.claude-plugin/` makes the repo installable as a plugin.
- `HANDOVER.md` explains how it works, what was tested and what is still open.
