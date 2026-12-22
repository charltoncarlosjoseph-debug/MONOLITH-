import test from 'node:test';
import assert from 'node:assert/strict';
import { buildShuffleOrder, extractYouTubeId, getNextTrackIndex, getPrevTrackIndex, reorderList } from './playerLogic';

test('buildShuffleOrder anchors current track first and preserves all indices', () => {
  const order = buildShuffleOrder(5, 2, () => 0.42);
  assert.equal(order.length, 5);
  assert.equal(order[0], 2);
  assert.deepEqual([...order].sort((a, b) => a - b), [0, 1, 2, 3, 4]);
});

test('getNextTrackIndex handles repeat off, repeat all, repeat one, and shuffle', () => {
  assert.equal(
    getNextTrackIndex({ queueLength: 4, currentIndex: 1, repeatMode: 'off', isShuffle: false, shuffleOrder: [] }),
    2
  );
  assert.equal(
    getNextTrackIndex({ queueLength: 4, currentIndex: 3, repeatMode: 'off', isShuffle: false, shuffleOrder: [] }),
    -1
  );
  assert.equal(
    getNextTrackIndex({ queueLength: 4, currentIndex: 3, repeatMode: 'all', isShuffle: false, shuffleOrder: [] }),
    0
  );
  assert.equal(
    getNextTrackIndex({
      queueLength: 4,
      currentIndex: 2,
      repeatMode: 'one',
      isShuffle: false,
      shuffleOrder: [],
      manualAdvance: false,
    }),
    2
  );
  assert.equal(
    getNextTrackIndex({
      queueLength: 4,
      currentIndex: 2,
      repeatMode: 'one',
      isShuffle: false,
      shuffleOrder: [],
      manualAdvance: true,
    }),
    3
  );
  assert.equal(
    getNextTrackIndex({
      queueLength: 4,
      currentIndex: 2,
      repeatMode: 'off',
      isShuffle: true,
      shuffleOrder: [2, 0, 3, 1],
    }),
    0
  );
});

test('getPrevTrackIndex restarts track when past 3 seconds and steps back otherwise', () => {
  assert.equal(
    getPrevTrackIndex({ queueLength: 4, currentIndex: 2, currentTime: 5.5, repeatMode: 'off', isShuffle: false, shuffleOrder: [] }),
    2
  );
  assert.equal(
    getPrevTrackIndex({ queueLength: 4, currentIndex: 2, currentTime: 1.2, repeatMode: 'off', isShuffle: false, shuffleOrder: [] }),
    1
  );
  assert.equal(
    getPrevTrackIndex({ queueLength: 4, currentIndex: 0, currentTime: 1.0, repeatMode: 'all', isShuffle: false, shuffleOrder: [] }),
    3
  );
});

test('reorderList moves items without mutating original array', () => {
  const original = ['a', 'b', 'c', 'd'];
  const moved = reorderList(original, 1, 3);
  assert.deepEqual(moved, ['a', 'c', 'd', 'b']);
  assert.deepEqual(original, ['a', 'b', 'c', 'd']);
});

test('extractYouTubeId extracts video IDs from watch, share, and shorts URLs', () => {
  assert.equal(extractYouTubeId('https://www.youtube.com/watch?v=Rif-RTvmmss'), 'Rif-RTvmmss');
  assert.equal(extractYouTubeId('https://youtu.be/34Na4j8AVgA?si=123'), '34Na4j8AVgA');
  assert.equal(extractYouTubeId('https://www.youtube.com/shorts/plnfIj7dkJE'), 'plnfIj7dkJE');
  assert.equal(extractYouTubeId('https://example.com/song.mp3'), null);
});
