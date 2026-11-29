

https://github.com/user-attachments/assets/e535328b-21e0-470c-90a2-e8fb28fb05dd



<div align="center">

<img src="docs/icon.png" width="112" alt="Levflex">

# Levflex Agent

**Gym software you can just talk to.**<br>
A personal agent for gym owners that runs on a Fly.io Sprite. Owners ask what's on, say what happened, and tap Confirm.

<img src="https://img.shields.io/badge/Fly.io-Sprites-2ee59d?labelColor=0b0d10&style=flat-square" alt="Fly.io Sprites">
<img src="https://img.shields.io/badge/connectors-Anthropic%20%2B%20Custom%20API-2ee59d?labelColor=0b0d10&style=flat-square" alt="Sprites connectors: Anthropic and Custom API">
<img src="https://img.shields.io/badge/Claude-Sonnet%205.5-2ee59d?labelColor=0b0d10&style=flat-square" alt="Claude Sonnet 5.5">
<img src="https://img.shields.io/badge/Node-20%2B-2ee59d?labelColor=0b0d10&style=flat-square" alt="Node 20+">
<img src="https://img.shields.io/badge/license-Proprietary-e5484d?labelColor=0b0d10&style=flat-square" alt="License: proprietary">

[levflex.com](https://levflex.com) · [Watch the demo](docs/levflex-agent-demo.mp4) · Built for [Fly.io Hacksgiving](https://fly.io/hacksgiving/), Nov 23–29, 2026

</div>

## Demo

<div align="center">

<a href="docs/levflex-agent-demo.mp4"><img src="docs/demo.gif" alt="Levflex Agent demo: asking who's on today, recording a cash payment with a Confirm card, undoing it, and asking about income" width="100%"></a>

**[▶ Watch the full demo with sound (1:08)](docs/levflex-agent-demo.mp4)**

</div>

<img src="docs/screens.png" alt="Five screens from the agent: the welcome screen, today's schedule, a payment card waiting for Confirm, the same card done with Undo, and this month's income by payment method" width="100%">

> **Proprietary software.** Copyright © 2026 WLT Ventures LLC d/b/a Levflex. All rights reserved. This repository is public for Hacksgiving judging only. No license is granted to use, copy, modify, run or share any of it. See [LICENSE](LICENSE).

## The problem

Most private gyms and personal trainers aren't software people. Gym software, ours included, is a maze of screens: payments in one place, attendance in another, reports somewhere else. Owners end up writing things on paper or texting themselves, then entering it all later, or never. The owner of the first gym on Levflex was dictating their daily takings to ChatGPT so they'd have something for their taxes.

**The agent does the clicking.** The owner talks to it the way they'd talk to a front-desk assistant, from their phone, between sessions.

## What it does

| | |
|---|---|
| 💬 **Answers from live data** | Today's (or any day's) schedule and who's booked, attendance, no-shows, income by payment method, a client's credits and visits, and clients who've stopped coming. |
| ✅ **Makes changes, only with Confirm** | Records cash, check, Zelle and Venmo payments, and marks attendance. Each change appears as a card. It runs once, is logged "via Levflex Assistant", and can be undone for 10 minutes. |
| 🧭 **Shows the way** | "How do I set up a 10-pack?" gets the steps from the help center and a button to the right page. |
| 🧠 **Remembers the gym** | "Remember that the 6am crew means the 6am bootcamp." Memories are stored in Levflex, where the owner can see and delete them. |
| 🎙️ **Listens** | Tap the mic and talk. The words land in the box to check before sending. |

## Hacksgiving requirements

| Requirement | How this project meets it |
|---|---|
| An agent that runs on Fly.io Sprites | The agent is a Node service on its own Sprite (`sprite-env services create … --http-port 8080`), served at the Sprite's URL. |
| Uses at least one connector | **Two:** the **Anthropic** connector for Claude, and a **Custom API** connector named `levflex` for the Levflex agent API. |
| Built during Hacksgiving week | Built Nov 23–29, 2026. See the commit history. |
| Link to code, demo, description | This repo, [the demo video](docs/levflex-agent-demo.mp4), and the summary at the top. |

