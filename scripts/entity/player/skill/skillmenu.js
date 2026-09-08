import { ActionFormData, ModalFormData } from "@minecraft/server-ui";
import weapondata from "../../../weapon/weapondata";
import config from "../../../config";
import skill from "./skill";
import skillData from "./skillData";

/**
 * スキルメニューのトップ画面 (タイプ選択)
 * @param {import("@minecraft/server").Player} player
 */
export function showSkillMenu(player) {
    const form = new ActionFormData()
        .title("§l§6スキルメニュー")
        .body("§2スキルのタイプを選択してください")
        .button("§aパッシブスキル\n§8プレイヤーの常時効果")
        .button("§9アクティブスキル\n§8各武器にセットするスキル");

    form.show(player).then(res => {
        if (res.canceled || res.selection === undefined) return;
        if (res.selection === 0) showTypeMenu(player, 0);
        if (res.selection === 1) showWeaponSkillEditor(player);
    });
}

/**
 * インベントリ内の武器をドロップダウンで選択して編集する画面
 */
function showWeaponSkillEditor(player) {
    const container = player.getComponent("minecraft:inventory").container;
    const validWeapons = []; // { slot: number, item: ItemStack, name: string }

    for (let i = 0; i < container.size; i++) {
        const item = container.getItem(i);
        if (item && weapondata[item.typeId]) {
            validWeapons.push({
                slot: i,
                item: item,
                name: item.typeId.split(":")[1].replace(/_/g, " ").toUpperCase()
            });
        }
    }

    if (validWeapons.length === 0) {
        player.sendMessage("§c[Skill] 設定可能な武器（weapondata登録済み）がインベントリにありません。");
        return;
    }

    const modal = new ModalFormData()
        .title("§l§e武器スキル詳細設定")
        .dropdown("§2編集する武器を選択してください (スロット番号: 名前)", validWeapons.map(w => `Slot ${w.slot}: ${w.name}`));

    modal.show(player).then(res => {
        if (res.canceled || res.formValues === undefined) return;
        const selectedWeapon = validWeapons[res.formValues[0]];

        // 選択された武器の編集画面へ (一時的に選択スロットをその武器に合わせてからメニューを開くか、専用のslotIndex対応版setSkillを呼ぶ)
        // ここでは、一時的に selectedSlotIndex を変更して既存の showSetMenu を使い回すか、
        // もしくはアイテムを直接引数に取る新しい UI を作成します。

        showItemSlotEditor(player, selectedWeapon);
    });
}

export function getSkillSlotDisplay(skillId) {
    if (!skillId) return "§7未セット";
    const sd = skillData[skillId];
    if (!sd) return "§7未セット";
    const chargeTag = sd.isCharge ? " §6[チャージ]" : " §9[通常]";
    return `§f${sd.name}${chargeTag}`;
}

/**
 * 特定のアイテムスロットに対するスキル編集画面
 */
function showItemSlotEditor(player, weaponData) {
    const { slot, item, name } = weaponData;
    const data = item.getDynamicProperty("rpg:skills");
    let itemSet = [null, null, null];
    try {
        const parsed = data ? JSON.parse(data) : [null, null, null];
        itemSet = [parsed[0] || null, parsed[1] || null, parsed[2] || null];
    } catch { itemSet = [null, null, null]; }

    const form = new ActionFormData()
        .title(`§l§e${name} §rの設定`)
        .body(
            `§l§9【 通常スキルスロット 】§r\n` +
            `§2スロット 1: ${getSkillSlotDisplay(itemSet[0])} §7(Shift+右クリック)\n` +
            `§2スロット 2: ${getSkillSlotDisplay(itemSet[1])} §7(Shift+左クリック)\n\n` +
            `§l§6【 チャージスキルスロット 】§r\n` +
            `§2チャージ枠: ${getSkillSlotDisplay(itemSet[2])} §7(スニークチャージ後クリック)`
        )
        .button("§9スロット 1 を編集 (通常)")
        .button("§9スロット 2 を編集 (通常)")
        .button("§6チャージ枠を編集 (チャージ)")
        .button("§cスキルを全て外す")
        .button("§2← 戻る");

    form.show(player).then(res => {
        if (res.canceled) return;
        if (res.selection === 0) showSkillPickerForItem(player, weaponData, 0);
        if (res.selection === 1) showSkillPickerForItem(player, weaponData, 1);
        if (res.selection === 2) showSkillPickerForItem(player, weaponData, 2);
        if (res.selection === 3) {
            item.setDynamicProperty("rpg:skills", JSON.stringify([null, null, null]));
            player.getComponent("minecraft:inventory").container.setItem(slot, item);
            player.sendMessage(`§a[Skill] ${name} の全スキルを解除しました。`);
            showItemSlotEditor(player, weaponData);
        }
        if (res.selection === 4) showWeaponSkillEditor(player);
    });
}

