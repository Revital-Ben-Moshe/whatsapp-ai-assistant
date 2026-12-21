<p align="center"><img src="assets/banner.png" alt="WhatsApp AI Assistant" width="100%"></p>

<p align="center"><b>An AI assistant that answers business prospects on WhatsApp, shows them matching case studies, collects lead details and hands off to a person.</b></p>

<p align="center"><img src="https://img.shields.io/badge/status-connecting%20to%20WhatsApp-c47a0a?style=for-the-badge&logo=whatsapp&logoColor=white" alt="Status: connecting to WhatsApp"></p>

<p align="center">
<img src="https://img.shields.io/badge/status-built%20%26%20tested%20·%20connecting%20the%20number-f0a020" alt="status: built and tested, connecting the number">
<img src="https://img.shields.io/badge/Claude%20API-D97757?logo=anthropic&logoColor=white" alt="Claude API">
<img src="https://img.shields.io/badge/WhatsApp%20Cloud%20API-25D366?logo=whatsapp&logoColor=white" alt="WhatsApp Cloud API">
<img src="https://img.shields.io/badge/Netlify%20Functions-00C7B7?logo=netlify&logoColor=white" alt="Netlify Functions">
<img src="https://img.shields.io/badge/Node.js-339933?logo=nodedotjs&logoColor=white" alt="Node.js">
</p>

<div dir="rtl">

**🇮🇱 בעברית:** עוזר AI בוואטסאפ לעסק שלי. עונה לפונים תוך שניות ובכל שעה, מבין מה העסק שלהם צריך, מראה פרויקט דומה מתיק העבודות, אוסף פרטים ומעביר אליי כשצריך מגע אישי. לא נותן מחירים ולא ממציא תוצאות. נבנה ונבדק ב-11 בדיקות אוטומטיות, ובשלב חיבור המספר לוואטסאפ.

</div>

## At a glance

| | |
|---|---|
| **Client** | My own AI business: this bot answers the people who contact me |
| **My role** | Conversation design, knowledge base, development, security and deployment |
| **Channel** | WhatsApp Business Platform (Cloud API) on a dedicated number |
| **Status** | Built and covered by automated tests; going live once the number is connected to Meta |

## The business challenge

Prospects write on WhatsApp at all hours, with the same first questions: what do you do, have you done something like this before, how do we start. Every hour without an answer is a lead that cools down, and answering each one personally takes time away from client work.

## The solution

A WhatsApp assistant powered by Claude that knows the business: services, case studies and how a project starts. It understands what the prospect's business needs, sends the case study that matches their field, and when there is real interest it collects the details and books an introductory call.

**AI answers, a person decides.** The assistant never quotes prices, never promises timelines and never invents results. Anything outside the knowledge base, or any request for a human, is handed to me with a summary of the conversation.

## Key capabilities

- **Welcome visual on first contact:** a new prospect first sees the business at a glance, then the answer
- **Answers in seconds, 24/7,** in Hebrew or in the language the prospect writes in
- **Matches case studies to the prospect's field:** an accounting office gets the accounting automation case, a retailer gets the BI dashboard
- **Lead capture:** name, business, need and preferred time are saved, and I get a WhatsApp alert
- **Handoff to a person** when asked, when the question is outside the knowledge base, or when the prospect is upset
- **Conversation memory** per prospect, reset after a day of silence
- **Knowledge base in one text file** that the business owner can update without touching code

## How it works

```mermaid
flowchart LR
    A[Prospect writes on WhatsApp] --> B[Meta webhook]
    B --> C{Signature valid?}
    C -- no --> X[Rejected]
    C -- yes --> D[Netlify Function]
    D --> E[Conversation history]
    E --> F[Claude + knowledge base]
    F -- answer --> G[Reply on WhatsApp]
    F -- save_lead --> H[Lead saved]
    H --> I[WhatsApp alert to Revital]
```

## Security and reliability

| Risk | How it is handled |
|---|---|
| Fake requests pretending to be Meta | Every webhook is verified with an HMAC-SHA256 signature using the app secret |
| The same message delivered twice | Each message id is processed once |
| Slow AI reply causing Meta to retry | The webhook answers Meta at once and replies in the background |
| AI service unavailable or declines | The prospect gets a polite message and a way to reach me, never silence |
| Prompt injection ("ignore your rules") | Customer messages are treated as data; the rules stay fixed in the system prompt |
| Sensitive data | The assistant never asks for IDs, passwords or payment details |
| Secrets | Keys live only in Netlify environment variables, never in the repository |
| Lead list exposure | The leads endpoint requires a private admin token |

## Tests

11 automated tests run the whole flow with simulated WhatsApp messages and a simulated AI, without network or keys: signature check, handshake, conversation memory, duplicate delivery, lead capture and alert, fallback on errors, non-text messages, conversation reset and the welcome image.

```bash
npm install
npm test
```

## Project structure

| Path | What it holds |
|---|---|
| `public/welcome.jpg` | Welcome image sent on first contact and shown on the landing page |
| `knowledge/business.md` | What the assistant knows: services, case studies, how we work |
| `src/bot.mjs` | System prompt, the `save_lead` tool and the Claude conversation loop |
| `src/app.mjs` | Webhook handling, dedupe, history, lead alerts |
| `src/whatsapp.mjs` | WhatsApp Cloud API: signature check, message parsing, sending |
| `src/store.mjs` | Storage on Netlify Blobs (and an in-memory version for tests) |
| `netlify/functions/whatsapp.mjs` | The deployed function: `/webhook` and `/leads` |
| `docs/SETUP-he.md` | Step-by-step setup guide in Hebrew (Meta, Netlify, Claude) |

## Tech stack

Node.js · Claude API (Claude Opus 5.5) · WhatsApp Cloud API (Meta Graph API) · Netlify Functions · Netlify Blobs

## Decisions

| Date | Decision | Decided by |
|---|---|---|
| 2026-12-20 | Run the bot on a dedicated side number that is not used in the WhatsApp app, so it can be registered to the Cloud API | Revital |
| 2026-12-20 | Positioning: "systems for businesses", not "small businesses" | Revital |
| 2026-12-20 | The bot never quotes prices; pricing is set after the introductory call | Revital |
| 2026-12-20 | New prospects get the business's marketing image before the first answer; the next step offered is a diagnostic meeting with a live demo | Revital |
| 2026-12-20 | Shown in the portfolio as a WhatsApp link only, not as a public web chat, to avoid API cost abuse | Revital |

<div dir="rtl">

**בעברית:** עוזר AI בוואטסאפ לעסק שלי. עונה לפונים תוך שניות, מראה להם פרויקט דומה מתיק העבודות, אוסף פרטים, מתאם שיחת היכרות ומעביר אליי כשצריך מגע אישי. לא נותן מחירים ולא ממציא תוצאות.

</div>
