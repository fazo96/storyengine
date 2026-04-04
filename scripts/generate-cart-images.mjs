#!/usr/bin/env node

// Scans all cart directories for image prompts and generates missing images.
//
// Usage: node --env-file=.env scripts/generate-cart-images.mjs [--force] [cart-slug]
//
// How it works:
// - Reads STORYENGINE_CART.md frontmatter for `cover_prompt` → generates cover.png
// - Reads lorebook.json entries for `image_prompt` → generates lorebook_<name>.png
// - Prompts are kept in the source files so images are reproducible
// - Skips generation if the image file already exists (use --force to regenerate)
//
// Options:
//   [cart-slug]   Only process a specific cart (by directory name)
//   --force       Regenerate images even if they already exist

import { readdirSync, readFileSync, writeFileSync, existsSync } from "fs";
import { join } from "path";

const API_KEY = process.env.NANOGPT_API_KEY;
if (!API_KEY) {
  console.error("Error: NANOGPT_API_KEY not set. Use --env-file=.env");
  process.exit(1);
}

const CART_DIRS = ["content/included_carts", "content/custom_carts"];
const args = process.argv.slice(2);
const force = args.includes("--force");
const targetSlug = args.find((a) => !a.startsWith("--")) || null;

async function generateImage(prompt) {
  const res = await fetch("https://nano-gpt.com/v1/images/generations", {
    method: "POST",
    headers: { Authorization: `Bearer ${API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ model: "hidream", prompt, n: 1, size: "1024x1024" }),
  });
  const data = await res.json();
  if (!data.data?.[0]?.b64_json) {
    throw new Error(`API error: ${JSON.stringify(data)}`);
  }
  return Buffer.from(data.data[0].b64_json, "base64");
}

function parseFrontmatter(text) {
  const match = text.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  if (!match) return { meta: {}, body: text, raw: text };
  const meta = {};
  for (const line of match[1].split("\n")) {
    const colon = line.indexOf(":");
    if (colon !== -1) {
      let val = line.slice(colon + 1).trim();
      // Strip surrounding quotes
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      }
      meta[line.slice(0, colon).trim()] = val;
    }
  }
  return { meta, body: match[2], raw: text };
}

function findExistingCover(dir) {
  try {
    return readdirSync(dir).find((f) => /^cover\.(png|jpg|jpeg|webp|gif)$/i.test(f)) || null;
  } catch { return null; }
}

async function processCart(cartDir, slug) {
  const cartFile = join(cartDir, "STORYENGINE_CART.md");
  if (!existsSync(cartFile)) return;

  let generated = 0;
  let skipped = 0;
  const cartText = readFileSync(cartFile, "utf-8");
  const { meta } = parseFrontmatter(cartText);

  // Generate cover image from cover_prompt
  if (meta.cover_prompt) {
    const existing = findExistingCover(cartDir);
    if (existing && !force) {
      console.log(`[${slug}] Skipping cover (${existing} exists, use --force to regenerate)`);
      skipped++;
    } else {
      console.log(`[${slug}] Generating cover image...`);
      try {
        const buf = await generateImage(meta.cover_prompt);
        writeFileSync(join(cartDir, "cover.png"), buf);
        console.log(`[${slug}] ✓ cover.png saved`);
        generated++;
      } catch (err) {
        console.error(`[${slug}] ✗ cover generation failed:`, err.message);
      }
    }
  }

  // Generate lorebook images from image_prompt fields
  const lbPath = join(cartDir, "lorebook.json");
  if (existsSync(lbPath)) {
    const lorebook = JSON.parse(readFileSync(lbPath, "utf-8"));
    let lbChanged = false;

    for (const entry of lorebook) {
      if (!entry.image_prompt) continue;

      const imgPath = join(cartDir, `lorebook_${entry.name}.png`);
      if (existsSync(imgPath) && !force) {
        console.log(`[${slug}] Skipping "${entry.name}" (image exists, use --force to regenerate)`);
        skipped++;
        continue;
      }

      console.log(`[${slug}] Generating image for "${entry.name}"...`);
      try {
        const buf = await generateImage(entry.image_prompt);
        writeFileSync(imgPath, buf);
        entry.hasImage = true;
        lbChanged = true;
        console.log(`[${slug}] ✓ lorebook_${entry.name}.png saved`);
        generated++;
      } catch (err) {
        console.error(`[${slug}] ✗ image for "${entry.name}" failed:`, err.message);
      }
    }

    if (lbChanged) {
      writeFileSync(lbPath, JSON.stringify(lorebook, null, 2) + "\n");
    }
  }

  if (generated === 0 && skipped === 0) {
    console.log(`[${slug}] No image prompts found`);
  } else {
    console.log(`[${slug}] Generated ${generated}, skipped ${skipped}`);
  }
}

// Main
let found = false;
for (const base of CART_DIRS) {
  if (!existsSync(base)) continue;
  for (const slug of readdirSync(base)) {
    if (targetSlug && slug !== targetSlug) continue;
    const cartDir = join(base, slug);
    try {
      await processCart(cartDir, slug);
      found = true;
    } catch (err) {
      console.error(`[${slug}] Error:`, err.message);
    }
  }
}

if (targetSlug && !found) {
  console.error(`Cart "${targetSlug}" not found in ${CART_DIRS.join(", ")}`);
  process.exit(1);
}

console.log("\nDone!");
