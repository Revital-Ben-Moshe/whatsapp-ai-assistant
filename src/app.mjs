// Webhook application, independent of the hosting platform so it can be tested with fakes.
import { extractMessages, verifyHandshake, verifySignature } from "./whatsapp.mjs";
import { FALLBACK_REPLY, runTurn } from "./bot.mjs";

const CONVERSATION_IDLE_MS = 24 * 60 * 60 * 1000; // a new conversation after a day of silence
const MAX_STORED_MESSAGES = 60; // start fresh rather than trimming a long history

const NON_TEXT_REPLY =
  "תודה! כרגע אני קורא רק הודעות טקסט ✍️\nאפשר לכתוב לי במילים מה תרצו לשאול?";

/**
 * deps: { config, store, whatsapp, claude, systemPrompt, log, now }
 * store: getConversation, setConversation, claimMessage (dedupe), saveLead, listLeads
 */
export function createApp(deps) {
  const { config, store, whatsapp, claude, systemPrompt } = deps;
  const log = deps.log ?? console;
  const now = deps.now ?? (() => Date.now());

  async function notifyOwner(lead, from) {
    if (!config.ownerWhatsApp || !config.leadTemplate) return;
    const label = lead.handoff ? "דרוש מענה אישי" : "ליד חדש";
    await whatsapp.sendTemplate(config.ownerWhatsApp, config.leadTemplate, config.leadTemplateLanguage ?? "he", [
      label,
      lead.name || "ללא שם",
      `+${from}`,
      lead.summary || lead.need,
    ]);
  }

  async function handleMessage(msg) {
    // Meta may deliver the same webhook more than once.
    if (!(await store.claimMessage(msg.id))) return;
    await whatsapp.markRead(msg.id).catch((e) => log.warn("markRead failed", e.message));

    if (!msg.text.trim()) {
      await whatsapp.sendText(msg.from, NON_TEXT_REPLY);
      return;
    }

    const saved = await store.getConversation(msg.from);
    const fresh =
      !saved || now() - saved.updatedAt > CONVERSATION_IDLE_MS || saved.messages.length > MAX_STORED_MESSAGES;
    const history = fresh ? [] : saved.messages;
    const userText = fresh && msg.name ? `[WhatsApp profile name: ${msg.name}]\n${msg.text}` : msg.text;

    let result;
    try {
      result = await runTurn({
        client: claude,
        systemPrompt,
        messages: history,
        userText,
        effort: config.effort,
        onLead: async (lead) => {
          const record = { ...lead, phone: msg.from, profileName: msg.name, createdAt: new Date(now()).toISOString() };
          await store.saveLead(record);
          await notifyOwner(lead, msg.from).catch((e) => log.warn("owner notification failed", e.message));
        },
      });
    } catch (err) {
      log.error("Claude request failed", err.message);
      await whatsapp.sendText(msg.from, FALLBACK_REPLY);
      return;
    }

    await store.setConversation(msg.from, { messages: result.messages, updatedAt: now() });
    // First contact ever: show the business at a glance before the answer.
    if (!saved && config.welcomeImageUrl) {
      await whatsapp.sendImage(msg.from, config.welcomeImageUrl).catch((e) => log.warn("welcome image failed", e.message));
    }
    await whatsapp.sendText(msg.from, result.reply);
  }

  async function handleWebhook(req, context) {
    const url = new URL(req.url);

    if (req.method === "GET") {
      const challenge = verifyHandshake(url, config.verifyToken);
      return challenge ? new Response(challenge, { status: 200 }) : new Response("Forbidden", { status: 403 });
    }
    if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });

    const raw = await req.text();
    if (!verifySignature(raw, req.headers.get("x-hub-signature-256"), config.appSecret)) {
      return new Response("Invalid signature", { status: 401 });
    }

    let payload;
    try {
      payload = JSON.parse(raw);
    } catch {
      return new Response("Bad request", { status: 400 });
    }

    // Answer Meta at once and keep working in the background, so slow replies are not retried.
    const work = (async () => {
      for (const msg of extractMessages(payload)) {
        try {
          await handleMessage(msg);
        } catch (err) {
          log.error("message handling failed", err.message);
        }
      }
    })();
    if (context?.waitUntil) context.waitUntil(work);
    else await work;

    return new Response("OK", { status: 200 });
  }

  async function handleLeads(req) {
    const auth = req.headers.get("authorization") ?? "";
    if (!config.adminToken || auth !== `Bearer ${config.adminToken}`) {
      return new Response("Unauthorized", { status: 401 });
    }
    const leads = await store.listLeads();
    return Response.json(leads, { headers: { "Cache-Control": "no-store" } });
  }

  return { handleWebhook, handleLeads, handleMessage };
}
