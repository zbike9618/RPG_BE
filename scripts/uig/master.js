// ============================================================
//  超高難易度カスタムUI 5種 (UI.html 第17章 / S6_master × Lyuseria RPG連携)
//    §u§i§m§1 = スキルツリー   §u§i§m§2 = 3タブ図鑑
//    §u§i§m§3 = 9×3 宝箱       §u§i§m§4 = 3Dプレイヤー＋3連ゲージステータス
//    §u§i§m§5 = 魔法陣アニメ付きガチャ
// ============================================================
import { ItemStack } from "@minecraft/server";
import { ActionFormData, MessageFormData } from "@minecraft/server-ui";
import util from "../util";
import jobdata from "../entity/player/job/jobdata";
import { getRequiredExp } from "../entity/player/levelUp";
import skill from "../entity/player/skill/skill";
import skillData from "../entity/player/skill/skillData";
import { showSkillMenu } from "../entity/player/skill/skillmenu";
import weapondata from "../weapon/weapondata";
import armordata from "../weapon/armordata";
import { ICON, show, wait, fit, tiles } from "./skin";
import { gauge } from "./hud";

const MARK = {
    skill: "§u§i§m§1§r",
    tabs: "§u§i§m§2§r",
    chest: "§u§i§m§3§r",
    status: "§u§i§m§4§r",
    gacha: "§u§i§m§5§r",
};

async function openMaster(player, mark, title, body, buttons) {
    const form = new ActionFormData().title(MARK[mark] + title).body(body);
    for (const [text, icon] of buttons) form.button(text, ICON(icon));
    const result = await show(player, form);
    if (!result || result.canceled || result.selection === undefined) return undefined;
    await buttons[result.selection]?.[2]?.();
    return result.selection;
}

// ============================================================
//  1. スキルツリー (Lyuseria の実スキル8種と連動)
// ============================================================
const TREE_NODES = [
    { id: "attackPower", name: "攻撃力強化", icon: "star", need: [], cost: 0, desc: "【パッシブ】すべての基礎。常時攻撃力が上昇する" },
    { id: "windstep", name: "疾風歩", icon: "boot", need: [0], cost: 1, desc: "【通常スキル】風を纏って素早く前方へ踏み込む (1SP)" },
    { id: "tyoukasoku", name: "超加速", icon: "leaf", need: [1], cost: 2, desc: "【通常スキル】身体能力を極限まで加速させる (2SP)" },
    { id: "fireball", name: "火炎球", icon: "flame", need: [0], cost: 1, desc: "【通常スキル】前方に灼熱の火炎球を放つ (1SP)" },
    { id: "spinattack", name: "回転斬り", icon: "sword", need: [3], cost: 2, desc: "【通常スキル】周囲の敵を薙ぎ払う回転攻撃 (2SP)" },
    { id: "teppeki", name: "鉄壁", icon: "shield", need: [0], cost: 1, desc: "【パッシブ】防御力を高め被ダメージを抑える (1SP)" },
    { id: "heal_light", name: "癒しの光", icon: "heart", need: [5], cost: 2, desc: "【通常スキル】聖なる光でHPを回復する (2SP)" },
    { id: "tenjoutenge", name: "天上天下", icon: "crown", need: [2, 4, 6], cost: 3, desc: "【奥義スキル】3系統を極めし者の究極技 (3SP)" },
];

function ensureInitialTree(player) {
    if (!player.getDynamicProperty("uig:tree_init")) {
        player.setDynamicProperty("uig:tree_init", true);
        if (!skill.have(player, TREE_NODES[0].id)) {
            skill.add(player, TREE_NODES[0].id, { stage: 0 });
        }
        const curSp = util.score.get(player, "rpg.sp") ?? 0;
        if (curSp <= 0) util.score.set(player, "rpg.sp", 3);
    }
}

function getSp(player) {
    return util.score.get(player, "rpg.sp") ?? 0;
}

function nodeState(player, idx) {
    const node = TREE_NODES[idx];
    if (skill.have(player, node.id)) return "2"; // 習得済み
    const reqOk = node.need.every((n) => skill.have(player, TREE_NODES[n].id));
    return reqOk && getSp(player) >= node.cost ? "1" : "0";
}

