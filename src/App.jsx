import { useEffect, useRef, useState } from "react";

const DEFAULT_MIN = 1;
const DEFAULT_MAX = 100;
const PRESET_RANGES = [
  { label: "Classic", min: 1, max: 100 },
  { label: "Dice", min: 1, max: 6 },
  { label: "Lucky Pick", min: 100, max: 999 },
];

function getNumberMood(value, min, max) {
  const midpoint = (min + max) / 2;
  const lowThreshold = min + (midpoint - min) / 2;
  const highThreshold = midpoint + (max - midpoint) / 2;

  if (value < lowThreshold) {
    return { label: "Low Zone", tone: "cool" };
  }

  if (value > highThreshold) {
    return { label: "High Zone", tone: "warm" };
  }

  return { label: "Mid Zone", tone: "balanced" };
}

function createAmbientWater(audioContext) {
  const masterGain = audioContext.createGain();
  masterGain.gain.value = 0.12;
  masterGain.connect(audioContext.destination);

  const lowpass = audioContext.createBiquadFilter();
  lowpass.type = "lowpass";
  lowpass.frequency.value = 520;
  lowpass.Q.value = 0.7;
  lowpass.connect(masterGain);

  const noiseBuffer = audioContext.createBuffer(
    1,
    audioContext.sampleRate * 2,
    audioContext.sampleRate
  );
  const channelData = noiseBuffer.getChannelData(0);

  for (let index = 0; index < channelData.length; index += 1) {
    channelData[index] = Math.random() * 2 - 1;
  }

  const noiseSource = audioContext.createBufferSource();
  noiseSource.buffer = noiseBuffer;
  noiseSource.loop = true;

  const noiseGain = audioContext.createGain();
  noiseGain.gain.value = 0.55;

  const swell = audioContext.createOscillator();
  swell.type = "sine";
  swell.frequency.value = 0.11;

  const swellGain = audioContext.createGain();
  swellGain.gain.value = 120;

  swell.connect(swellGain);
  swellGain.connect(lowpass.frequency);

  noiseSource.connect(noiseGain);
  noiseGain.connect(lowpass);

  noiseSource.start();
  swell.start();

  return {
    stop() {
      noiseSource.stop();
      swell.stop();
      masterGain.disconnect();
    },
  };
}

function playBubblePop(audioContext) {
  const startTime = audioContext.currentTime;

  const oscillator = audioContext.createOscillator();
  oscillator.type = "sine";
  oscillator.frequency.setValueAtTime(920, startTime);
  oscillator.frequency.exponentialRampToValueAtTime(180, startTime + 0.18);

  const gainNode = audioContext.createGain();
  gainNode.gain.setValueAtTime(0.0001, startTime);
  gainNode.gain.exponentialRampToValueAtTime(0.22, startTime + 0.02);
  gainNode.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.28);

  const filter = audioContext.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.setValueAtTime(1200, startTime);
  filter.Q.value = 1.6;

  oscillator.connect(filter);
  filter.connect(gainNode);
  gainNode.connect(audioContext.destination);

  oscillator.start(startTime);
  oscillator.stop(startTime + 0.22);
}

