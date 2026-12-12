import { readFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
import { DATA_FILE, validate } from './validate-ranks.mjs';
import { BROWSER_FILE, renderBrowserData, replaceFile } from './write-browser-data.mjs';
import { readSteamArchiveBoards } from './build-steam-ranks.mjs';
import { readArchivedRobloxBoards } from './source-roblox.mjs';
import { buildFortniteBoards } from './source-fortnite.mjs';
import { readArchivedTapTapBoards } from './source-taptap.mjs';

try {
  const fortniteArchive = new URL('../data/raw/fortnite-islands.json', import.meta.url);
  const current = JSON.parse(readFileSync(DATA_FILE, 'utf8'));
  const [steam, roblox, taptap] = await Promise.all([
    readSteamArchiveBoards(), readArchivedRobloxBoards(), readArchivedTapTapBoards()
  ]);
  const fortnite = buildFortniteBoards(JSON.parse(readFileSync(fortniteArchive, 'utf8')));
  const boards = [...fortnite, ...roblox, ...steam, ...taptap];
  const dates = fortnite[0].days.map(day => day.rankDate);
  const first = dates[0];
  const last = dates.at(-1);
  if (taptap.some(board => board.dateRange[0] !== first || board.dateRange[1] !== last)) {
    throw new Error('TapTap 与国外榜单的归档日期范围不一致。');
  }
  const sourceNote = '收录 TapTap 中国站归档、Fortnite 官方类型榜，以及 Roblox 与 Steam 固定样本榜。各榜日期以页面标注的时区为准。';
  const updatedAt = isDeepStrictEqual(current.boards, boards) ? current.meta.updatedAt : new Date().toISOString();
  const rebuilt = {
    meta: { version: '1.2.0', sourceNote, rankTimeZone: 'UTC', updatedAt, dateRange: [first, last], lastRankDate: last },
    boards
  };
  const result = validate(rebuilt);
  if (!result.ok) throw new Error(result.errors.join('\n'));
  if (process.argv.includes('--write')) {
    if (current.meta.lastRankDate > last) throw new Error('已发布窗口比归档更新，请保留线上数据并在独立副本重建归档。');
    const addedIds = current.boards.filter(board => !boards.some(source => source.id === board.id) &&
      !(board.archived && board.channel === 'TapTap' && board.days.length === 1 &&
        (board.id.startsWith('taptap-official-') || board.id === 'taptap-forum-weekly')));
    if (addedIds.length) throw new Error('当前数据包含其他榜单，请在独立副本重建这一版归档。');
    replaceFile(DATA_FILE, JSON.stringify(rebuilt, null, 2) + '\n');
    replaceFile(BROWSER_FILE, renderBrowserData(rebuilt));
  } else if (!isDeepStrictEqual(current, rebuilt) || readFileSync(BROWSER_FILE, 'utf8') !== renderBrowserData(rebuilt)) {
    throw new Error('归档重算与发布数据不一致，或已发布窗口已经更新。');
  }
  const total = boards.reduce((sum, board) => sum + board.days.reduce((count, day) => count + day.ranks.length, 0), 0);
  console.log(`归档核验通过，共 ${boards.length} 个榜单，${total} 条排名，日期 ${first} 至 ${last}。国外平台用 UTC，TapTap 用北京时间。`);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