export function openSkillTree(player) {
    ensureInitialTree(player);
    const sp = getSp(player);
    const buttons = TREE_NODES.map((node, i) => [
        nodeState(player, i) + fit(node.name, 18, "~") + node.desc,
        node.icon,
        () => onPressSkillNode(player, i),
    ]);
    buttons.push(["装備／＋SP", "", () => openTreeSubAction(player)]);
    return openMaster(player, "skill", "スキルツリー", `SP §e${sp}§r §7(ノード選択で習得・装備)`, buttons);
}

async function onPressSkillNode(player, idx) {
    const node = TREE_NODES[idx];
    const st = nodeState(player, idx);

    if (st === "2") {
        // 習得済み → セット画面を開くか確認
        const form = new MessageFormData()
            .title(`§a習得済み: ${node.name}`)
            .body(`${node.desc}\n\nスキル装備メニューを開いてセットしますか？`)
            .button1("ツリーにもどる")
            .button2("スキル装備を開く");
        const ans = await show(player, form);
        if (ans?.selection === 1) return showSkillMenu(player);
        return openSkillTree(player);
    }

    if (st === "0") {
        const reqNames = node.need.map((n) => TREE_NODES[n].name).join("・") || "なし";
        player.sendMessage(`§c[SkillTree] 「${node.name}」はまだ習得できません（前提: ${reqNames} / 必要SP: ${node.cost}）`);
        return openSkillTree(player);
    }

    const confirm = new MessageFormData()
        .title(node.name)
        .body(`${node.desc}\n\nSP を §e${node.cost}§f 消費して習得しますか？（所持SP: ${getSp(player)}）`)
        .button1("やめる")
        .button2("習得する");
    const ans = await show(player, confirm);
    if (ans?.selection === 1 && getSp(player) >= node.cost) {
        util.score.set(player, "rpg.sp", getSp(player) - node.cost);
        skill.add(player, node.id, { stage: 0 });
        player.playSound("random.levelup");
        player.sendMessage(`§a[SkillTree] スキル「§e${node.name}§a」を習得しました！`);
    }
    return openSkillTree(player);
}

async function openTreeSubAction(player) {
    const money = util.score.get(player, "rpg.money") ?? 0;
    const form = new ActionFormData()
        .title("§u§i§g§2§rスキル管理・SP獲得")
        .body(`現在のSP: §b${getSp(player)}§r ／ 所持金: §e${money}G`)
        .button("スキルを武器・パッシブ枠にセットする", "textures/uig/sword")
        .button("100G で ＋1 SP 購入する", "textures/uig/coin")
        .button("← スキルツリーにもどる", "textures/uig/left");
    const res = await show(player, form);
    if (!res || res.canceled) return;
    if (res.selection === 0) return showSkillMenu(player);
    if (res.selection === 1) {
        const curMoney = util.score.get(player, "rpg.money") ?? 0;
        if (curMoney < 100) {
            player.sendMessage("§c[SkillTree] ゴールドが足りません（100G必要です）");
        } else {
            util.score.set(player, "rpg.money", curMoney - 100);
            util.score.set(player, "rpg.sp", getSp(player) + 1);
            player.playSound("random.orb");
            player.sendMessage("§a[SkillTree] 100G を支払って §b+1 SP§a 獲得しました！");
        }
        return openSkillTree(player);
    }
    return openSkillTree(player);
}

// ============================================================
//  2. 3タブ図鑑 (武器 / 防具 / スキル が通信待ちゼロで切り替わる)
// ============================================================
const WEAPON_NAMES = {
    "rpg:wooden_sword": ["木の剣", "sword"],
    "rpg:wooden_spear": ["木の槍", "sword"],
    "rpg:wooden_axe": ["木の斧", "pickaxe"],
    "rpg:wooden_dagger": ["木のダガー", "sword"],
    "rpg:wooden_bow": ["木の弓", "bow"],
};

function formatStatMap(st = {}) {
    return Object.entries(st)
        .map(([k, v]) => `${k.toUpperCase()}+${v}`)
        .join(" ");
}

