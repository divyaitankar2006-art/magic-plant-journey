import intelliFullUrl from '../assets/intelli-full.png';
import intelliBustUrl from '../assets/intelli-bust.png';
import { IntelliVoice } from '../ai/intelliVoice.js';

/**
 * INTELLI Visual Companion Manager + Neural Voice Preview Studio
 * Uses the user's exact extracted Intelli character images (blue-and-white outfit,
 * big expressive eyes, blue "intellia 360" cap, glowing golden ears & "360" chest badge)
 * powered by genuine Microsoft Edge Neural TTS MP3 voice packs (NOT browser SAPI5!).
 */
export class IntelliCompanion {
  constructor({ sound, getScreen = () => 'playing' } = {}) {
    this.sound = sound;
    this.getScreen = getScreen;
    this.mainEl = null;
    this.instructionBtn = null;
    this.questionBtn = null;
    this.voiceModal = null;
    this.blinkTimer = null;
    this.lastAutoInstruction = '';
    this.previewAudio = null;
    this.previewingId = null;
    this.neuralPreviews = [];

    this.voice = new IntelliVoice({
      isSoundEnabled: () => (this.sound ? this.sound.isEnabled() : true),
      onSpeakingChange: (isSpeaking, target) => this._syncSpeakingState(isSpeaking, target),
      onVoiceChange: () => {
        if (this.voiceModal && !this.voiceModal.classList.contains('hidden')) {
          this._renderStudioContent();
        }
      },
    });

    this._mountMainCompanion();
    this._mountInstructionCompanion();
    this._mountVoiceStudioModal();
    this._startBlinkLoop();
  }

  _buildAvatarMarkup(variant = 'full') {
    const src = variant === 'full' ? intelliFullUrl : intelliBustUrl;
    const cls = variant === 'full' ? 'intelli-sprite intelli-sprite-full' : 'intelli-sprite intelli-sprite-bust';
    const badgeTop = variant === 'full' ? '68.8%' : '80.0%';
    const leftEyeTop = variant === 'full' ? '35.5%' : '41.3%';
    const leftEyeH = variant === 'full' ? '12.2%' : '14.2%';
    const rightEyeTop = variant === 'full' ? '32.7%' : '38.0%';
    const rightEyeH = variant === 'full' ? '12.7%' : '14.8%';

    return `
      <span class="intelli-rig ${variant === 'full' ? 'rig-full' : 'rig-bust'}">
        <span class="intelli-aura" aria-hidden="true"></span>
        <span class="intelli-soundwaves" aria-hidden="true">
          <i></i><i></i><i></i>
        </span>
        <span class="intelli-body-wrap">
          <img src="${src}" alt="Intelli learning companion" class="${cls}" draggable="false" />
          <span class="intelli-eyelid intelli-eye-l" style="left:45.1%;top:${leftEyeTop};width:15.4%;height:${leftEyeH};" aria-hidden="true"></span>
          <span class="intelli-eyelid intelli-eye-r" style="left:68.3%;top:${rightEyeTop};width:16.6%;height:${rightEyeH};" aria-hidden="true"></span>
          <span class="intelli-core-glow" style="left:61.5%;top:${badgeTop};" aria-hidden="true"></span>
        </span>
      </span>
    `;
  }

  _mountMainCompanion() {
    const app = document.getElementById('app') || document.body;
    const wrap = document.createElement('div');
    wrap.id = 'intelli-main-dock';
    wrap.className = 'intelli-main-dock';
    wrap.innerHTML = `
      <button type="button" id="intelli-main-btn" class="intelli-main-btn"
        title="Click Intelli to hear again" aria-label="Click Intelli to hear instructions again">
        ${this._buildAvatarMarkup('full')}
      </button>
      <div class="intelli-dock-pills">
        <span class="intelli-name-pill" aria-hidden="true">Intelli</span>
        <button type="button" id="intelli-voice-btn" class="intelli-voice-chip"
          title="Play Voice Preview or switch Intelli's voice" aria-label="Play Voice Preview or switch Intelli's voice">
          Voice
        </button>
      </div>
    `;
    app.appendChild(wrap);
    this.mainEl = wrap.querySelector('#intelli-main-btn');
    this.mainEl.addEventListener('click', (e) => {
      e.stopPropagation();
      this.sound?.unlock();
      this.sound?.playSoftPop();
      this._triggerClickBounce(this.mainEl);
      this._stopPreviewAudio();
      this.voice.replayCurrent(this.getScreen());
    });
    wrap.querySelector('#intelli-voice-btn').addEventListener('click', (e) => {
      e.stopPropagation();
      this.sound?.unlock();
      this.sound?.playClick();
      this.openVoiceStudio();
    });
  }

