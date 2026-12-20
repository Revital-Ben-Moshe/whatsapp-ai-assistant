// Simulated WhatsApp webhooks against a fake Claude and a fake WhatsApp API. No network, no keys.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { createApp } from "../src/app.mjs";
import { createMemoryStore } from "../src/store.mjs";
import { extractMessages, splitText, verifySignature } from "../src/whatsapp.mjs";

const SECRET = "test-app-secret";
const config = {
  verifyToken: "verify-me",
  appSecret: SECRET,
  adminToken: "admin-token",
  ownerWhatsApp: "972500000000",
  leadTemplate: "new_lead",
};

function payload(text, { id = "wamid.1", from = "972541112233", name = "Dana" } = {}) {
  return {
    object: "whatsapp_business_account",
    entry: [{
      id: "WABA",
      changes: [{
        field: "messages",
        value: {
          messaging_product: "whatsapp",
          metadata: { phone_number_id: "123" },
          contacts: [{ wa_id: from, profile: { name } }],
          messages: [{ id, from, timestamp: "1766200000", type: "text", text: { body: text } }],
        },
      }],
    }],
  };
}

function signedRequest(body, secret = SECRET) {
  const raw = JSON.stringify(body);
  const sig = "sha256=" + createHmac("sha256", secret).update(raw).digest("hex");
  return new Request("https://bot.example/webhook", {
    method: "POST",
    headers: { "content-type": "application/json", "x-hub-signature-256": sig },
    body: raw,
  });
}

function fakeWhatsApp() {
  const sent = [];
  return {
    sent,
    async sendText(to, text) { sent.push({ kind: "text", to, text }); },
    async markRead(id) { sent.push({ kind: "read", id }); },
    async sendImage(to, link) { sent.push({ kind: "image", to, link }); },
    async sendTemplate(to, name, lang, params) { sent.push({ kind: "template", to, name, params }); },
  };
}

/** A fake Anthropic client that plays back scripted responses and records requests. */
function fakeClaude(responses) {
  const requests = [];
  return {
    requests,
    beta: {
      messages: {
        async create(params) {
          requests.push(structuredClone(params));
          const next = responses.shift();
          if (!next) throw new Error("no scripted response left");
          return next;
        },
      },
    },
  };
}

const text = (t) => ({ stop_reason: "end_turn", content: [{ type: "thinking", thinking: "", signature: "sig" }, { type: "text", text: t }] });

function makeApp(claude, extra = {}) {
  const store = createMemoryStore();
  const whatsapp = fakeWhatsApp();
  const app = createApp({ config, store, whatsapp, claude, systemPrompt: "SYSTEM", log: { warn() {}, error() {} }, ...extra });
  return { app, store, whatsapp };
}

test("handshake returns the challenge only with the right token", async () => {
  const { app } = makeApp(fakeClaude([]));
  const ok = await app.handleWebhook(new Request("https://bot.example/webhook?hub.mode=subscribe&hub.verify_token=verify-me&hub.challenge=42"));
  assert.equal(ok.status, 200);
  assert.equal(await ok.text(), "42");
  const bad = await app.handleWebhook(new Request("https://bot.example/webhook?hub.mode=subscribe&hub.verify_token=wrong&hub.challenge=42"));
  assert.equal(bad.status, 403);
});

test("rejects a webhook with a wrong signature and never calls Claude", async () => {
  const claude = fakeClaude([text("hi")]);
  const { app, whatsapp } = makeApp(claude);
  const res = await app.handleWebhook(signedRequest(payload("שלום"), "someone-else"));
  assert.equal(res.status, 401);
  assert.equal(claude.requests.length, 0);
  assert.equal(whatsapp.sent.length, 0);
});

test("answers a text message and keeps the conversation", async () => {
  const claude = fakeClaude([text("שלום! במה העסק שלכם עוסק?"), text("מעולה, הנה פרויקט דומה")]);
  const { app, store, whatsapp } = makeApp(claude);

  assert.equal((await app.handleWebhook(signedRequest(payload("היי, יש לי משרד רואי חשבון")))).status, 200);
  assert.deepEqual(whatsapp.sent.filter((s) => s.kind === "text").map((s) => s.text), ["שלום! במה העסק שלכם עוסק?"]);
  assert.match(claude.requests[0].messages[0].content, /WhatsApp profile name: Dana/);
  assert.equal(claude.requests[0].model, "claude-opus-5-5");
  assert.equal(claude.requests[0].fallbacks, "default");

  await app.handleWebhook(signedRequest(payload("מסמכים מגיעים במייל", { id: "wamid.2" })));
  const second = claude.requests[1].messages;
  assert.equal(second.length, 3, "user, assistant, user");
  assert.equal(second[1].content[0].type, "thinking", "assistant turn is replayed unchanged");
  assert.equal(store.conversations.get("972541112233").messages.length, 4);
});

test("a duplicate delivery of the same message is answered once", async () => {
  const claude = fakeClaude([text("תשובה")]);
  const { app, whatsapp } = makeApp(claude);
  await app.handleWebhook(signedRequest(payload("שאלה")));
  await app.handleWebhook(signedRequest(payload("שאלה")));
  assert.equal(claude.requests.length, 1);
  assert.equal(whatsapp.sent.filter((s) => s.kind === "text").length, 1);
});

