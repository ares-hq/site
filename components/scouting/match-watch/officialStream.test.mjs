import assert from 'node:assert/strict';
import test from 'node:test';
import { officialStreamId, youtubeVideoId } from './officialStream.ts';

const id = 'h3-_COL3rBM';

test('only normalizes specific HTTPS YouTube videos, with no autoplay parameters imported', () => {
  for (const url of [
    `https://youtube.com/live/${id}?si=code`,
    `https://www.youtube.com/watch?v=${id}&autoplay=1`,
    `https://youtu.be/${id}`,
    `https://www.youtube-nocookie.com/embed/${id}`,
  ]) assert.equal(youtubeVideoId(url), id);
});

test('rejects channels, deceptive hosts, credentials, arbitrary schemes, and redirects', () => {
  for (const url of [
    `http://www.youtube.com/watch?v=${id}`,
    `https://www.youtube.com.example.org/watch?v=${id}`,
    `https://bad.example@youtube.com/watch?v=${id}`,
    `https://youtube.com:444/watch?v=${id}`,
    `https://youtu.be/${id}/extra`,
    `https://youtube.com/redirect?v=${id}`,
    'https://www.youtube.com/@firstroboticsbc/streams',
    'javascript:alert(1)',
  ]) assert.equal(youtubeVideoId(url), null);
});

test('uses only official video fields of the exact selected event', () => {
  const events = [
    { code: 'OTHER', liveStreamUrl: `https://youtu.be/${id}` },
    { code: 'SPECIFIC', website: `https://youtu.be/${id}`, liveStreamUrl: 'https://twitch.tv/channel' },
    { code: 'STRING', webcasts: [`https://youtu.be/${id}`] },
    { code: 'QUAL', webcasts: [{ url: `https://youtu.be/${id}` }] },
  ];
  assert.equal(officialStreamId({ events }, 'specific'), null);
  assert.equal(officialStreamId({ events }, 'qual'), id);
  assert.equal(officialStreamId({ events }, 'string'), id);
  assert.equal(officialStreamId({ events }, 'unknown'), null);
});
