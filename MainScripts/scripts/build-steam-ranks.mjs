import { readFile, rename, rm, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { addDays, DATA_FILE, isDate, isSourceUrl, validate, WINDOW_DAYS } from './validate-ranks.mjs';
import { HOURS_PER_DAY, rankSteamDays, STEAM_ARCHIVE_FILE, STEAM_BOARDS } from './source-steam.mjs';

function buildRanks(raw, updatedAt) {
  const { lastRankDate, sourceUrl, games } = raw;
  if (!isDate(lastRankDate) || !isSourceUrl(sourceUrl) || raw.timeZone !== 'UTC') throw new Error('观测归档缺少有效的日期、来源或时区');
  const start = addDays(lastRankDate, 1 - WINDOW_DAYS);
  const dates = Array.from({ length: WINDOW_DAYS }, (_, index) => addDays(start, index));
  const rankedDays = rankSteamDays(games, sourceUrl, STEAM_BOARDS, dates);

  return {
    meta: {
      version: '1.0.0',
      sourceNote: `按 Steam Charts 公开页面选取 ${games.length} 款游戏的固定样本。使用 UTC 自然日的 24 次同时在线观测计算样本内峰值与日均榜。`,
      updatedAt,
      dateRange: [start, lastRankDate],
      lastRankDate,
      rankTimeZone: 'UTC',
    },
    boards: STEAM_BOARDS.map(board => {
      let previousRankById = new Map();
      return {
        ...board,
        days: dates.map(rankDate => {
          const day = rankedDays.get(board.id).get(rankDate);
          if (!day) throw new Error(`样本在 ${rankDate} 缺少完整的 ${HOURS_PER_DAY} 小时观测`);
          const ranks = day.ranks.map(row => ({
            ...row, prevRank: previousRankById.get(row.gameId) ?? null,
          }));
          previousRankById = new Map(ranks.map(row => [row.gameId, row.rank]));
          return { ...day, ranks };
        }),
      };
    }),
  };
}

export async function readSteamArchiveBoards() {
  const raw = JSON.parse(await readFile(STEAM_ARCHIVE_FILE, 'utf8'));
  return buildRanks(raw).boards;
}

async function main() {
  const write = process.argv.includes('--write');
  const raw = JSON.parse(await readFile(STEAM_ARCHIVE_FILE, 'utf8'));
  const saved = JSON.parse(await readFile(DATA_FILE, 'utf8'));
  const archived = buildRanks(raw, saved.meta.updatedAt);
  const steamIds = new Set(STEAM_BOARDS.map(board => board.id));
  if (!write) {
    const publishedSteam = saved.boards.filter(board => steamIds.has(board.id));
    if (!isDeepStrictEqual(publishedSteam, archived.boards)) throw new Error('保存的 Steam 榜单与小时观测重算结果不一致');
    console.log(`重算通过，${raw.games.length} 款游戏 × ${WINDOW_DAYS} 天 × ${HOURS_PER_DAY} 次观测。`);
    return;
  }

  const rebuilt = {
    meta: { ...saved.meta, updatedAt: new Date().toISOString() },
    boards: saved.boards.map(board => archived.boards.find(candidate => candidate.id === board.id) ?? board),
  };
  const result = validate(rebuilt);
  if (!result.ok) throw new Error(result.errors.join('\n'));
  const temporary = new URL(`../data/.ranks-steam-${process.pid}.tmp`, import.meta.url);
  try {
    await writeFile(temporary, `${JSON.stringify(rebuilt, null, 2)}\n`, { flag: 'wx' });
    await rename(temporary, DATA_FILE);
  } finally {
    await rm(temporary, { force: true });
  }
  console.log(`已写入 Steam 峰值与日均榜，覆盖 ${rebuilt.meta.dateRange.join(' 至 ')}。`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(error => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
