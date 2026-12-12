import { readFile } from 'node:fs/promises';
import { addDays, isDate, validateDay, WINDOW_DAYS } from './validate-ranks.mjs';

const origin = 'https://www.taptap.cn';
const forumPage = origin + '/forum';
const boardInfo = { channel: 'TapTap', region: 'domestic', rankTimeZone: 'Asia/Shanghai', archived: true };
export const TAPTAP_COMMUNITY_ARCHIVE = new URL('../data/raw/taptap-community.json', import.meta.url);

function compareNames(left, right) {
  const leftPoints = Array.from(left);
  const rightPoints = Array.from(right);
  for (let i = 0; i < Math.min(leftPoints.length, rightPoints.length); i++) {
    const difference = leftPoints[i].codePointAt(0) - rightPoints[i].codePointAt(0);
    if (difference) return difference;
  }
  return leftPoints.length - rightPoints.length;
}

function compiledPostGames(posts, topN) {
  const ranked = [...posts].sort((a, b) => b.views - a.views || b.heat - a.heat || b.ups - a.ups).slice(0, topN);
  const games = new Map();
  for (const post of ranked) {
    if (!post.name) continue;
    const stats = games.get(post.name) ?? { name: post.name, gameId: post.gameId, count: 0, views: 0, heat: 0 };
    stats.count += 1;
    stats.views += post.views;
    stats.heat += post.heat;
    stats.gameId ||= post.gameId;
    games.set(post.name, stats);
  }
  return [...games.values()].sort((a, b) =>
    b.count - a.count || b.views - a.views || b.heat - a.heat || compareNames(a.name, b.name));
}

function buildCommunityBoard(archive) {
  const { dateRange, generatedAt, topN, byDate } = archive;
  if (!Array.isArray(dateRange) || dateRange.length !== 2 || !dateRange.every(isDate) ||
      addDays(dateRange[0], WINDOW_DAYS - 1) !== dateRange[1]) {
    throw new Error('TapTap 社区讨论日榜须覆盖连续七天');
  }
  const dates = Array.from({ length: WINDOW_DAYS }, (_, offset) => addDays(dateRange[0], offset));
  const errors = [];
  const days = dates.map(rankDate => {
    const posts = byDate?.[rankDate];
    if (!Array.isArray(posts)) throw new Error('TapTap 社区讨论日榜缺少 ' + rankDate);
    const games = compiledPostGames(posts, topN);
    const day = {
      rankDate,
      sourceUrl: forumPage,
      sourceMethod: `按帖子发布时间归属北京时间自然日，从社区发现流采样池按浏览热度取前 ${topN} 帖，再按关联游戏统计。`,
      snapshotAt: generatedAt,
      snapshotSize: games.length,
      ranks: toRanks(games),
    };
    validateDay(day, 'TapTap 社区讨论日榜 ' + rankDate, errors);
    return day;
  });
  if (errors.length) throw new Error(errors.join('\n'));
  return {
    ...boardInfo,
    category: '社区讨论',
    dimension: '入选帖子数',
    metricUnit: '条',
    sourceLabel: 'TapTap 社区发现流',
    id: 'taptap-forum-daily',
    name: 'TapTap 社区讨论日榜',
    dateRange,
    metricName: '当日入选帖子数',
    metricDefinition: `每天按北京时间取发现流采样的高浏览量帖子前 ${topN} 条，按各游戏入选帖数排序。`,
    rankMethod: '社区采样整理。同帖数按累计浏览量、综合热度、游戏名排序。',
    days,
  };
}

function toRanks(games) {
  return games.map((item, index) => ({
    rank: index + 1,
    gameId: String(item.gameId ?? item.name),
    name: item.name,
    metricValue: item.count,
    ...(item.gameId && { sourceUrl: origin + '/app/' + item.gameId }),
  }));
}

export function buildArchivedTapTapBoards(community) {
  return [buildCommunityBoard(community)];
}

export async function readArchivedTapTapBoards() {
  const community = JSON.parse(await readFile(TAPTAP_COMMUNITY_ARCHIVE, 'utf8'));
  return buildArchivedTapTapBoards(community);
}
