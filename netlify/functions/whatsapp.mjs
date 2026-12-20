// Netlify Function: WhatsApp Cloud API webhook at /webhook, and a protected leads list at /leads.
import Anthropic from "@anthropic-ai/sdk";
import { getStore } from "@netlify/blobs";
import knowledge from "../../src/knowledge.generated.mjs";
import { createApp } from "../../src/app.mjs";
import { buildSystemPrompt } from "../../src/bot.mjs";
import { createBlobStore } from "../../src/store.mjs";
import { createWhatsAppClient } from "../../src/whatsapp.mjs";

const env = (name) => Netlify.env.get(name) ?? process.env[name];

let app;
function getApp() {
  if (app) return app;
  const config = {
    verifyToken: env("WHATSAPP_VERIFY_TOKEN"),
    appSecret: env("META_APP_SECRET"),
    ownerWhatsApp: env("OWNER_WHATSAPP"),
    leadTemplate: env("LEAD_TEMPLATE_NAME"),
    leadTemplateLanguage: env("LEAD_TEMPLATE_LANGUAGE") ?? "he",
    adminToken: env("ADMIN_TOKEN"),
    effort: env("CLAUDE_EFFORT") ?? "low",
    // Netlify sets URL to the site's main address; the image is served from public/welcome.jpg
    welcomeImageUrl: env("WELCOME_IMAGE_URL") ?? (env("URL") ? `${env("URL")}/welcome.jpg` : undefined),
  };
  app = createApp({
    config,
    store: createBlobStore(getStore),
    whatsapp: createWhatsAppClient({
      phoneNumberId: env("WHATSAPP_PHONE_NUMBER_ID"),
      accessToken: env("WHATSAPP_ACCESS_TOKEN"),
      apiVersion: env("GRAPH_API_VERSION") ?? "v22.0",
    }),
    claude: new Anthropic({ apiKey: env("ANTHROPIC_API_KEY") }),
    systemPrompt: buildSystemPrompt(knowledge),
  });
  return app;
}

export default async (req, context) => {
  const { pathname } = new URL(req.url);
  if (pathname.startsWith("/leads")) return getApp().handleLeads(req);
  return getApp().handleWebhook(req, context);
};

export const config = { path: ["/webhook", "/leads"] };
