---
name: year
description: Open my Year with Claude recap, counted from the Claude Code history on this computer. Run only when the person asks for their own recap, including /year.
---

# Year with Claude

An unofficial year-in-review. It counts the Claude Code history stored on this computer (terminal, IDE extensions and the Code tab of the desktop app) and opens a recap page with a share card. It reads local files and writes one local HTML file. Nothing is uploaded.

Run it only for the person asking, on their own computer. In a remote or shared workspace the history is different, so tell them to run `/year` on the computer they use Claude on.

## Run it

Run this once. It finds the history folder itself, saves the recap in the home folder and opens it in the browser.

```sh
node "${CLAUDE_SKILL_DIR}/scripts/year-with-claude.js"
```

If the path above still shows a placeholder in braces instead of a real folder, use the absolute folder that holds this SKILL.md.

- If the person named a year as four digits, add `--year` and that year, for example `--year 2025`. Otherwise add nothing: it picks the current year.
- If they gave the path of a Claude.ai data export, add `--chats` and that path in double quotes.
- Put nothing else from their message into the command.

## After it runs

- Relay the short summary it prints and the path of the saved recap as a link. Do not add numbers of your own.
- If it says nothing was found for that year, say so and offer another year.
- Leave the recap on their computer. Do not post or send the card unless they ask.
- Do not open or read the session files yourself. The script only keeps totals, never the text of a prompt.

## If `node` is not found

Do not install anything. Open the page that ships with this skill in their browser and tell them to click **Choose the folder** and pick the `projects` folder inside `.claude`:

- Windows: `explorer.exe "<skill folder>\scripts\year-with-claude.html"`
- Mac: `open "<skill folder>/scripts/year-with-claude.html"`
- Linux: `xdg-open "<skill folder>/scripts/year-with-claude.html"`

Then mention that installing Node.js from nodejs.org makes `/year` fully automatic next time.

## What it covers

- Claude Code and Code-tab sessions on this computer only.
- Chats on claude.ai or the phone app are not on this computer. They are counted only from an export (Settings, Privacy, Export data) passed with `--chats`.
- Runs started by other programs through the SDK are left out, so the count is the prompts the person sent.
