# Project skills

Design skills for Claude Code in this project, copied from their upstream repositories. Each folder keeps its upstream license.

| Skill | Source | Commit | License |
| --- | --- | --- | --- |
| `astryx` | [meta/astryx](https://github.com/meta/astryx) `plugins/astryx/skills/astryx` | 62763573 | MIT |
| `hallmark` | [Nutlope/hallmark](https://github.com/Nutlope/hallmark) `skills/hallmark` | 04977e1 | MIT |
| `hairline-create`, `hairline-adopt` | [lucasmarkes/hairline](https://github.com/lucasmarkes/hairline) `skills/` | 034f4bf | MIT |
| `unslop` | [heydamir/unslop](https://github.com/heydamir/unslop) `skills/unslop` | 896748a | CC BY 4.0, by Damir Sokolovsky |
| `frontend-design` | [anthropics/skills](https://github.com/anthropics/skills) `skills/frontend-design` | c82f95b | see its LICENSE.txt |
| `design-taste-frontend` (Taste) | [Leonxlnx/taste-skill](https://github.com/Leonxlnx/taste-skill) `skills/taste-skill` | 952435f | MIT |
| `impeccable` | [pbakaus/impeccable](https://github.com/pbakaus/impeccable), installed with `npx impeccable install --providers=claude --scope=project` | 4.13.16 | Apache 2.0 |
| `ui-ux-pro-max`, `ui-styling`, `design`, `design-system`, `brand`, `banner-design`, `slides` | [nextlevelbuilder/ui-ux-pro-max-skill](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill) `.claude/skills` | 0bf0771 | MIT |
| `gsap-*` (8 skills) | [greensock/gsap-skills](https://github.com/greensock/gsap-skills) `skills/` | aed9cfd | MIT |
| Emil Kowalski's 22 skills (`animate`, `emil-design-eng`, `review-animations`, ...) | [emilkowalski/skills](https://github.com/emilkowalski/skills) `skills/` | 3974db4 | MIT |
| `threejs-*` (13 skills) | [cloudai-x/threejs-skills](https://github.com/cloudai-x/threejs-skills) `skills/` | 0e18186 | MIT |
| Meng To's 9 UI skills (`no-ai-design-slop`, `refract-liquid-glass`, ...) | [MengTo/Skills](https://github.com/MengTo/Skills) `agent-skills/ui` | 3025278 | MIT |

## 21st

21st is an MCP server, not a skill. It is configured in `/.mcp.json` as an HTTP server at `https://21st.dev/api/mcp`. Set `TWENTY_FIRST_API_KEY` to a key from [21st.dev/mcp](https://21st.dev/mcp) before starting Claude Code.

## Notes

- Impeccable also adds five subagents in `.claude/agents/` and design-check hooks in `.claude/settings.json` (after edits and at the end of a turn). The hooks do nothing until its engine is present; the engine downloads once into `~/.impeccable/bin/`. Run `npx impeccable update` to refresh it.
- `ui-ux-pro-max` runs `scripts/search.py` and needs Python 3.
- Meng To's repo holds about 300 skills (3D, web design, games, video). Only the `ui` group is here; the rest is over 200 MB.

- `astryx` expects the `astryx` CLI (`npm i -g @astryxdesign/cli`).
- `hallmark`'s image generation needs `TOGETHER_API_KEY`; its optional lint hook is installed only if you run `scripts/install-hook.mjs`.
- To update a skill, copy the folder again from upstream and update the commit above.
