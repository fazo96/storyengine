# StoryEngine

An AI-powered interactive fiction / roleplay engine. Load a story cartridge, and play through it in a chat interface with an AI narrator that responds to your choices.

Built with React, Express, and the NanoGPT API.

## How It Works

StoryEngine uses **cart files** — small markdown documents that define everything an AI narrator needs to run a story. When you start a game, the engine feeds the cart's system prompt and scenario to the AI model, displays the first message, and then you play by typing what your character does.

The launcher screen lets you:

- **Browse** cart files in the `content/` directory
- **Play** a cart to start a new game
- **Upload** a `.cart.md` file from your computer to play it without installing it
- **Download** built-in carts to share or edit
- **Resume** a saved game (sessions auto-save after each AI response)
- **Delete** saved games you no longer need

Each saved game embeds a full copy of its cart data, so saves work even if the original cart file is moved or deleted.

## Creating a Cart

A cart file is a markdown file with the extension `.cart.md`. Place it in the `content/` directory and it will appear in the launcher.

### Structure

```markdown
---
name: Your Story Title
description: A one-line summary shown in the launcher.
---

# System Prompt

Instructions for the AI narrator. This controls the AI's personality, writing style,
rules, and any tools it should use. The AI sees this as its system message and follows
it throughout the entire session.

# Scenario

The setting, situation, and context for the story. This is appended to the system
prompt so the AI knows the world, characters, and starting situation. The player
does not see this section directly — the AI uses it to inform its narration.

# First Message

The opening text shown to the player when a new game starts. This is displayed as
the first assistant message in the chat. It should set the scene, establish the
tone, and end with a prompt that invites the player to act.
```

### Tips

- **System Prompt**: Be specific about writing style (tense, person, paragraph length), what the AI should and shouldn't do (e.g. "never act for the player's character"), and any mechanics you want (dice rolls, skill checks, inventory tracking).
- **Scenario**: Include world details, NPC descriptions, the player character's situation, and any plot hooks. The more context you give, the more grounded the AI's responses will be.
- **First Message**: Write this as if the AI is narrating. End with a clear moment of choice — a question, a fork in the road, or an open situation the player can respond to.
- **Frontmatter**: The `name` and `description` fields are shown in the launcher. If omitted, the filename is used as the title.

### Example

```markdown
---
name: The Ashen Circle
description: A rogue escapes prison in the fantasy city of Valdren to investigate a rising cult.
---

# System Prompt

You are an expert collaborative storyteller and roleplay partner. Write in third
person for narration, first person for dialogue. Keep responses to 2-4 paragraphs.
Never speak or act for the player's character.

# Scenario

The city of Valdren has been gripped by whispers of a rising cult called the Ashen
Circle. The player's character is a rogue who has just escaped from prison with a
mysterious note asking them to infiltrate the cult in exchange for their freedom.

# First Message

The first breath of free air hits like a slap — cold, rain-laced, and tasting of
chimney smoke and the river. You stand in a narrow alley behind the garrison,
blinking up at a sliver of night sky between sagging rooftops.

Where do you go?
```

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