export function openEncyclopedia(player) {
    const tabHeader = ["武器", "防具", "スキル"].map((t) => fit(t, 12, "~")).join("");
    const buttons = [];

    // ① 武器タブ (weapondata)
    for (const [id, data] of Object.entries(weapondata)) {
        const [jpName, icon] = WEAPON_NAMES[id] ?? [id.replace("rpg:", ""), "sword"];
        const stats = formatStatMap(data.st);
        buttons.push([
            `①${jpName} §7(CT:${data.cl})\n§7補正: §e${stats}`,
            icon,
            () => {
                player.sendMessage(`§e【武器図鑑】${jpName}§r (${id}) - CT:${data.cl} / ${stats}`);
                return openEncyclopedia(player);
            },
        ]);
    }

    // ② 防具タブ (armordata)
    for (const [id, data] of Object.entries(armordata)) {
        const shortName = id.replace("minecraft:", "").replace(/_/g, " ");
        const stats = formatStatMap(data.st);
        buttons.push([
            `②${shortName}\n§7補正: §b${stats}`,
            "shield",
            () => {
                player.sendMessage(`§b【防具図鑑】${shortName}§r - ${stats}`);
                return openEncyclopedia(player);
            },
        ]);
    }

    // ③ スキルタブ (skillData)
    for (const [id, sd] of Object.entries(skillData)) {
        const learned = skill.have(player, id);
        const kind = sd.type === 0 ? "§a[パッシブ]" : sd.isCharge ? "§6[チャージ]" : "§9[通常]";
        const icon = sd.type === 0 ? "shield" : sd.isCharge ? "crown" : "flame";
        buttons.push([
            `③${sd.name} ${kind} ${learned ? "§e★習得済" : "§8未習得"}\n§7${(sd.description ?? "").slice(0, 26)}`,
            icon,
            () => {
                player.sendMessage(`§6【スキル図鑑】${sd.name}§r ${kind}\n§f${sd.description ?? "説明なし"}`);
                return openEncyclopedia(player);
            },
        ]);
    }

    return openMaster(player, "tabs", "Lyuseria 冒険図鑑", tabHeader, buttons);
}

// ============================================================
//  3. 9×3 宝箱UI (ゴールド・RPG武器・消耗品入り)
// ============================================================
const INITIAL_TREASURE = {
    1: ["150ゴールド", "coin", 15, "rpg:gold_reward"],
    3: ["ダイヤモンド", "gem", 3, "minecraft:diamond"],
    5: ["木の剣", "sword", 1, "rpg:wooden_sword"],
    7: ["エメラルド", "emerald", 5, "minecraft:emerald"],
    11: ["金のリンゴ", "heart", 2, "minecraft:golden_apple"],
    13: ["王の兜", "crown", 1, "minecraft:golden_helmet"],
    15: ["木の弓", "bow", 1, "rpg:wooden_bow"],
    20: ["矢の束", "bow", 16, "minecraft:arrow"],
    24: ["スキルポイント結晶 (+1SP)", "star", 1, "rpg:sp_reward"],
};

const playerBoxes = new Map();

export function openTreasureChest(player) {
    if (!playerBoxes.has(player.id)) {
        playerBoxes.set(
            player.id,
            new Map(Object.entries(INITIAL_TREASURE).map(([k, v]) => [Number(k), [...v]]))
        );
    }
    const box = playerBoxes.get(player.id);

    const buttons = [];
    for (let i = 0; i < 27; i++) {
        const item = box.get(i);
        if (!item) {
            buttons.push(["", ""]);
            continue;
        }
        const [name, icon, amount] = item;
        const count = amount <= 1 ? "  " : String(Math.min(99, amount)).padStart(2, " ");
        buttons.push([
            count + name,
            icon,
            () => {
                takeTreasure(player, box, i);
                return openTreasureChest(player);
            },
        ]);
    }

    buttons.push(["ぜんぶ取る", "", () => [...box.keys()].forEach((i) => takeTreasure(player, box, i))]);
    buttons.push([
        "補充する",
        "",
        () => {
            playerBoxes.delete(player.id);
            return openTreasureChest(player);
        },
    ]);
    buttons.push(["とじる", ""]);

    return openMaster(
        player,
        "chest",
        "古代の宝箱",
        box.size ? "スロットを押すと取り出せます（ホバーで名前表示）" : "からっぽです",
        buttons
    );
}

