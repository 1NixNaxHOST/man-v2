const textInput = document.getElementById("textInput");
const speakBtn = document.getElementById("speakBtn");
const stopBtn = document.getElementById("stopBtn");
const pitchSlider = document.getElementById("pitchSlider");
const rateSlider = document.getElementById("rateSlider");
const growlSlider = document.getElementById("growlSlider");
const statusEl = document.getElementById("status");

let voices = [];
let freddyVoice = null;
let isSpeaking = false;
let soundNodes = {}; // Used for web audio effects (growl/buzz/distortion)
let audioCtx = null;

// Init speech voices
function loadVoices() {
  voices = window.speechSynthesis.getVoices();

  // Prefer deeper / robotic English male voices to approximate FNAF AR style
  const preferredPatterns = [
    /google uk english male/i,
    /google us english/i,
    /microsoft david/i,
    /microsoft mark/i,
    /male en[-_]?us/i,
    /english.*male/i
  ];

  freddyVoice =
    // Try any strongly "robotic male English" style voice first
    preferredPatterns
      .map((pattern) => voices.find((v) => pattern.test(`${v.name} ${v.lang}`)))
      .find((v) => !!v) ||
    // Fallback to any English voice
    voices.find((v) => /english|en[-_]/i.test(`${v.name} ${v.lang}`)) ||
    // Absolute fallback: first available
    voices[0] ||
    null;
}

if ("speechSynthesis" in window) {
  loadVoices();
  window.speechSynthesis.onvoiceschanged = loadVoices;
} else {
  setStatus("Text-to-speech not supported on this device.");
}

function setStatus(msg) {
  statusEl.textContent = msg || "";
}

// Animatronic FX with Web Audio (growl, metallic static, distortion)
// This runs parallel to the TTS output to create the desired sound profile.
function startGrowl(intensity = 0.5) {
  if (!intensity) return;
  if (!("AudioContext" in window || "webkitAudioContext" in window)) return;
  if (audioCtx?.state === "suspended") audioCtx.resume().catch(() => {});
  if (!audioCtx) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    audioCtx = new Ctx();
  }

  stopGrowl();
  
  soundNodes.masterGain = audioCtx.createGain();
  soundNodes.masterGain.connect(audioCtx.destination);
  
  const baseVolume = 0.05 + intensity * 0.08; // Increased max output volume significantly for impact

  // 1. Primary Low Rumble (Deep bass characteristic)
  soundNodes.rumbleOsc = audioCtx.createOscillator();
  soundNodes.rumbleGain = audioCtx.createGain();

  // Very low, slightly variable sawtooth for deep rumble
  soundNodes.rumbleOsc.type = "sawtooth";
  soundNodes.rumbleOsc.frequency.value = 20 + Math.random() * 10; // Lower base frequency
  // Increased rumble volume multiplier to emphasize deep resonance
  soundNodes.rumbleGain.gain.value = baseVolume * 2.0; 

  soundNodes.rumbleOsc.connect(soundNodes.rumbleGain);
  soundNodes.rumbleGain.connect(soundNodes.masterGain);
  soundNodes.rumbleOsc.start();
  
  // 2. Metallic Buzz/Static (Mechanical wear and tear simulation)
  
  // Create White Noise buffer
  const bufferSize = audioCtx.sampleRate * 0.5;
  const noiseBuffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
  const output = noiseBuffer.getChannelData(0);
  for (let i = 0; i < bufferSize; i++) {
    output[i] = Math.random() * 2 - 1; 
  }
  
  soundNodes.buzzSource = audioCtx.createBufferSource();
  soundNodes.buzzSource.buffer = noiseBuffer;
  soundNodes.buzzSource.loop = true;

  // Filter the noise to sound metallic/hissing
  soundNodes.buzzFilter = audioCtx.createBiquadFilter();
  soundNodes.buzzFilter.type = 'highpass'; // Changed to highpass for sharper metallic hiss
  soundNodes.buzzFilter.frequency.value = 4000 + intensity * 3000; // High frequency target
  soundNodes.buzzFilter.Q.value = 0.5; // Q value reduced for a broader hiss/scrape

  soundNodes.buzzGain = audioCtx.createGain();
  soundNodes.buzzGain.gain.value = baseVolume * 2; // Significantly louder metallic static

  // LFO to modulate the buzz gain, creating a 'wobble' or rhythmic distortion
  soundNodes.lfo = audioCtx.createOscillator();
  soundNodes.lfo.type = 'square'; // Use square wave for harsh, mechanical modulation
  soundNodes.lfo.frequency.value = 2 + Math.random() * 2; // Slower 2-4 Hz wobble
  
  soundNodes.lfoGain = audioCtx.createGain();
  soundNodes.lfoGain.gain.value = soundNodes.buzzGain.gain.value * 0.5; // Modulate half the gain
  
  soundNodes.lfo.connect(soundNodes.lfoGain);
  // Add LFO modulation to the static gain value
  soundNodes.lfoGain.connect(soundNodes.buzzGain.gain);
  soundNodes.lfo.start();

  soundNodes.buzzSource.connect(soundNodes.buzzFilter);
  soundNodes.buzzFilter.connect(soundNodes.buzzGain);
  soundNodes.buzzGain.connect(soundNodes.masterGain);
  soundNodes.buzzSource.start();
}