test("save_lead stores the lead, notifies the owner and returns a tool result", async () => {
  const lead = { name: "דנה", business: "משרד רו\"ח", need: "קליטת חשבוניות מהמייל", preferred_time: "מחר בבוקר", handoff: false, summary: "מעוניינת בשיחת היכרות" };
  const claude = fakeClaude([
    { stop_reason: "tool_use", content: [{ type: "text", text: "רושם את הפרטים" }, { type: "tool_use", id: "tu_1", name: "save_lead", input: lead }] },
    text("רשמתי! רויטל תיצור קשר מחר בבוקר."),
  ]);
  const { app, store, whatsapp } = makeApp(claude);
  await app.handleWebhook(signedRequest(payload("אשמח לשיחה מחר בבוקר")));

  assert.equal(store.leads.length, 1);
  assert.equal(store.leads[0].phone, "972541112233");
  const template = whatsapp.sent.find((s) => s.kind === "template");
  assert.equal(template.to, "972500000000");
  assert.deepEqual(template.params.slice(0, 3), ["ליד חדש", "דנה", "+972541112233"]);
  const toolResult = claude.requests[1].messages.at(-1).content[0];
  assert.equal(toolResult.type, "tool_result");
  assert.equal(toolResult.tool_use_id, "tu_1");
  assert.equal(whatsapp.sent.filter((s) => s.kind === "text").at(-1).text, "רשמתי! רויטל תיצור קשר מחר בבוקר.");
});

test("a refusal or an API error gets a polite fallback, not silence", async () => {
  const refused = makeApp(fakeClaude([{ stop_reason: "refusal", content: [] }]));
  await refused.app.handleWebhook(signedRequest(payload("...")));
  assert.match(refused.whatsapp.sent.at(-1).text, /רויטל תחזור/);

  const failing = makeApp({ beta: { messages: { create: async () => { throw new Error("overloaded"); } } } });
  await failing.app.handleWebhook(signedRequest(payload("...")));
  assert.match(failing.whatsapp.sent.at(-1).text, /רויטל תחזור/);
});

test("a voice or image message gets a text-only notice without calling Claude", async () => {
  const claude = fakeClaude([]);
  const { app, whatsapp } = makeApp(claude);
  const body = payload("");
  body.entry[0].changes[0].value.messages[0] = { id: "wamid.9", from: "972541112233", timestamp: "1", type: "audio", audio: { id: "a" } };
  await app.handleWebhook(signedRequest(body));
  assert.equal(claude.requests.length, 0);
  assert.match(whatsapp.sent.at(-1).text, /טקסט/);
});

test("after a day of silence a new conversation starts", async () => {
  let clock = 1_000_000;
  const claude = fakeClaude([text("א"), text("ב")]);
  const { app } = makeApp(claude, { now: () => clock });
  await app.handleWebhook(signedRequest(payload("ראשון")));
  clock += 25 * 60 * 60 * 1000;
  await app.handleWebhook(signedRequest(payload("שני", { id: "wamid.2" })));
  assert.equal(claude.requests[1].messages.length, 1);
});

test("leads endpoint requires the admin token", async () => {
  const { app } = makeApp(fakeClaude([]));
  assert.equal((await app.handleLeads(new Request("https://bot.example/leads"))).status, 401);
  const ok = await app.handleLeads(new Request("https://bot.example/leads", { headers: { authorization: "Bearer admin-token" } }));
  assert.equal(ok.status, 200);
  assert.deepEqual(await ok.json(), []);
});

test("helpers: signature, parsing, long text splitting", () => {
  const raw = '{"a":1}';
  const sig = "sha256=" + createHmac("sha256", "s").update(raw).digest("hex");
  assert.equal(verifySignature(raw, sig, "s"), true);
  assert.equal(verifySignature(raw, sig, "other"), false);
  assert.equal(verifySignature(raw, undefined, "s"), false);

  const msgs = extractMessages(payload("hello"));
  assert.equal(msgs[0].text, "hello");
  assert.equal(msgs[0].name, "Dana");
  assert.deepEqual(extractMessages({ entry: [{ changes: [{ value: { statuses: [{ id: "x" }] } }] }] }), []);

  const long = ("פסקה ארוכה ".repeat(300) + "\n\n").repeat(3);
  const parts = splitText(long);
  assert.ok(parts.length > 1);
  assert.ok(parts.every((p) => p.length <= 4000));
});

test("the welcome image is sent once, before the first answer only", async () => {
  const claude = fakeClaude([text("שלום!"), text("המשך")]);
  const { app, whatsapp } = makeApp(claude, { config: { ...config, welcomeImageUrl: "https://bot.example/welcome.jpg" } });
  await app.handleWebhook(signedRequest(payload("היי")));
  await app.handleWebhook(signedRequest(payload("עוד שאלה", { id: "wamid.2" })));
  const out = whatsapp.sent.filter((s) => s.kind !== "read").map((s) => s.kind);
  assert.deepEqual(out, ["image", "text", "text"]);
  assert.equal(whatsapp.sent.find((s) => s.kind === "image").link, "https://bot.example/welcome.jpg");
});
