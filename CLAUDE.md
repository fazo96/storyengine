# StoryEngine2

AI roleplay app using NanoGPT API with the GLM-5 model.

## Stack

- Node.js 20, Express 5, React 19, Vite 8, Tailwind CSS v4
- NixOS environment — use `nix-shell -p nodejs_20` to access Node

## Running

Start server and frontend in separate terminals:

```
nix-shell -p nodejs_20 --run "node --env-file=.env server.js"
nix-shell -p nodejs_20 --run "npx vite"
```

Or use `npm run dev` (backgrounds the server, less reliable for debugging).

## Architecture

- `server.js` — Express backend on port 3001. Proxies chat requests to NanoGPT API with SSE streaming passthrough. Serves cart metadata and persists per-game sessions.
- `src/App.jsx` — Main React component. Manages launcher/game view switching, chat state, SSE stream parsing, session persistence.
- `src/components/Launcher.jsx` — Cart browser and saved games UI. Lets users browse carts, upload custom carts, download cart files, and resume saved games.
- `src/components/` — ChatWindow (message list + input), MessageBubble (markdown-rendered message display).
- `content/included_carts/<slug>/` — Cart folders. Each has `STORYENGINE_CART.md` (frontmatter + sections), optional `cover.png`, optional `lorebook.json` with `lorebook_<name>.png` images.
- `scripts/generate-cart-images.mjs` — Scans carts for `cover_prompt` (in frontmatter) and `image_prompt` (in lorebook entries), generates images via NanoGPT API. Prompts are kept for reproducibility; existing images are skipped unless `--force` is used. Run with `npm run generate-images`.
- `data/sessions/{id}.json` — Per-game session files (gitignored). Each embeds its cart data so sessions are self-contained.

## Session Structure

```json
{
  "id": "a1b2c3d4",
  "cart": { "name", "description", "systemPrompt", "scenario", "firstMessage" },
  "messages": [...],
  "systemPrompt": "combined system+scenario prompt",
  "createdAt": "2026-04-03T...",
  "updatedAt": "2026-04-03T..."
}
```

## API Endpoints

- `GET /api/carts` — List all `.cart.md` files: returns `[{ filename, name, description }]`
- `GET /api/carts/:filename` — Download raw `.cart.md` file
- `POST /api/carts/parse` — Accept raw text body, return parsed cart object
- `GET /api/sessions` — List saved sessions: returns `[{ id, cartName, cartDescription, messageCount, updatedAt }]`
- `GET /api/sessions/:id` — Load a full session
- `POST /api/sessions/:id` — Save/update a session
- `DELETE /api/sessions/:id` — Delete a session
- `POST /api/chat` — Proxies `{ messages, systemPrompt }` to NanoGPT, streams SSE response

## Key Details

- Express 5 uses `/{*path}` for wildcard routes (not `*`)
- Vite proxies `/api` to `localhost:3001` in dev
- Session saves are debounced (500ms) and only fire after a complete AI response
- Cart files are re-read on each request, so edits are picked up without restarting the server
- The `data/` directory must exist for session persistence to work
- Cart data is embedded in session files, so saved games work even if the original `.cart.md` is deleted
