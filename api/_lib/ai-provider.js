'use strict';
/**
 * Satu-satunya pintu ke Google Gemini API (SDK resmi @google/genai).
 * Kunci dibaca dari GEMINI_API_KEY dan hanya ada di server.
 */
const ATTEMPT_TIMEOUT_MS = 10000;
const TOTAL_BUDGET_MS = 25000;   // di bawah batas klien (28 dtk) dan maxDuration Vercel (30 dtk)
const MAX_ATTEMPTS = 3;
const BASE_DELAY_MS = 800;
const RETRYABLE = new Set([408, 429, 500, 502, 503, 504]);

let client = null;
let sleep = (ms) => new Promise((r) => setTimeout(r, ms));

class AIError extends Error {
  constructor(code, status) { super(code); this.name = 'AIError'; this.code = code; this.status = status; }
}

function getClient() {
  if (client) return client;
  const apiKey = String(process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) throw new AIError('config', 503);
  const { GoogleGenAI } = require('@google/genai');
  client = new GoogleGenAI({ apiKey });
  return client;
}

function toAIError(e) {
  if (e instanceof AIError) return e;
  const status = Number(e && e.status) || 0;
  if (status === 429) return new AIError('rate_limit', 429);
  if (status === 408 || status === 504 || (e && (e.name === 'AbortError' || e.name === 'TimeoutError'))) return new AIError('timeout', 504);
  const err = new AIError('upstream', 502);
  err.upstreamStatus = status;
  return err;
}

const isRetryable = (e) => {
  if (e instanceof AIError) return false;
  const status = Number(e && e.status) || 0;
  return status ? RETRYABLE.has(status) : true; // tanpa status = gangguan jaringan/timeout
};

const BLOCKED = new Set(['SAFETY', 'RECITATION', 'BLOCKLIST', 'PROHIBITED_CONTENT', 'SPII']);

function readReply(res, maxChars) {
  const reason = res && res.candidates && res.candidates[0] && res.candidates[0].finishReason;
  if (BLOCKED.has(reason)) throw new AIError('blocked', 502);
  const text = res && typeof res.text === 'string' ? res.text.trim() : '';
  if (!text) throw new AIError('empty', 502);
  return text.slice(0, maxChars);
}

/** contents: [{ role: 'user'|'model', parts: [{ text }] }], diakhiri giliran user. */
async function generate(agent, contents) {
  const ai = getClient();
  const deadline = Date.now() + TOTAL_BUDGET_MS;
  const model = String(process.env.GEMINI_MODEL || '').trim() || agent.model;

  for (let attempt = 1; ; attempt++) {
    const timeout = Math.min(ATTEMPT_TIMEOUT_MS, deadline - Date.now());
    try {
      const res = await ai.models.generateContent({
        model,
        contents,
        config: {
          systemInstruction: agent.systemInstruction,
          maxOutputTokens: agent.maxOutputTokens,
          abortSignal: AbortSignal.timeout(timeout)
        }
      });
      return readReply(res, agent.maxReplyChars);
    } catch (e) {
      const delay = BASE_DELAY_MS * 2 ** (attempt - 1) + Math.floor(Math.random() * 250);
      if (attempt >= MAX_ATTEMPTS || !isRetryable(e) || Date.now() + delay + 2000 > deadline) throw toAIError(e);
      await sleep(delay);
    }
  }
}

module.exports = {
  generate, AIError,
  /* hanya untuk pengujian */
  _setClient: (c) => { client = c; },
  _setSleep: (f) => { sleep = f; }
};
