# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What This Repository Is

This is a **Claude Code skill** that enables image generation via OpenAI's `gpt-image-1.5` model. When installed as a plugin skill, it is triggered automatically whenever a user asks Claude to generate, create, draw, or make an image.

## Repository Structure

- `SKILL.md` — The skill definition. This is the primary file: it defines the trigger description, the 5-step workflow Claude follows, the Python code template for calling the API, and the preference persistence logic.
- `references/prompting-guide.md` — Best practices for prompting `gpt-image-1.5`, sourced from the OpenAI Cookbook. The skill reads this file at Step 3 to inform prompt refinement.

## Skill Workflow (defined in SKILL.md)

The skill executes five steps in order:
1. **Check API key** — verifies `OPENAI_API_KEY` is set; stops and guides the user if not
2. **Load preferences** — reads `~/.claude/image-gen-preferences.md` for the user's saved visual style and past refinements
3. **Refine prompt** — applies best practices from `references/prompting-guide.md` + saved preferences; shows the user the refined prompt before generating
4. **Generate image** — runs a Python script using the `openai` package; saves output as a PNG in the current working directory
5. **Update preferences** — writes new insights back to `~/.claude/image-gen-preferences.md`

## Key Implementation Details

- **Model name**: Always `gpt-image-1.5` — do not change to `gpt-image-1` or any other variant
- **API response**: The API returns `b64_json` (base64-encoded PNG), not a URL — the cURL pipeline decodes it with `base64 -d` and writes it to disk
- **Default parameters**: `size="1024x1024"`, `quality="medium"` — change only when context or the user clearly calls for it
- **Preferences file**: `~/.claude/image-gen-preferences.md` — created on first use, updated only when something genuinely new is learned
- **Dependency**: `jq` is required for safe JSON construction and response parsing (`brew install jq` / `apt install jq`)

## Editing Guidelines

When modifying `SKILL.md`:
- The frontmatter `description:` field controls when Claude auto-triggers this skill — keep it comprehensive and action-verb-led
- The cURL command in Step 4 uses `jq -n --arg` to safely inject the prompt into JSON (avoids shell-escaping bugs with quotes or backslashes in prompts)
- Prompt structure convention: `scene/background → subject → key details → style/mood → constraints`

When modifying `references/prompting-guide.md`:
- This file is read by the skill at runtime; keep it scannable (headers + bullets)
- Changes here affect prompt refinement quality for all users of the skill
