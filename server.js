import express from "express";
import cors from "cors";
import { readFileSync, writeFileSync, existsSync, readdirSync, mkdirSync, unlinkSync } from "fs";
import { fileURLToPath } from "url";
import { dirname, join } from "path";
import { randomInt, randomUUID } from "crypto";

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

async function executeTool(name, args, lorebook, apiKey) {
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
    if (entry.image) result.image = entry.image;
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
    if (args.image_prompt) {
      console.log(`[lorebook_write] generating image for "${args.name}"...`);
      try {
        const b64 = await generateImage(args.image_prompt, apiKey);
        entry.image = `data:image/png;base64,${b64}`;
        console.log(`[lorebook_write] image generated for "${args.name}" (${entry.image.length} chars)`);
      } catch (err) {
        console.error(`[lorebook_write] image generation failed:`, err);
        return { success: true, name: args.name, action: idx !== -1 ? "updated" : "created", imageError: "Failed to generate image" };
      }
    }
    return { success: true, name: args.name, action: idx !== -1 ? "updated" : "created", hasImage: !!entry.image };
  }
  throw new Error(`Unknown tool: ${name}`);
}

function buildSystemPrompt(basePrompt, lorebook) {
  let section = "\n\n## Lorebook\n\nYou have a lorebook — a personal wiki you maintain.";
  if (lorebook.length > 0) {
    section += " Current entries:\n";
    for (const entry of lorebook) {
      const imgTag = entry.image ? " [img]" : "";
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
const sessionsDir = join(__dirname, "data", "sessions");
const settingsFile = join(__dirname, "data", "settings.json");

function ensureSessionsDir() {
  if (!existsSync(sessionsDir)) mkdirSync(sessionsDir, { recursive: true });
}

function parseCart(text) {
  const meta = {};
  let body = text;

  // Extract frontmatter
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

  // Split by top-level headings and collect known sections
  const sections = {};
  const knownHeadings = ["System Prompt", "Scenario", "First Message", "Lorebook", "Image"];
  let currentSection = null;
  const lines = body.split("\n");

  for (const line of lines) {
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

  // Trim leading/trailing blank lines from each section
  for (const key of Object.keys(sections)) {
    sections[key] = sections[key].join("\n").trim();
  }

  // Parse lorebook JSON block if present
  let lorebook = [];
  if (sections["Lorebook"]) {
    const jsonMatch = sections["Lorebook"].match(/```json\s*([\s\S]*?)```/);
    if (jsonMatch) {
      try {
        lorebook = JSON.parse(jsonMatch[1]);
      } catch (e) {
        console.error("Failed to parse lorebook JSON:", e);
      }
    }
  }

  return {
    name: meta.name || "",
    description: meta.description || "",
    image: meta.image || sections["Image"] || "",
    systemPrompt: sections["System Prompt"] || "",
    scenario: sections["Scenario"] || "",
    firstMessage: sections["First Message"] || "",
    lorebook,
  };
}

function listCarts() {
  if (!existsSync(contentDir)) return [];
  return readdirSync(contentDir)
    .filter((f) => f.endsWith(".cart.md"))
    .map((filename) => {
      const text = readFileSync(join(contentDir, filename), "utf-8");
      const parsed = parseCart(text);
      return { filename, name: parsed.name, description: parsed.description, image: parsed.image };
    });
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

app.get("/api/carts/:filename", (req, res) => {
  if (req.params.filename.includes("/") || req.params.filename.includes("..")) {
    return res.status(400).json({ error: "Invalid filename" });
  }
  const filePath = join(contentDir, req.params.filename);
  if (!existsSync(filePath) || !req.params.filename.endsWith(".cart.md")) {
    return res.status(404).json({ error: "Cart not found" });
  }
  res.setHeader("Content-Disposition", `attachment; filename="${req.params.filename}"`);
  res.setHeader("Content-Type", "text/markdown");
  res.send(readFileSync(filePath, "utf-8"));
});

app.post("/api/carts/parse", express.text({ type: "*/*", limit: "10mb" }), (req, res) => {
  try {
    res.json(parseCart(req.body));
  } catch (err) {
    res.status(400).json({ error: "Failed to parse cart" });
  }
});

// --- Session endpoints ---

app.get("/api/sessions", (_req, res) => {
  ensureSessionsDir();
  try {
    const files = readdirSync(sessionsDir).filter((f) => f.endsWith(".json"));
    const sessions = files.map((f) => {
      const data = JSON.parse(readFileSync(join(sessionsDir, f), "utf-8"));
      return {
        id: data.id,
        cartName: data.cart?.name || "Unknown",
        cartDescription: data.cart?.description || "",
        cartImage: data.cart?.image || "",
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
  ensureSessionsDir();
  const filePath = join(sessionsDir, `${req.params.id}.json`);
  if (!existsSync(filePath)) return res.status(404).json({ error: "Session not found" });
  try {
    res.json(JSON.parse(readFileSync(filePath, "utf-8")));
  } catch {
    res.status(500).json({ error: "Failed to read session" });
  }
});

app.post("/api/sessions/:id", (req, res) => {
  if (!isValidSessionId(req.params.id)) return res.status(400).json({ error: "Invalid session ID" });
  ensureSessionsDir();
  const filePath = join(sessionsDir, `${req.params.id}.json`);
  writeFileSync(filePath, JSON.stringify(req.body, null, 2));
  res.json({ ok: true });
});

app.delete("/api/sessions/:id", (req, res) => {
  if (!isValidSessionId(req.params.id)) return res.status(400).json({ error: "Invalid session ID" });
  ensureSessionsDir();
  const filePath = join(sessionsDir, `${req.params.id}.json`);
  try {
    if (existsSync(filePath)) unlinkSync(filePath);
  } catch {}
  res.json({ ok: true });
});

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

app.post("/api/chat", async (req, res) => {
  const { messages, systemPrompt, model: requestModel, lorebook: reqLorebook } = req.body;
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
        // NanoGPT SSE chunk structure:
        //   { id, object: "chat.completion.chunk", created, model, choices: [{ index, delta: { role, content, reasoning?, tool_calls? }, finish_reason }] }
        // Final content chunk has finish_reason: "stop" with empty content.
        // Very last chunk has empty choices array [].
        // Usage is NOT included by default — requires stream_options.include_usage.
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

          // Log every chunk to see structure
          console.log("[SSE chunk]", JSON.stringify(parsed));

          if (parsed.usage) usage = parsed.usage;
          if (parsed.model) responseModel = parsed.model;
          // x_nanogpt_pricing appears on final chunk only; accumulate cost across tool rounds
          if (parsed.x_nanogpt_pricing?.cost != null) {
            totalCost += parsed.x_nanogpt_pricing.cost;
          }

          const delta = parsed.choices?.[0]?.delta;
          if (!delta) continue;

          // Accumulate tool calls from deltas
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

          // Stream content and reasoning directly to client
          if (delta.content || delta.reasoning) {
            contentStarted = true;
            res.write(`data: ${JSON.stringify(parsed)}\n\n`);
          }
        }
      }

      // If no tool calls, we're done
      if (!hasToolCalls) {
        res.write(`event: lorebook\ndata: ${JSON.stringify(lorebook)}\n\n`);
        res.write(`event: metrics\ndata: ${JSON.stringify({ usage, model: responseModel, toolRounds: round + 1, cost: totalCost })}\n\n`);
        res.write("data: [DONE]\n\n");
        res.end();
        return;
      }

      // Execute tool calls and append results to conversation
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

        const toolResult = await executeTool(tc.name, args, lorebook, process.env.NANOGPT_API_KEY);

        // Send a custom SSE event so the frontend can show the tool result
        res.write(`event: tool\ndata: ${JSON.stringify({ tool: tc.name, ...toolResult })}\n\n`);

        if (tc.name === "lorebook_write") lorebookChanged = true;

        apiMessages.push({
          role: "tool",
          tool_call_id: tc.id,
          content: JSON.stringify(toolResult),
        });
      }

      // Rebuild system prompt if lorebook was modified so subsequent rounds see updated index
      if (lorebookChanged) {
        apiMessages[0] = { role: "system", content: buildSystemPrompt(systemPrompt, lorebook) };
      }

      // Loop back to get the model's narration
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