/**
 * 特定のアイテムのスロットにセットするスキルを選択する画面
 */
function showSkillPickerForItem(player, weaponData, slotIndex) {
    const { slot, item, name } = weaponData;
    const isChargeSlot = slotIndex === 2;
    const allSkills = skill.get(player);
    
    // スロットタイプに応じたスキルのフィルタリング
    const activeIds = Object.keys(allSkills).filter(id => {
        const sd = skillData[id];
        if (!sd || sd.type !== 1) return false;
        return isChargeSlot ? sd.isCharge === true : !sd.isCharge;
    });

    const slotTitle = isChargeSlot ? "チャージ枠" : `スロット ${slotIndex + 1}`;
    const form = new ActionFormData()
        .title(`§l${isChargeSlot ? "§6" : "§9"}${slotTitle} の選択`)
        .body(`§e${name} §rの${slotTitle}にセットするスキルを選んでください\n§7(${isChargeSlot ? "チャージスキルのみ表示中" : "通常スキルのみ表示中"})`);

    for (const id of activeIds) {
        const sd = skillData[id];
        const chargeTag = sd?.isCharge ? " §6[チャージ]" : " §9[通常]";
        form.button(`§2${sd.name}${chargeTag}\n§8${sd.description?.substring(0, 24) || ""}`);
    }
    form.button("§c解除する");
    form.button("§2← 戻る");

    form.show(player).then(res => {
        if (res.canceled) return;
        if (res.selection === activeIds.length + 1) {
            showItemSlotEditor(player, weaponData);
            return;
        }

        const container = player.getComponent("minecraft:inventory").container;
        const currentItem = container.getItem(slot); // 最新の状態を取得
        if (!currentItem) return;

        let itemSet = [null, null, null];
        try {
            const data = currentItem.getDynamicProperty("rpg:skills");
            const parsed = data ? JSON.parse(data) : [null, null, null];
            itemSet = [parsed[0] || null, parsed[1] || null, parsed[2] || null];
        } catch { itemSet = [null, null, null]; }

        if (res.selection === activeIds.length) {
            // 解除
            itemSet[slotIndex] = null;
        } else {
            // セット
            const selectedId = activeIds[res.selection];
            const sData = skillData[selectedId];
            // 重複チェック
            if (itemSet.includes(selectedId) && itemSet.indexOf(selectedId) !== slotIndex) {
                player.sendMessage("§c[Skill] 別のスロットに既にセットされています。");
            } else {
                // 装備制限チェック
                let canEquip = true;
                if (sData && sData.weaponTags) {
                    const itemTags = currentItem.getTags();
                    canEquip = sData.weaponTags.some(tag => itemTags.includes(tag));
                }

                if (!canEquip) {
                    const readableTags = sData.weaponTags.map(tag => {
                        if (tag === "rpg.sword") return "刀剣";
                        if (tag === "rpg.spear") return "槍";
                        if (tag === "rpg.axe") return "斧・鈍器";
                        if (tag === "rpg.dagger") return "ダガー";
                        if (tag === "rpg.bow") return "弓";
                        return tag;
                    }).join("、");
                    player.sendMessage(`§c[Skill] このスキルは${readableTags}専用です。`);
                } else {
                    itemSet[slotIndex] = selectedId;
                    const slotName = slotIndex === 2 ? "チャージ枠" : `スロット ${slotIndex + 1}`;
                    player.sendMessage(`§a[Skill] §2${sData.name} §aを${slotName}にセットしました。`);
                }
            }
        }

        currentItem.setDynamicProperty("rpg:skills", JSON.stringify(itemSet));
        container.setItem(slot, currentItem);
        showItemSlotEditor(player, { ...weaponData, item: currentItem });
    });
}

/**
 * 各スキルタイプのメインメニュー (パッシブ/アクティブ共通)
 * @param {import("@minecraft/server").Player} player 
 * @param {number} type 0:パッシブ, 1:アクティブ
 */
