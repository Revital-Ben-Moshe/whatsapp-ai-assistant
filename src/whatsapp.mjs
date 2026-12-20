// WhatsApp Cloud API helpers: webhook signature check, message parsing, sending.
import { createHmac, timingSafeEqual } from "node:crypto";

const MAX_TEXT = 4000; // WhatsApp text messages are limited to 4096 characters

/** Meta signs every webhook POST with the app secret (X-Hub-Signature-256). */
export function verifySignature(rawBody, signatureHeader, appSecret) {
  if (!appSecret || !signatureHeader?.startsWith("sha256=")) return false;
  const expected = createHmac("sha256", appSecret).update(rawBody, "utf8").digest();
  const given = Buffer.from(signatureHeader.slice("sha256=".length), "hex");
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/** The GET handshake Meta sends once when the webhook is registered. */
export function verifyHandshake(url, verifyToken) {
  const mode = url.searchParams.get("hub.mode");
  const token = url.searchParams.get("hub.verify_token");
  const challenge = url.searchParams.get("hub.challenge");
  if (mode === "subscribe" && verifyToken && token === verifyToken && challenge) return challenge;
  return null;
}

/** Pull incoming customer messages out of a webhook payload (status updates are ignored). */
export function extractMessages(payload) {
  const out = [];
  for (const entry of payload?.entry ?? []) {
    for (const change of entry?.changes ?? []) {
      const value = change?.value ?? {};
      const names = new Map((value.contacts ?? []).map((c) => [c.wa_id, c.profile?.name ?? ""]));
      for (const m of value.messages ?? []) {
        if (!m?.id || !m?.from) continue;
        out.push({
          id: m.id,
          from: m.from,
          name: names.get(m.from) ?? "",
          type: m.type,
          text: m.type === "text" ? (m.text?.body ?? "") : m.type === "button" ? (m.button?.text ?? "") : m.type === "interactive" ? (m.interactive?.button_reply?.title ?? m.interactive?.list_reply?.title ?? "") : "",
          timestamp: Number(m.timestamp ?? 0),
        });
      }
    }
  }
  return out;
}

/** Split a long answer on paragraph boundaries so each piece fits one WhatsApp message. */
export function splitText(text, limit = MAX_TEXT) {
  const parts = [];
  let rest = text.trim();
  while (rest.length > limit) {
    let cut = rest.lastIndexOf("\n\n", limit);
    if (cut < limit / 2) cut = rest.lastIndexOf("\n", limit);
    if (cut < limit / 2) cut = rest.lastIndexOf(" ", limit);
    if (cut <= 0) cut = limit;
    parts.push(rest.slice(0, cut).trim());
    rest = rest.slice(cut).trim();
  }
  if (rest) parts.push(rest);
  return parts;
}

export function createWhatsAppClient({ phoneNumberId, accessToken, apiVersion = "v22.0", fetchImpl = fetch }) {
  const endpoint = `https://graph.facebook.com/${apiVersion}/${phoneNumberId}/messages`;

  async function post(body) {
    const res = await fetchImpl(endpoint, {
      method: "POST",
      headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({ messaging_product: "whatsapp", ...body }),
    });
    if (!res.ok) {
      const detail = await res.text().catch(() => "");
      throw new Error(`WhatsApp API ${res.status}: ${detail.slice(0, 300)}`);
    }
    return res.json();
  }

  return {
    async sendText(to, text) {
      for (const part of splitText(text)) {
        await post({ to, type: "text", text: { body: part, preview_url: true } });
      }
    },
    async sendImage(to, link, caption = "") {
      await post({ to, type: "image", image: caption ? { link, caption } : { link } });
    },
    async markRead(messageId) {
      await post({ status: "read", message_id: messageId });
    },
    async sendTemplate(to, name, language, params) {
      await post({
        to,
        type: "template",
        template: {
          name,
          language: { code: language },
          components: [{ type: "body", parameters: params.map((p) => ({ type: "text", text: String(p).slice(0, 1000) })) }],
        },
      });
    },
  };
}
