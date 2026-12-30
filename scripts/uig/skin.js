// ============================================================
//  フォーム着せ替えキット & RPGメニュー (UI.html 第13章 / S4_formskin ベース)
//    §u§i§g§1 = タイル (3×3)    §u§i§g§2 = スクロール一覧
//    §u§i§g§3 = NPC会話         §u§i§g§4 = 2×4 ショップ
// ============================================================
import { system, ItemStack } from "@minecraft/server";
import { ActionFormData } from "@minecraft/server-ui";
import util from "../util";
import jobdata from "../entity/player/job/jobdata";

export const MARK = {
    tiles: "§u§i§g§1§r",
    list: "§u§i§g§2§r",
    talk: "§u§i§g§3§r",
    shop: "§u§i§g§4§r",
};

export const ICON = (name) => (!name ? "" : name.startsWith("textures/") ? name : `textures/uig/${name}`);
export const FACE = (name) => `textures/uig/face_${name}`;
export const wait = (ticks) => new Promise((done) => system.runTimeout(done, ticks));

/** UserBusy リトライ付きフォーム表示 */
export async function show(player, form) {
    for (let i = 0; i < 40; i++) {
        if (!player.isValid) return undefined;
        const result = await form.show(player);
        if (result.cancelationReason !== "UserBusy") return result;
        await wait(5);
    }
    return undefined;
}

/** UTF-8 バイト長を計算（半角=1, §=2, 日本語=3） */
export function byteLength(text) {
    let n = 0;
    for (const ch of String(text)) {
        const code = ch.codePointAt(0);
        n += code < 0x80 ? 1 : code < 0x800 ? 2 : code < 0x10000 ? 3 : 4;
    }
    return n;
}

/** 指定バイト長にぴったり揃える */
export function fit(text, size, fill = " ") {
    let out = "";
    let n = 0;
    for (const ch of String(text)) {
        const w = byteLength(ch);
        if (n + w > size) break;
        out += ch;
        n += w;
    }
    return out + fill.repeat(Math.max(0, size - n));
}

/** 着せ替えフォーム共通オープン関数 */
async function openSkin(player, mark, title, body, buttons) {
    const form = new ActionFormData().title(MARK[mark] + title).body(body);
    for (const [text, icon] of buttons) form.button(text, ICON(icon));
    const result = await show(player, form);
    if (!result || result.canceled || result.selection === undefined) return undefined;
    await buttons[result.selection]?.[2]?.();
    return result.selection;
}

/** ① タイル画面（最大9ボタン） */
export const tiles = (player, title, body, buttons) =>
    openSkin(player, "tiles", title, body, buttons.slice(0, 9));

/** ② スクロール一覧画面（個数無制限） */
export const list = (player, title, body, buttons) =>
    openSkin(player, "list", title, body, buttons);

/** ③ 会話画面（顔グラフィック＋名前プレート＋最大4選択肢） */
export function talk(player, name, face, words, answers) {
    const buttons = [
        [name, face, undefined],
        ...answers.slice(0, 4).map(([text, work]) => [text, "", work]),
    ];
    return openSkin(player, "talk", name, words, buttons);
}

/** ④ ショップ画面（最大8商品、品名30バイト＋価格文字列） */
export function shop(player, title, moneyText, goods) {
    return openSkin(
        player,
        "shop",
        title,
        moneyText,
        goods.slice(0, 8).map((g) => [
            fit(g.name, 30) + (g.ok ? "§a" : "§c") + g.priceText,
            g.icon,
            g.work,
        ])
    );
}

// ============================================================
//  Lyuseria RPG 連携・着せ替えメニュー実装
// ============================================================

const QUESTS = [
    { id: "q_wood", name: "森の伐採依頼", desc: "原木を5個納品する", icon: "leaf", needId: "minecraft:oak_log", needCount: 5, gold: 120, sp: 1 },
    { id: "q_iron", name: "鉱石の調達", desc: "鉄インゴットを3個納品する", icon: "pickaxe", needId: "minecraft:iron_ingot", needCount: 3, gold: 250, sp: 1 },
    { id: "q_rotten", name: "魔物討伐の証", desc: "腐った肉を5個納品する", icon: "skull", needId: "minecraft:rotten_flesh", needCount: 5, gold: 180, sp: 1 },
    { id: "q_bone", name: "骸骨兵の掃討", desc: "骨を5本納品する", icon: "bow", needId: "minecraft:bone", needCount: 5, gold: 200, sp: 1 },
    { id: "q_dia", name: "希少宝石の献上", desc: "ダイヤモンドを1個納品する", icon: "gem", needId: "minecraft:diamond", needCount: 1, gold: 500, sp: 2 },
];

