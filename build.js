/* Makes dist/year-with-claude.js: recap.js with core.js and index.html built in,
   so one file can be sent to someone and run with `node year-with-claude.js`. */
'use strict';
const fs = require('fs');
const path = require('path');
const here = f => path.join(__dirname, f);

const embed = { core: fs.readFileSync(here('core.js'), 'utf8'), page: fs.readFileSync(here('index.html'), 'utf8') };
const cli = fs.readFileSync(here('recap.js'), 'utf8').replace(/^#!.*\r?\n/, '');
const out = '#!/usr/bin/env node\n' +
  '/* Year with Claude, single-file version. Built by build.js: edit recap.js, core.js or index.html, not this file. */\n' +
  'const __EMBED__ = ' + JSON.stringify(embed) + ';\n' + cli;

fs.mkdirSync(here('dist'), { recursive: true });
fs.writeFileSync(here('dist/year-with-claude.js'), out);
console.log('dist/year-with-claude.js', (out.length / 1024).toFixed(0) + ' KB');

// dist/year-with-claude.html: the page with core.js inlined, so the one file opens by double-click.
const tag = '<script src="core.js"></script>';
if (!embed.page.includes(tag)) throw new Error('index.html no longer loads core.js the expected way');
const single = embed.page.replace(tag, () => '<script>\n' + embed.core.replace(/<\/script/gi, '<\\/script') + '\n</script>');
fs.writeFileSync(here('dist/year-with-claude.html'), single);
console.log('dist/year-with-claude.html', (single.length / 1024).toFixed(0) + ' KB');

// The /year skill carries its own copies, so the skill folder works wherever it is installed.
fs.mkdirSync(here('skills/year/scripts'), { recursive: true });
for (const f of ['year-with-claude.js', 'year-with-claude.html']) fs.copyFileSync(here('dist/' + f), here('skills/year/scripts/' + f));
console.log('skills/year/scripts updated');