function App() {
  const [minValue, setMinValue] = useState(DEFAULT_MIN);
  const [maxValue, setMaxValue] = useState(DEFAULT_MAX);
  const [randomNumber, setRandomNumber] = useState(null);
  const [history, setHistory] = useState([]);
  const [errorMessage, setErrorMessage] = useState("");
  const [buttonBursts, setButtonBursts] = useState([]);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [waveBursts, setWaveBursts] = useState([]);
  const audioContextRef = useRef(null);
  const ambientRef = useRef(null);

  const totalGenerations = history.length;
  const average =
    totalGenerations > 0
      ? Math.round(history.reduce((sum, value) => sum + value, 0) / totalGenerations)
      : null;

  const mood = randomNumber === null ? null : getNumberMood(randomNumber, minValue, maxValue);

  useEffect(() => {
    return () => {
      if (ambientRef.current) {
        ambientRef.current.stop();
      }

      if (audioContextRef.current) {
        audioContextRef.current.close();
      }
    };
  }, []);

  const ensureAudioContext = async () => {
    if (typeof window === "undefined") {
      return null;
    }

    if (!audioContextRef.current) {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;

      if (!AudioContextClass) {
        return null;
      }

      audioContextRef.current = new AudioContextClass();
    }

    if (audioContextRef.current.state === "suspended") {
      await audioContextRef.current.resume();
    }

    return audioContextRef.current;
  };

  const toggleSound = async () => {
    if (soundEnabled) {
      if (ambientRef.current) {
        ambientRef.current.stop();
        ambientRef.current = null;
      }

      setSoundEnabled(false);
      return;
    }

    const audioContext = await ensureAudioContext();

    if (!audioContext) {
      return;
    }

    ambientRef.current = createAmbientWater(audioContext);
    setSoundEnabled(true);
  };

  const triggerButtonBubbles = () => {
    const burstId = `${Date.now()}-${Math.random()}`;

    setButtonBursts((currentBursts) => [...currentBursts, burstId]);

    setTimeout(() => {
      setButtonBursts((currentBursts) =>
        currentBursts.filter((currentBurstId) => currentBurstId !== burstId)
      );
    }, 1400);
  };

  const triggerWaveBurst = () => {
    const burstId = `${Date.now()}-${Math.random()}-wave`;

    setWaveBursts((currentBursts) => [...currentBursts, burstId]);

    setTimeout(() => {
      setWaveBursts((currentBursts) =>
        currentBursts.filter((currentBurstId) => currentBurstId !== burstId)
      );
    }, 1600);
  };

  const generateRandomNumber = async () => {
    triggerButtonBubbles();

    const audioContext = await ensureAudioContext();

    if (soundEnabled && audioContext) {
      if (!ambientRef.current) {
        ambientRef.current = createAmbientWater(audioContext);
      }

      playBubblePop(audioContext);
    }

    if (minValue >= maxValue) {
      setErrorMessage("Minimum value must be smaller than maximum value.");
      return;
    }

    const nextNumber =
      Math.floor(Math.random() * (maxValue - minValue + 1)) + minValue;

    setRandomNumber(nextNumber);
    triggerWaveBurst();
    setHistory((currentHistory) => [nextNumber, ...currentHistory].slice(0, 6));
    setErrorMessage("");
  };

  const applyPreset = ({ min, max }) => {
    setMinValue(min);
    setMaxValue(max);
    setErrorMessage("");
  };

  const resetGenerator = () => {
    setMinValue(DEFAULT_MIN);
    setMaxValue(DEFAULT_MAX);
    setRandomNumber(null);
    setHistory([]);
    setErrorMessage("");
  };

  return (
    <main className="page">
      <div className="ocean-scene" aria-hidden="true">
        <div className="sun-rays">
          <span className="sun-ray sun-ray-1" />
          <span className="sun-ray sun-ray-2" />
          <span className="sun-ray sun-ray-3" />
          <span className="sun-ray sun-ray-4" />
        </div>

        <div className="bubble bubble-1" />
        <div className="bubble bubble-2" />
        <div className="bubble bubble-3" />
        <div className="bubble bubble-4" />
        <div className="bubble bubble-5" />
        <div className="bubble bubble-6" />
        <div className="bubble bubble-7" />
        <div className="bubble bubble-8" />
        <div className="bubble bubble-9" />
        <div className="bubble bubble-10" />

        <div className="fish fish-right fish-orange fish-top">
          <span className="fish-body" />
          <span className="fish-tail" />
          <span className="fish-eye" />
        </div>

        <div className="fish fish-right fish-blue fish-middle">
          <span className="fish-body" />
          <span className="fish-tail" />
          <span className="fish-eye" />
        </div>

        <div className="fish fish-right fish-yellow fish-bottom">
          <span className="fish-body" />
          <span className="fish-tail" />
          <span className="fish-eye" />
        </div>

        <div className="creature shark shark-upper">
          <span className="shark-body" />
          <span className="shark-fin" />
          <span className="shark-tail" />
          <span className="shark-eye" />
        </div>

        <div className="creature shark shark-lower">
          <span className="shark-body" />
          <span className="shark-fin" />
          <span className="shark-tail" />
          <span className="shark-eye" />
        </div>

        <div className="creature turtle turtle-cruise">
          <span className="turtle-shell" />
          <span className="turtle-head" />
          <span className="turtle-fin turtle-fin-front" />
          <span className="turtle-fin turtle-fin-back" />
        </div>

        <div className="creature whale whale-deep">
          <span className="whale-body" />
          <span className="whale-tail" />
          <span className="whale-fin" />
          <span className="whale-eye" />
          <span className="whale-spout" />
        </div>

        <div className="creature crab crab-ground">
          <span className="crab-claw crab-claw-left" />
          <span className="crab-claw crab-claw-right" />
          <span className="crab-body" />
          <span className="crab-eye crab-eye-left" />
          <span className="crab-eye crab-eye-right" />
          <span className="crab-leg crab-leg-1" />
          <span className="crab-leg crab-leg-2" />
          <span className="crab-leg crab-leg-3" />
          <span className="crab-leg crab-leg-4" />
        </div>

        <div className="seaweed seaweed-left" />
        <div className="seaweed seaweed-center" />
        <div className="seaweed seaweed-right" />
      </div>

      <section className="card">
        <div className="hero">
          <div className="hero-top">
            <h1>FENNJOY OCEAN</h1>
            <button type="button" className="sound-toggle" onClick={toggleSound}>
              {soundEnabled ? "Sound On" : "Sound Off"}
            </button>
          </div>
          <p className="description">
            Generate instant random numbers, switch ranges, and showcase state-driven
            updates with a cleaner interactive UI.
          </p>
        </div>

        <div className="preset-row">
          {PRESET_RANGES.map((preset) => (
            <button
              key={preset.label}
              type="button"
              className="preset-button"
              onClick={() => applyPreset(preset)}
            >
              {preset.label}
            </button>
          ))}
        </div>

        <div className="range-grid">
          <label className="field">
            <span>Minimum</span>
            <input
              type="number"
              value={minValue}
              onChange={(event) => setMinValue(Number(event.target.value))}
            />
          </label>

          <label className="field">
            <span>Maximum</span>
            <input
              type="number"
              value={maxValue}
              onChange={(event) => setMaxValue(Number(event.target.value))}
            />
          </label>
        </div>

        <div className="number-panel" aria-live="polite">
          {waveBursts.map((burstId) => (
            <div key={burstId} className="wave-burst" aria-hidden="true">
              <span className="wave-ripple wave-ripple-1" />
              <span className="wave-ripple wave-ripple-2" />
              <span className="wave-ripple wave-ripple-3" />
            </div>
          ))}

          {randomNumber === null ? (
            <p className="placeholder">No number generated yet</p>
          ) : (
            <>
              <p className="label">Generated Number</p>
              <p className="number">{randomNumber}</p>
              <p className={`mood mood-${mood.tone}`}>{mood.label}</p>
            </>
          )}
        </div>

        {errorMessage ? <p className="error-message">{errorMessage}</p> : null}

        <div className="button-row">
          <div className="generate-button-wrap">
            {buttonBursts.map((burstId) => (
              <div key={burstId} className="button-burst" aria-hidden="true">
                <span className="button-bubble button-bubble-1" />
                <span className="button-bubble button-bubble-2" />
                <span className="button-bubble button-bubble-3" />
                <span className="button-bubble button-bubble-4" />
                <span className="button-bubble button-bubble-5" />
                <span className="button-bubble button-bubble-6" />
              </div>
            ))}

            <button
              type="button"
              className="generate-button"
              onClick={generateRandomNumber}
            >
              Generate Random Number
            </button>
          </div>
          <button type="button" className="reset-button" onClick={resetGenerator}>
            Reset
          </button>
        </div>

        <div className="stats-grid">
          <article className="stat-card">
            <p className="stat-label">Current Range</p>
            <p className="stat-value">
              {minValue} to {maxValue}
            </p>
          </article>
          <article className="stat-card">
            <p className="stat-label">Generations</p>
            <p className="stat-value">{totalGenerations}</p>
          </article>
          <article className="stat-card">
            <p className="stat-label">Average</p>
            <p className="stat-value">{average ?? "--"}</p>
          </article>
        </div>

        <section className="history-panel">
          <div className="history-header">
            <h2>Recent Results</h2>
            <p>Last 6 generated numbers</p>
          </div>

          {history.length === 0 ? (
            <p className="history-empty">Generate a number to build your result history.</p>
          ) : (
            <div className="history-list">
              {history.map((value, index) => (
                <span key={`${value}-${index}`} className="history-pill">
                  {value}
                </span>
              ))}
            </div>
          )}
        </section>
      </section>
    </main>
  );
}

export default App;
