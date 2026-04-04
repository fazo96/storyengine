import express from "express";
import cors from "cors";
import { readFileSync, writeFileSync, existsSync, readdirSync, mkdirSync, rmSync, copyFileSync } from "fs";
import { fileURLToPath } from "url";
import { dirname, join, extname, basename } from "path";
import { randomInt } from "crypto";
import AdmZip from "adm-zip";

const app = express();
const PORT = 3001;
const __dirname = dirname(fileURLToPath(import.meta.url));

const TOOLS = [
  {
    type: "function",
    function: {
      name: "flip_coin",
      description:
        "Flip a coin to determine the outcome of an action with meaningful chance of failure. Use for combat, stealth, persuasion, risky physical feats, etc. Do not use for trivial or guaranteed actions.",
      parameters: {
        type: "object",
        properties: {
          action: {
            type: "string",
            description: "Brief description of the action being attempted",
          },
        },
        required: ["action"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "lorebook_read",
      description: "Read a lorebook entry's full content",
      parameters: {
        type: "object",
        properties: { name: { type: "string" } },
        required: ["name"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "lorebook_write",
      description: "Create or update a lorebook entry. Can be called with all fields to create, or with just name + specific fields to partially update.",
      parameters: {
        type: "object",
        properties: {
          name: { type: "string" },
          description: { type: "string", description: "1-2 sentence summary" },
          content: { type: "string", description: "Full entry content" },
          image_prompt: { type: "string", description: "If provided, generates an image for this entry using this prompt" },
        },
        required: ["name"],
      },
    },
  },
];

async function generateImage(prompt, apiKey) {
  const res = await fetch("https://nano-gpt.com/v1/images/generations", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({ model: "hidream", prompt, n: 1, size: "1024x1024" }),
  });
  const data = await res.json();
  return data.data[0].b64_json;
}

async function executeTool(name, args, lorebook, apiKey, sessionId) {
  if (name === "flip_coin") {
    const result = randomInt(2) === 0 ? "heads" : "tails";
    console.log(`[flip_coin] "${args.action}" → ${result}`);
    return { result, action: args.action };
  }
  if (name === "lorebook_read") {
    const entry = lorebook.find((e) => e.name.toLowerCase() === args.name.toLowerCase());
    if (!entry) {
      console.log(`[lorebook_read] "${args.name}" → not found`);
      return { error: `No lorebook entry found with name "${args.name}"` };
    }
    console.log(`[lorebook_read] "${args.name}" → found`);
    const result = { name: entry.name, description: entry.description, content: entry.content };
    if (entry.hasImage) result.hasImage = true;
    return result;
  }
  if (name === "lorebook_write") {
    const idx = lorebook.findIndex((e) => e.name.toLowerCase() === args.name.toLowerCase());
    let entry;
    if (idx !== -1) {
      entry = lorebook[idx];
      if (args.description !== undefined) entry.description = args.description;
      if (args.content !== undefined) entry.content = args.content;
      console.log(`[lorebook_write] updated "${args.name}"`);
    } else {
      entry = { name: args.name, description: args.description || "", content: args.content || "" };
      lorebook.push(entry);
      console.log(`[lorebook_write] created "${args.name}"`);
    }
    if (args.image_prompt && sessionId) {
      console.log(`[lorebook_write] generating image for "${args.name}"...`);
      try {
        const b64 = await generateImage(args.image_prompt, apiKey);
        const sessionDir = join(sessionsDir, sessionId);
        if (!existsSync(sessionDir)) mkdirSync(sessionDir, { recursive: true });
        const imgPath = join(sessionDir, `lorebook_${entry.name}.png`);
        writeFileSync(imgPath, Buffer.from(b64, "base64"));
        entry.hasImage = true;
        console.log(`[lorebook_write] image saved for "${args.name}"`);
        // Save updated lorebook to session
        writeFileSync(join(sessionDir, "lorebook.json"), JSON.stringify(lorebook.map(e => ({ name: e.name, description: e.description, content: e.content, hasImage: !!e.hasImage })), null, 2));
        return {
          success: true,
          name: args.name,
          action: idx !== -1 ? "updated" : "created",
          hasImage: true,
          imageUrl: `/api/sessions/${sessionId}/lorebook/${encodeURIComponent(entry.name)}/image`,
        };
      } catch (err) {
        console.error(`[lorebook_write] image generation failed:`, err);
        return { success: true, name: args.name, action: idx !== -1 ? "updated" : "created", imageError: "Failed to generate image" };
      }
    }
    return { success: true, name: args.name, action: idx !== -1 ? "updated" : "created", hasImage: !!entry.hasImage };
  }
  throw new Error(`Unknown tool: ${name}`);
}

function buildSystemPrompt(basePrompt, lorebook) {
  let section = "\n\n## Lorebook\n\nYou have a lorebook — a personal wiki you maintain.";
  if (lorebook.length > 0) {
    section += " Current entries:\n";
    for (const entry of lorebook) {
      const imgTag = entry.hasImage ? " [img]" : "";
      section += `- **${entry.name}**${imgTag}: ${entry.description}\n`;
    }
  } else {
    section += " It is currently empty.\n";
  }
  section += "\nUse lorebook_read to read full entries and lorebook_write to create/update them. You can call lorebook_write with just name + content to update text while preserving existing description and image. Include an image_prompt parameter to generate an image for the entry.";
  section += "\n\nEntries marked [img] have a generated image. You can embed these images in your messages using markdown: `![description](lorebook:Entry Name)`. The frontend will resolve these to the actual image.";

  section += `\n\n## Characters

BEFORE introducing a character, you MUST create a lorebook entry for them.

Then, when a character speaks or acts, you MUST wrap their text in a character tag formatted EXACTLY like this:

<char name="Character Name">character's dialogue and actions here</char>

Examples:

<char name="Elena">*She draws her sword and steps forward.* "Stay behind me!"</char>

<char name="Marcus">*He laughs nervously.* "Are you sure about this?"</char>

The narrator describes the distant thunder rumbling across the valley.

<char name="Elena">*She nods grimly.* "I'm sure."</char>

Rules:
- Use the exact lorebook entry name in the name attribute.
- You MUST create a lorebook entry with a description and image_prompt for a character BEFORE using them in conversation. Never use a character in a <char> tag without first ensuring they have a lorebook entry with an image.
- Narration not attributed to a specific character can remain outside tags.
- Multiple characters can speak in a single message, each in their own tag.
- You may include markdown inside character tags.`;

  return basePrompt + section;
}

const MAX_TOOL_ROUNDS = 5;

app.use(cors());
app.use(express.json({ limit: "10mb" }));

// Serve built frontend in production
app.use(express.static(join(__dirname, "dist")));

const contentDir = join(__dirname, "content");
const includedCartsDir = join(contentDir, "included_carts");
const customCartsDir = join(contentDir, "custom_carts");
const sessionsDir = join(__dirname, "data", "sessions");
const settingsFile = join(__dirname, "data", "settings.json");

function ensureDir(dir) {
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
}

// --- Cart system (folder-based) ---

function parseCartMd(text) {
  const meta = {};
  let body = text;

  const fmMatch = text.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  if (fmMatch) {
    for (const line of fmMatch[1].split("\n")) {
      const colon = line.indexOf(":");
      if (colon !== -1) {
        meta[line.slice(0, colon).trim()] = line.slice(colon + 1).trim();
      }
    }
    body = fmMatch[2];
  }

  const sections = {};
  const knownHeadings = ["System Prompt", "Scenario", "First Message"];
  let currentSection = null;

  for (const line of body.split("\n")) {
    const headingMatch = line.match(/^# (.+)$/);
    if (headingMatch) {
      const heading = headingMatch[1].trim();
      currentSection = knownHeadings.includes(heading) ? heading : null;
      continue;
    }
    if (currentSection) {
      if (!sections[currentSection]) sections[currentSection] = [];
      sections[currentSection].push(line);
    }
  }

  for (const key of Object.keys(sections)) {
    sections[key] = sections[key].join("\n").trim();
  }

  return {
    name: meta.name || "",
    description: meta.description || "",
    systemPrompt: sections["System Prompt"] || "",
    scenario: sections["Scenario"] || "",
    firstMessage: sections["First Message"] || "",
  };
}

function findCoverFile(dir) {
  if (!existsSync(dir)) return null;
  const files = readdirSync(dir);
  const cover = files.find((f) => /^cover\.(png|jpg|jpeg|webp|gif)$/i.test(f));
  return cover || null;
}

function loadCartFromFolder(cartDir, slug, source) {
  const mdPath = join(cartDir, "STORYENGINE_CART.md");
  if (!existsSync(mdPath)) return null;

  const text = readFileSync(mdPath, "utf-8");
  const parsed = parseCartMd(text);

  const cover = findCoverFile(cartDir);
  const imageUrl = cover ? `/api/carts/${source}/${slug}/cover` : null;

  let lorebook = [];
  const lbPath = join(cartDir, "lorebook.json");
  if (existsSync(lbPath)) {
    try {
      lorebook = JSON.parse(readFileSync(lbPath, "utf-8"));
    } catch {}
  }

  return { slug, source, ...parsed, imageUrl, lorebook };
}

function listCarts() {
  const carts = [];

  for (const [dir, source] of [[includedCartsDir, "included"], [customCartsDir, "custom"]]) {
    if (!existsSync(dir)) continue;
    for (const slug of readdirSync(dir)) {
      const cartDir = join(dir, slug);
      if (!existsSync(join(cartDir, "STORYENGINE_CART.md"))) continue;
      const cart = loadCartFromFolder(cartDir, slug, source);
      if (cart) carts.push({ slug: cart.slug, source: cart.source, name: cart.name, description: cart.description, imageUrl: cart.imageUrl });
    }
  }

  return carts;
}

// --- Session system (folder-based) ---

function loadSession(id) {
  const sessionDir = join(sessionsDir, id);
  const jsonPath = join(sessionDir, "session.json");
  if (!existsSync(jsonPath)) return null;

  const data = JSON.parse(readFileSync(jsonPath, "utf-8"));

  // Load lorebook
  const lbPath = join(sessionDir, "lorebook.json");
  if (existsSync(lbPath)) {
    try {
      data.lorebook = JSON.parse(readFileSync(lbPath, "utf-8"));
    } catch {}
  }
  if (!data.lorebook) data.lorebook = [];

  // Set cover image URL if file exists
  const cover = findCoverFile(sessionDir);
  if (cover && data.cart) {
    data.cart.imageUrl = `/api/sessions/${id}/cover`;
  }

  // Set lorebook image URLs
  for (const entry of data.lorebook) {
    const imgFile = readdirSync(sessionDir).find((f) => f.startsWith(`lorebook_${entry.name}.`));
    if (imgFile) {
      entry.hasImage = true;
      entry.imageUrl = `/api/sessions/${id}/lorebook/${encodeURIComponent(entry.name)}/image`;
    }
  }

  return data;
}

function saveSession(id, body) {
  const sessionDir = join(sessionsDir, id);
  ensureDir(sessionDir);

  // Copy cart assets (cover image + lorebook images) on first save
  if (body.cart?.imageUrl && !findCoverFile(sessionDir)) {
    const match = body.cart.imageUrl.match(/^\/api\/carts\/(included|custom)\/([^/]+)\/cover$/);
    if (match) {
      const sourceDir = match[1] === "included" ? includedCartsDir : customCartsDir;
      const cartDir = join(sourceDir, match[2]);
      const coverFile = findCoverFile(cartDir);
      if (coverFile) {
        copyFileSync(join(cartDir, coverFile), join(sessionDir, coverFile));
      }
      // Copy lorebook images from cart folder
      if (existsSync(cartDir)) {
        for (const f of readdirSync(cartDir)) {
          if (/^lorebook_.+\.(png|jpg|jpeg|webp|gif)$/i.test(f) && !existsSync(join(sessionDir, f))) {
            copyFileSync(join(cartDir, f), join(sessionDir, f));
          }
        }
      }
    }
  }

  // Write lorebook separately
  if (body.lorebook) {
    const lbData = body.lorebook.map((e) => ({ name: e.name, description: e.description, content: e.content, hasImage: !!e.hasImage }));
    writeFileSync(join(sessionDir, "lorebook.json"), JSON.stringify(lbData, null, 2));
  }

  // Write session.json without lorebook or image data
  const sessionData = {
    id: body.id,
    cart: body.cart ? { name: body.cart.name, description: body.cart.description, systemPrompt: body.cart.systemPrompt, scenario: body.cart.scenario, firstMessage: body.cart.firstMessage, imageUrl: body.cart.imageUrl } : undefined,
    messages: body.messages,
    systemPrompt: body.systemPrompt,
    metrics: body.metrics,
    totalCost: body.totalCost,
    createdAt: body.createdAt,
    updatedAt: body.updatedAt,
  };
  writeFileSync(join(sessionDir, "session.json"), JSON.stringify(sessionData, null, 2));
}

const DEFAULT_SETTINGS = { model: "google/gemma-4-26b-a4b-it:thinking", maxContextTokens: 18000 };

function loadSettings() {
  try {
    if (existsSync(settingsFile)) {
      const data = JSON.parse(readFileSync(settingsFile, "utf-8"));
      return { ...DEFAULT_SETTINGS, ...data };
    }
  } catch {}
  return { ...DEFAULT_SETTINGS };
}

function saveSettings(data) {
  writeFileSync(settingsFile, JSON.stringify(data, null, 2));
}

let modelsCache = null;
let modelsCacheTime = 0;

// --- Cart endpoints ---

app.get("/api/carts", (_req, res) => {
  try {
    res.json(listCarts());
  } catch (err) {
    console.error("Failed to list carts:", err);
    res.status(500).json({ error: "Failed to list carts" });
  }
});

app.get("/api/carts/:source/:slug", (req, res) => {
  const { source, slug } = req.params;
  if (!["included", "custom"].includes(source) || slug.includes("..")) {
    return res.status(400).json({ error: "Invalid cart path" });
  }
  const dir = source === "included" ? includedCartsDir : customCartsDir;
  const cart = loadCartFromFolder(join(dir, slug), slug, source);
  if (!cart) return res.status(404).json({ error: "Cart not found" });
  res.json(cart);
});

app.get("/api/carts/:source/:slug/cover", (req, res) => {
  const { source, slug } = req.params;
  if (!["included", "custom"].includes(source) || slug.includes("..")) {
    return res.status(400).json({ error: "Invalid cart path" });
  }
  const dir = source === "included" ? includedCartsDir : customCartsDir;
  const cartDir = join(dir, slug);
  const cover = findCoverFile(cartDir);
  if (!cover) return res.status(404).json({ error: "No cover image" });
  res.sendFile(join(cartDir, cover));
});

app.get("/api/carts/:source/:slug/download", (req, res) => {
  const { source, slug } = req.params;
  if (!["included", "custom"].includes(source) || slug.includes("..")) {
    return res.status(400).json({ error: "Invalid cart path" });
  }
  const dir = source === "included" ? includedCartsDir : customCartsDir;
  const mdPath = join(dir, slug, "STORYENGINE_CART.md");
  if (!existsSync(mdPath)) return res.status(404).json({ error: "Cart not found" });

  const text = readFileSync(mdPath, "utf-8");
  res.setHeader("Content-Disposition", `attachment; filename="${slug}.cart.md"`);
  res.setHeader("Content-Type", "text/markdown");
  res.send(text);
});

app.post("/api/carts/upload", express.raw({ type: "*/*", limit: "10mb" }), (req, res) => {
  try {
    const buf = Buffer.from(req.body);
    const isZip = buf.length >= 4 && buf[0] === 0x50 && buf[1] === 0x4B && buf[2] === 0x03 && buf[3] === 0x04;

    if (isZip) {
      const zip = new AdmZip(buf);
      const entries = zip.getEntries();

      // Allowed file patterns
      const ALLOWED_RE = /^(STORYENGINE_CART\.md|cover\.(png|jpg|jpeg|webp|gif)|lorebook\.json|lorebook_[^/]+\.(png|jpg|jpeg|webp|gif))$/i;

      // Find STORYENGINE_CART.md — may be at root or inside a single subfolder
      let prefix = "";
      let cartEntry = entries.find((e) => e.entryName === "STORYENGINE_CART.md");
      if (!cartEntry) {
        // Check for single-subfolder nesting (e.g. "my-cart/STORYENGINE_CART.md")
        cartEntry = entries.find((e) => {
          const parts = e.entryName.split("/");
          return parts.length === 2 && parts[1] === "STORYENGINE_CART.md";
        });
        if (cartEntry) prefix = cartEntry.entryName.split("/")[0] + "/";
      }
      if (!cartEntry) return res.status(400).json({ error: "Zip must contain a STORYENGINE_CART.md file" });

      const cartText = cartEntry.getData().toString("utf-8");
      const parsed = parseCartMd(cartText);
      if (!parsed.name) return res.status(400).json({ error: "Cart must have a name" });

      const slug = parsed.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
      const cartDir = join(customCartsDir, slug);
      ensureDir(cartDir);

      // Extract allowed files
      for (const entry of entries) {
        if (entry.isDirectory) continue;
        let name = entry.entryName;
        if (prefix && name.startsWith(prefix)) name = name.slice(prefix.length);
        if (!name || name.includes("/")) continue; // skip nested files
        if (!ALLOWED_RE.test(name)) continue;
        writeFileSync(join(cartDir, name), entry.getData());
      }

      const cart = loadCartFromFolder(cartDir, slug, "custom");
      res.json(cart);
    } else {
      // Treat as markdown text
      const text = buf.toString("utf-8");
      const parsed = parseCartMd(text);
      if (!parsed.name) return res.status(400).json({ error: "Cart must have a name" });

      const slug = parsed.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
      const cartDir = join(customCartsDir, slug);
      ensureDir(cartDir);

      let md = `---\nname: ${parsed.name}\ndescription: ${parsed.description}\n---\n`;
      if (parsed.systemPrompt) md += `\n# System Prompt\n\n${parsed.systemPrompt}\n`;
      if (parsed.scenario) md += `\n# Scenario\n\n${parsed.scenario}\n`;
      if (parsed.firstMessage) md += `\n# First Message\n\n${parsed.firstMessage}\n`;
      writeFileSync(join(cartDir, "STORYENGINE_CART.md"), md);

      const cart = loadCartFromFolder(cartDir, slug, "custom");
      res.json(cart);
    }
  } catch (err) {
    console.error("Failed to upload cart:", err);
    res.status(400).json({ error: "Failed to parse cart" });
  }
});

// --- Session endpoints ---

app.get("/api/sessions", (_req, res) => {
  ensureDir(sessionsDir);
  try {
    const dirs = readdirSync(sessionsDir).filter((d) => existsSync(join(sessionsDir, d, "session.json")));
    const sessions = dirs.map((id) => {
      const data = JSON.parse(readFileSync(join(sessionsDir, id, "session.json"), "utf-8"));
      const cover = findCoverFile(join(sessionsDir, id));
      return {
        id: data.id || id,
        cartName: data.cart?.name || "Unknown",
        cartDescription: data.cart?.description || "",
        cartImage: cover ? `/api/sessions/${id}/cover` : null,
        messageCount: data.messages?.length || 0,
        updatedAt: data.updatedAt,
      };
    });
    sessions.sort((a, b) => (b.updatedAt || "").localeCompare(a.updatedAt || ""));
    res.json(sessions);
  } catch (err) {
    console.error("Failed to list sessions:", err);
    res.status(500).json({ error: "Failed to list sessions" });
  }
});

function isValidSessionId(id) {
  return /^[a-f0-9-]+$/i.test(id);
}

app.get("/api/sessions/:id", (req, res) => {
  if (!isValidSessionId(req.params.id)) return res.status(400).json({ error: "Invalid session ID" });
  ensureDir(sessionsDir);
  const session = loadSession(req.params.id);
  if (!session) return res.status(404).json({ error: "Session not found" });
  res.json(session);
});

app.post("/api/sessions/:id", (req, res) => {
  if (!isValidSessionId(req.params.id)) return res.status(400).json({ error: "Invalid session ID" });
  ensureDir(sessionsDir);
  saveSession(req.params.id, req.body);
  res.json({ ok: true });
});

app.delete("/api/sessions/:id", (req, res) => {
  if (!isValidSessionId(req.params.id)) return res.status(400).json({ error: "Invalid session ID" });
  ensureDir(sessionsDir);
  const sessionDir = join(sessionsDir, req.params.id);
  try {
    if (existsSync(sessionDir)) rmSync(sessionDir, { recursive: true });
  } catch {}
  res.json({ ok: true });
});

// Session image serving
app.get("/api/sessions/:id/cover", (req, res) => {
  if (!isValidSessionId(req.params.id)) return res.status(400).end();
  const sessionDir = join(sessionsDir, req.params.id);
  const cover = findCoverFile(sessionDir);
  if (!cover) return res.status(404).end();
  res.sendFile(join(sessionDir, cover));
});

app.get("/api/sessions/:id/lorebook/:name/image", (req, res) => {
  if (!isValidSessionId(req.params.id)) return res.status(400).end();
  const sessionDir = join(sessionsDir, req.params.id);
  const name = decodeURIComponent(req.params.name);
  if (!existsSync(sessionDir)) return res.status(404).end();
  const files = readdirSync(sessionDir);
  const imgFile = files.find((f) => f.startsWith(`lorebook_${name}.`));
  if (!imgFile) return res.status(404).end();
  res.sendFile(join(sessionDir, imgFile));
});

// --- Settings & Models ---

app.get("/api/settings", (_req, res) => {
  res.json(loadSettings());
});

app.post("/api/settings", (req, res) => {
  saveSettings(req.body);
  res.json({ ok: true });
});

app.get("/api/models", async (_req, res) => {
  const now = Date.now();
  if (modelsCache && now - modelsCacheTime < 5 * 60 * 1000) {
    return res.json(modelsCache);
  }
  try {
    const response = await fetch("https://nano-gpt.com/api/v1/models", {
      headers: { Authorization: `Bearer ${process.env.NANOGPT_API_KEY}` },
    });
    if (!response.ok) {
      const error = await response.text();
      return res.status(response.status).json({ error });
    }
    const json = await response.json();
    modelsCache = json.data;
    modelsCacheTime = now;
    res.json(modelsCache);
  } catch (err) {
    console.error("Failed to fetch models:", err);
    res.status(500).json({ error: "Failed to fetch models" });
  }
});

// --- Compact ---

app.post("/api/compact", async (req, res) => {
  const { messages, systemPrompt, model: requestModel } = req.body;

  const compactionPrompt = `You are a story summarizer. Below is the full conversation history of a roleplay session. Write a detailed summary that captures:

- Key events and plot developments in chronological order
- Character development and relationships
- Current state of the world and situation
- Any ongoing conflicts, goals, or unresolved threads

Write the summary in past tense as a narrative recap. Be thorough enough that the story can continue from this point without losing important context. Do NOT use headings or bullet points — write flowing prose paragraphs.`;

  const apiMessages = [
    { role: "system", content: compactionPrompt },
    { role: "user", content: `Here is the system prompt for this roleplay:\n\n${systemPrompt}\n\nHere is the full conversation history:\n\n${messages.map((m) => `[${m.role}]: ${m.content}`).join("\n\n")}\n\nPlease write a comprehensive summary of this story so far.` },
  ];

  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");

  try {
    const response = await fetch("https://nano-gpt.com/api/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${process.env.NANOGPT_API_KEY}`,
      },
      body: JSON.stringify({
        model: requestModel || "google/gemma-4-26b-a4b-it:thinking",
        messages: apiMessages,
        stream: true,
        stream_options: { include_usage: true },
      }),
    });

    if (!response.ok) {
      const error = await response.text();
      res.write(`data: ${JSON.stringify({ error })}\n\n`);
      res.end();
      return;
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop();

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed.startsWith("data: ")) continue;
        const data = trimmed.slice(6);
        if (data === "[DONE]") continue;

        let parsed;
        try {
          parsed = JSON.parse(data);
        } catch {
          continue;
        }

        const delta = parsed.choices?.[0]?.delta;
        if (delta?.content || delta?.reasoning) {
          res.write(`data: ${JSON.stringify(parsed)}\n\n`);
        }
      }
    }

    res.write("data: [DONE]\n\n");
    res.end();
  } catch (err) {
    console.error("Compact API error:", err);
    if (!res.headersSent) {
      res.status(500).json({ error: "Failed to reach NanoGPT API" });
    } else {
      res.write(`data: ${JSON.stringify({ error: "Stream error" })}\n\n`);
      res.end();
    }
  }
});

