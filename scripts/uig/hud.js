// ============================================================
//  HUD データ送信キュー (UI.html 第12章 / S3_hud ベース)
//  ・uig.hp:    ホットバー左の ❤ HP/MAXHP
//  ・uig.lv:    満腹度上の Lv.X(EXP/NEXT)
//  ・uig.gold:  満腹度右の XXG + 金塊アイコン（色コード無しで右端固定）
//  ・uig.cd:    左下すぐのスキルCL(クールタイム)表示
// ============================================================
import { system, world } from "@minecraft/server";

const GAP = 3; // 3tick間隔（同フレームでのsetTitle上書き消失を防止。単発変更時は待機0で即時送信）
const lines = new Map(); // player.id -> { sent: {}, queue: Map, next: number }

const DEFAULT_CFG = {
    hp: true,
    lv: true,
    cd: true,
};

const lineOf = (player) => {
    if (!lines.has(player.id)) {
        lines.set(player.id, { sent: {}, queue: new Map(), next: 0 });
    }
    return lines.get(player.id);
};

/** 0〜1 の割合を 000, 005, ..., 100 の3桁文字列に変換 */
export function gauge(rate) {
    const safe = Number.isFinite(rate) ? rate : 0;
    const n = Math.round(Math.max(0, Math.min(1, safe)) * 20) * 5;
    return String(n).padStart(3, "0");
}

export function getHudConfig(player) {
    try {
        const raw = player.getDynamicProperty("uig:hud_cfg");
        if (typeof raw === "string") {
            return { ...DEFAULT_CFG, ...JSON.parse(raw) };
        }
    } catch (_) { }
    return { ...DEFAULT_CFG };
}

export function setHudConfig(player, cfg) {
    const merged = { ...DEFAULT_CFG, ...cfg };
    player.setDynamicProperty("uig:hud_cfg", JSON.stringify(merged));
    if (!merged.hp) setHud(player, "hp", "");
    if (!merged.lv) {
        setHud(player, "lv", "");
        setHud(player, "gold", "");
    }
    if (!merged.cd) setHud(player, "cd", "");
    return merged;
}

/** 指定チャンネル（hp / lv / gold / cd）のHUDを更新（"" で非表示） */
export function setHud(player, channel, text) {
    const line = lineOf(player);
    if (line.sent[channel] === text) return;
    line.sent[channel] = text;
    line.queue.set(channel, text);
}

/** 全HUDチャンネルを再送 */
export function resendHud(player) {
    const line = lineOf(player);
    for (const [channel, text] of Object.entries(line.sent)) {
        line.queue.set(channel, text);
    }
}

/** ロード完了タイミング差を吸収するため段階的に再送を予約 */
function scheduleResend(player) {
    for (const delay of [10, 35, 70]) {
        system.runTimeout(() => {
            if (player?.isValid) resendHud(player);
        }, delay);
    }
}

/** 通常の画面中央タイトルを表示（表示中はHUDデータ送信を一時待機） */
export function showTitle(player, title, options = {}) {
    const o = { fadeInDuration: 10, stayDuration: 40, fadeOutDuration: 10, ...options };
    player.onScreenDisplay.setTitle(title, o);
    const waitTicks = o.fadeInDuration + o.stayDuration + o.fadeOutDuration + 2;
    lineOf(player).next = system.currentTick + waitTicks;
}

system.runInterval(() => {
    for (const player of world.getAllPlayers()) {
        if (!player.isValid) continue;
        const line = lines.get(player.id);
        if (!line || line.queue.size === 0 || system.currentTick < line.next) continue;
        const [channel, text] = line.queue.entries().next().value;
        line.queue.delete(channel);
        line.next = system.currentTick + GAP;
        player.onScreenDisplay.setTitle(`uig.${channel}:${text}`, {
            fadeInDuration: 0,
            stayDuration: 1,
            fadeOutDuration: 0
        });
    }
}, 1);

// /reload や /reload all 直後にも既存プレイヤーへ確実に再送
for (const delay of [10, 35, 70]) {
    system.runTimeout(() => {
        for (const p of world.getAllPlayers()) {
            if (p.isValid) resendHud(p);
        }
    }, delay);
}

world.afterEvents.playerLeave.subscribe((ev) => lines.delete(ev.playerId));
world.afterEvents.playerSpawn.subscribe((ev) => scheduleResend(ev.player));
