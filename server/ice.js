const STUN = [{ urls: 'stun:stun.cloudflare.com:3478' }];
const TTL = 24 * 60 * 60; // seconds

/**
 * Addresses browsers use to reach each other for voice. STUN alone covers most home and
 * mobile networks. With TURN_KEY_ID and TURN_KEY_TOKEN set, Cloudflare relays the rest.
 */
export function createIce({ keyId, keyToken, fetcher = fetch, now = Date.now } = {}) {
  let cached = null;
  let until = 0;
  return async function iceServers() {
    if (!keyId || !keyToken) return STUN;
    if (cached && now() < until) return cached;
    try {
      const res = await fetcher(`https://rtc.live.cloudflare.com/v1/turn/keys/${keyId}/credentials/generate-ice-servers`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${keyToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ ttl: TTL }),
        signal: AbortSignal.timeout(5000),
      });
      if (!res.ok) throw new Error(`status ${res.status}`);
      cached = (await res.json()).iceServers;
      until = now() + (TTL / 2) * 1000;
      return cached;
    } catch (e) {
      console.error('Voice relay unavailable:', e.message);
      return STUN;
    }
  };
}
