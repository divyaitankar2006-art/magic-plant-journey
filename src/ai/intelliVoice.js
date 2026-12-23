/**
 * INTELLI Voice Companion Engine — Studio Neural MP3 Edition
 * Replaces robotic browser SAPI5 speechSynthesis with real pre-generated
 * Microsoft Edge Neural TTS MP3 voice packs (works identically in Chrome, Edge,
 * Safari, Firefox, and mobile with ZERO harshness or metallic artifacts!).
 *
 * Full 15-level neural packs:
 *   - "neerja-cute" (Default): en-IN-NeerjaExpressiveNeural — Cute, cheerful, expressive Indian English girl
 *   - "ana-cartoon":           en-US-AnaNeural — Cute little animated cartoon girl
 */

const PREF_PACK_KEY = 'mpj_intelli_pack';
const PREF_RATE_KEY = 'mpj_intelli_mp3_rate';

export const AVAILABLE_PACKS = [
  {
    id: 'neerja-cute',
    label: 'Neerja Expressive — Cute Indian Girl',
    engine: 'Microsoft Edge Neural TTS',
    voice: 'en-IN-NeerjaExpressiveNeural',
    accent: 'Indian English',
    style: 'Sweet, expressive, playful young girl',
    defaultTag: 'Default • Recommended',
  },
  {
    id: 'ana-cartoon',
    label: 'Ana — Cute Little Cartoon Girl',
    engine: 'Microsoft Edge Neural TTS',
    voice: 'en-US-AnaNeural',
    accent: 'Gentle US',
    style: 'Animated cartoon little girl (Cute/Cartoon)',
    defaultTag: 'Cartoon Girl',
  },
];

export const DEFAULT_SAMPLE_TEXT =
  "Hi little explorer! I'm Intelli! Come on, let's grow our magical plant! Yay! That's correct! Wow, you're doing amazing! Oops! Let's try again together!";

