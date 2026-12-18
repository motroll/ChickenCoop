// Run with Node 24+; no packages or build step required.
import { createServer } from 'node:http';
import { randomBytes, randomInt, createHash } from 'node:crypto';
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { dayKey, neighbor, newDay, resolveMove, yard } from '../assets/scripts/Village.ts';

const digest = token => createHash('sha256').update(token).digest('hex');
const location = fileURLToPath(new URL('village-data.json', import.meta.url));
export function villageServer(file = location, now = Date.now, roll = () => randomInt(10000) / 10000) {
    let db = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};
    function handle({ token, move, page = 0 }) {
        const day = dayKey(now());
        if (typeof token !== 'string' || (token && !/^[0-9a-f]{64}$/.test(token))) return { error: '身份无效' };
        const data = structuredClone(db);
        if (!token) {
            if (move || Object.keys(data).length >= 200) return { error: '本村暂时无法加入' };
            token = randomBytes(32).toString('hex');
            const id = String(1001 + Object.keys(data).length);
            data[digest(token)] = { farm: yard(id, '鸡舍 ' + id, day), seq: 0, last: null, plays: 0 };
        }
        const user = data[digest(token)];
        if (!user) return { error: '未找到原鸡栏，请连接原来的村庄' };
        const farms = Object.values(data).map(p => {
            if (p.farm.day < day) p.plays = 0;
            newDay(p.farm, day);
            return p.farm;
        });
        let result = null;
        if (move) {
            const { action, seq, target, revision } = move;
            if (!['steal', 'gift', 'trap', 'take'].includes(action) || !Number.isSafeInteger(seq)
                || typeof target !== 'string' || target.length > 12 || !Number.isSafeInteger(revision)) return { error: '操作格式错误' };
            const stamp = [seq, action, target, revision].join(':');
            if (user.last?.stamp === stamp) result = user.last.result;
            else if (seq !== user.seq + 1) return { error: '鸡栏已更新，请刷新后重试' };
            else {
                const other = farms.find(f => f.id === target);
                result = user.plays >= 8 && action !== 'take' ? { ok: false, text: '每天最多使用 8 张真人互动卡' }
                    : resolveMove(user.farm, other, move, roll);
                if (result.ok && action !== 'take') user.plays++;
                user.last = { stamp, result };
                user.seq = seq;
            }
        }
        const others = farms.filter(f => f.id !== user.farm.id);
        const pages = Math.max(1, Math.ceil(others.length / 3));
        const index = Number.isSafeInteger(page) && page >= 0 ? page % pages : 0;
        const content = JSON.stringify(data);
        if (content !== JSON.stringify(db)) {
            writeFileSync(file + '.tmp', content, { mode: 0o600 });
            renameSync(file + '.tmp', file);
            db = data;
        }
        return { token, seq: user.seq, mine: user.farm, neighbors: others.slice(index * 3, index * 3 + 3).map(neighbor), page: index, pages, result };
    }
    return createServer(async (req, res) => {
        res.setHeader('Access-Control-Allow-Origin', '*');
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
        res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
        res.setHeader('Cache-Control', 'no-store');
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        if (req.method === 'OPTIONS') return res.writeHead(204).end();
        if (req.method !== 'POST' || req.url !== '/village') return res.writeHead(404).end();
        try {
            let raw = '';
            for await (const part of req) {
                raw += part;
                if (raw.length > 2048) return res.writeHead(413).end();
            }
            res.end(JSON.stringify(handle(JSON.parse(raw))));
        } catch { res.writeHead(500).end(JSON.stringify({ error: '鸡栏暂时无法结算，请重试' })); }
    });
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    const host = process.env.COOP_HOST || '127.0.0.1';
    const port = Number(process.env.COOP_PORT || 8787);
    villageServer().listen(port, host, () => console.log(`鸡舍邻里服务：http://${host}:${port}/village`));
}