// --- Chat ---

app.post("/api/chat", async (req, res) => {
  const { messages, systemPrompt, model: requestModel, lorebook: reqLorebook, sessionId } = req.body;
  const lorebook = reqLorebook || [];

  const apiMessages = [
    { role: "system", content: buildSystemPrompt(systemPrompt, lorebook) },
    ...messages,
  ];

  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");

  try {
    let usage = null;
    let responseModel = null;
    let totalCost = 0;

    for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
      const response = await fetch("https://nano-gpt.com/api/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${process.env.NANOGPT_API_KEY}`,
        },
        body: JSON.stringify({
          model: requestModel || "google/gemma-4-26b-a4b-it:thinking",
          messages: apiMessages,
          tools: TOOLS,
          stream: true,
          stream_options: { include_usage: true },
        }),
      });

      if (!response.ok) {
        const error = await response.text();
        res.write(`data: ${JSON.stringify({ error })}\n\n`);
        res.end();
        return;
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let toolCalls = {};
      let hasToolCalls = false;
      let contentStarted = false;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop();

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed.startsWith("data: ")) continue;
          const data = trimmed.slice(6);
          if (data === "[DONE]") continue;

          let parsed;
          try {
            parsed = JSON.parse(data);
          } catch {
            continue;
          }

          console.log("[SSE chunk]", JSON.stringify(parsed));

          if (parsed.usage) usage = parsed.usage;
          if (parsed.model) responseModel = parsed.model;
          if (parsed.x_nanogpt_pricing?.cost != null) {
            totalCost += parsed.x_nanogpt_pricing.cost;
          }

          const delta = parsed.choices?.[0]?.delta;
          if (!delta) continue;

          if (delta.tool_calls) {
            hasToolCalls = true;
            for (const tc of delta.tool_calls) {
              const idx = tc.index;
              if (!toolCalls[idx]) {
                toolCalls[idx] = { id: tc.id || "", name: "", arguments: "" };
              }
              if (tc.id) toolCalls[idx].id = tc.id;
              if (tc.function?.name) toolCalls[idx].name = tc.function.name;
              if (tc.function?.arguments) toolCalls[idx].arguments += tc.function.arguments;
            }
          }

          if (delta.content || delta.reasoning) {
            contentStarted = true;
            res.write(`data: ${JSON.stringify(parsed)}\n\n`);
          }
        }
      }

      if (!hasToolCalls) {
        // Write updated lorebook to session folder
        if (sessionId) {
          const sessionDir = join(sessionsDir, sessionId);
          if (existsSync(sessionDir)) {
            writeFileSync(join(sessionDir, "lorebook.json"), JSON.stringify(lorebook.map(e => ({ name: e.name, description: e.description, content: e.content, hasImage: !!e.hasImage })), null, 2));
          }
        }
        res.write(`event: lorebook\ndata: ${JSON.stringify(lorebook)}\n\n`);
        res.write(`event: metrics\ndata: ${JSON.stringify({ usage, model: responseModel, toolRounds: round + 1, cost: totalCost })}\n\n`);
        res.write("data: [DONE]\n\n");
        res.end();
        return;
      }

      const toolCallsArray = Object.values(toolCalls);
      const assistantMsg = {
        role: "assistant",
        content: null,
        tool_calls: toolCallsArray.map((tc) => ({
          id: tc.id,
          type: "function",
          function: { name: tc.name, arguments: tc.arguments },
        })),
      };
      apiMessages.push(assistantMsg);

      let lorebookChanged = false;
      for (const tc of toolCallsArray) {
        let args;
        try {
          args = JSON.parse(tc.arguments);
        } catch {
          args = {};
        }

        const toolResult = await executeTool(tc.name, args, lorebook, process.env.NANOGPT_API_KEY, sessionId);

        res.write(`event: tool\ndata: ${JSON.stringify({ tool: tc.name, ...toolResult })}\n\n`);

        if (tc.name === "lorebook_write") lorebookChanged = true;

        apiMessages.push({
          role: "tool",
          tool_call_id: tc.id,
          content: JSON.stringify(toolResult),
        });
      }

      if (lorebookChanged) {
        apiMessages[0] = { role: "system", content: buildSystemPrompt(systemPrompt, lorebook) };
      }
    }

    // Safety cap reached
    res.write(`event: lorebook\ndata: ${JSON.stringify(lorebook)}\n\n`);
    res.write(`event: metrics\ndata: ${JSON.stringify({ usage, model: responseModel, toolRounds: MAX_TOOL_ROUNDS, cost: totalCost })}\n\n`);
    res.write("data: [DONE]\n\n");
    res.end();
  } catch (err) {
    console.error("API error:", err);
    if (!res.headersSent) {
      res.status(500).json({ error: "Failed to reach NanoGPT API" });
    } else {
      res.write(`data: ${JSON.stringify({ error: "Stream error" })}\n\n`);
      res.end();
    }
  }
});

// SPA fallback
app.get("/{*path}", (_req, res) => {
  res.sendFile(join(__dirname, "dist", "index.html"));
});

app.listen(PORT, () => console.log(`Server running on http://localhost:${PORT}`));
