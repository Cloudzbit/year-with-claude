/* Year with Claude: the counting logic.
   Runs in the browser (window.WrapCore) and in Node (require) so it can be tested on real history.
   No DOM and no network in this file. Only totals leave it: no prompt text, titles or file paths. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.WrapCore = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const BIG_LINE = 256 * 1024;   // longer lines are sampled at both ends, not parsed
  const EDGE = 4096;             // bytes kept from each end of a long line
  const GAP_MS = 5 * 60 * 1000;  // two events closer than this count as time spent together
  const DAY_MS = 86400000;

  /* ---------- Splitting a byte stream into lines ---------- */

  // push() chunks as they arrive. onLine gets the bytes of a normal line;
  // onBig gets only the first and last EDGE bytes of a very long one.
  function createLineScanner(onLine, onBig) {
    let parts = [], len = 0, big = false, head = null, tail = null;

    function append(piece) {
      if (!piece.length) return;
      if (big) {
        len += piece.length;
        tail = lastBytes(tail, piece);
        return;
      }
      parts.push(piece);
      len += piece.length;
      if (len > BIG_LINE) {
        const all = join(parts, len);
        head = all.slice(0, EDGE);
        tail = all.slice(all.length - EDGE);
        parts = [];
        big = true;
      }
    }
    function flush() {
      if (big) onBig(head, tail, len);
      else if (len > 1) onLine(parts.length === 1 ? parts[0] : join(parts, len));
      parts = []; len = 0; big = false; head = tail = null;
    }
    return {
      push(chunk) {
        let from = 0;
        for (;;) {
          const nl = chunk.indexOf(10, from);
          if (nl === -1) { append(chunk.subarray(from)); return; }
          append(chunk.subarray(from, nl));
          flush();
          from = nl + 1;
        }
      },
      end() { flush(); },
    };
  }
  function join(parts, len) {
    const out = new Uint8Array(len);
    let at = 0;
    for (const p of parts) { out.set(p, at); at += p.length; }
    return out;
  }
  function lastBytes(tail, piece) {
    if (piece.length >= EDGE) return piece.slice(piece.length - EDGE);
    const keep = Math.min(tail.length, EDGE - piece.length);
    const out = new Uint8Array(keep + piece.length);
    out.set(tail.subarray(tail.length - keep), 0);
    out.set(piece, keep);
    return out;
  }

  /* ---------- Small helpers ---------- */

  function countWords(text) {
    if (!text) return 0;
    const m = text.match(/\S+/g);
    return m ? m.length : 0;
  }
  // 13 random hex digits of a v4 uuid as a number: enough to spot a repeated line cheaply.
  function uuidKey(uuid) {
    if (typeof uuid !== 'string' || uuid.length < 16) return null;
    const n = parseInt(uuid.slice(0, 8) + uuid.slice(9, 13) + uuid.slice(15, 16), 16);
    return Number.isNaN(n) ? null : n;
  }
  function modelFamily(model) {
    if (typeof model !== 'string') return null;
    const m = /fable|mythos|opus|sonnet|haiku/i.exec(model);
    if (!m) return null;
    const f = m[0].toLowerCase();
    return f[0].toUpperCase() + f.slice(1);
  }
  function toolLabel(name) {
    if (typeof name !== 'string' || !name) return null;
    if (name.startsWith('mcp__')) {
      const parts = name.split('__');
      return parts[parts.length - 1] || name;
    }
    return name;
  }
  function folderLabel(cwd) {
    if (typeof cwd !== 'string' || !cwd) return null;
    const p = cwd.replace(/\\/g, '/').replace(/\/+$/, '');
    if (/\/(temp|tmp|appdata)(\/|$)/i.test(p)) return null;
    if (/^(?:[a-z]:|\/[a-z])?\/(?:users|home)\/[^/]+$/i.test(p)) return 'Home folder';
    const last = p.slice(p.lastIndexOf('/') + 1);
    if (!last || /^scratch-/i.test(last)) return null;
    return last.length > 28 ? last.slice(0, 27) + '…' : last;
  }
  // Runs started by other programs through the SDK (memory observers, scripts) are not the person asking.
  function automated(entrypoint, cwd) {
    if (typeof entrypoint === 'string' && entrypoint.startsWith('sdk-')) return true;
    return typeof cwd === 'string' && cwd.indexOf('observer-sessions') !== -1;
  }
  function pad(n) { return n < 10 ? '0' + n : '' + n; }

  // Text typed by a person, or null when the "user" line was written by the app
  // (tool output, notifications, interruptions). Slash commands count, with no words.
  function promptText(content) {
    let text = '';
    if (typeof content === 'string') text = content;
    else if (Array.isArray(content)) {
      for (const block of content) {
        if (!block || typeof block !== 'object') continue;
        if (block.type === 'tool_result') return null;
        if (block.type === 'text' && typeof block.text === 'string') text += (text ? '\n' : '') + block.text;
        else if (block.type === 'image' || block.type === 'document') text += '';
      }
      if (!content.length) return null;
    } else return null;
    const t = text.trimStart();
    if (t.startsWith('<command-name>') || t.startsWith('<command-message>')) return '';
    if (/^<[a-z][a-z0-9-]*[\s>]/.test(t)) return null;
    if (t.startsWith('[Request interrupted') || t.startsWith('Caveat: The messages below')) return null;
    return text;
  }

  /* ---------- Totals for one year ---------- */

  function createAggregator(year) {
    const start = new Date(year, 0, 1).getTime();
    const end = new Date(year + 1, 0, 1).getTime();
    const daysInYear = Math.round((end - start) / DAY_MS);
    const seen = new Set();
    const days = new Array(daysInYear).fill(0);
    const hours = new Array(24).fill(0);
    const weekdays = new Array(7).fill(0);
    const months = new Array(12).fill(0);
    const sessions = new Map();
    const tools = new Map();
    const models = new Map();
    const messageTokens = new Map();
    const folders = new Map();
    let prompts = 0, toolCalls = 0, wordsTyped = 0, wordsWritten = 0;
    let codeSeen = false, chatSeen = false;

    function when(ts) {
      const ms = typeof ts === 'number' ? ts : Date.parse(ts);
      if (!(ms >= start && ms < end)) return null;
      return ms;
    }
    function isNew(uuid) {
      const k = uuidKey(uuid);
      if (k === null) return true;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    }
    function touch(sessionId, ms) {
      if (!sessionId) return null;
      let s = sessions.get(sessionId);
      if (!s) { s = { prompts: 0, first: ms, last: ms, active: 0 }; sessions.set(sessionId, s); }
      if (ms > s.last) {
        if (ms - s.last < GAP_MS) s.active += ms - s.last;
        s.last = ms;
      } else if (ms < s.first) s.first = ms;
      return s;
    }
    function bump(map, key, by) { map.set(key, (map.get(key) || 0) + (by || 1)); }

    function addPrompt(p) {
      const ms = when(p.ts);
      if (ms === null || !isNew(p.uuid)) return;
      const d = new Date(ms);
      prompts++;
      days[Math.round((new Date(year, d.getMonth(), d.getDate()).getTime() - start) / DAY_MS)]++;
      hours[d.getHours()]++;
      weekdays[d.getDay()]++;
      months[d.getMonth()]++;
      wordsTyped += p.words || 0;
      const s = touch(p.sessionId, ms);
      if (s) s.prompts++;
      const folder = folderLabel(p.cwd);
      if (folder) bump(folders, folder);
      if (p.chat) chatSeen = true; else codeSeen = true;
    }

    function addAssistant(a) {
      const ms = when(a.ts);
      if (ms === null || !isNew(a.uuid)) return;
      if (!a.sidechain) touch(a.sessionId, ms);
      wordsWritten += a.words || 0;
      if (a.tools) for (const name of a.tools) {
        const label = toolLabel(name);
        if (label) { bump(tools, label); toolCalls++; }
      }
      if (a.msgId) {
        const had = messageTokens.get(a.msgId);
        if (had === undefined) {
          const fam = modelFamily(a.model);
          if (fam) bump(models, fam);
        }
        const out = a.outTokens > 0 ? a.outTokens : 0;
        if (had === undefined || out > had) messageTokens.set(a.msgId, out);
      }
    }

    // One parsed line of a Claude Code session file.
    function addCodeRecord(o) {
      if (!o || typeof o !== 'object' || !o.message) return;
      if (automated(o.entrypoint, o.cwd)) return;
      if (o.type === 'user') {
        if (o.isMeta || o.isSidechain || o.isCompactSummary) return;
        const text = promptText(o.message.content);
        if (text === null) return;
        addPrompt({ ts: o.timestamp, uuid: o.uuid, sessionId: o.sessionId, cwd: o.cwd, words: countWords(text) });
      } else if (o.type === 'assistant') {
        const m = o.message;
        let words = 0;
        const names = [];
        if (Array.isArray(m.content)) for (const block of m.content) {
          if (!block) continue;
          if (block.type === 'text') words += countWords(block.text);
          else if (block.type === 'tool_use') names.push(block.name);
        }
        addAssistant({
          ts: o.timestamp, uuid: o.uuid, sessionId: o.sessionId, sidechain: !!o.isSidechain,
          msgId: m.id, model: m.model, outTokens: m.usage && m.usage.output_tokens, words, tools: names,
        });
      }
    }

    // A very long line, known only by its first and last few KB.
    function addCodeEdges(head, tail) {
      const last = (re, s) => { let m, v = null; while ((m = re.exec(s))) v = m[1]; return v; };
      const ts = last(/"timestamp":"([^"]+)"/g, tail) || last(/"timestamp":"([^"]+)"/g, head);
      if (!ts) return;
      const both = head + '\n' + tail;
      if (both.indexOf('"entrypoint":"sdk-') !== -1 || both.indexOf('observer-sessions') !== -1) return;
      const sessionId = (/"sessionId":"([^"]+)"/.exec(both) || [])[1];
      const sidechain = /"isSidechain":true/.test(head);
      if (/"role":"assistant"/.test(head)) {
        const names = [];
        const re = /"type":"tool_use","id":"[^"]*","name":"([^"]+)"/g;
        let m;
        while ((m = re.exec(head))) names.push(m[1]);
        const out = last(/"output_tokens":(\d+)/g, tail);
        addAssistant({
          ts, uuid: last(/"uuid":"([0-9a-f-]{36})"/g, tail), sessionId, sidechain,
          msgId: (/"id":"(msg_[^"]+)"/.exec(head) || [])[1], model: (/"model":"([^"]+)"/.exec(head) || [])[1],
          outTokens: out ? +out : 0, words: 0, tools: names,
        });
      } else if (/"type":"user","message"/.test(head) || /"role":"user"/.test(head)) {
        if (sidechain || /"isMeta":true/.test(head) || /"tool_result"|"tool_use_id"/.test(head)) return;
        let cwd = (/"cwd":"((?:[^"\\]|\\.)*)"/.exec(both) || [])[1];
        try { cwd = cwd ? JSON.parse('"' + cwd + '"') : undefined; } catch (e) { cwd = undefined; }
        addPrompt({ ts, uuid: last(/"uuid":"([0-9a-f-]{36})"/g, tail), sessionId, cwd, words: 0 });
      }
    }

    // conversations.json from a Claude.ai data export.
    function addChatExport(conversations) {
      if (!Array.isArray(conversations)) return 0;
      let count = 0;
      for (const c of conversations) {
        if (!c || !Array.isArray(c.chat_messages)) continue;
        count++;
        const sessionId = 'chat:' + (c.uuid || count);
        for (const m of c.chat_messages) {
          if (!m) continue;
          let text = typeof m.text === 'string' ? m.text : '';
          const names = [];
          if (Array.isArray(m.content)) {
            let joined = '';
            for (const block of m.content) {
              if (!block) continue;
              if (block.type === 'text' && typeof block.text === 'string') joined += block.text + '\n';
              else if (block.type === 'tool_use' && block.name) names.push(block.name);
            }
            if (!text) text = joined;
          }
          if (m.sender === 'human') {
            addPrompt({ ts: m.created_at, uuid: m.uuid, sessionId, words: countWords(text), chat: true });
          } else if (m.sender === 'assistant') {
            addAssistant({ ts: m.created_at, uuid: m.uuid, sessionId, words: countWords(text), tools: names });
          }
        }
      }
      return count;
    }

    function dateOf(index) {
      const d = new Date(year, 0, 1 + index);
      return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
    }
    function top(map, n) {
      return [...map.entries()].sort((a, b) => b[1] - a[1]).slice(0, n).map(([name, count]) => ({ name, count }));
    }

    function finish() {
      let activeDays = 0, busiest = -1, first = -1;
      let run = 0, runStart = 0, best = { len: 0, from: 0, to: 0 };
      for (let i = 0; i < daysInYear; i++) {
        if (days[i] > 0) {
          activeDays++;
          if (first === -1) first = i;
          if (busiest === -1 || days[i] > days[busiest]) busiest = i;
          if (run === 0) runStart = i;
          run++;
          if (run > best.len) best = { len: run, from: runStart, to: i };
        } else run = 0;
      }

      let sessionCount = 0, activeMs = 0, marathon = null;
      for (const s of sessions.values()) {
        if (s.prompts === 0) continue;
        sessionCount++;
        activeMs += s.active;
        if (!marathon || s.prompts > marathon.prompts) marathon = s;
      }

      let peakHour = 0;
      for (let h = 1; h < 24; h++) if (hours[h] > hours[peakHour]) peakHour = h;
      const windows = [
        { key: 'early', from: 5, to: 9 }, { key: 'morning', from: 9, to: 12 }, { key: 'midday', from: 12, to: 14 },
        { key: 'afternoon', from: 14, to: 18 }, { key: 'evening', from: 18, to: 22 }, { key: 'night', from: 22, to: 29 },
      ];
      let persona = 'afternoon', bestRate = -1;
      for (const w of windows) {
        let sum = 0;
        for (let h = w.from; h < w.to; h++) sum += hours[h % 24];
        const rate = sum / (w.to - w.from);
        if (rate > bestRate) { bestRate = rate; persona = w.key; }
      }

      let outputTokens = 0;
      for (const v of messageTokens.values()) outputTokens += v;
      const modelTotal = [...models.values()].reduce((a, b) => a + b, 0);

      return {
        v: 1,
        year,
        sources: { code: codeSeen, chat: chatSeen },
        prompts,
        sessions: sessionCount,
        activeDays,
        daysInYear,
        streak: best.len ? { len: best.len, from: dateOf(best.from), to: dateOf(best.to) } : null,
        busiest: busiest >= 0 ? { date: dateOf(busiest), prompts: days[busiest] } : null,
        first: first >= 0 ? dateOf(first) : null,
        days, hours, weekdays, months,
        peakHour,
        persona,
        weekendShare: prompts ? (weekdays[0] + weekdays[6]) / prompts : 0,
        toolCalls,
        tools: top(tools, 6),
        models: top(models, 4).map(m => ({ name: m.name, share: modelTotal ? m.count / modelTotal : 0 })),
        outputTokens,
        wordsTyped,
        wordsWritten,
        activeHours: activeMs / 3600000,
        marathon: marathon ? {
          prompts: marathon.prompts,
          hours: marathon.active / 3600000,
          date: dateOf(Math.round((new Date(year, new Date(marathon.first).getMonth(), new Date(marathon.first).getDate()).getTime() - start) / DAY_MS)),
        } : null,
        folders: top(folders, 5),
      };
    }

    return { addCodeRecord, addCodeEdges, addChatExport, finish, year, start, end };
  }

  /* ---------- Feeding session-file bytes into an aggregator ---------- */

  function createCodeIngest(agg) {
    const decoder = new TextDecoder();
    // Timestamps are UTC; the local year can begin or end a day either side.
    const near = new RegExp('"timestamp":"(?:' + (agg.year - 1) + '-12-31|' + agg.year + '-|' + (agg.year + 1) + '-01-01)');
    const scanner = createLineScanner(
      function line(bytes) {
        const text = decoder.decode(bytes);
        const assistant = text.indexOf('"type":"assistant"') !== -1;
        if (!assistant && text.indexOf('"type":"user"') === -1) return;
        if (!assistant && text.indexOf('"tool_use_id"') !== -1) return;   // tool output, not a prompt
        if (text.indexOf('"entrypoint":"sdk-') !== -1) return;              // an automated run
        if (!near.test(text)) return;
        let record;
        try { record = JSON.parse(text); } catch (e) { return; }
        agg.addCodeRecord(record);
      },
      function big(head, tail) {
        agg.addCodeEdges(decoder.decode(head), decoder.decode(tail));
      }
    );
    return scanner;
  }

  return { createAggregator, createCodeIngest, createLineScanner, BIG_LINE, EDGE };
});
