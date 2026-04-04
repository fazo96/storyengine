# Creating Carts

A cart is a folder that defines everything an AI narrator needs to run a story. This guide covers how to create one from scratch, write each section well, add a cover image, and set up an initial lorebook.

## Cart Folder Structure

Carts live in `content/included_carts/` (checked into the repo) or `content/custom_carts/` (gitignored, created via upload). Each cart is a folder named with a slug (lowercase, hyphen-separated):

```
content/included_carts/
  my-story/
    STORYENGINE_CART.md    # Required — frontmatter + story sections
    cover.jpg              # Optional — cover image shown in the launcher
    lorebook.json          # Optional — initial lorebook entries
```

The only required file is `STORYENGINE_CART.md`. The cover image and lorebook are optional.

## STORYENGINE_CART.md

This is a markdown file with YAML frontmatter and three sections:

```markdown
---
name: Your Story Title
description: A one-line summary shown in the launcher.
---

# System Prompt

Instructions for the AI narrator.

# Scenario

The world, characters, and starting situation.

# First Message

The opening text the player sees.
```

### Frontmatter

- **name** — The title shown in the launcher and at the top of the chat.
- **description** — A short summary shown under the title in the launcher.

### System Prompt

This is the AI's core instruction set. It controls personality, writing style, rules, and behavior for the entire session. The player never sees this directly.

Write a good system prompt by covering:

- **Voice and style**: What person and tense to write in, how long responses should be, what tone to use.
- **Boundaries**: What the AI must never do (e.g. "never speak or act for the player's character", "never break character").
- **World rules**: How magic works, what technology exists, what's socially normal in this setting.
- **Mechanics**: If you want dice rolls, skill checks, inventory tracking, or other game systems, define them here. StoryEngine provides a `flip_coin` tool the AI can call for uncertain outcomes — explain when and how to use it.
- **Character behavior**: How NPCs should act, whether they have their own goals, how they react to the player.

Tips:
- Be specific. "Write 1-3 paragraphs" is better than "keep it short."
- Use subheadings (`##`) to organize long system prompts.
- Frame rules as direct instructions: "You MUST..." / "NEVER..."
- The more constraints you give, the more consistent the AI's output will be.

### Scenario

The setting and situation. This is appended to the system prompt, so the AI uses it to inform narration but the player doesn't see it directly.

Include:
- **Setting**: Where and when the story takes place. Geography, culture, atmosphere.
- **Player character**: Who they are, what they know, what they have. Don't over-specify — leave room for the player to define their character through play.
- **Situation**: What just happened, what's at stake, who the key players are.
- **Plot hooks**: Threads the AI can pick up and develop. Mysteries, conflicts, goals.

Tips:
- Write in present tense, describing the state of the world right now.
- Include sensory details the AI can reference: sounds, smells, weather.
- Name specific places, people, and factions — the AI works better with concrete nouns.
- Don't plan the whole plot. Set up an interesting starting situation and let the AI and player take it from there.

### First Message

The opening text displayed as the first assistant message when a new game starts. This sets the tone and invites the player to act.

Tips:
- Write this as if the AI is narrating — same voice and style you defined in the system prompt.
- Ground the player in a specific moment: where they are, what they see, what just happened.
- End with an open prompt: a question, a fork in the road, a decision to make. "Where do you go?" / "What do you do?" works well.
- Keep it focused. 2-4 paragraphs is enough. Save the world-building for the scenario section.

## Images

### Automatic Image Generation

The easiest way to add images is to embed prompts directly in your cart files. A generation script will create the images for you.

**Cover image** — Add a `cover_prompt` field to the YAML frontmatter:

```markdown
---
name: Your Story Title
description: A one-line summary.
cover_prompt: "A dark fantasy city at night, rain-slicked cobblestone streets, glowing lanterns, mysterious hooded figures, dramatic lighting, concept art style"
---
```

**Character/lorebook images** — Add an `image_prompt` field to entries in `lorebook.json`:

```json
[
  {
    "name": "Captain Vex",
    "description": "A scarred pirate captain with a golden prosthetic arm.",
    "content": "Full character description here...",
    "image_prompt": "Fantasy character portrait of a weathered pirate captain with a golden mechanical arm, dark skin, silver hair in locs, wearing a long captain's coat. Painterly illustration, dramatic lighting."
  }
]
```

Then run the generation script:

```bash
# Generate images for all carts (skips if image already exists)
npm run generate-images

# Target a specific cart
npm run generate-images -- my-story

# Regenerate all images even if they already exist
npm run generate-images -- --force

# Regenerate images for a specific cart
npm run generate-images -- --force my-story
```

The script:
1. Scans all cart directories for `cover_prompt` and `image_prompt` fields
2. Generates each image via the NanoGPT API (using the hidream model)
3. Saves the image to the cart folder (`cover.png` or `lorebook_<name>.png`)
4. Skips generation if the image file already exists (use `--force` to regenerate)

Prompts are kept in the source files so images are reproducible — you can always regenerate them with `--force`.

### Manual Images

You can also place image files directly in the cart folder:

