import type { Playlist, Track } from '../types/music';

export const HERO_STAGE_IMAGE = '/src/assets/images/hero_monochrome_stage_1796488356184.jpg';

export const COVER_PRESETS = [
  {
    id: 'stage',
    label: 'Concrete Stage',
    url: '/src/assets/images/hero_monochrome_stage_1796488356184.jpg',
  },
  {
    id: 'rain',
    label: 'Midnight Rain',
    url: '/src/assets/images/album_static_rain_1796488355806.jpg',
  },
  {
    id: 'obsidian',
    label: 'Obsidian Curve',
    url: '/src/assets/images/album_obsidian_nocturne_1796488354078.jpg',
  },
  {
    id: 'silk',
    label: 'Silver Silk',
    url: '/src/assets/images/album_silver_velvet_1796488354378.jpg',
  },
];

export const CURATED_TRACKS: Track[] = [
  {
    id: 'curated-obsidian-nocturne',
    title: 'Obsidian Nocturne',
    artist: 'Kaelen Vance',
    album: 'Concrete & Silence',
    duration: 142,
    artwork: '/src/assets/images/album_obsidian_nocturne_1796488354078.jpg',
    source: 'curated',
    releaseYear: '2026',
    bitrateLabel: '24-Bit Studio Master',
    synthProfile: {
      keyRootMidi: 57,
      chordProgression: [
        [57, 60, 64, 67],
        [53, 57, 60, 64],
        [55, 59, 62, 67],
        [52, 55, 59, 64],
      ],
      bpm: 84,
      brightness: 0.72,
      pulseDensity: 2,
    },
    syncedLyrics: `[00:00.20] Shadows cast across the limestone floor
[00:08.10] Midnight settles where the skylights pour
[00:16.30] Every note suspended in the glass
[00:24.40] Silver echoes from a quiet past
[00:34.50] Breathe the stillness in the monochrome
[00:44.60] Turn the volume down and drift back home
[00:54.80] Static fades beneath the velvet sky
[01:04.50] Only pure harmonics passing by
[01:16.00] Soft reflections on the concrete wall
[01:28.20] Hear the cadence as the shadows fall
[01:42.40] Stay inside the stillness of the night
[01:56.00] Pure black obsidian and silver light
[02:10.00] Slow the pulse until the morning breaks`,
  },
  {
    id: 'curated-silver-velvet',
    title: 'Silver Velvet',
    artist: 'Nora Solis',
    album: 'Achromatic',
    duration: 138,
    artwork: '/src/assets/images/album_silver_velvet_1796488354378.jpg',
    source: 'curated',
    releaseYear: '2026',
    bitrateLabel: '24-Bit Studio Master',
    synthProfile: {
      keyRootMidi: 60,
      chordProgression: [
        [60, 63, 67, 70],
        [58, 62, 65, 69],
        [56, 60, 63, 67],
        [55, 59, 62, 67],
      ],
      bpm: 92,
      brightness: 0.85,
      pulseDensity: 2,
    },
    syncedLyrics: `[00:00.30] Silk in slow motion against the dark
[00:09.20] Every frequency leaves a subtle spark
[00:18.00] Weightless ribbons moving through the room
[00:28.90] Soft illumination in the gloom
[00:40.80] Hear the shimmer on the upper keys
[00:52.60] Drifting gently like an autumn breeze
[01:04.40] Stay inside the cadence of the night
[01:18.00] Pure black velvet edged in silver light
[01:32.00] Suspended gracefully above the floor
[01:48.00] Whispering melodies forevermore
[02:02.00] Fade softly into monochrome repose`,
  },
  {
    id: 'curated-glass-echoes',
    title: 'Glass Echoes',
    artist: 'Soren & Kiro',
    album: 'Refractions',
    duration: 152,
    artwork: '/src/assets/images/album_glass_echoes_1796488354115.jpg',
    source: 'curated',
    releaseYear: '2025',
    bitrateLabel: '24-Bit Studio Master',
    synthProfile: {
      keyRootMidi: 62,
      chordProgression: [
        [62, 65, 69, 72],
        [57, 60, 64, 69],
        [58, 62, 65, 69],
        [57, 61, 64, 69],
      ],
      bpm: 96,
      brightness: 0.92,
      pulseDensity: 3,
    },
    syncedLyrics: `[00:00.40] Prisms split the beam across the slate
[00:10.60] Counting every pulse before it's late
[00:22.00] Clear reflections on the frosted pane
[00:34.20] Analog precision in the rain
[00:48.50] Let the sub-bass carry through the stone
[01:02.80] Quiet clarity when we're alone
[01:18.00] Light refracted into shades of grey
[01:34.20] Hold the resonance until the day
[01:52.00] Crystal harmonics ringing in the dark
[02:10.00] Every echo leaving its own mark`,
  },
  {
    id: 'curated-midnight-vinyl',
    title: 'Midnight Vinyl',
    artist: 'Julian Mercer',
    album: 'Analog Tape 04',
    duration: 148,
    artwork: '/src/assets/images/album_midnight_vinyl_1796488354902.jpg',
    source: 'curated',
    releaseYear: '2025',
    bitrateLabel: 'Analog Tape Rip',
    synthProfile: {
      keyRootMidi: 55,
      chordProgression: [
        [55, 58, 62, 65],
        [51, 55, 58, 62],
        [53, 57, 60, 65],
        [50, 53, 57, 62],
      ],
      bpm: 80,
      brightness: 0.55,
      pulseDensity: 1,
    },
    syncedLyrics: `[00:00.30] Needle drops into the outer groove
[00:10.40] Thirty-three and a third begins to move
[00:22.60] Warmth inside the low-end frequency
[00:34.80] Everything slows down effortlessly
[00:48.00] Dust and light along the matte black disc
[01:02.10] Nothing hurried, nothing left to risk
[01:18.20] Turn the dial up past the quiet hiss
[01:34.90] Every bar is engineered for this
[01:52.00] Spinning gently in the midnight air
[02:10.00] Analog soul beyond compare`,
  },
  {
    id: 'curated-static-rain',
    title: 'Static Rain',
    artist: 'Hana Mori',
    album: 'Windowpane',
    duration: 136,
    artwork: '/src/assets/images/album_static_rain_1796488355806.jpg',
    source: 'curated',
    releaseYear: '2026',
    bitrateLabel: '24-Bit Studio Master',
    synthProfile: {
      keyRootMidi: 59,
      chordProgression: [
        [59, 62, 66, 69],
        [55, 59, 62, 66],
        [57, 61, 64, 69],
        [54, 57, 61, 66],
      ],
      bpm: 88,
      brightness: 0.68,
      pulseDensity: 2,
    },
    syncedLyrics: `[00:00.25] Streetlights blur behind the beaded glass
[00:09.10] Watching distant silhouettes walk past
[00:20.00] Raindrops keeping time against the frame
[00:32.00] Quiet city whispering your name
[00:45.00] Soft chords rising through the midnight mist
[00:58.00] Moments only felt when you insist
[01:14.00] Close your eyes and let the rhythm stay
[01:30.50] Till the morning clears the fog away
[01:48.00] Silver droplets tracing lines of light
[02:02.00] Holding steady through the quiet night`,
  },
  {
    id: 'curated-monolith-overture',
    title: 'Monolith Overture',
    artist: 'Atelier Noir',
    album: 'Concrete & Silence',
    duration: 162,
    artwork: '/src/assets/images/album_obsidian_nocturne_1796488354078.jpg',
    source: 'curated',
    releaseYear: '2026',
    bitrateLabel: '24-Bit Studio Master',
    synthProfile: {
      keyRootMidi: 54,
      chordProgression: [
        [54, 57, 61, 64],
        [50, 54, 57, 61],
        [52, 56, 59, 64],
        [49, 52, 56, 61],
      ],
      bpm: 76,
      brightness: 0.62,
      pulseDensity: 2,
    },
    syncedLyrics: `[00:00.40] Concrete walls and open skylight air
[00:11.80] Minimal design beyond compare
[00:24.20] Hear the low resonance fill the space
[00:38.60] Measured tempo, unhurried pace
[00:54.00] Every shadow sharper than before
[01:10.40] Sound waves rolling softly to the shore
[01:28.80] Pure and balanced in black and white
[01:46.60] Holding steady through the quiet night
[02:08.00] Final chords dissolve into the room`,
  },
];

