# Welly

The source of the live Welly app, copied from the published Claude artifact
[Welly](https://claude.ai/artifact/Syk6ivbMqVHNSJMnPxFtxk) (version `1796040950-9a9e`, copied 2026-12-16).

The artifact is a single self-contained HTML file (a built React + Tailwind bundle). Here it is split
into separate files, with the content of each part unchanged:

| File | What it is |
| --- | --- |
| `index.html` | Page shell: meta tags, `#root`, and links to the files below |
| `assets/base.css` | Small base reset the artifact page adds |
| `assets/styles.css` | The app's compiled Tailwind stylesheet |
| `assets/theme-init.js` | Applies the saved theme before first paint, so there is no flash |
| `assets/app.js` | The app's compiled JavaScript bundle (React, router and all screens) |

`app.js` and `styles.css` are build output, minified as they came from the artifact. The original
uncompiled source (components, Tailwind config) was not in the artifact.

## Running it

`app.js` loads as an ES module, which browsers block from `file://`. Serve the folder instead:

```sh
python3 -m http.server 8000   # then open http://localhost:8000
```

Add `?demo` to the URL to go straight to the demo instead of the landing page.

The `.claude/skills` folder holds the design skills used when working on the app.