// IDENTICAL normalization used by build-voice-pack.mjs
export function cleanForSpeech(rawText) {
  if (!rawText) return '';
  return String(rawText)
    .replace(/\?\s*\?\s*\?/g, 'blank')
    .replace(/_{2,}/g, 'blank')
    .replace(/[•·▸▹►→←↑↓✓✔✕✖✖️★☆🌱🌻🌼🌸🌷🐝🦋💧☀️🌬️🔥🎉🏆🔒🎧🔊▶]/g, ' ')
    .replace(/(\d+)\s*[–-]\s*(\d+)\s*%/g, '$1 to $2 percent')
    .replace(/(\d+)\s*%/g, '$1 percent')
    .replace(/\(\s*(\d+)\s*\/\s*(\d+)\s*\)/g, ', $1 out of $2,')
    .replace(/\bMCQ\s+(\d+)\s*\/\s*(\d+)/gi, 'Question $1 of $2')
    .replace(/\b(\d+)\s*\/\s*(\d+)\b/g, '$1 of $2')
    .replace(/\bOptions are:\s*/gi, 'Here are the choices. ')
    .replace(/\b([A-D]):\s+/g, '$1, ')
    .replace(/&/g, ' and ')
    .replace(/\s*\|\s*/g, '. ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeSpeechKey(rawText) {
  return cleanForSpeech(rawText).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function getBaseUrl() {
  try {
    return import.meta.env?.BASE_URL || '/';
  } catch {
    return '/';
  }
}

export class IntelliVoice {
  constructor({ isSoundEnabled, onSpeakingChange, onVoiceChange } = {}) {
    this.isSoundEnabled = typeof isSoundEnabled === 'function' ? isSoundEnabled : () => true;
    this.onSpeakingChange = typeof onSpeakingChange === 'function' ? onSpeakingChange : () => {};
    this.onVoiceChange = typeof onVoiceChange === 'function' ? onVoiceChange : () => {};

    this.activeAudio = null;
    this.speaking = false;
    this.activeTarget = null;
    this.paused = false;
    this.token = 0;
    this.autoTimer = null;
    this.watchdogTimer = null;
    this.currentText = '';

    this.lastInstructionText = '';
    this.lastQuestionText = '';
    this.lastPromptKind = 'instruction';
    this.welcomeText = DEFAULT_SAMPLE_TEXT;

    // Neural pack manifests cache
    this.manifests = {};
    this.manifestPromises = {};
    this.activePackId = 'neerja-cute';
    this.playbackRate = 1.0; // studio-pure natural speed!
    this._loadPreferences();

    // Immediately preload active neural voice pack manifest
    this.loadPackManifest(this.activePackId);
  }

  _loadPreferences() {
    try {
      const savedPack = localStorage.getItem(PREF_PACK_KEY);
      if (savedPack && AVAILABLE_PACKS.some((p) => p.id === savedPack)) {
        this.activePackId = savedPack;
      }
      const r = Number(localStorage.getItem(PREF_RATE_KEY));
      if (Number.isFinite(r) && r >= 0.8 && r <= 1.2) this.playbackRate = r;
    } catch {
      // Ignore storage restrictions
    }
  }

  _persistPreferences() {
    try {
      localStorage.setItem(PREF_PACK_KEY, this.activePackId);
      localStorage.setItem(PREF_RATE_KEY, String(this.playbackRate));
    } catch {
      // Ignore storage restrictions
    }
  }

  async loadPackManifest(packId = this.activePackId) {
    if (this.manifests[packId]) return this.manifests[packId];
    if (this.manifestPromises[packId]) return this.manifestPromises[packId];
    if (typeof fetch !== 'function') return null;

    const url = `${getBaseUrl()}audio/intelli/${packId}/manifest.json`;
    const p = fetch(url)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data && data.clips) {
          this.manifests[packId] = data;
          if (packId === this.activePackId) {
            this.onVoiceChange(this.getActiveVoiceInfo());
          }
        }
        return data;
      })
      .catch(() => null);
    this.manifestPromises[packId] = p;
    return p;
  }

  getPacks() {
    return AVAILABLE_PACKS.map((p) => ({
      ...p,
      isSelected: p.id === this.activePackId,
    }));
  }

  getActivePack() {
    return AVAILABLE_PACKS.find((p) => p.id === this.activePackId) || AVAILABLE_PACKS[0];
  }

  getActiveVoiceInfo() {
    const pack = this.getActivePack();
    const loaded = this.manifests[pack.id];
    return {
      packId: pack.id,
      name: pack.label,
      engine: pack.engine,
      voice: pack.voice,
      accent: pack.accent,
      style: pack.style,
      clipCount: loaded?.count || 0,
      isIndian: pack.voice.startsWith('en-IN'),
      isNatural: true,
      rate: this.playbackRate,
    };
  }

  async setActivePack(packId) {
    if (!AVAILABLE_PACKS.some((p) => p.id === packId)) return;
    this.stop();
    this.activePackId = packId;
    this._persistPreferences();
    await this.loadPackManifest(packId);
    this.onVoiceChange(this.getActiveVoiceInfo());
  }

  setPlaybackRate(rate) {
    if (!Number.isFinite(rate)) return;
    this.playbackRate = Math.max(0.8, Math.min(1.2, Number(rate)));
    if (this.activeAudio) {
      try { this.activeAudio.playbackRate = this.playbackRate; } catch { /* ignore */ }
    }
    this._persistPreferences();
    this.onVoiceChange(this.getActiveVoiceInfo());
  }

  resetPreferences() {
    this.activePackId = 'neerja-cute';
    this.playbackRate = 1.0;
    this._persistPreferences();
    this.loadPackManifest(this.activePackId);
    this.onVoiceChange(this.getActiveVoiceInfo());
  }

  setInstructionText(text, { autoSpeak = true } = {}) {
    const cleaned = cleanForSpeech(text);
    this.lastInstructionText = cleaned;
    this.lastPromptKind = 'instruction';
    if (autoSpeak && cleaned) {
      this._scheduleAutoSpeak(cleaned, 'instruction', 60);
    }
  }

  setQuestionText(text, { autoSpeak = true } = {}) {
    const cleaned = cleanForSpeech(text);
    this.lastQuestionText = cleaned;
    this.lastPromptKind = 'question';
    if (autoSpeak && cleaned) {
      this._scheduleAutoSpeak(cleaned, 'question', 55);
    }
  }

  clearQuestion() {
    this.lastQuestionText = '';
    this.lastPromptKind = 'instruction';
  }

  _scheduleAutoSpeak(text, target, delayMs = 60) {
    if (this.autoTimer) {
      clearTimeout(this.autoTimer);
      this.autoTimer = null;
    }
    if (this.paused || !this.isSoundEnabled()) return;
    this.autoTimer = window.setTimeout(() => {
      this.autoTimer = null;
      if (!this.paused && this.isSoundEnabled()) {
        this.speak(text, { target });
      }
    }, delayMs);
  }

  /** Play the real active neural voice preview (or any pack preview!) */
  async previewActiveVoice(packId = this.activePackId) {
    await this.loadPackManifest(packId);
    this.speak(DEFAULT_SAMPLE_TEXT, {
      target: 'main',
      forceWhenPaused: true,
      ignoreMute: true,
      packOverride: packId,
    });
  }

  /** Primary speak method — plays genuine Neural MP3 clip from active pack! */
  speak(rawText, { target = 'main', forceWhenPaused = false, ignoreMute = false, packOverride = null } = {}) {
    const cleaned = cleanForSpeech(rawText);
    if (!cleaned) return;
    if (!ignoreMute && !this.isSoundEnabled()) {
      this.stop();
      return;
    }
    if (this.paused && !forceWhenPaused) return;

    this.stop();
    const myToken = ++this.token;
    this.currentText = cleaned;
    const packId = packOverride || this.activePackId;

    const finish = () => {
      if (myToken !== this.token) return;
      this._clearWatchdog();
      this.activeAudio = null;
      this.speaking = false;
      this.activeTarget = null;
      this.onSpeakingChange(false, null);
    };

    const playResolvedManifest = (manifest) => {
      if (myToken !== this.token) return;
      const key = normalizeSpeechKey(cleaned);
      const file = manifest?.clips?.[key];
      if (!file) {
        console.warn('[INTELLI Voice] Missing neural MP3 clip for key:', key, '| No fallback to robotic browser speech.');
        finish();
        return;
      }

      const url = `${getBaseUrl()}audio/intelli/${packId}/${file}`;
      const audio = new Audio(url);
      audio.volume = 0.94;
      audio.playbackRate = this.playbackRate;
      audio.preservesPitch = true;
      this.activeAudio = audio;

      const pack = AVAILABLE_PACKS.find((p) => p.id === packId) || this.getActivePack();
      console.info(`[INTELLI Voice] Playing ${pack.engine} (${pack.voice}) → ${url}`);

      this.speaking = true;
      this.activeTarget = target;
      this.onSpeakingChange(true, target);

      audio.onended = finish;
      audio.onerror = (err) => {
        if (myToken !== this.token) return;
        console.warn('[INTELLI Voice] Audio playback error:', url, err);
        finish();
      };

      const estMs = Math.max(4000, Math.min(28000, cleaned.length * 110 + 3000));
      this.watchdogTimer = window.setTimeout(finish, estMs);

      audio.play().catch((err) => {
        if (myToken !== this.token) return;
        console.warn('[INTELLI Voice] Autoplay blocked or failed:', err?.message || err);
        finish();
      });
    };

    const cached = this.manifests[packId];
    if (cached) {
      playResolvedManifest(cached);
    } else {
      this.loadPackManifest(packId).then((m) => playResolvedManifest(m));
    }
  }

  replayInstruction() {
    if (this.lastInstructionText) {
      this.speak(this.lastInstructionText, { target: 'instruction', forceWhenPaused: false });
    }
  }

  replayQuestion() {
    const text = this.lastQuestionText || this.lastInstructionText;
    if (text) {
      this.speak(text, { target: this.lastQuestionText ? 'question' : 'instruction', forceWhenPaused: false });
    }
  }

  replayCurrent(screen = 'playing') {
    if (screen === 'menu') {
      this.speak(this.welcomeText, { target: 'main' });
      return;
    }
    const text =
      this.lastPromptKind === 'question' && this.lastQuestionText
        ? this.lastQuestionText
        : this.lastInstructionText || this.lastQuestionText || this.welcomeText;
    this.speak(text, { target: 'main' });
  }

  _clearWatchdog() {
    if (this.watchdogTimer) { clearTimeout(this.watchdogTimer); this.watchdogTimer = null; }
  }

  stop() {
    this.token++;
    if (this.autoTimer) { clearTimeout(this.autoTimer); this.autoTimer = null; }
    this._clearWatchdog();
    if (this.activeAudio) {
      try {
        this.activeAudio.pause();
        this.activeAudio.currentTime = 0;
        this.activeAudio.onended = null;
        this.activeAudio.onerror = null;
      } catch {
        // Ignore
      }
      this.activeAudio = null;
    }
    if (this.speaking || this.activeTarget) {
      this.speaking = false;
      this.activeTarget = null;
      this.onSpeakingChange(false, null);
    }
  }

  pause() {
    this.paused = true;
    this.stop();
  }

  resume() {
    this.paused = false;
  }

  syncMute(enabled) {
    if (!enabled) this.stop();
  }

  dispose() {
    this.stop();
  }
}