export const CURATED_PLAYLISTS: Playlist[] = [
  {
    id: 'pl-obsidian-sessions',
    name: 'Obsidian Sessions',
    description: 'Deep monochrome instrumentals and late-night architectural grooves.',
    artwork: '/src/assets/images/album_obsidian_nocturne_1796488354078.jpg',
    trackIds: ['curated-obsidian-nocturne', 'curated-monolith-overture', 'curated-midnight-vinyl'],
  },
  {
    id: 'pl-glass-acoustics',
    name: 'Liquid Glass Acoustics',
    description: 'Crystalline electric pianos, crisp harmonics, and midnight rain textures.',
    artwork: '/src/assets/images/album_glass_echoes_1796488354115.jpg',
    trackIds: ['curated-glass-echoes', 'curated-silver-velvet', 'curated-static-rain'],
  },
  {
    id: 'pl-after-hours',
    name: 'After Hours Minimal',
    description: 'Subdued warmth curated for deep focus and quiet listening rooms.',
    artwork: '/src/assets/images/album_static_rain_1796488355806.jpg',
    trackIds: ['curated-static-rain', 'curated-midnight-vinyl', 'curated-silver-velvet', 'curated-obsidian-nocturne'],
  },
  {
    id: 'pl-analog-archive',
    name: 'Analog Tape Archive',
    description: 'Mastered grooves with rich sub-bass and smooth harmonic decay.',
    artwork: '/src/assets/images/album_midnight_vinyl_1796488354902.jpg',
    trackIds: ['curated-midnight-vinyl', 'curated-glass-echoes', 'curated-monolith-overture'],
  },
];