## How it works

<img src="docs/architecture.png" alt="Architecture: the owner's phone talks to the agent on a Fly.io Sprite, which calls Claude through the Anthropic connector and the Levflex agent API through a Custom API connector" width="100%">

- **Its own Sprite.** Each gym's agent runs in its own isolated microVM. It sleeps when idle and wakes in about a second when the owner opens the page. Chat history lives on the Sprite's persistent disk.
- **No secrets on the Sprite.** The agent calls `https://api.sprites.dev/v1/gateway/…` and Fly's gateway attaches the credentials: the Anthropic API key for Claude, and a Levflex token that only works for that one gym. The agent finds both connectors itself from `GET /v1/gateway/list` ([`src/gateway.mjs`](src/gateway.mjs)).
- **Levflex enforces the rules, not the model.** The token acts as the gym owner who created it. Reads are scoped to that gym. Every write is a proposal that only runs after the owner presses Confirm. Refunds and deletions aren't exposed at all, so even text planted in the gym's data can't change anything without the owner.
- **One set of tools.** Levflex defines and runs the tools (schedule, clients, income, no-shows, lapsed clients, help search, page links, memory, and the two proposal tools). The agent fetches their definitions from `GET /api/agent/v1/tools`, so the two can't drift apart.
- **Fast and cheap.** Claude Sonnet 5.5 at low effort with prompt caching. In our tests a typical request cost about 1¢ and took 3–5 seconds.

## Also inside the Levflex dashboard

<img src="docs/console.png" alt="The Levflex Assistant panel open in the corner of the Levflex owner dashboard, showing a payment card with Confirm and Cancel" width="100%">

The same assistant ships inside Levflex as **Ask Levflex**, in the corner of every page of the owner's dashboard (Pro plan, in pilot). The Sprite agent and the dashboard share the same tools, Confirm cards and memory. *Screenshot from a test gym with sample data.*

## What's here

| Path | What it is |
|---|---|
| [`src/server.mjs`](src/server.mjs) | Web app and JSON API on the Sprite's URL, behind a passcode |
| [`src/agent.mjs`](src/agent.mjs) | The agent: system prompt, Claude tool loop, proposal cards, confirm, cancel and undo |
| [`src/gateway.mjs`](src/gateway.mjs) | Finds the Anthropic and Custom API connectors through the Sprites gateway |
| [`src/store.mjs`](src/store.mjs) | Conversations on the Sprite's disk |
| [`public/index.html`](public/index.html) | The phone-first chat page: cards, links, mic, memory |
| [`scripts/setup-sprite.sh`](scripts/setup-sprite.sh) | Creates the Sprite, installs the agent and runs it as a service |
| [`docs/`](docs) | README images and the demo video |

## How it's deployed

1. **Connectors.** In the Fly.io dashboard under **Sprites → Connectors**, add **Anthropic** (API key) and a **Custom API** named `levflex` (base URL `https://levflex.com`, a Levflex agent token, header auth with the `Bearer` prefix). Give both access to Sprites labeled `levflex-agent`.
2. **Sprite.** `scripts/setup-sprite.sh` creates the Sprite with that label, clones this repo onto it, installs dependencies, registers the agent as a Sprite service on port 8080, and makes the URL reachable (the passcode protects it):
   ```bash
   AGENT_PASSCODE='…' LEVFLEX_DASHBOARD_URL='https://yourgym.levflex.com' ./scripts/setup-sprite.sh
   ```
3. **Phone.** The owner opens the Sprite's URL, enters the passcode and adds it to their Home Screen.

Agent tokens are issued by Levflex staff while the assistant is in pilot.

## What's next

- **Morning briefing:** today's schedule, money owed and who's slipping, by email and later by text.
- **Workbench:** import a client list from another system's export, or from a photo of a paper sign-in sheet, using the Sprite as a scratch space.
- **Text and voice notes** over SMS.
- **The same tools in ChatGPT and Claude** via MCP.

## License

Proprietary. Copyright © 2026 WLT Ventures LLC d/b/a Levflex. All rights reserved. See [LICENSE](LICENSE).
