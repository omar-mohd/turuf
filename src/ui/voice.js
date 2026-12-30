const HEARD = 0.015; // level above which someone counts as speaking
const SETTINGS = { echoCancellation: true, noiseSuppression: true, autoGainControl: true };

const micProblem = (e) => {
  if (e?.name === 'NotAllowedError') return 'The microphone is blocked. Allow it for this site in your browser settings, then tap the mic again.';
  if (e?.name === 'NotFoundError') return 'No microphone was found.';
  return 'The microphone could not start. Another app may be using it.';
};

/**
 * Live voice for one table. Sound goes straight from browser to browser, never through the
 * game server and never recorded. A pair connects only once either of them turns a mic on.
 * In each pair the lower voice id makes the offer, so the two never collide.
 */
export class Voice {
  constructor({ ask, onChange }) {
    this.ask = ask;
    this.onChange = onChange;
    this.links = new Map(); // voice id -> link
    this.me = null;
    this.track = null;
    this.muted = new Set(); // seat names silenced on this device
    this.speaking = new Set(); // voice ids, and 'me'
    this.lastHeard = new Map();
    this.problem = '';
    this.meter = setInterval(() => this.measure(), 200);
    this.unlock = () => this.links.forEach((l) => l.audio.paused && l.audio.srcObject && this.sound(l));
    document.addEventListener('pointerdown', this.unlock);
    // Browsers drop the screen lock when the player switches apps.
    this.returned = () => { if (this.track && document.visibilityState === 'visible') this.keepAwake(); };
    document.addEventListener('visibilitychange', this.returned);
  }

  tell() { this.onChange({ on: Boolean(this.track), speaking: new Set(this.speaking), muted: new Set(this.muted), problem: this.problem }); }

  // ---- who is here

  update(seats, you) {
    const me = seats[you]?.voice ?? null;
    if (me !== this.me) { // new connection to the server: rebuild every link
      this.links.forEach((l) => this.drop(l));
      this.me = me;
    }
    if (!me) return;
    if (this.track && !seats[you].mic && !this.announcing) this.announce(true);
    const others = seats.filter((s, i) => s?.voice && i !== you);
    for (const link of [...this.links.values()]) if (!others.some((s) => s.voice === link.id)) this.drop(link);
    for (const s of others) {
      if ((s.mic || this.track) && me < s.voice && !this.links.has(s.voice)) this.offer(this.link(s.voice));
      const link = this.links.get(s.voice);
      if (link) { link.name = s.name; link.audio.muted = this.muted.has(s.name); }
    }
  }

  async announce(on) {
    this.announcing = true;
    await this.ask('mic', { on });
    this.announcing = false;
  }

  // ---- links to other browsers