function countItem(container, typeId) {
    let total = 0;
    for (let i = 0; i < container.size; i++) {
        const it = container.getItem(i);
        if (it?.typeId === typeId) total += it.amount;
    }
    return total;
}

function consumeItem(container, typeId, amount) {
    let left = amount;
    for (let i = 0; i < container.size && left > 0; i++) {
        const it = container.getItem(i);
        if (it?.typeId !== typeId) continue;
        if (it.amount <= left) {
            left -= it.amount;
            container.setItem(i, undefined);
        } else {
            it.amount -= left;
            left = 0;
            container.setItem(i, it);
        }
    }
}

/** スクロール一覧着せ替え: ギルド依頼リスト */
export function openQuestList(player, backFn) {
    const bag = player.getComponent("minecraft:inventory")?.container;
    return list(
        player,
        "ギルド依頼一覧",
        "素材を納品すると §eゴールド(G)§r と §bSP§r を獲得できます。",
        [
            ...QUESTS.map((q) => {
                const have = bag ? countItem(bag, q.needId) : 0;
                const ok = have >= q.needCount;
                return [
                    `${ok ? "§a" : "§f"}${q.name} §7(${have}/${q.needCount})\n§7${q.desc} ／ 報酬: §e${q.gold}G §b+${q.sp}SP`,
                    q.icon,
                    () => {
                        if (!bag || countItem(bag, q.needId) < q.needCount) {
                            player.sendMessage(`§c[Guild] 納品アイテムが足りません (${q.desc})`);
                            return openQuestList(player, backFn);
                        }
                        consumeItem(bag, q.needId, q.needCount);
                        const curMoney = util.score.get(player, "rpg.money") ?? 0;
                        const curSp = util.score.get(player, "rpg.sp") ?? 0;
                        util.score.set(player, "rpg.money", curMoney + q.gold);
                        util.score.set(player, "rpg.sp", curSp + q.sp);
                        player.playSound("random.levelup");
                        player.sendMessage(`§a[Guild] 「${q.name}」達成！ §e+${q.gold}G §b+${q.sp}SP`);
                        return openQuestList(player, backFn);
                    },
                ];
            }),
            ...(backFn ? [["← メニューへもどる", "left", () => backFn(player)]] : []),
        ]
    );
}

const SHOP_GOODS = [
    { name: "木の剣", price: 50, icon: "sword", id: "rpg:wooden_sword", amount: 1 },
    { name: "木の槍", price: 60, icon: "sword", id: "rpg:wooden_spear", amount: 1 },
    { name: "木の斧", price: 80, icon: "pickaxe", id: "rpg:wooden_axe", amount: 1 },
    { name: "木のダガー", price: 55, icon: "sword", id: "rpg:wooden_dagger", amount: 1 },
    { name: "木の弓", price: 70, icon: "bow", id: "rpg:wooden_bow", amount: 1 },
    { name: "矢 ×16", price: 30, icon: "bow", id: "minecraft:arrow", amount: 16 },
    { name: "金のリンゴ", price: 100, icon: "heart", id: "minecraft:golden_apple", amount: 1 },
    { name: "鉄の胸当て", price: 150, icon: "shield", id: "minecraft:iron_chestplate", amount: 1 },
];

/** 2×4ショップ着せ替え: RPG武器・道具屋 */
export function openRpgShop(player, backFn) {
    const money = util.score.get(player, "rpg.money") ?? 0;
    const bag = player.getComponent("minecraft:inventory")?.container;

    return shop(
        player,
        "Lyuseria 武器・道具屋",
        `所持金 §e${money} G`,
        SHOP_GOODS.map((g) => ({
            name: g.name,
            priceText: `${g.price}G`,
            icon: g.icon,
            ok: money >= g.price,
            work: () => {
                const nowMoney = util.score.get(player, "rpg.money") ?? 0;
                if (nowMoney < g.price) {
                    player.sendMessage(`§c[Shop] ゴールドが足りません！（必要: ${g.price}G / 所持: ${nowMoney}G）`);
                    return openRpgShop(player, backFn);
                }
                util.score.set(player, "rpg.money", nowMoney - g.price);
                try {
                    const stack = new ItemStack(g.id, g.amount);
                    const rest = bag?.addItem(stack);
                    if (rest) player.dimension.spawnItem(rest, player.location);
                    player.playSound("random.orb");
                    player.sendMessage(`§a[Shop] §e${g.name}§a を購入しました！ (-${g.price}G)`);
                } catch (e) {
                    util.score.set(player, "rpg.money", nowMoney);
                    player.sendMessage(`§c[Shop] アイテム付与に失敗しました: ${g.id}`);
                }
                return openRpgShop(player, backFn);
            },
        }))
    );
}