function stopGrowl() {
  Object.values(soundNodes).forEach(node => {
    // Check if the node is a SourceNode (Oscillator, BufferSource) that needs stopping
    if (node && typeof node.stop === 'function') {
      try {
        node.stop();
      } catch (e) {
        // Source node already stopped
      }
    }
    // Disconnect all nodes
    if (node && typeof node.disconnect === 'function') {
        node.disconnect();
    }
  });
  soundNodes = {};
}

// Speak logic
function speak() {
  const text = textInput.value.trim();
  if (!text) {
    setStatus("Type something first.");
    return;
  }
  if (!("speechSynthesis" in window)) {
    setStatus("Text-to-speech not supported.");
    return;
  }

  window.speechSynthesis.cancel();
  stopGrowl();

  const utter = new SpeechSynthesisUtterance(text);

  // Voice
  if (freddyVoice) utter.voice = freddyVoice;

  // Freddy-like settings
  const pitch = parseFloat(pitchSlider.value) || 0.5; // Default pitch lowered for deeper male sound
  const rate = parseFloat(rateSlider.value) || 0.75;
  const growl = parseFloat(growlSlider.value) || 0.5;

  utter.pitch = pitch;
  utter.rate = rate;
  utter.volume = 1;

  utter.onstart = () => {
    isSpeaking = true;
    speakBtn.disabled = true;
    stopBtn.disabled = false;
    setStatus("Speaking...");
    startGrowl(growl);
  };

  utter.onend = () => {
    isSpeaking = false;
    speakBtn.disabled = false;
    stopBtn.disabled = true;
    setStatus("");
    stopGrowl();
  };

  utter.onerror = () => {
    isSpeaking = false;
    speakBtn.disabled = false;
    stopBtn.disabled = true;
    stopGrowl();
    setStatus("Error while speaking.");
  };

  window.speechSynthesis.speak(utter);
}

function stop() {
  if (!("speechSynthesis" in window)) return;
  window.speechSynthesis.cancel();
  stopGrowl();
  if (isSpeaking) {
    setStatus("Stopped.");
    isSpeaking = false;
    speakBtn.disabled = false;
    stopBtn.disabled = true;
  }
}

// UI wiring
speakBtn.addEventListener("click", speak);
stopBtn.addEventListener("click", stop);

textInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
    e.preventDefault();
    speak();
  }
});

// Initial hint
setStatus("Type a line, adjust sliders, then tap Speak.");
stopBtn.disabled = true;