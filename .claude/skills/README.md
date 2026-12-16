# Project skills

Design skills for Claude Code in this project, copied from their upstream repositories. Each folder keeps its upstream license.

| Skill | Source | Commit | License |
| --- | --- | --- | --- |
| `astryx` | [meta/astryx](https://github.com/meta/astryx) `plugins/astryx/skills/astryx` | 62763573 | MIT |
| `hallmark` | [Nutlope/hallmark](https://github.com/Nutlope/hallmark) `skills/hallmark` | 04977e1 | MIT |
| `hairline-create`, `hairline-adopt` | [lucasmarkes/hairline](https://github.com/lucasmarkes/hairline) `skills/` | 034f4bf | MIT |
| `unslop` | [heydamir/unslop](https://github.com/heydamir/unslop) `skills/unslop` | 896748a | CC BY 4.0, by Damir Sokolovsky |

## 21st

21st is an MCP server, not a skill. It is configured in `/.mcp.json` as an HTTP server at `https://21st.dev/api/mcp`. Set `TWENTY_FIRST_API_KEY` to a key from [21st.dev/mcp](https://21st.dev/mcp) before starting Claude Code.

## Notes

- `astryx` expects the `astryx` CLI (`npm i -g @astryxdesign/cli`).
- `hallmark`'s image generation needs `TOGETHER_API_KEY`; its optional lint hook is installed only if you run `scripts/install-hook.mjs`.
- To update a skill, copy the folder again from upstream and update the commit above.
