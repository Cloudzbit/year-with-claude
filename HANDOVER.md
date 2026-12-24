# Handover: Year with Claude

Written 24 December 2026.

## What this is

An unofficial year-in-review for people who use Claude. It counts the history Claude Code already keeps on a person's own computer and shows a recap: prompts sent, active days, longest streak, busiest hours, tools, words and a share card. Nothing is uploaded and only totals are kept, never the text of a prompt.

It exists because Claude-Mem's Wrapped only works for people who already had Claude-Mem running. This one reads Claude Code's own session files, so it works for anyone who has used Claude Code or the Code tab of the desktop app.

It is not made by or affiliated with Anthropic.

## The three ways to use it

| Way | What the person does | Needs |
|---|---|---|
| `/year` in Claude Code | Types `/year`. The recap opens by itself. | The skill installed once, and Node.js 18+ |
| One command | Runs `node year-with-claude.js` | Node.js 18+ |
| The page | Opens the page and chooses their `projects` folder | A browser |

The page is also a Claude artifact owned by the project owner: https://claude.ai/artifact/XoBX8U7nEHRRWE51rG4KKn. The owner shared it publicly on 24 December 2026, so anyone with the link can open it. Sharing is controlled from the artifact's Share menu.

## What it can and cannot see

- **Counted:** Claude Code in the terminal, the IDE extensions and the Code tab of the desktop app, on the computer it runs on.
- **Counted only with an export:** chats on claude.ai, the desktop Chat tab and the phone app. The person exports their data (Settings, Privacy, Export data) and passes `conversations.json` with `--chats`, or picks it on the page.
- **Never counted:** sessions on another computer or in the cloud.

Nothing can scan a Claude account directly. A web page cannot read a disk without the person choosing a folder, and no artifact capability exposes account history. The automatic route therefore has to run on the person's computer, which is what the script and `/year` do.

## What is in this repository

| Path | What it is |
|---|---|
| `core.js` | The counting logic. Runs in the browser and in Node. No DOM, no network. |
| `index.html` | The page: setup screen, eight recap pages, share card. Loads `core.js`. |
| `recap.js` | The command. Finds the history folder, counts, writes the recap page, opens the browser. |
| `build.js` | Builds everything below from the three files above. |
| `dist/year-with-claude.js` | Single-file command to send to someone. |
| `dist/year-with-claude.html` | Single-file page that opens by double-click. |
| `dist/year-skill.zip` | The `/year` skill, ready to unzip into `.claude/skills`. |
| `skills/year/` | The `/year` skill: `SKILL.md` plus its own copies of the two built files. |
| `.claude-plugin/` | Plugin and marketplace files, so the repo can be installed with `/plugin`. |

`dist/` and `skills/year/scripts/` are build output. They are committed on purpose so people can download them without building.

## Installing `/year`

**From the zip.** Unzip `dist/year-skill.zip` into the `skills` folder inside `.claude` in the home folder, so that `.claude/skills/year/SKILL.md` exists. Start a new Claude Code session and type `/year`.

**As a plugin from this repository.** In Claude Code:

```
/plugin marketplace add Cloudzbit/year-with-claude
/plugin install year-recap@year-recap
```

The repository is public, so anyone can do this.

## How it counts

- A prompt is a message the person sent. Tool output, app notifications, interruptions and sub-agent traffic are not prompts. Slash commands count as prompts with no words.
- Runs started by other programs through the SDK (entry points starting `sdk-`, and Claude-Mem's observer sessions) are left out of every total. On the owner's history this removed about 1,300 automated "prompts".
- A line repeated across files, which happens when a session is resumed, is counted once.
- Days, hours and streaks use the computer's local time zone.
- Hours of back and forth add up every gap of under five minutes between two events in a session. It is an estimate.
- Lines longer than 256 KB (mostly pasted images) are not parsed in full. The first and last 4 KB are enough to count them. This is what makes a 10 GB history take about 12 seconds.
- Folder names appear on one recap page and never on the share card.

## Changing it

1. Edit `core.js`, `index.html` or `recap.js`. Do not edit anything in `dist/` or `skills/year/scripts/`.
2. Run `node build.js`.
3. Rebuild the zip: from `skills/`, run `python -m zipfile -c ../dist/year-skill.zip year`.
4. To update the artifact, publish `index.html` and `core.js` to it again. It is shared publicly, so an update reaches everyone who has the link. It has the downloads capability declared, which is what makes Save image work for people in the owner's organization.

`recap.js` hands the totals to the page through `window.YEAR_WITH_CLAUDE`. The page shows the recap straight away when that is set.

## What was tested

- Counting, on a real 10.3 GB history of about 1,640 session files: about 12 seconds, plausible totals, automated runs excluded.
- The page in a local browser preview: setup screen, all eight pages, the card in both sizes, no console errors, and a run with made-up session files plus a made-up chat export.
- The single-file command, run from another folder, including the bad-input messages.
- The zip, installed into `.claude/skills` on Windows: Claude Code listed `/year` and the skill pointed at the installed script.
- The plugin and marketplace files with `claude plugin validate`: no errors.

## What was not tested

- The folder chooser inside the claude.ai artifact frame. The artifact loads there, but nobody has clicked through a real folder in it yet.
- A real Claude.ai export. The parser follows the export's known shape and was tested on a made-up file only.
- Mac and Linux. The paths and the open-in-browser step are written for them but have only run on Windows.
- Installing through `/plugin`. The files validate, but the install itself has not been run.
- A Claude.ai export larger than about 500 MB will not load, on the page or with `--chats`, because the file is read in one piece.

## Open items for the owner

- **Licence.** There is no LICENSE file, by the owner's choice for now. People can see and download the code, but they have no stated right to reuse or change it until a licence is added. The plugin directory also refuses a submission without one.
- **Visibility.** The repository was made public on 24 December 2026 at the owner's request, with no licence added. Anyone can download from it or install the plugin.
- **Artifact is one fix behind.** The live artifact still says a Claude.ai export can be up to about 1.4 GB. The real limit is about 500 MB, and this repository has the corrected page. Publish `index.html` to the artifact again to bring it in line.
- **Company rules.** Check that teammates are allowed to load their work history into a shared page or script.
- **Year rollover.** In January and February the default year is the previous one. After that it is the current one. `--year` overrides it.
