#!/usr/bin/env node
/**
 * Recover readable transcripts from the conversation exports stored in
 * .cloud-attachments/imported-conversation-*.json
 *
 * Assistant messages are stored as a stream of parts: JSON lines for structured
 * parts (reasoning, tool calls, file changes, ads, compaction, notices) mixed with
 * raw text lines that make up the actual reply. This script keeps the prose, the
 * tool calls (one line each) and file-change summaries, and drops ads/reasoning.
 *
 * Usage: node recover-chats.js
 */
const fs = require("fs");
const path = require("path");

const SRC = path.join(__dirname, ".cloud-attachments");
const OUT = path.join(__dirname, "docs", "recovered-chats");

// Friendly output names, keyed by the hash in the export file name.
const NAMES = {
  e7199ef381e0bc2c6f7e1f6b5d4cb3dbbd02a149e30452540e2775422717a783: "01-ems-website-build",
  f122496495264632841335d50c0da557ed0dccddf374e0cef3f1b3c850c47eb3: "02-fyp-proposal",
};

function parts(content) {
  const result = [];
  let buffer = [];
  const flush = () => {
    if (buffer.length) {
      result.push({ kind: "text", text: buffer.join("\n") });
      buffer = [];
    }
  };
  for (const line of String(content == null ? "" : content).split(/\r?\n/)) {
    if (line.trim().startsWith("{")) {
      let obj = null;
      try {
        obj = JSON.parse(line);
      } catch {
        obj = null;
      }
      if (obj && typeof obj === "object" && typeof obj.kind === "string") {
        flush();
        result.push(obj);
        continue;
      }
      // Structured parts cut off by the exporter are not valid JSON any more.
      if (/"kind"\s*:/.test(line)) {
        flush();
        result.push({ kind: "truncated", raw: line });
        continue;
      }
    }
    buffer.push(line);
  }
  flush();
  return result;
}

function shortJson(value, limit = 180) {
  let text;
  try {
    text = JSON.stringify(value);
  } catch {
    text = String(value);
  }
  if (!text) return "";
  return text.length > limit ? text.slice(0, limit).trimEnd() + "…" : text;
}

function quote(text) {
  return String(text)
    .trim()
    .split(/\r?\n/)
    .map((line) => (line.trim() ? "> " + line : ">"))
    .join("\n");
}

function renderAssistant(content) {
  const out = [];
  for (const part of parts(content)) {
    switch (part.kind) {
      case "text": {
        const text = part.text.trim();
        if (text) out.push(text);
        break;
      }
      case "tool": {
        out.push("- **tool** `" + part.toolName + "` " + shortJson(part.input));
        break;
      }
      case "changes": {
        const files = Array.isArray(part.files) ? part.files : [];
        if (files.length) {
          out.push(
            "- **files changed:** " +
              files
                .map((f) => "`" + f.path + "`" + (f.status ? " (" + f.status + ")" : ""))
                .join(", ")
          );
        }
        break;
      }
      case "compaction": {
        const summary = part.receipt && part.receipt.summary;
        if (summary) out.push("**Context compacted — saved summary:**\n\n" + quote(summary));
        break;
      }
      case "notice": {
        if (part.text) out.push("> _System notice: " + part.text.trim() + "_");
        break;
      }
      case "truncated": {
        const tool = /"toolName"\s*:\s*"([^"]+)"/.exec(part.raw || "");
        const kind = /"kind"\s*:\s*"([^"]+)"/.exec(part.raw || "");
        if (tool) out.push("- **tool** `" + tool[1] + "` (arguments truncated in export)");
        else if (kind) out.push("- _(" + kind[1] + " part truncated in export)_");
        break;
      }
      // reasoning, ad, undefined and anything unknown are intentionally skipped.
      default:
        break;
    }
  }
  return out.join("\n\n");
}

function titleFor(messages, fallback) {
  const firstUser = messages.find((m) => m.role === "user" && String(m.content).trim());
  const raw = firstUser ? String(firstUser.content).trim().split(/\r?\n/)[0] : fallback;
  const clean = raw.replace(/\s+/g, " ").trim();
  return clean.length > 90 ? clean.slice(0, 90).trimEnd() + "…" : clean;
}

function build(file) {
  const id = (file.match(/imported-conversation-([a-f0-9]+)\.json/) || [])[1] || "";
  const messages = JSON.parse(fs.readFileSync(path.join(SRC, file), "utf8"));
  const base = NAMES[id] || "chat-" + id.slice(0, 8);
  const title = titleFor(messages, base);
  const userCount = messages.filter((m) => m.role === "user").length;

  const lines = [
    "# Recovered chat: " + title,
    "",
    "- Source: `.cloud-attachments/" + file + "`",
    "- Messages: " + messages.length + " (" + userCount + " user)",
    "- Recovered: " + new Date().toISOString().slice(0, 10),
    "",
    "---",
    "",
  ];

  let turn = 0;
  for (const message of messages) {
    if (message.role === "user") {
      turn += 1;
      const text = String(message.content == null ? "" : message.content).trim();
      if (!text) continue;
      lines.push("## " + turn + ". You", "", text, "");
    } else if (message.role === "assistant") {
      const body = renderAssistant(message.content);
      if (!body) continue;
      lines.push("## " + (turn || 1) + ". Buffy", "", body, "");
    }
  }

  return {
    file: base + ".md",
    title,
    messages: messages.length,
    userCount,
    body: lines.join("\n").replace(/\n{3,}/g, "\n\n").trimEnd() + "\n",
  };
}

function main() {
  if (!fs.existsSync(SRC)) {
    console.error("No .cloud-attachments folder found next to this script.");
    process.exit(1);
  }
  const exports = fs
    .readdirSync(SRC)
    .filter((f) => /^imported-conversation-[a-f0-9]+\.json$/.test(f))
    .sort();
  if (!exports.length) {
    console.error("No imported-conversation-*.json files found in .cloud-attachments.");
    process.exit(1);
  }

  fs.mkdirSync(OUT, { recursive: true });
  const built = exports.map(build);

  for (const chat of built) {
    fs.writeFileSync(path.join(OUT, chat.file), chat.body, "utf8");
    console.log(chat.file + "  (" + chat.messages + " messages, " + chat.userCount + " user)");
  }

  const index = [
    "# Recovered chats",
    "",
    "Transcripts rebuilt from the conversation exports in `.cloud-attachments/`.",
    "Generated by `node recover-chats.js`.",
    "",
    ...built.map(
      (chat) =>
        "- [" + chat.file + "](" + chat.file + ") — " + chat.title + " (" + chat.messages + " messages)"
    ),
    "",
  ].join("\n");
  fs.writeFileSync(path.join(OUT, "README.md"), index, "utf8");
  console.log("README.md");
}

main();
