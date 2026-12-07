/**
 * Vercel KV configuration: the one place that answers "is KV
 * configured?" for the server. The URL and token travel together
 * everywhere (they are the pair Vercel injects when a KV store is
 * linked to the project), so they are read together here, trimmed,
 * and returned as one value or not at all.
 */

/** The Vercel KV connection pair: endpoint URL plus REST token. */
export type KvConfig = {
  url: string;
  token: string;
};

/**
 * Read the KV configuration from the environment: KV_REST_API_URL plus
 * KV_REST_API_TOKEN, trimmed, both present — or undefined when KV is
 * not configured. This only answers "configured or not"; each caller
 * decides what unconfigured means (the proof factory throws, the OAuth
 * selector falls back to memory, the store selector falls back to the
 * file or memory store).
 */
export function readKvConfig(env: NodeJS.ProcessEnv = process.env): KvConfig | undefined {
  const url = env.KV_REST_API_URL?.trim();
  const token = env.KV_REST_API_TOKEN?.trim();
  if (!url || !token) return undefined;
  return {url, token};
}
