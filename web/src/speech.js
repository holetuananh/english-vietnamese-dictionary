// English pronunciation through the browser's Web Speech API.
// Nothing is spoken automatically; playback only starts from a button press.

const synth = typeof window !== 'undefined' ? window.speechSynthesis : undefined;

export const supported = Boolean(synth && typeof SpeechSynthesisUtterance !== 'undefined');

let voices = [];

function load() {
  voices = synth.getVoices().filter((v) => /^en([-_]|$)/i.test(v.lang));
}

function rank(v) {
  // Prefer higher-quality voices where the platform labels them.
  return (/natural|neural|google|enhanced|premium/i.test(v.name) ? 2 : 0) + (v.localService ? 0 : 1);
}

function pick(region) {
  const re = region === 'UK' ? /^en[-_]GB$/i : /^en[-_]US$/i;
  return voices.filter((v) => re.test(v.lang)).sort((a, b) => rank(b) - rank(a))[0] || null;
}

/**
 * Available accents: [{ id: 'UK'|'US'|'EN', label, voice }].
 * Falls back to a single generic English voice when neither accent exists.
 */
export function accents() {
  if (!supported) return [];
  if (!voices.length) load();
  const out = [];
  for (const id of ['UK', 'US']) {
    const voice = pick(id);
    if (voice) out.push({ id, label: id === 'UK' ? 'UK' : 'US', voice });
  }
  if (!out.length && voices.length) out.push({ id: 'EN', label: 'Listen', voice: voices[0] });
  return out;
}

/** Calls `cb` whenever the voice list changes (voices load asynchronously). */
export function onVoicesChanged(cb) {
  if (!supported) return;
  synth.addEventListener?.('voiceschanged', () => {
    load();
    cb();
  });
}

export function speak(text, voice) {
  if (!supported) return;
  synth.cancel();
  const u = new SpeechSynthesisUtterance(text);
  if (voice) {
    u.voice = voice;
    u.lang = voice.lang;
  } else {
    u.lang = 'en-US';
  }
  u.rate = 0.9;
  synth.speak(u);
}
