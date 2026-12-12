import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { addDays, isDate } from './validate-ranks.mjs';
import { replaceFile } from './write-browser-data.mjs';
import { buildArchivedTapTapBoards, TAPTAP_COMMUNITY_ARCHIVE } from './source-taptap.mjs';

const readJson = file => readFile(file, 'utf8').then(JSON.parse);
const beijingDate = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Shanghai',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

async function importCommunity(root) {
  const summary = await readJson(join(root, 'data', 'summary.json'));
  const [start, end] = summary.date_range;
  if (!isDate(start) || !isDate(end) || addDays(start, 6) !== end) throw new Error('TapTap 社区归档需要连续七天');
  const byDate = Object.fromEntries(Array.from({ length: 7 }, (_, index) => [addDays(start, index), []]));
  const lines = (await readFile(join(root, 'raw', 'forum_posts.jsonl'), 'utf8')).split('\n');
  let count = 0;
  for (const line of lines) {
    if (!line.trim()) continue;
    const post = JSON.parse(line);
    count += 1;
    const date = post.created_time ? beijingDate.format(post.created_time * 1000) : '';
    if (!Object.hasOwn(byDate, date)) continue;
    const { id, pv_total: views, ups, comments } = post;
    const name = (post.app_title || post.group_title || '').trim();
    const gameId = post.app_id || post.group_id || null;
    assert(typeof id === 'string' && /^\d+$/.test(id), `TapTap ${date} 存在无效的帖子 ID`);
    assert([views, ups, comments].every(value => Number.isSafeInteger(value) && value >= 0), `TapTap ${date} 存在无效的帖子计数`);
    byDate[date].push({ id, name, gameId, views, ups, comments, heat: views + 10 * ups + 20 * comments });
  }
  assert.equal(count, summary.raw_unique_posts, 'TapTap 社区原始目录的去重帖子数不一致');
  for (const [date, posts] of Object.entries(byDate)) {
    assert.equal(posts.length, summary.daily_pool_sizes[date], `TapTap ${date} 社区采集样本量不一致`);
    assert.equal(new Set(posts.map(post => post.id)).size, posts.length, `TapTap ${date} 社区样本有重复帖子`);
    assert.equal(Math.min(summary.top_n_per_day, posts.length), summary.daily_selected[date], `TapTap ${date} 已入选帖子数不一致`);
  }
  return {
    generatedAt: summary.generated_at,
    rawUniquePosts: count,
    dateRange: summary.date_range,
    topN: summary.top_n_per_day,
    source: summary.source,
    byDate,
  };
}

async function compareCommunity(root, daily) {
  const suppliedDaily = await readJson(join(root, 'data', 'daily_game_rankings.json'));
  const publishedFields = ({ rank, gameId, name, metricValue }) => [rank, gameId, name, metricValue];
  for (const { rankDate, ranks } of daily.days) {
    assert.deepEqual(
      ranks.map(publishedFields),
      suppliedDaily[rankDate].games.map(({ rank, app_id, game, post_count }) => [rank, String(app_id ?? game), game, post_count]),
      'TapTap 社区讨论日榜复算和原整理结果不一致 ' + rankDate,
    );
  }
}

const root = process.argv[2];
if (!root) throw new Error('用法 node scripts/archive-taptap.mjs <TapTap 原归档目录>');
const community = await importCommunity(root);
const [daily] = buildArchivedTapTapBoards(community);
await compareCommunity(root, daily);
replaceFile(TAPTAP_COMMUNITY_ARCHIVE, JSON.stringify(community) + '\n');
const ranks = daily.days.reduce((sum, day) => sum + day.ranks.length, 0);
console.log(`已归档并核对 TapTap 社区讨论日榜七天共 ${ranks} 条排名。`);