  link(id) {
    const audio = document.createElement('audio');
    audio.autoplay = true;
    audio.setAttribute('playsinline', '');
    document.body.append(audio);
    const link = { id, audio, tries: 0, early: [], queue: Promise.resolve(), closed: false };
    link.ready = this.ask('ice').then((r) => {
      if (link.closed) return;
      const pc = new RTCPeerConnection({ iceServers: r.iceServers ?? [] });
      link.pc = pc;
      pc.onicecandidate = ({ candidate }) => candidate && this.ask('signal', { to: id, data: { candidate: candidate.toJSON() } });
      pc.ontrack = ({ track }) => { audio.srcObject = new MediaStream([track]); this.sound(link); };
      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'connected') { link.tries = 0; this.setProblem(''); }
        if (pc.connectionState === 'failed') this.retry(link);
      };
    });
    this.links.set(id, link);
    return link;
  }

  /** Runs one step at a time per link, so messages are handled in the order they came. */
  step(link, work) {
    link.queue = link.queue.then(() => link.ready).then(() => (link.closed ? undefined : work(link.pc)))
      .catch((e) => console.warn('Voice link:', e.message));
    return link.queue;
  }

  offer(link, options) {
    return this.step(link, async (pc) => {
      if (!pc.getTransceivers().length) {
        const line = pc.addTransceiver('audio', { direction: 'sendrecv' });
        await line.sender.replaceTrack(this.track);
      }
      await pc.setLocalDescription(await pc.createOffer(options));
      await this.ask('signal', { to: link.id, data: { description: pc.localDescription.toJSON() } });
    });
  }

  receive({ from, data }) {
    const link = this.links.get(from) ?? this.link(from);
    this.step(link, async (pc) => {
      if (data.candidate) {
        if (pc.remoteDescription) await pc.addIceCandidate(data.candidate);
        else link.early.push(data.candidate);
        return;
      }
      await pc.setRemoteDescription(data.description);
      for (const c of link.early.splice(0)) await pc.addIceCandidate(c);
      if (data.description.type !== 'offer') return;
      const [line] = pc.getTransceivers();
      line.direction = 'sendrecv';
      await line.sender.replaceTrack(this.track);
      await pc.setLocalDescription(await pc.createAnswer());
      await this.ask('signal', { to: from, data: { description: pc.localDescription.toJSON() } });
    });
  }

  retry(link) {
    if (link.tries++ >= 3) { this.setProblem(`Voice can't reach ${link.name ?? 'a player'} on this network.`); return; }
    if (this.me < link.id) setTimeout(() => !link.closed && this.offer(link, { iceRestart: true }), 1000 * link.tries);
  }

  sound(link) { link.audio.play().catch(() => { /* waits for the next tap, see unlock */ }); }

  drop(link) {
    link.closed = true;
    link.pc?.close();
    link.audio.remove();
    this.links.delete(link.id);
    this.speaking.delete(link.id);
  }

  // ---- this player's microphone

  async toggle() {
    if (this.busy) return;
    this.busy = true;
    this.problem = '';
    if (this.track) await this.stop();
    else await this.start();
    this.busy = false;
    this.tell();
  }

  async start() {
    if (!navigator.mediaDevices?.getUserMedia) { this.problem = 'Voice needs a secure (https) address.'; return; }
    // Made during the tap itself: phones keep audio made later switched off.
    let context = null;
    try { context = new AudioContext(); context.resume(); } catch { /* only the speaking sign needs it */ }
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: SETTINGS }); } catch (e) { context?.close(); this.problem = micProblem(e); return; }
    [this.track] = stream.getAudioTracks();
    if (this.dead) { context?.close(); this.track.stop(); return; }
    this.track.onended = () => { this.stop(); this.problem = 'The microphone was turned off.'; this.tell(); };
    this.listen(context, stream);
    this.keepAwake();
    await this.useTrack();
    await this.announce(true);
  }

  async stop() {
    if (this.track) { this.track.onended = null; this.track.stop(); this.track = null; }
    this.context?.close();
    this.context = null;
    this.awake?.release().catch(() => {});
    this.awake = null;
    this.speaking.delete('me');
    await Promise.all([this.useTrack(), this.announce(false)]);
  }

  useTrack() {
    return Promise.all([...this.links.values()].map((l) => this.step(l, (pc) => pc.getTransceivers()[0]?.sender.replaceTrack(this.track))));
  }

  /** A locked phone cuts the mic off, so keep the screen on while it is in use. */
  async keepAwake() {
    try { this.awake = await navigator.wakeLock?.request('screen'); } catch { /* optional */ }
  }

  listen(context, stream) {
    try {
      this.context = context;
      this.analyser = context.createAnalyser();
      this.analyser.fftSize = 8192; // about the time between two checks
      this.context.createMediaStreamSource(stream).connect(this.analyser);
      this.samples = new Float32Array(this.analyser.fftSize);
    } catch { this.context = null; }
  }

  // ---- signs on screen

  measure() {
    const now = new Set();
    if (this.context && this.track) {
      this.analyser.getFloatTimeDomainData(this.samples);
      if (Math.sqrt(this.samples.reduce((sum, x) => sum + x * x, 0) / this.samples.length) > HEARD) now.add('me');
    }
    for (const l of this.links.values()) {
      const source = l.pc?.getReceivers()[0]?.getSynchronizationSources?.()[0];
      if (source && performance.timeOrigin + performance.now() - source.timestamp < 1000 && source.audioLevel > HEARD) now.add(l.id);
    }
    // Hold the sign briefly, so it doesn't flicker between words.
    now.forEach((id) => this.lastHeard.set(id, Date.now()));
    for (const [id, t] of this.lastHeard) {
      const present = id === 'me' ? this.track : this.links.has(id);
      if (present && Date.now() - t < 500) now.add(id); else this.lastHeard.delete(id);
    }
    if (now.size !== this.speaking.size || [...now].some((id) => !this.speaking.has(id))) { this.speaking = now; this.tell(); }
  }

  setProblem(text) { if (text !== this.problem) { this.problem = text; this.tell(); } }

  toggleMuted(name) {
    this.muted.has(name) ? this.muted.delete(name) : this.muted.add(name);
    this.links.forEach((l) => { l.audio.muted = this.muted.has(l.name); });
    this.tell();
  }

  close() {
    this.dead = true;
    clearInterval(this.meter);
    document.removeEventListener('pointerdown', this.unlock);
    document.removeEventListener('visibilitychange', this.returned);
    this.links.forEach((l) => this.drop(l));
    if (this.track) { this.track.onended = null; this.track.stop(); this.track = null; }
    this.context?.close();
    this.awake?.release().catch(() => {});
  }
}