function showTypeMenu(player, type) {
    const isPassive = type === 0;
    const title = isPassive ? "§l§aパッシブスキル" : "§l§9アクティブスキル";
    const color = isPassive ? "§a" : "§9";
    const max = isPassive ? config.maxPassiveSkills : config.maxActiveSkills;

    const allSkills = skill.get(player);
    const count = Object.keys(allSkills).filter(id => skillData[id]?.type === type).length;
    const setCount = skill.getSetSkills(player).filter(id => skillData[id]?.type === type).length;

    const form = new ActionFormData()
        .title(title)
        .body(`§2所持: §e${count}スキル  §2|  セット: ${color}${setCount}§2/${color}${max}`)
        .button(`§aセット管理\n§8装備するスキルを選ぶ (${setCount}/${max})`)
        .button(`§b一覧\n§8所持スキルを確認する (${count}個)`)
        .button("§2← 戻る");

    form.show(player).then(res => {
        if (res.canceled) return;
        if (res.selection === 0) showSetMenu(player, type);
        if (res.selection === 1) showListMenu(player, type);
        if (res.selection === 2) showSkillMenu(player);
    });
}

/**
 * セット管理メニュー (パッシブ/アクティブ共通)
 */
function showSetMenu(player, type) {
    const isPassive = type === 0;
    const max = isPassive ? config.maxPassiveSkills : config.maxActiveSkills;
    const color = isPassive ? "§a" : "§9";
    const typeIds = Object.keys(skill.get(player)).filter(id => skillData[id]?.type === type);
    const setSkills = skill.getSetSkills(player);
    const setCount = setSkills.filter(id => skillData[id]?.type === type).length;

    if (typeIds.length === 0) {
        new ActionFormData()
            .title("§l§6セット管理")
            .body(`§c習得した${isPassive ? "パッシブ" : "アクティブ"}スキルがありません。`)
            .button("§2戻る")
            .show(player).then(() => showTypeMenu(player, type));
        return;
    }

    const item = player.getComponent("minecraft:inventory")?.container.getItem(player.selectedSlotIndex);
    const itemName = item ? item.typeId.split(":")[1].replace(/_/g, " ").toUpperCase() : "None";

    const form = new ActionFormData()
        .title(`§l${color}セット管理  §r${color}${setCount}§2/§2${max}`)
        .body(`§2対象アイテム: §e${itemName}\n§7※アクティブスキルは手に持っているアイテムに保存されます\n\n§2スキルを押してセット / 解除できます\n§a●§2 = セット中  §c○§2 = 未セット`);

    for (const id of typeIds) {
        const sd = skillData[id];
        const isSet = setSkills.includes(id);
        const prefix = isSet ? "§a● " : "§c○ ";
        const chargeTag = sd.isCharge ? " §6[チャージ]" : "";
        form.button(`${prefix}§2${sd.name}${chargeTag}\n§8${sd.description?.substring(0, 24) || ""}`);
    }
    form.button("§2← 戻る");

    form.show(player).then(res => {
        if (res.canceled) return;
        if (res.selection === typeIds.length) {
            showTypeMenu(player, type);
            return;
        }

        const selectedId = typeIds[res.selection];
        const isCurrentlySet = skill.isSet(player, selectedId);

        if (isCurrentlySet) {
            skill.unsetSkill(player, selectedId);
            player.sendMessage(`§2[Skill] §2${skillData[selectedId].name} §2のセットを解除しました。`);
            showSetMenu(player, type);
        } else {
            if (type === 1) {
                const sData = skillData[selectedId];
                if (sData.isCharge) {
                    // チャージスキルの場合は自動でチャージ枠 (slotIndex 2) にセット
                    const result = skill.setSkill(player, selectedId, 2);
                    if (result === true) {
                        player.sendMessage(`§a[Skill] §2${sData.name} §6[チャージ] §aをチャージ枠にセットしました。`);
                    } else if (typeof result === "string") {
                        player.sendMessage(result);
                    }
                    showSetMenu(player, type);
                } else {
                    // 通常スキルの場合はスロット1 / 2を選択
                    const slots = skill.getItemSlots(player);
                    const slotMenu = new ActionFormData()
                        .title("§l§9通常スロット選択")
                        .body(`§2セットするスロットを選んでください\n\n§7スロット1: ${getSkillSlotDisplay(slots[0])}\n§7スロット2: ${getSkillSlotDisplay(slots[1])}`)
                        .button("§9スロット 1")
                        .button("§9スロット 2")
                        .button("§2← 戻る");

                    slotMenu.show(player).then(slotRes => {
                        if (slotRes.canceled || slotRes.selection === 2) {
                            showSetMenu(player, type);
                            return;
                        }
                        const result = skill.setSkill(player, selectedId, slotRes.selection);
                        if (result === true) {
                            player.sendMessage(`§a[Skill] §2${sData.name} §9[通常] §aをスロット${slotRes.selection + 1}にセットしました。`);
                        } else if (typeof result === "string") {
                            player.sendMessage(result);
                        }
                        showSetMenu(player, type);
                    });
                }
            } else {
                // パッシブスキル
                const result = skill.setSkill(player, selectedId);
                if (result === true) {
                    player.sendMessage(`§a[Skill] §2${skillData[selectedId].name} §aをセットしました。`);
                } else if (typeof result === "string") {
                    player.sendMessage(result);
                }
                showSetMenu(player, type);
            }
        }
    });
}

