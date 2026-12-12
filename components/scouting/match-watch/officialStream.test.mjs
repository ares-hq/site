import assert from 'node:assert/strict';
import test from 'node:test';
import { officialExternalBroadcast, officialMatchVideo, officialStreamId, videoTimeLabel, youtubeVideoId } from './officialStream.ts';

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

test('uses official per-match clips and explicit anchors, never inferring a timestamp', () => {
  const clip = 'SCh2JYfOJfY';
  assert.deepEqual(officialMatchVideo(`https://youtu.be/${clip}`, id), { videoId: clip, startSeconds: null });
  assert.deepEqual(officialMatchVideo(`https://www.youtube.com/watch?v=${id}&t=1h24m8s`, id),
    { videoId: id, startSeconds: 5048 });
  assert.deepEqual(officialMatchVideo(`https://www.youtube.com/embed/${id}?start=0`, id),
    { videoId: id, startSeconds: 0 });
  for (const link of [
    `https://youtu.be/${id}`, `https://youtu.be/${id}?t=12&start=30`,
    `https://youtu.be/${id}?t=badtimestamp`, `https://youtu.be/${id}?t=-2`,
    `https://other.example/${id}?t=42`,
  ]) assert.equal(officialMatchVideo(link, id), null);
});

test('formats replay times clearly including the first second and multi-hour streams', () => {
  assert.equal(videoTimeLabel(0), '0:00');
  assert.equal(videoTimeLabel(114), '1:54');
  assert.equal(videoTimeLabel(5048), '1:24:08');
});

test('fills blank FIRST metadata only for confirmed exact organizer broadcasts', () => {
  const events = [{ code: 'USAZTUQ', liveStreamUrl: '', webcasts: null }, { code: 'USAZWAQ' }];
  assert.equal(officialStreamId({ events }, 'usaztuq', 2026), '349t6bC68Mo');
  assert.equal(officialStreamId({ events }, 'USAZWAQ', 2026), '_p4K27DJROE');
  assert.equal(officialStreamId({ events }, 'USAZTUQ', 2025), null);
  assert.equal(officialStreamId({ events: [] }, 'USAZTUQ', 2026), null);
  assert.equal(officialStreamId({ events: [{ code: 'USAZTUQ', webcasts: [{ url: 'https://youtu.be/dQw4w9WgXcQ' }] }] }, 'USAZTUQ', 2026), 'dQw4w9WgXcQ');
});

test('only links supported non-YouTube broadcasters from the exact FIRST webcast', () => {
  const response = { events: [
    { code: 'TUCSON', website: 'https://twitch.tv/unrelated', webcasts: [
      { url: 'https://twitch.tv.evil.net/ftc' }, { url: 'https://www.twitch.tv/videos/12345' },
    ] },
    { code: 'OTHER', liveStreamUrl: 'https://vimeo.com/event/12345' },
  ] };
  assert.equal(officialExternalBroadcast(response, 'TUCSON'), 'https://www.twitch.tv/videos/12345');
  assert.equal(officialExternalBroadcast(response, 'OTHER'), 'https://vimeo.com/event/12345');
  assert.equal(officialExternalBroadcast(response, 'MISSING'), null);
  assert.equal(officialExternalBroadcast({ events: [{ code: 'TUCSON', website: 'https://twitch.tv/something' }] }, 'TUCSON'), null);
});