- **Cover**: `cover.png`, `cover.jpg`, `cover.jpeg`, `cover.webp`, or `cover.gif`
- **Lorebook**: `lorebook_<EntryName>.png` (must match the entry's `name` field, and the entry needs `"hasImage": true`)

Recommended size: at least 512x512. Square or portrait aspect ratios work best.

### Image Prompt Tips

The image model responds well to style keywords like "concept art", "oil painting", "digital illustration", "cinematic lighting", "painterly fantasy illustration", etc. For character portraits, describe physical features, clothing, expression, and pose.

## Lorebook (Optional)

A lorebook provides the AI with pre-written reference entries about characters, locations, items, or lore. During play, the AI can read and write lorebook entries on its own — but you can seed it with starting entries.

Create a `lorebook.json` file in the cart folder:

```json
[
  {
    "name": "Valdren",
    "description": "A sprawling trade city where humans, elves, and dwarves coexist uneasily.",
    "content": "Valdren sits at the confluence of two rivers, making it the largest trade hub in the region. The city is divided into wards: the wealthy Upper Ward on the hill, the bustling Lantern Market in the center, the rough Lower Ward near the docks, and the Docks Ward along the waterfront. The city guard is underfunded and corrupt. Tensions between races simmer beneath a veneer of commerce."
  },
  {
    "name": "The Ashen Circle",
    "description": "A rising cult preaching salvation through a nameless god.",
    "content": "The Ashen Circle has been recruiting from Valdren's poor and desperate. They meet in secret, mark their gathering places with a symbol of a circle filled with ash-grey lines. Several people who joined have gone missing. The city guard dismisses concerns, but the temples suspect something darker is at work."
  }
]
```

Each entry has:
- **name** — Used by the AI to reference the entry. Keep it short and distinctive.
- **description** — A 1-2 sentence summary the AI sees in its system prompt. This helps it decide when to read the full entry.
- **content** — The full text, read on demand via the `lorebook_read` tool.

Tips:
- Don't over-populate the lorebook. A few key entries (2-5) give the AI grounding without overwhelming it.
- Focus on information the AI needs to be consistent: character appearances, relationships, place geography, faction goals.
- The AI will create its own entries during play for new characters and discoveries. Your seed entries just set the starting state.

## Complete Example

Here's a minimal but complete cart:

```
content/included_carts/haunted-lighthouse/
  STORYENGINE_CART.md
  cover.png
  lorebook.json
```

**STORYENGINE_CART.md:**
```markdown
---
name: The Light at Morrow Point
description: A keeper investigates strange occurrences at a remote lighthouse.
---

# System Prompt

You are a atmospheric horror storyteller. Write in second person present tense.
Keep responses to 2-3 paragraphs. Build tension slowly through environmental
details and unease rather than jump scares. The player character is the new
lighthouse keeper — they are practical and skeptical by nature.

You have a flip_coin tool. Use it when the player investigates something
dangerous, tries to interact with supernatural phenomena, or attempts anything
physically risky in the deteriorating lighthouse.

# Scenario

Morrow Point lighthouse sits on a rocky outcrop at the edge of a fishing village.
The previous keeper, Old Harlan, vanished three weeks ago. The village council
hired the player as a replacement. It's the player's first night. The lighthouse
is in disrepair — peeling paint, rusted fixtures, a logbook full of increasingly
erratic entries. The light itself works but flickers unpredictably. Villagers
warned the player not to go into the basement.

# First Message

The door groans shut behind you and the wind cuts off like someone flipped a
switch. You stand in the ground floor of Morrow Point lighthouse, your duffel
bag at your feet, the smell of salt and mildew thick in the air.

A bare bulb flickers overhead. The main room is spartan — a desk, a cot, a
wood stove with cold ashes. On the desk sits a logbook, its leather cover
warped with moisture. A narrow spiral staircase leads up to the light room.
Beneath the staircase, a heavy iron door is bolted shut.

What do you do?
```

**lorebook.json:**
```json
[
  {
    "name": "Morrow Point Lighthouse",
    "description": "A deteriorating lighthouse on a rocky outcrop, rumored to be haunted.",
    "content": "Built 80 years ago. Three stories: ground floor (living quarters), mid floor (storage and machinery), top floor (the light room). Basement accessible through an iron door under the staircase. The light is a massive Fresnel lens that still functions but behaves erratically. The building groans in the wind. Previous keepers have reported hearing knocking from inside the walls."
  }
]
```

## Sharing Carts

To share a cart as a single portable file, use the Download button in the launcher — it serves the `STORYENGINE_CART.md` as a `.cart.md` download. Note that this doesn't include the cover image or lorebook, just the markdown.

To share a complete cart with all assets, zip the entire folder and distribute it. The recipient can unzip it into their `content/included_carts/` directory.

You can also upload a `.cart.md` file directly in the launcher using the Upload button. This creates a new folder in `content/custom_carts/` with just the markdown content.

### Uploading a Zip

To share a complete cart with cover image and lorebook, zip the cart folder into a `.zip` file and upload it using the same Upload button. The zip should contain:

- `STORYENGINE_CART.md` (required)
- `cover.png` / `cover.jpg` / etc. (optional)
- `lorebook.json` (optional)
- `lorebook_*.png` / `lorebook_*.jpg` / etc. (optional — pre-generated lorebook images)

Files can be at the zip root or inside a single subfolder. Any files not matching the allowed names above are ignored for safety.