function takeTreasure(player, box, slotIdx) {
    const entry = box.get(slotIdx);
    if (!entry) return;
    const [name, , amount, typeId] = entry;
    box.delete(slotIdx);

    if (typeId === "rpg:gold_reward") {
        const gain = amount * 10;
        util.score.set(player, "rpg.money", (util.score.get(player, "rpg.money") ?? 0) + gain);
        player.sendMessage(`§e[Chest] ${gain}G を手に入れました！`);
    } else if (typeId === "rpg:sp_reward") {
        util.score.set(player, "rpg.sp", (util.score.get(player, "rpg.sp") ?? 0) + amount);
        player.sendMessage(`§b[Chest] +${amount} SP を手に入れました！`);
    } else {
        try {
            const container = player.getComponent("minecraft:inventory")?.container;
            const rest = container?.addItem(new ItemStack(typeId, amount));
            if (rest) player.dimension.spawnItem(rest, player.location);
            player.sendMessage(`§a[Chest] ${name} ×${amount} を手に入れました！`);
        } catch (_) { }
    }
    player.playSound("random.pop");
}

// ============================================================
//  4. 3Dプレイヤー＆3連ゲージ付き RPGステータス画面
// ============================================================
export function openMasterStatus(player) {
    const sc = util.score;
    const lv = sc.get(player, "rpg.level") || 1;
    const exp = sc.get(player, "rpg.exp") || 0;
    const nextExp = Math.max(1, getRequiredExp(lv));

    const hp = sc.get(player, "rpg.hp") ?? 0;
    const maxhp = Math.max(1, sc.get(player, "rpg.maxhp_do") || 100);
    const mp = sc.get(player, "rpg.mp") ?? 0;
    const maxmp = Math.max(1, sc.get(player, "rpg.maxmp_do") || 100);

    const jobId = sc.get(player, "rpg.job") || 0;
    const jobName = jobdata[jobId]?.name ?? "ファイター";
    const money = sc.get(player, "rpg.money") ?? 0;
    const sp = sc.get(player, "rpg.sp") ?? 0;

    const str = sc.get(player, "rpg.str_do") ?? 0;
    const def = sc.get(player, "rpg.def_do") ?? 0;
    const int = sc.get(player, "rpg.int_do") ?? 0;
    const agi = sc.get(player, "rpg.agi_do") ?? 0;
    const luk = sc.get(player, "rpg.luk_do") ?? 0;
    const crt = sc.get(player, "rpg.crt_do") ?? 0;
    const res = sc.get(player, "rpg.res_do") ?? 0;
    const hpregen = sc.get(player, "rpg.hpregen_do") ?? 0;
    const mpregen = sc.get(player, "rpg.mpregen_do") ?? 0;

    const barPrefix =
        "a" + gauge(hp / maxhp) +
        "b" + gauge(mp / maxmp) +
        "c" + gauge(exp / nextExp);

    const statsText = [
        `§e${player.name} §7/ §a${jobName} §fLv.§b${lv}`,
        `§cHP §f${hp}§7/${maxhp}   §9MP §f${mp}§7/${maxmp}`,
        `§aEXP §f${exp}§7/${nextExp}   §e${money}G   §bSP ${sp}`,
        `§cSTR §f${str}   §7DEF §f${def}   §dINT §f${int}`,
        `§eAGI §f${agi}   §6LUK §f${luk}   §6CRT §f${crt}%`,
        `§3RES §f${res}   §aHP回復 §f${hpregen}   §bMP回復 §f${mpregen}`,
    ].join("\n");

    return openMaster(player, "status", "ステータス", barPrefix + statsText, [
        ["スキル装備", "", () => showSkillMenu(player)],
        ["とじる", ""],
    ]);
}

