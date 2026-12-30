<picture>
  <source media="(prefers-color-scheme: dark)" srcset="studio/public/brand/wordmark-dark.svg">
  <img src="studio/public/brand/wordmark-light.svg" alt="Cata Create" width="345">
</picture>

[简体中文](README.md) · [Try the demo](https://catacreate.com/#/demo-canvas) · [Download the local preview](https://github.com/vincentcrc/cata-create-web/releases/latest/download/Cata-Create-Web.zip) · [Fork on GitHub](https://github.com/vincentcrc/cata-create-web/fork)

**Plan an animated short on a canvas, then cut it together in your browser.** Link characters and props to shots, edit the script across episodes and arrange clips on the timeline. You can re-edit the included short *The Letter Run* without an account, API key or model.

**[▶ Watch the Cata Create trailer · 00:30](https://catalystworkslab.com/assets/media/cata-create-trailer.mp4)**

[![Watch the 30-second trailer. A mechanical swallow carries a letter alongside an orange seaplane.](docs/cata-create-trailer.webp)](https://catalystworkslab.com/assets/media/cata-create-trailer.mp4)

## Make your first cut

[![The Letter Run canvas showing linked character sheets, a seaplane, three shots and a rough cut](docs/canvas-en.jpg)](https://catacreate.com/#/demo-canvas)

Select **EN** on the home screen. Open **Demo canvas**, select shot 03 and inspect its reference cards. In the editing view, move a clip or trim its out point. Play across the cut and listen for the propeller. Export a `.cata` backup to keep editing later. Compatible browsers can also render 720p video. The [production notes](studio/examples/letter-run/README.md) link to the original artwork, prompts, ten shots and sound design.

## Run it locally

For a quick trial, extract the [prebuilt ZIP](https://github.com/vincentcrc/cata-create-web/releases/latest) and run `python3 start.py` or `py -3 start.py` on Windows. This requires Python 3.9+ and a modern browser. The launcher opens [the local studio](http://127.0.0.1:4640/). Press Ctrl+C to stop.

For development, use Node.js 24, npm and Git. Substitute your fork URL if you plan to push changes.

```sh
git clone --depth 1 https://github.com/vincentcrc/cata-create-web.git
cd cata-create-web
npm run setup
npm run dev
```

Open [the local studio](http://127.0.0.1:4640/). For UI-only work, `npm --prefix web ci` is enough to install dependencies. Stop the dev server before running preview or browser tests.

## Explore the code

| Feature | Entry points |
| --- | --- |
| Canvas, linked reference cards and shot planning | [Canvas](web/src/canvas.tsx) · [Planning](web/src/planning.tsx) · [Workflow tests](web/tests/workflow.spec.ts) |
| Episodes, project storage and backup | [Episodes](web/src/episodes.tsx) · [Series](web/src/series.ts) · [Storage](web/src/store.ts) |
| Timeline, audio and video export | [Rough cut](web/src/cut.tsx) · [Export](web/src/export.ts) |
| Optional integrations | [Project MCP](mcp/README.md) · [Cata Connect](connect/README.md) · [Provider adapters](web/src/services-api.ts) |
| Public model news and cost estimates | [Newsroom](newsroom/) · [Pricing](web/src/rates.ts) |

Run `npm run build`, then `npm run preview`. Serve only `web/dist` at the root of a dedicated site. An optional Netlify function updates public news. Set the trusted site origin at build time to pair local tools with a self-hosted site. See [Deployment](docs/DEPLOYMENT.md#english).

## Your work stays in the browser

The community edition works without sign-in. The hosted demo is a separate service. Projects are stored per origin and browser profile. Export a backup before changing hosts, clearing site data or closing a private window.

Use your own accounts for optional services. Check what will be sent, where it is going and what it may cost. Estimates are dated snapshots. Keep credentials and private projects out of your fork.

[Contributing](CONTRIBUTING.md) · [Security](SECURITY.md) · [Brand guidelines](studio/docs/BRAND.md)

Code and documentation use the [MIT license](LICENSE). The AI-assisted example is provided on the same terms to the extent contributors can grant those rights. Trademarks are separate. The build generates `notices.txt` for third-party dependencies. External services retain their own terms.
