# StoryEngine

An AI-powered interactive fiction / roleplay engine. Load a story cartridge, and play through it in a chat interface with an AI narrator that responds to your choices.

Built with React, Express, and the NanoGPT API.

## How It Works

StoryEngine uses **carts** — small folder-based packages that define everything an AI narrator needs to run a story. Each cart contains a markdown file with the story definition, an optional cover image, and an optional lorebook with pre-written world entries.

When you start a game, the engine feeds the cart's system prompt and scenario to the AI model, displays the first message, and then you play by typing what your character does.

The launcher screen lets you:

- **Browse** carts from the `content/included_carts/` and `content/custom_carts/` directories
- **Play** a cart to start a new game
- **Upload** a `.cart.md` file from your computer
- **Download** a cart's markdown for sharing
- **Resume** a saved game (sessions auto-save after each AI response)
- **Delete** saved games you no longer need

## Cart Structure

Each cart is a folder containing:

```
content/included_carts/my-story/
  STORYENGINE_CART.md    # Required — frontmatter + System Prompt, Scenario, First Message
  cover.png              # Optional — cover image shown in the launcher
  lorebook.json          # Optional — initial lorebook entries
```

The `STORYENGINE_CART.md` file has YAML frontmatter and three markdown sections:

```markdown
---
name: Your Story Title
description: A one-line summary shown in the launcher.
---

# System Prompt

Instructions for the AI narrator — personality, writing style, rules, mechanics.

# Scenario

The world, situation, and context. Appended to the system prompt; the player
doesn't see this directly.

# First Message

The opening text shown to the player. Sets the scene and invites action.
```

The optional `cover.png` (or `.jpg`/`.webp`/`.gif`) is displayed as a thumbnail in the launcher.

The optional `lorebook.json` seeds the AI's lorebook with starting entries:

```json
[
  {
    "name": "Entry Name",
    "description": "Short summary the AI sees in its prompt.",
    "content": "Full text, read on demand by the AI."
  }
]
```

For a comprehensive guide on writing each section, generating cover images, and building good lorebooks, see **[CREATING_CARTS.md](CREATING_CARTS.md)**.

## Session Storage

Sessions are saved as folders in `data/sessions/<id>/`:

```
data/sessions/a1b2c3d4/
  session.json       # Messages, cart metadata, metrics
  cover.jpg          # Copy of the cart's cover image
  lorebook.json      # Current lorebook state
  lorebook_Elena.png # Generated character/entry images
```

Each session embeds a copy of its cart data, so saves work even if the original cart is moved or deleted. Images generated during play (character portraits, etc.) are stored as files rather than embedded in JSON.

## Setup

Requires Node.js 20 and a [NanoGPT](https://nano-gpt.com) API key.

```bash
npm install
```

Create a `.env` file:

```
NANOGPT_API_KEY=your-key-here
```

## Running

Start the server and frontend in separate terminals:

```bash
node --env-file=.env server.js   # API on :3001
npx vite                          # UI on :5173
```

Then open http://localhost:5173.

On NixOS, prefix commands with `nix-shell -p nodejs_20 --run "..."`.

## Production

```bash
npx vite build
node --env-file=.env server.js
```

The server serves the built frontend from `dist/`.
