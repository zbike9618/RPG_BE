// ============================================================
//  データ駆動UI / DDUI (UI.html 第16章 / S7_ddui × Lyuseria RPG連携)
//  画面を開いたままリアルタイムに中身が変わるフォーム (Minecraft 1.26.30+)
// ============================================================
import { system, ItemStack } from "@minecraft/server";
import * as serverUi from "@minecraft/server-ui";
import util from "../util";
import { getRequiredExp } from "../entity/player/levelUp";
import skill from "../entity/player/skill/skill";
import skillData from "../entity/player/skill/skillData";
import weapondata from "../weapon/weapondata";
import armordata from "../weapon/armordata";
import { getHudConfig, setHudConfig } from "./hud";
import { show as showActionForm } from "./skin";

function hasDduiSupport() {
    return typeof serverUi.CustomForm === "function" && typeof serverUi.ObservableString === "function";
}

async function showDdui(form) {
    for (let i = 0; i < 40; i++) {
        const reason = await form.show();
        if (reason !== "UserBusy") return reason;
        if (typeof system.waitTicks === "function") {
            await system.waitTicks(5);
        } else {
            await new Promise((r) => system.runTimeout(r, 5));
        }
    }
    return "UserBusy";
}

async function warnUnsupported(player, backFn) {
    const form = new serverUi.ActionFormData()
        .title("§u§i§g§2§rDDUI（データ駆動UI）")
        .body(
            "§eお使いのマイクラ本体バージョンでは CustomForm (DDUI) がまだ有効になっていません。\n\n" +
            "§f・DDUI は §aMinecraft 1.26.30 以上§f（@minecraft/server-ui 2.1.0 / beta）で動作します。\n" +
            "§7・HUD窓、着せ替えフォーム、3Dステータス、スキルツリー、タブ図鑑、ガチャは現在のバージョンでもそのままお使いいただけます！"
        )
        .button("もどる", "textures/uig/left");
    await showActionForm(player, form);
    if (backFn) return backFn(player);
}

// ============================================================
//  1. 開いたまま 0.25秒ごとに HP / MP / EXP / 座標 が動くライブ画面
// ============================================================
export async function openDduiLive(player) {
    if (!hasDduiSupport()) return warnUnsupported(player);
    const { CustomForm, ObservableString } = serverUi;

    const liveText = new ObservableString("");
    const makeBar = (cur, max, len = 12) => {
        const filled = Math.max(0, Math.min(len, Math.round((cur / Math.max(1, max)) * len)));
        return "█".repeat(filled) + "░".repeat(len - filled);
    };

    const update = () => {
        const sc = util.score;
        const hp = sc.get(player, "rpg.hp") ?? 0;
        const maxhp = Math.max(1, sc.get(player, "rpg.maxhp_do") || 100);
        const mp = sc.get(player, "rpg.mp") ?? 0;
        const maxmp = Math.max(1, sc.get(player, "rpg.maxmp_do") || 100);
        const lv = sc.get(player, "rpg.level") || 1;
        const exp = sc.get(player, "rpg.exp") ?? 0;
        const nxt = Math.max(1, getRequiredExp(lv));
        const money = sc.get(player, "rpg.money") ?? 0;
        const { x, y, z } = player.location;

        liveText.setData(
            `§eLv.${lv}§r  所持金 §6${money}G§r\n` +
            `§cHP ${makeBar(hp, maxhp)} §f${hp}/${maxhp}\n` +
            `§9MP ${makeBar(mp, maxmp)} §f${mp}/${maxmp}\n` +
            `§aEXP ${makeBar(exp, nxt)} §f${exp}/${nxt}\n` +
            `§7座標 ${x.toFixed(1)}, ${y.toFixed(1)}, ${z.toFixed(1)}`
        );
    };
    update();
    const timer = system.runInterval(() => {
        if (player.isValid) update();
    }, 5);

    const form = new CustomForm(player, "リアルタイムRPGモニター");
    form.label(liveText);
    form.divider();
    form.button("HP・MPを 全回復する", () => {
        util.score.set(player, "rpg.hp", util.score.get(player, "rpg.maxhp_do") || 100);
        util.score.set(player, "rpg.mp", util.score.get(player, "rpg.maxmp_do") || 100);
        player.playSound("random.orb");
        update();
    });
    form.button("お試し +20 EXP / +50 G", () => {
        util.score.set(player, "rpg.exp", (util.score.get(player, "rpg.exp") ?? 0) + 20);
        util.score.set(player, "rpg.money", (util.score.get(player, "rpg.money") ?? 0) + 50);
        player.playSound("random.orb");
        update();
    });
    form.closeButton();

    await showDdui(form);
    system.clearRun(timer);
}