/**
 * 一覧メニュー (パッシブ/アクティブ共通)
 */
function showListMenu(player, type) {
    const isPassive = type === 0;
    const typeIds = Object.keys(skill.get(player)).filter(id => skillData[id]?.type === type);

    const form = new ActionFormData()
        .title(isPassive ? "§l§bパッシブスキル一覧" : "§l§bアクティブスキル一覧")
        .body(`§2習得済みスキル: §e${typeIds.length}個`);

    for (const id of typeIds) {
        const sd = skillData[id];
        const setTag = skill.isSet(player, id) ? " §a[SET]" : "";
        const chargeTag = sd.isCharge ? " §6[チャージ]" : "";
        form.button(`§2${sd.name}${setTag}${chargeTag}\n§8${sd.description?.substring(0, 24) || ""}`);
    }
    form.button("§2← 戻る");

    form.show(player).then(res => {
        if (res.canceled) return;
        if (res.selection === typeIds.length) {
            showTypeMenu(player, type);
            return;
        }
        showSkillDetail(player, typeIds[res.selection], () => showListMenu(player, type));
    });
}

/**
 * スキル詳細画面
 */
function showSkillDetail(player, skillId, backCallback) {
    const sd = skillData[skillId];
    if (!sd) { if (backCallback) backCallback(); return; }

    const varData = skill.get(player, skillId) || {};
    const stage = varData.stage !== undefined ? varData.stage : null;
    const isSet = skill.isSet(player, skillId);
    const isCharge = sd.isCharge === true;

    let displayName = sd.name;
    let levelLine = "";

    if (sd.level && stage !== null) {
        const cur = sd.level[stage];
        const next = sd.level[stage + 1];
        if (cur?.name) displayName += ` ${cur.name}`;
        levelLine = `§2レベル: §e${cur?.name ?? "-"} §2(${stage + 1} / ${sd.level.length})\n`;
        if (next) levelLine += `§2次: §b${next.name ?? "?"}\n`;
        else levelLine += "§6§lMAX LEVEL\n";
    }

    const readableTags = sd.weaponTags ? sd.weaponTags.map(tag => {
        if (tag === "rpg.sword") return "刀剣";
        if (tag === "rpg.spear") return "槍";
        if (tag === "rpg.axe") return "斧・鈍器";
        if (tag === "rpg.dagger") return "ダガー";
        if (tag === "rpg.bow") return "弓";
        return tag;
    }).join("、") : "全武器";

    const typeText = sd.type === 0 
        ? "§aパッシブスキル §7(常時効果)" 
        : (isCharge ? "§6チャージスキル §7(スニーク維持で発動)" : "§9通常スキル §7(Shift+クリックで発動)");

    const lines = [
        `§l§e【 基本情報 】§r`,
        `§2タイプ: ${typeText}`,
        `§2属性: §f${sd.element || "無"}`,
        `§2装備制限: §f${readableTags}`,
        levelLine ? levelLine.trim() : null,
        `\n§l§e【 スキル詳細 】§r`,
        `§f${sd.description ?? "説明なし"}`,
        sd.getdescription ? `\n§l§e【 習得条件 】§r\n§a${sd.getdescription}` : null,
        `\n§l§e【 装備状態 】§r\n${isSet ? "§a● セット中" : "§7○ 未セット"}`
    ].filter(l => l !== null).join("\n");

    new ActionFormData()
        .title(`§l§6${displayName}`)
        .body(lines)
        .button("§2← 戻る")
        .show(player).then(() => { if (backCallback) backCallback(); });
}