/** 会話着せ替え: 旅の商人 NPC */
export function openMerchantTalk(player, backFn) {
    const money = util.score.get(player, "rpg.money") ?? 0;
    return talk(
        player,
        "商人",
        FACE("merchant"),
        `やあ冒険者さん！今の所持金は §e${money}G§f だね。\n武器や回復品を揃えていくかい？`,
        [
            ["お店を見る", () => openRpgShop(player, () => openMerchantTalk(player, backFn))],
            ["ギルド依頼を見る", () => openQuestList(player, () => openMerchantTalk(player, backFn))],
            ["賢者の噂を聞く", () => openSageTalk(player, backFn)],
            [backFn ? "もどる" : "さようなら", backFn ? () => backFn(player) : undefined],
        ]
    );
}

/** 会話着せ替え: 転職の賢者 NPC */
export function openSageTalk(player, backFn) {
    const jobId = util.score.get(player, "rpg.job") ?? 0;
    const jobName = jobdata[jobId]?.name ?? "ファイター";
    return talk(
        player,
        "賢者",
        FACE("sage"),
        `ほう…そなたの今の職業は §a${jobName}§f じゃな。\n新たな道（職業）へ転じるか？`,
        [
            ["転職する", () => openJobSelect(player, () => openSageTalk(player, backFn))],
            ["助言を聞く", () =>
                talk(
                    player,
                    "賢者",
                    FACE("sage"),
                    "武器ごとに専用スキルをセットできるぞ。\nShift+右クリックで通常1、Shift+左クリックで通常2じゃ！",
                    [["なるほど", () => openSageTalk(player, backFn)]]
                )
            ],
            ["商人の所へ", () => openMerchantTalk(player, backFn)],
            [backFn ? "もどる" : "立ち去る", backFn ? () => backFn(player) : undefined],
        ]
    );
}

/** スクロール一覧着せ替え: 職業選択 */
export function openJobSelect(player, backFn) {
    const currentId = util.score.get(player, "rpg.job") ?? 0;
    const JOB_ICONS = ["sword", "boot", "shield", "flame", "star", "bow", "crown"];
    return list(
        player,
        "職業の選択",
        "なりたい職業を選ぶとステータス補正が切り替わります。",
        [
            ...jobdata.map((job, idx) => {
                const st = job.initial;
                const active = idx === currentId ? " §a[現在]" : "";
                return [
                    `§f${job.name}${active}\n§7初期 HP:${st.maxhp} MP:${st.maxmp} STR:${st.str} DEF:${st.def} INT:${st.int} AGI:${st.agi}`,
                    JOB_ICONS[idx % JOB_ICONS.length],
                    () => {
                        util.score.set(player, "rpg.job", idx);
                        player.playSound("random.levelup");
                        player.sendMessage(`§a[Job] §e${job.name}§a に転職しました！`);
                        return openJobSelect(player, backFn);
                    },
                ];
            }),
            ...(backFn ? [["← もどる", "left", () => backFn(player)]] : []),
        ]
    );
}

/** 着せ替えフォーム見本メニュー（4種類すべて試せるハブ） */
export function openSkinMenu(player, backFn) {
    return tiles(player, "着せ替えフォーム", "試したいUIデザインを選んでください", [
        ["武器・道具屋", "coin", () => openRpgShop(player, () => openSkinMenu(player, backFn))],
        ["ギルド依頼一覧", "book", () => openQuestList(player, () => openSkinMenu(player, backFn))],
        ["商人と話す", "chat", () => openMerchantTalk(player, () => openSkinMenu(player, backFn))],
        ["賢者と話す", "star", () => openSageTalk(player, () => openSkinMenu(player, backFn))],
        ["転職リスト", "crown", () => openJobSelect(player, () => openSkinMenu(player, backFn))],
        ...(backFn ? [["← もどる", "left", () => backFn(player)]] : []),
    ]);
}