// ============================================================
//  2. スイッチやスライダーを動かした瞬間にプレビュー＆HUDが変わる設定画面
// ============================================================
export async function openDduiSettings(player) {
    if (!hasDduiSupport()) return warnUnsupported(player);
    const { CustomForm, ObservableString, ObservableNumber, ObservableBoolean } = serverUi;

    const COLORS = [["白", "§f"], ["緑", "§a"], ["水色", "§b"], ["金色", "§6"], ["桃色", "§d"]];
    const hudCfg = getHudConfig(player);
    const savedStyle = JSON.parse(
        player.getDynamicProperty("uig:ddui_style") ?? '{"size":10,"color":1,"name":"HP"}'
    );

    const showHp = new ObservableBoolean(hudCfg.hp !== false, { clientWritable: true });
    const showLv = new ObservableBoolean(hudCfg.lv !== false, { clientWritable: true });
    const showCd = new ObservableBoolean(hudCfg.cd !== false, { clientWritable: true });

    const barSize = new ObservableNumber(savedStyle.size, { clientWritable: true });
    const barColor = new ObservableNumber(savedStyle.color, { clientWritable: true });
    const barName = new ObservableString(savedStyle.name, { clientWritable: true });
    const preview = new ObservableString("");

    const draw = () => {
        const c = COLORS[barColor.getData()]?.[1] ?? "§a";
        const n = barSize.getData();
        const filled = Math.ceil(n * 0.7);
        const activeWindows = [
            showHp.getData() ? "HP表示" : null,
            showLv.getData() ? "Lv・所持金" : null,
            showCd.getData() ? "左下スキルCL" : null,
        ].filter(Boolean);

        preview.setData(
            `表示中HUD: §e${activeWindows.length ? activeWindows.join("・") : "なし"}§r\n` +
            `${c}${barName.getData()} ${"█".repeat(filled)}§8${"█".repeat(n - filled)}`
        );
    };

    for (const obs of [showHp, showLv, showCd, barSize, barColor, barName]) {
        obs.subscribe(draw);
    }
    draw();

    const form = new CustomForm(player, "リアルタイムHUD設定");
    form.header("リアルタイム見本");
    form.label(preview);
    form.divider();
    form.toggle("ホットバー左: HPを表示", showHp);
    form.toggle("満腹度上: Lv・EXP・所持金を表示", showLv);
    form.toggle("左下: スキルCLを表示", showCd);
    form.textField("見本ラベル名", barName, { description: "ゲージ見本のラベル文字" });
    form.slider("見本ゲージの長さ", barSize, 5, 20, { step: 1 });
    form.dropdown("見本ゲージの色", barColor, COLORS.map(([label], value) => ({ label, value })));

    form.button("保存して反映", () => {
        setHudConfig(player, {
            hp: showHp.getData(),
            lv: showLv.getData(),
            cd: showCd.getData(),
        });
        player.setDynamicProperty(
            "uig:ddui_style",
            JSON.stringify({ size: barSize.getData(), color: barColor.getData(), name: barName.getData() })
        );
        player.playSound("random.orb");
        player.sendMessage("§a[HUD] 設定をリアルタイム反映しました！");
        form.close();
    });
    form.closeButton();
    await showDdui(form);
}

// ============================================================
//  3. 個数を変えると合計Gが即計算され、不足時は購入ボタンがロックされるお店
// ============================================================
const DDUI_GOODS = [
    { name: "金のリンゴ", price: 100, id: "minecraft:golden_apple" },
    { name: "矢", price: 5, id: "minecraft:arrow" },
    { name: "木の剣", price: 50, id: "rpg:wooden_sword" },
    { name: "木の弓", price: 70, id: "rpg:wooden_bow" },
    { name: "ダイヤモンド", price: 300, id: "minecraft:diamond" },
];

export async function openDduiShop(player) {
    if (!hasDduiSupport()) return warnUnsupported(player);
    const { CustomForm, MessageBox, ObservableString, ObservableNumber, ObservableBoolean } = serverUi;

    const which = new ObservableNumber(0, { clientWritable: true });
    const amount = new ObservableNumber(1, { clientWritable: true });
    const total = new ObservableString("");
    const cannotBuy = new ObservableBoolean(false);

    const update = () => {
        const g = DDUI_GOODS[which.getData()];
        const sum = g.price * amount.getData();
        const money = util.score.get(player, "rpg.money") ?? 0;
        total.setData(`合計 §e${sum} G§r   ／   所持金 ${money >= sum ? "§a" : "§c"}${money} G`);
        cannotBuy.setData(sum > money);
    };
    which.subscribe(update);
    amount.subscribe(update);
    update();

    let buying = false;
    const form = new CustomForm(player, "DDUI リアルタイム道具屋");
    form.dropdown("商品", which, DDUI_GOODS.map((g, value) => ({ label: `${g.name}（${g.price}G）`, value })));
    form.slider("購入個数", amount, 1, 16, { step: 1 });
    form.label(total);
    form.button(
        "購入する",
        () => {
            buying = true;
            form.close();
        },
        { disabled: cannotBuy, tooltip: "ゴールドが足りないと押せません" }
    );
    form.closeButton();
    await showDdui(form);
    if (!buying) return;

    const goods = DDUI_GOODS[which.getData()];
    const count = amount.getData();
    const sum = goods.price * count;

    if (typeof MessageBox === "function") {
        const ans = await new MessageBox(player, "購入確認")
            .body(`${goods.name} を ${count}個（合計 ${sum}G）購入しますか？`)
            .button1("購入する")
            .button2("やめる")
            .show();
        if (ans.selection !== 0) return openDduiShop(player);
    }

    const nowMoney = util.score.get(player, "rpg.money") ?? 0;
    if (nowMoney < sum) {
        player.sendMessage("§c[Shop] ゴールドが足りません！");
        return;
    }
    util.score.set(player, "rpg.money", nowMoney - sum);
    const bag = player.getComponent("minecraft:inventory")?.container;
    const rest = bag?.addItem(new ItemStack(goods.id, count));
    if (rest) player.dimension.spawnItem(rest, player.location);
    player.playSound("random.orb");
    player.sendMessage(`§a[Shop] ${goods.name} ×${count} を購入しました！ (-${sum}G)`);
}

