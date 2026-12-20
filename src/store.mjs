// Conversation, dedupe and lead storage on Netlify Blobs (an in-memory version for tests).

export function createBlobStore(getStore) {
  const conversations = getStore({ name: "conversations", consistency: "strong" });
  const seen = getStore({ name: "seen-messages", consistency: "strong" });
  const leads = getStore({ name: "leads", consistency: "strong" });

  return {
    async getConversation(phone) {
      return (await conversations.get(phone, { type: "json" })) ?? null;
    },
    async setConversation(phone, value) {
      await conversations.setJSON(phone, value);
    },
    async claimMessage(id) {
      const { modified } = await seen.set(id, "1", { onlyIfNew: true });
      return modified;
    },
    async saveLead(lead) {
      const key = `${lead.createdAt}_${lead.phone}`;
      await leads.setJSON(key, lead);
    },
    async listLeads() {
      const { blobs } = await leads.list();
      const all = await Promise.all(blobs.map((b) => leads.get(b.key, { type: "json" })));
      return all.filter(Boolean).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    },
  };
}

export function createMemoryStore() {
  const conversations = new Map();
  const seen = new Set();
  const leads = [];
  return {
    conversations,
    leads,
    async getConversation(phone) {
      return conversations.get(phone) ?? null;
    },
    async setConversation(phone, value) {
      conversations.set(phone, structuredClone(value));
    },
    async claimMessage(id) {
      if (seen.has(id)) return false;
      seen.add(id);
      return true;
    },
    async saveLead(lead) {
      leads.push(lead);
    },
    async listLeads() {
      return [...leads];
    },
  };
}
