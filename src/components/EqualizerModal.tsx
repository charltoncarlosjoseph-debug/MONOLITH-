import { Moon, SlidersHorizontal, Timer, X } from 'lucide-react';
import type { EqPresetId, EqSettings } from '../types/music';
import { formatTime } from '../utils/lyrics';
import { EQ_FREQUENCIES, EQ_PRESETS } from '../utils/playerLogic';

interface EqualizerModalProps {
  open: boolean;
  onClose: () => void;
  eqSettings: EqSettings;
  onSelectPreset: (preset: EqPresetId) => void;
  onChangeBand: (index: number, db: number) => void;
  playbackRate: number;
  onChangePlaybackRate: (rate: number) => void;
  smoothFade: boolean;
  onToggleSmoothFade: () => void;
  sleepSecondsLeft: number | null;
  onSetSleepTimer: (minutes: number | null) => void;
}

const PRESET_ORDER: EqPresetId[] = ['flat', 'bass', 'vocal', 'late-night', 'vinyl'];
const SPEED_OPTIONS = [0.75, 1.0, 1.25, 1.5];
const SLEEP_OPTIONS: Array<{ label: string; minutes: number | null }> = [
  { label: 'Off', minutes: null },
  { label: '15m', minutes: 15 },
  { label: '30m', minutes: 30 },
  { label: '45m', minutes: 45 },
  { label: '60m', minutes: 60 },
];

export function EqualizerModal({
  open,
  onClose,
  eqSettings,
  onSelectPreset,
  onChangeBand,
  playbackRate,
  onChangePlaybackRate,
  smoothFade,
  onToggleSmoothFade,
  sleepSecondsLeft,
  onSetSleepTimer,
}: EqualizerModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label="Audio Studio & Sleep Timer"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-3xl glass-elevated p-6 text-neutral-900 dark:text-white space-y-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between pb-3 border-b glass-hairline">
          <div className="flex items-center gap-2.5">
            <SlidersHorizontal className="w-4 h-4 opacity-80" />
            <h2 className="font-display text-lg font-semibold tracking-tight">
              Studio Equalizer & Acoustics
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close studio equalizer"
            className="p-2 rounded-full hover:bg-black/[0.06] dark:hover:bg-white/[0.1] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Presets */}
        <div>
          <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400 mb-2.5">
            Acoustic Profile
          </p>
          <div className="flex flex-wrap gap-1.5">
            {PRESET_ORDER.map((presetId) => {
              const active = eqSettings.preset === presetId;
              return (
                <button
                  key={presetId}
                  type="button"
                  onClick={() => onSelectPreset(presetId)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-neutral-950 text-white dark:bg-white dark:text-black'
                      : 'bg-black/[0.05] text-neutral-700 hover:bg-black/[0.09] dark:bg-white/[0.07] dark:text-neutral-300 dark:hover:bg-white/[0.12]'
                  }`}
                >
                  {EQ_PRESETS[presetId].label}
                </button>
              );
            })}
          </div>
        </div>

        {/* 5-Band EQ Sliders */}
        <div className="grid grid-cols-5 gap-3 py-4 px-2 rounded-2xl bg-black/[0.03] dark:bg-white/[0.04] border glass-hairline">
          {EQ_FREQUENCIES.map((freq, idx) => {
            const db = eqSettings.bands[idx];
            const pct = ((db + 12) / 24) * 100;
            return (
              <div key={freq} className="flex flex-col items-center gap-2.5">
                <span className="text-[11px] font-mono-tabular text-neutral-600 dark:text-neutral-300">
                  {db > 0 ? `+${db}` : db}dB
                </span>
                <div className="relative h-28 w-8 flex items-center justify-center">
                  <div className="w-1.5 h-24 rounded-full bg-black/15 dark:bg-white/15 relative overflow-hidden pointer-events-none">
                    <div
                      className="absolute bottom-0 left-0 right-0 bg-neutral-950 dark:bg-white rounded-full transition-[height] duration-75"
                      style={{ height: `${pct}%` }}
                    />
                  </div>
                  <div
                    className="absolute w-3.5 h-3.5 rounded-full bg-neutral-950 dark:bg-white shadow-md pointer-events-none transition-[bottom] duration-75"
                    style={{ bottom: `calc(${pct}% * 0.82 + 4px)` }}
                  />
                  <input
                    type="range"
                    min={-12}
                    max={12}
                    step={1}
                    value={db}
                    onChange={(e) => onChangeBand(idx, Number(e.target.value))}
                    aria-label={`${freq} equalizer band`}
                    className="absolute w-24 h-8 -rotate-90 opacity-0 cursor-pointer"
                  />
                </div>
                <span className="text-[11px] font-mono-tabular text-neutral-500 dark:text-neutral-400">
                  {freq}
                </span>
              </div>
            );
          })}
        </div>

        {/* Playback Speed & Smooth Crossfade */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400 mb-2">
              Playback Speed
            </p>
            <div className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-black/[0.05] dark:bg-white/[0.06]">
              {SPEED_OPTIONS.map((rate) => {
                const active = Math.abs(playbackRate - rate) < 0.01;
                return (
                  <button
                    key={rate}
                    type="button"
                    onClick={() => onChangePlaybackRate(rate)}
                    className={`py-1.5 rounded-lg text-xs font-mono-tabular font-medium transition-colors ${
                      active
                        ? 'bg-neutral-950 text-white dark:bg-white dark:text-black'
                        : 'text-neutral-600 hover:text-neutral-950 dark:text-neutral-400 dark:hover:text-white'
                    }`}
                  >
                    {rate}x
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400 mb-2">
              Transition Dynamics
            </p>
            <button
              type="button"
              onClick={onToggleSmoothFade}
              aria-pressed={smoothFade}
              className={`w-full py-2.5 px-3 rounded-xl text-xs font-medium border glass-hairline flex items-center justify-between transition-colors ${
                smoothFade
                  ? 'bg-neutral-950 text-white dark:bg-white dark:text-black'
                  : 'bg-black/[0.04] text-neutral-700 dark:bg-white/[0.05] dark:text-neutral-300'
              }`}
            >
              <span>Smooth Volume Fade</span>
              <span className="font-mono-tabular">{smoothFade ? 'ON' : 'OFF'}</span>
            </button>
          </div>
        </div>

        {/* Sleep Timer */}
        <div className="pt-2 border-t glass-hairline">
          <div className="flex items-center justify-between mb-2.5">
            <div className="flex items-center gap-2 text-xs font-medium text-neutral-500 dark:text-neutral-400">
              <Timer className="w-3.5 h-3.5" />
              <span>Sleep Timer</span>
            </div>
            {sleepSecondsLeft !== null && (
              <span className="text-xs font-mono-tabular text-neutral-900 dark:text-white inline-flex items-center gap-1.5">
                <Moon className="w-3 h-3" />
                {formatTime(sleepSecondsLeft)} remaining
              </span>
            )}
          </div>
          <div className="grid grid-cols-5 gap-1.5">
            {SLEEP_OPTIONS.map((opt) => {
              const isOffSelected = opt.minutes === null && sleepSecondsLeft === null;
              return (
                <button
                  key={opt.label}
                  type="button"
                  onClick={() => onSetSleepTimer(opt.minutes)}
                  className={`py-2 rounded-xl text-xs font-mono-tabular font-medium transition-colors ${
                    isOffSelected
                      ? 'bg-neutral-950 text-white dark:bg-white dark:text-black'
                      : 'bg-black/[0.05] text-neutral-700 hover:bg-black/[0.09] dark:bg-white/[0.07] dark:text-neutral-300 dark:hover:bg-white/[0.12]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