  _mountInstructionCompanion() {
    const ribbon = document.getElementById('instruction-banner');
    if (!ribbon) return;
    let btn = ribbon.querySelector('#intelli-instruction-btn');
    if (!btn) {
      btn = document.createElement('button');
      btn.type = 'button';
      btn.id = 'intelli-instruction-btn';
      btn.className = 'intelli-inline-btn intelli-instruction-btn';
      btn.title = 'Click Intelli to hear the instruction again';
      btn.setAttribute('aria-label', 'Click Intelli to hear instruction again');
      btn.innerHTML = this._buildAvatarMarkup('bust');
      ribbon.appendChild(btn);
    }
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.sound?.unlock();
      this.sound?.playSoftPop();
      this._triggerClickBounce(btn);
      this._stopPreviewAudio();
      this.voice.replayInstruction();
    });
    this.instructionBtn = btn;
  }

  _mountVoiceStudioModal() {
    const app = document.getElementById('app') || document.body;
    const modal = document.createElement('div');
    modal.id = 'modal-intelli-voice';
    modal.className = 'modal-backdrop hidden intelli-voice-backdrop';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-labelledby', 'intelli-voice-heading');
    modal.innerHTML = `
      <div class="modal-card intelli-voice-card">
        <div class="modal-header">
          <div class="modal-title-stack">
            <span class="modal-kicker">Microsoft Edge Neural TTS • Consistent Across All 15 Levels</span>
            <h2 id="intelli-voice-heading">Intelli's Cute Voice Studio</h2>
          </div>
          <div class="modal-header-actions">
            <button type="button" id="intelli-voice-reset" class="btn-botanic btn-sm btn-parchment">Default</button>
            <button type="button" id="intelli-voice-close" class="btn-botanic btn-icon-sq btn-coral" aria-label="Close">✖</button>
          </div>
        </div>

        <div class="iv-active-banner" id="iv-active-banner"></div>

        <div class="iv-list-head">
          <span>Active Full 15-Level Neural Voice Packs</span>
          <span class="iv-neural-note">Zero robotic SAPI5 voice!</span>
        </div>
        <div class="iv-neural-list" id="iv-pack-list"></div>

        <div class="iv-tuning-grid">
          <label class="iv-slider-box">
            <span>Playback Speed <strong id="iv-rate-val">1.00x</strong></span>
            <input id="iv-rate-slider" class="garden-slider" type="range" min="85" max="115" value="100" />
          </label>
          <div class="iv-slider-box" style="justify-content:center;align-items:center;">
            <button type="button" id="btn-play-voice-preview" class="btn-botanic btn-emerald">▶ Play Voice Preview</button>
          </div>
        </div>

        <div class="iv-list-head">
          <span>Compare All 6 Sample Previews</span>
        </div>
        <div class="iv-neural-list" id="iv-sample-list"></div>

        <div class="modal-footer">
          <button type="button" id="intelli-voice-stop" class="btn-botanic btn-parchment btn-sm">Stop Audio</button>
          <button type="button" id="intelli-voice-done" class="btn-botanic btn-emerald btn-sm">Done</button>
        </div>
      </div>
    `;
    app.appendChild(modal);
    this.voiceModal = modal;

    const closeStudio = () => {
      this.sound?.playClick();
      this._stopPreviewAudio();
      this.voice.stop();
      modal.classList.add('hidden');
    };

    modal.addEventListener('click', (e) => { if (e.target === modal) closeStudio(); });
    modal.querySelector('#intelli-voice-close').addEventListener('click', closeStudio);
    modal.querySelector('#intelli-voice-done').addEventListener('click', closeStudio);
    modal.querySelector('#intelli-voice-stop').addEventListener('click', () => {
      this._stopPreviewAudio();
      this.voice.stop();
    });
    modal.querySelector('#btn-play-voice-preview').addEventListener('click', () => {
      this._stopPreviewAudio();
      this.voice.previewActiveVoice();
    });
    modal.querySelector('#intelli-voice-reset').addEventListener('click', () => {
      this.sound?.playClick();
      this._stopPreviewAudio();
      this.voice.resetPreferences();
      this._syncRateControl();
      this._renderStudioContent();
      this.voice.previewActiveVoice();
    });
    modal.querySelector('#iv-rate-slider').addEventListener('input', (e) => {
      const rate = Number(e.target.value) / 100;
      this.voice.setPlaybackRate(rate);
      modal.querySelector('#iv-rate-val').textContent = `${rate.toFixed(2)}x`;
    });
  }

  _syncRateControl() {
    if (!this.voiceModal) return;
    const r = this.voice.playbackRate || 1.0;
    this.voiceModal.querySelector('#iv-rate-slider').value = String(Math.round(r * 100));
    this.voiceModal.querySelector('#iv-rate-val').textContent = `${r.toFixed(2)}x`;
  }

  _stopPreviewAudio() {
    if (this.previewAudio) {
      try {
        this.previewAudio.pause();
        this.previewAudio.currentTime = 0;
      } catch { /* ignore */ }
      this.previewAudio = null;
    }
    if (this.previewingId) {
      this.previewingId = null;
      this._syncSpeakingState(false, null);
      if (this.voiceModal && !this.voiceModal.classList.contains('hidden')) {
        this._renderSampleList();
      }
    }
  }

  _playSamplePreview(item) {
    this._stopPreviewAudio();
    this.voice.stop();
    const base = import.meta.env?.BASE_URL || '/';
    const audio = new Audio(`${base}audio/voice-previews/${item.id}.mp3`);
    this.previewAudio = audio;
    this.previewingId = item.id;
    this._syncSpeakingState(true, 'main');
    this._renderSampleList();

    const finish = () => {
      if (this.previewAudio !== audio) return;
      this.previewAudio = null;
      this.previewingId = null;
      this._syncSpeakingState(false, null);
      this._renderSampleList();
    };
    audio.onended = finish;
    audio.onerror = finish;
    audio.play().catch(finish);
  }

  async _ensureSamplePreviewsLoaded() {
    if (this.neuralPreviews.length) return;
    try {
      const base = import.meta.env?.BASE_URL || '/';
      const res = await fetch(`${base}audio/voice-previews/manifest.json`);
      if (res.ok) this.neuralPreviews = await res.json();
    } catch {
      this.neuralPreviews = [];
    }
    this._renderSampleList();
  }

  _renderStudioContent() {
    if (!this.voiceModal) return;
    const info = this.voice.getActiveVoiceInfo();
    const banner = this.voiceModal.querySelector('#iv-active-banner');
    banner.innerHTML = `
      <span class="iv-active-dot"></span>
      <span>Active: <strong>${info.name}</strong> &bull; <code>${info.voice}</code></span>
      ${info.isIndian ? '<span class="iv-badge iv-badge-in">Indian English</span>' : '<span class="iv-badge iv-badge-rec">Cartoon Girl</span>'}
      <span class="iv-badge iv-badge-nat">${info.engine}</span>
    `;

    const packList = this.voiceModal.querySelector('#iv-pack-list');
    packList.innerHTML = this.voice
      .getPacks()
      .map((p) => `
        <div class="iv-voice-row iv-neural-row ${p.isSelected ? 'selected' : ''}">
          <div class="iv-voice-meta">
            <div class="iv-voice-name">
              ${p.label}
              <span class="iv-badge ${p.accent === 'Indian English' ? 'iv-badge-in' : 'iv-badge-rec'}">${p.accent}</span>
              <span class="iv-badge iv-badge-nat">${p.defaultTag}</span>
            </div>
            <div class="iv-voice-sub">${p.style} • <code>${p.voice}</code></div>
          </div>
          <div class="iv-voice-actions">
            <button type="button" class="btn-botanic btn-cerulean btn-sm" data-pack-preview="${p.id}">Preview</button>
            <button type="button" class="btn-botanic ${p.isSelected ? 'btn-complete-chip' : 'btn-emerald'} btn-sm" data-pack-use="${p.id}">${p.isSelected ? 'Active ✓' : 'Use for All 15'}</button>
          </div>
        </div>
      `)
      .join('');

    packList.querySelectorAll('[data-pack-preview]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this._stopPreviewAudio();
        this.voice.previewActiveVoice(btn.getAttribute('data-pack-preview'));
      });
    });
    packList.querySelectorAll('[data-pack-use]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.getAttribute('data-pack-use');
        this._stopPreviewAudio();
        this.sound?.playCorrect();
        await this.voice.setActivePack(id);
        this._renderStudioContent();
        this.voice.speak("Great choice! I'll use this cute voice for all fifteen levels of our magic plant journey.", {
          target: 'main',
          forceWhenPaused: true,
          ignoreMute: true,
        });
      });
    });

    this._renderSampleList();
  }

  _renderSampleList() {
    if (!this.voiceModal) return;
    const box = this.voiceModal.querySelector('#iv-sample-list');
    if (!box) return;
    if (!this.neuralPreviews.length) {
      box.innerHTML = `<div class="iv-empty">Loading sample previews…</div>`;
      return;
    }
    box.innerHTML = this.neuralPreviews
      .map((item) => {
        const isPlaying = this.previewingId === item.id;
        return `
          <div class="iv-voice-row">
            <div class="iv-voice-meta">
              <div class="iv-voice-name">
                ${item.label}
                ${item.voice?.startsWith('en-IN') ? '<span class="iv-badge iv-badge-in">Indian English</span>' : ''}
                ${item.id?.startsWith('ana-') ? '<span class="iv-badge iv-badge-rec">Cartoon Girl</span>' : ''}
              </div>
              <div class="iv-voice-sub">${item.desc}</div>
            </div>
            <div class="iv-voice-actions">
              <button type="button" class="btn-botanic ${isPlaying ? 'btn-coral' : 'btn-cerulean'} btn-sm" data-sample-play="${item.id}">${isPlaying ? 'Stop' : '▶ Play'}</button>
            </div>
          </div>
        `;
      })
      .join('');

    box.querySelectorAll('[data-sample-play]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-sample-play');
        if (this.previewingId === id) {
          this._stopPreviewAudio();
          return;
        }
        const item = this.neuralPreviews.find((x) => x.id === id);
        if (item) this._playSamplePreview(item);
      });
    });
  }

  openVoiceStudio() {
    if (!this.voiceModal) return;
    this._stopPreviewAudio();
    this.voice.stop();
    this._syncRateControl();
    this._renderStudioContent();
    this._ensureSamplePreviewsLoaded();
    this.voiceModal.classList.remove('hidden');
  }

  createQuestionButton(spokenText) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'intelli-inline-btn intelli-question-btn';
    btn.title = 'Click Intelli to hear this question again';
    btn.setAttribute('aria-label', 'Click Intelli to hear this question again');
    btn.innerHTML = this._buildAvatarMarkup('bust');
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.sound?.unlock();
      this.sound?.playSoftPop();
      this._triggerClickBounce(btn);
      this._stopPreviewAudio();
      this.voice.speak(spokenText || this.voice.lastQuestionText, { target: 'question' });
    });
    this.questionBtn = btn;
    return btn;
  }

  _triggerClickBounce(el) {
    if (!el) return;
    el.classList.remove('intelli-pop');
    void el.offsetWidth;
    el.classList.add('intelli-pop');
    window.setTimeout(() => el.classList.remove('intelli-pop'), 360);
  }

  _startBlinkLoop() {
    const schedule = () => {
      const delay = 3100 + Math.random() * 2400;
      this.blinkTimer = window.setTimeout(() => {
        if (!document.hidden) {
          document.querySelectorAll('.intelli-rig').forEach((r) => r.classList.add('is-blinking'));
          window.setTimeout(() => {
            document.querySelectorAll('.intelli-rig').forEach((r) => r.classList.remove('is-blinking'));
          }, 145);
        }
        schedule();
      }, delay);
    };
    schedule();
  }

  _syncSpeakingState(isSpeaking, target) {
    const setCls = (el, active) => { if (el) el.classList.toggle('is-speaking', active); };
    setCls(this.mainEl, isSpeaking);
    setCls(this.instructionBtn, isSpeaking && (target === 'instruction' || target === 'main'));
    setCls(this.questionBtn, isSpeaking && (target === 'question' || target === 'main'));
  }

  resetLevelSpeech() {
    this.lastAutoInstruction = '';
    this.questionBtn = null;
    this.voice.clearQuestion();
    this._stopPreviewAudio();
    this.voice.stop();
  }

  onInstruction(text, { autoSpeak = true } = {}) {
    this.questionBtn = null;
    this.voice.clearQuestion();
    const shouldSpeak = autoSpeak && Boolean(text) && text !== this.lastAutoInstruction;
    if (shouldSpeak) this.lastAutoInstruction = text;
    this.voice.setInstructionText(text, { autoSpeak: shouldSpeak });
  }

  onQuestion(questionEl, { displayText, spokenText, autoSpeak = true } = {}) {
    const speech = spokenText || displayText || '';
    if (questionEl) {
      const row = document.createElement('div');
      row.className = 'intelli-question-row';
      questionEl.parentNode?.insertBefore(row, questionEl);
      row.appendChild(questionEl);
      row.appendChild(this.createQuestionButton(speech));
    }
    this.voice.setQuestionText(speech, { autoSpeak });
  }

  speakMessage(text, target = 'main') {
    this._stopPreviewAudio();
    this.voice.speak(text, { target });
  }

  stop() { this._stopPreviewAudio(); this.voice.stop(); }
  pause() { this._stopPreviewAudio(); this.voice.pause(); }
  resume() { this.voice.resume(); }
  syncMute(enabled) { if (!enabled) this._stopPreviewAudio(); this.voice.syncMute(enabled); }

  setMainMode(mode = 'playing') {
    const dock = document.getElementById('intelli-main-dock');
    if (dock) dock.classList.toggle('in-menu', mode === 'menu');
  }
}