// ============================================================
//  5. 魔法陣アニメーション付き RPGガチャ (1回 50G、初回無料)
// ============================================================
const GACHA_COST = 50;
const GACHA_POOL = [
    { name: "金のリンゴ ×2", icon: "heart", rank: 1, w: 32, item: ["minecraft:golden_apple", 2] },
    { name: "矢 ×32", icon: "bow", rank: 1, w: 26, item: ["minecraft:arrow", 32] },
    { name: "木の槍", icon: "sword", rank: 2, w: 14, item: ["rpg:wooden_spear", 1] },
    { name: "木の弓", icon: "bow", rank: 2, w: 12, item: ["rpg:wooden_bow", 1] },
    { name: "ダイヤの胸当て", icon: "shield", rank: 3, w: 8, item: ["minecraft:diamond_chestplate", 1] },
    { name: "スキル結晶 (+2 SP)", icon: "star", rank: 3, w: 5, sp: 2 },
    { name: "奥義書: 雷光麻痺", icon: "bolt", rank: 4, w: 2, skillId: "paralyze" },
    { name: "神話防具: ネザライト兜", icon: "crown", rank: 4, w: 1, item: ["minecraft:netherite_helmet", 1] },
];

function drawPrize() {
    let r = Math.random() * GACHA_POOL.reduce((s, p) => s + p.w, 0);
    for (const p of GACHA_POOL) {
        r -= p.w;
        if (r < 0) return p;
    }
    return GACHA_POOL[0];
}

export async function openGacha(player) {
    const freeUsed = player.getDynamicProperty("uig:gacha_free");
    const curMoney = util.score.get(player, "rpg.money") ?? 0;

    if (freeUsed) {
        if (curMoney < GACHA_COST) {
            player.sendMessage(`§c[Gacha] ゴールドが足りません！（1回 ${GACHA_COST}G ／ 所持: ${curMoney}G）`);
            return;
        }
        util.score.set(player, "rpg.money", curMoney - GACHA_COST);
    } else {
        player.setDynamicProperty("uig:gacha_free", true);
        player.sendMessage("§e[Gacha] 初回無料ボーナスでガチャを回しました！");
    }

    const prize = drawPrize();
    if (prize.item) {
        try {
            const bag = player.getComponent("minecraft:inventory")?.container;
            const rest = bag?.addItem(new ItemStack(prize.item[0], prize.item[1]));
            if (rest) player.dimension.spawnItem(rest, player.location);
        } catch (_) { }
    }
    if (prize.sp) {
        util.score.set(player, "rpg.sp", (util.score.get(player, "rpg.sp") ?? 0) + prize.sp);
    }
    if (prize.skillId) {
        if (!skill.have(player, prize.skillId)) {
            skill.add(player, prize.skillId, { stage: 0 });
        } else {
            util.score.set(player, "rpg.sp", (util.score.get(player, "rpg.sp") ?? 0) + 3);
        }
    }

    player.playSound("beacon.activate");
    wait(30).then(() => {
        if (player.isValid) {
            player.playSound(prize.rank >= 3 ? "random.levelup" : "random.orb");
        }
    });

    const rankColors = { 1: "§f[N] ", 2: "§b[R] ", 3: "§d[SR] ", 4: "§6§l[SSR] " };
    return openMaster(player, "gacha", "ガチャ", String(prize.rank), [
        [`${rankColors[prize.rank]}${prize.name}`, prize.icon],
        [`もう一度 (${GACHA_COST}G)`, "", () => openGacha(player)],
        ["おわる", ""],
    ]);
}

/** 高難度カスタムUIハブメニュー */
export function openMasterMenu(player, backFn) {
    return tiles(player, "高難度カスタムUI", "UI.html 第17章の全5画面を操作できます", [
        ["3Dステータス", "person", () => openMasterStatus(player)],
        ["スキルツリー", "star", () => openSkillTree(player)],
        ["3タブ冒険図鑑", "book", () => openEncyclopedia(player)],
        ["9×3 宝箱", "chest", () => openTreasureChest(player)],
        ["魔法陣ガチャ", "gift", () => openGacha(player)],
        ["武器スキル設定", "sword", () => showSkillMenu(player)],
        ...(backFn ? [["← もどる", "left", () => backFn(player)]] : []),
    ]);
}