// ============================================================
//  4. 文字を打った瞬間にスキル・武器・防具がその場で絞り込まれる検索画面
// ============================================================
export async function openDduiSearch(player) {
    if (!hasDduiSupport()) return warnUnsupported(player);
    const { CustomForm, ObservableString, ObservableBoolean } = serverUi;

    const entries = [
        ...Object.entries(skillData).map(([id, sd]) => ({
            key: `${sd.name} ${id} ${sd.description ?? ""}`.toLowerCase(),
            label: `[スキル] ${sd.name} (${skill.have(player, id) ? "習得済" : "未習得"})`,
            detail: `§6【${sd.name}】§r ${sd.description ?? ""}`,
        })),
        ...Object.entries(weapondata).map(([id, wd]) => ({
            key: `${id} weapon 武器`.toLowerCase(),
            label: `[武器] ${id} (CT:${wd.cl})`,
            detail: `§e【${id}】§r CT:${wd.cl} / 補正:${JSON.stringify(wd.st)}`,
        })),
        ...Object.entries(armordata).map(([id, ad]) => ({
            key: `${id} armor 防具`.toLowerCase(),
            label: `[防具] ${id.replace("minecraft:", "")}`,
            detail: `§b【${id}】§r 補正:${JSON.stringify(ad.st)}`,
        })),
    ];

    const ROWS = 8;
    const word = new ObservableString("", { clientWritable: true });
    const info = new ObservableString("");
    const rows = Array.from({ length: ROWS }, () => ({
        text: new ObservableString(""),
        show: new ObservableBoolean(false),
        detail: "",
    }));

    const update = () => {
        const q = word.getData().trim().toLowerCase();
        const hits = q ? entries.filter((e) => e.key.includes(q)) : entries;
        info.setData(`§7${hits.length}件 みつかりました（上位${Math.min(ROWS, hits.length)}件を表示）`);
        rows.forEach((row, i) => {
            const hit = hits[i];
            row.detail = hit?.detail ?? "";
            row.text.setData(hit?.label ?? "");
            row.show.setData(Boolean(hit));
        });
    };
    word.subscribe(update);
    update();

    const form = new CustomForm(player, "RPGスキル＆装備 リアルタイム検索");
    form.textField("キーワード", word, { description: "日本語名や英語IDの一部を入力（例: 火 / sword / helmet）" });
    form.label(info);
    for (const row of rows) {
        form.button(row.text, () => player.sendMessage(row.detail), { visible: row.show });
    }
    form.closeButton();
    await showDdui(form);
}

/** DDUI トップメニュー */
export async function openDduiMenu(player, backFn) {
    if (!hasDduiSupport()) return warnUnsupported(player, backFn);
    const { CustomForm } = serverUi;

    const PAGES = [
        ["リアルタイムRPGモニター（開いたまま更新）", openDduiLive],
        ["HUD＆ゲージ設定（即プレビュー反映）", openDduiSettings],
        ["リアルタイム道具屋（合計自動計算＆ロック）", openDduiShop],
        ["スキル＆装備検索（入力と同時に絞り込み）", openDduiSearch],
    ];

    let nextFn = null;
    const form = new CustomForm(player, "DDUI（データ駆動UI）メニュー");
    form.label("画面を閉じずにリアルタイムで動く新しいフォームです。");
    for (const [label, fn] of PAGES) {
        form.button(label, () => {
            nextFn = fn;
            form.close();
        });
    }
    if (backFn) {
        form.button("← 統合メニューへもどる", () => {
            nextFn = backFn;
            form.close();
        });
    }
    form.closeButton();

    await showDdui(form);
    if (nextFn) {
        if (typeof system.waitTicks === "function") await system.waitTicks(1);
        else await new Promise((r) => system.runTimeout(r, 1));
        await nextFn(player);
    }
}
