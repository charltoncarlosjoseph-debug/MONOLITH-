import test from 'node:test';
import assert from 'node:assert/strict';
import {
  extractSongMetadata,
  formatLrcTime,
  formatTime,
  getActiveLyricIndex,
  getLyricsSearchCandidates,
  parseLrc,
  parsePlainLyrics,
} from './lyrics';

test('parseLrc parses sorted timestamps and trims empty lines', () => {
  const sample = `
[00:12.50] Second line
[00:04.00] First line
[00:18.250]
[01:02.5] Third line
  `;
  const parsed = parseLrc(sample);
  assert.equal(parsed.length, 3);
  assert.equal(parsed[0].text, 'First line');
  assert.equal(parsed[0].time, 4);
  assert.equal(parsed[1].text, 'Second line');
  assert.equal(parsed[1].time, 12.5);
  assert.equal(parsed[2].text, 'Third line');
  assert.equal(parsed[2].time, 62.5);
});

test('getActiveLyricIndex locates active lyric cue cleanly', () => {
  const lines = parseLrc('[00:02.00] One\n[00:06.00] Two\n[00:10.00] Three');
  assert.equal(getActiveLyricIndex(lines, 0.5), -1);
  assert.equal(getActiveLyricIndex(lines, 2.0), 0);
  assert.equal(getActiveLyricIndex(lines, 5.8), 0);
  assert.equal(getActiveLyricIndex(lines, 6.0), 1);
  assert.equal(getActiveLyricIndex(lines, 15.0), 2);
});

test('parsePlainLyrics splits non-empty lines and formatTime formats mm:ss', () => {
  assert.deepEqual(parsePlainLyrics('Line A\n\n  Line B  \n'), ['Line A', 'Line B']);
  assert.equal(formatTime(0), '0:00');
  assert.equal(formatTime(65), '1:05');
  assert.equal(formatTime(-4), '0:00');
  assert.equal(formatLrcTime(65), '[01:05.00]');
});

test('extractSongMetadata strips YouTube noise and splits artist-title', () => {
  const a = extractSongMetadata('The Weeknd - Starboy (Audio) ft. Daft Punk', 'The Weeknd');
  assert.equal(a.cleanTitle, 'Starboy');
  assert.equal(a.cleanArtist, 'The Weeknd');

  const b = extractSongMetadata('Siti Nurhaliza - Cindai [Official Lyric Video] | 4K', 'Music Channel');
  assert.equal(b.cleanTitle, 'Cindai');
  assert.equal(b.cleanArtist, 'Siti Nurhaliza');

  const c = extractSongMetadata('The Weeknd - Starboy (Ekāy Remix) [34Na4j8AVgA]', 'Ekāy');
  assert.equal(c.cleanTitle, 'Starboy');
  assert.equal(c.cleanArtist, 'The Weeknd');

  const candidates = getLyricsSearchCandidates('The Weeknd - Starboy (Ekāy Remix)', 'Ekāy');
  assert.ok(candidates.includes('Starboy The Weeknd'));
});
