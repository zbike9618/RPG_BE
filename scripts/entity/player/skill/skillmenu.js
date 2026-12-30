import { ActionFormData, ModalFormData } from "@minecraft/server-ui";
import weapondata from "../../../weapon/weapondata";
import config from "../../../config";
import skill from "./skill";
import skillData from "./skillData";

const SKIN_LIST = "§u§i§g§2§r";

/**
 * スキルメニューのトップ画面 (タイプ選択)
 * @param {import("@minecraft/server").Player} player
 */
export function showSkillMenu(player) {
    const form = new ActionFormData()
        .title(`${SKIN_LIST}スキル装備`)
        .body("スキルのタイプを選択してください")
        .button("§aパッシブスキル\n§7プレイヤーの常時効果", "textures/uig/shield")
        .button("§bアクティブスキル\n§7各武器にセットするスキル", "textures/uig/sword");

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
    const validWeapons = [];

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
        .title("武器スキル詳細設定")
        .dropdown("編集する武器を選択してください (スロット番号: 名前)", validWeapons.map(w => `Slot ${w.slot}: ${w.name}`));

    modal.show(player).then(res => {
        if (res.canceled || res.formValues === undefined) return;
        const selectedWeapon = validWeapons[res.formValues[0]];
        showItemSlotEditor(player, selectedWeapon);
    });
}

export function getSkillSlotDisplay(skillId) {
    if (!skillId) return "§7未セット";
    const sd = skillData[skillId];
    if (!sd) return "§7未セット";
    const chargeTag = sd.isCharge ? " §6[チャージ]" : " §b[通常]";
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
        .title(`${SKIN_LIST}${name} の設定`)
        .body(
            `§b【 通常スキルスロット 】§r\n` +
            `§fスロット 1: ${getSkillSlotDisplay(itemSet[0])} §7(Shift+右クリック)\n` +
            `§fスロット 2: ${getSkillSlotDisplay(itemSet[1])} §7(Shift+左クリック)\n\n` +
            `§6【 チャージスキルスロット 】§r\n` +
            `§fチャージ枠: ${getSkillSlotDisplay(itemSet[2])} §7(スニークチャージ後クリック)`
        )
        .button("§bスロット 1 を編集 (通常)", "textures/uig/sword")
        .button("§bスロット 2 を編集 (通常)", "textures/uig/sword")
        .button("§6チャージ枠を編集 (チャージ)", "textures/uig/bolt")
        .button("§cスキルを全て外す", "textures/uig/cross")
        .button("← 戻る", "textures/uig/left");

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
    const { slot, name } = weaponData;
    const isChargeSlot = slotIndex === 2;
    const allSkills = skill.get(player);

    const activeIds = Object.keys(allSkills).filter(id => {
        const sd = skillData[id];
        if (!sd || sd.type !== 1) return false;
        return isChargeSlot ? sd.isCharge === true : !sd.isCharge;
    });

    const slotTitle = isChargeSlot ? "チャージ枠" : `スロット ${slotIndex + 1}`;
    const form = new ActionFormData()
        .title(`${SKIN_LIST}${slotTitle} の選択`)
        .body(`§e${name} §fの${slotTitle}にセットするスキルを選んでください\n§7(${isChargeSlot ? "チャージスキルのみ表示中" : "通常スキルのみ表示中"})`);

    for (const id of activeIds) {
        const sd = skillData[id];
        const chargeTag = sd?.isCharge ? " §6[チャージ]" : " §b[通常]";
        form.button(`§f${sd.name}${chargeTag}\n§7${sd.description?.substring(0, 24) || ""}`, isChargeSlot ? "textures/uig/bolt" : "textures/uig/flame");
    }
    form.button("§c解除する", "textures/uig/cross");
    form.button("← 戻る", "textures/uig/left");

    form.show(player).then(res => {
        if (res.canceled) return;
        if (res.selection === activeIds.length + 1) {
            showItemSlotEditor(player, weaponData);
            return;
        }

        const container = player.getComponent("minecraft:inventory").container;
        const currentItem = container.getItem(slot);
        if (!currentItem) return;

        let itemSet = [null, null, null];
        try {
            const data = currentItem.getDynamicProperty("rpg:skills");
            const parsed = data ? JSON.parse(data) : [null, null, null];
            itemSet = [parsed[0] || null, parsed[1] || null, parsed[2] || null];
        } catch { itemSet = [null, null, null]; }

        if (res.selection === activeIds.length) {
            itemSet[slotIndex] = null;
        } else {
            const selectedId = activeIds[res.selection];
            const sData = skillData[selectedId];
            if (itemSet.includes(selectedId) && itemSet.indexOf(selectedId) !== slotIndex) {
                player.sendMessage("§c[Skill] 別のスロットに既にセットされています。");
            } else {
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
                    player.sendMessage(`§a[Skill] §e${sData.name} §aを${slotName}にセットしました。`);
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
    const title = isPassive ? "パッシブスキル" : "アクティブスキル";
    const color = isPassive ? "§a" : "§b";
    const max = isPassive ? config.maxPassiveSkills : config.maxActiveSkills;

    const allSkills = skill.get(player);
    const count = Object.keys(allSkills).filter(id => skillData[id]?.type === type).length;
    const setCount = skill.getSetSkills(player).filter(id => skillData[id]?.type === type).length;

    const form = new ActionFormData()
        .title(`${SKIN_LIST}${title}`)
        .body(`§f所持: §e${count}スキル  §7|  §fセット: ${color}${setCount}§7/${color}${max}`)
        .button(`§aセット管理\n§7装備するスキルを選ぶ (${setCount}/${max})`, "textures/uig/check")
        .button(`§b一覧\n§7所持スキルを確認する (${count}個)`, "textures/uig/book")
        .button("← 戻る", "textures/uig/left");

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
    const color = isPassive ? "§a" : "§b";
    const typeIds = Object.keys(skill.get(player)).filter(id => skillData[id]?.type === type);
    const setSkills = skill.getSetSkills(player);
    const setCount = setSkills.filter(id => skillData[id]?.type === type).length;

    if (typeIds.length === 0) {
        new ActionFormData()
            .title(`${SKIN_LIST}セット管理`)
            .body(`§c習得した${isPassive ? "パッシブ" : "アクティブ"}スキルがありません。`)
            .button("← 戻る", "textures/uig/left")
            .show(player).then(() => showTypeMenu(player, type));
        return;
    }

    const item = player.getComponent("minecraft:inventory")?.container.getItem(player.selectedSlotIndex);
    const itemName = item ? item.typeId.split(":")[1].replace(/_/g, " ").toUpperCase() : "None";

    const form = new ActionFormData()
        .title(`${SKIN_LIST}セット管理 ${color}${setCount}§7/${max}`)
        .body(
            (isPassive ? "" : `§f対象アイテム: §e${itemName}\n§7※手に持っているアイテムに保存されます\n\n`) +
            `§fスキルを押してセット / 解除できます\n§a●§f = セット中  §7○§f = 未セット`
        );

    for (const id of typeIds) {
        const sd = skillData[id];
        const isSet = setSkills.includes(id);
        const prefix = isSet ? "§a● " : "§7○ ";
        const chargeTag = sd.isCharge ? " §6[チャージ]" : "";
        form.button(
            `${prefix}§f${sd.name}${chargeTag}\n§7${sd.description?.substring(0, 24) || ""}`,
            isSet ? "textures/uig/check" : "textures/uig/shield"
        );
    }
    form.button("← 戻る", "textures/uig/left");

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
            player.sendMessage(`§e[Skill] ${skillData[selectedId].name} §7のセットを解除しました。`);
            showSetMenu(player, type);
        } else {
            if (type === 1) {
                const sData = skillData[selectedId];
                if (sData.isCharge) {
                    const result = skill.setSkill(player, selectedId, 2);
                    if (result === true) {
                        player.sendMessage(`§a[Skill] §e${sData.name} §6[チャージ] §aをチャージ枠にセットしました。`);
                    } else if (typeof result === "string") {
                        player.sendMessage(result);
                    }
                    showSetMenu(player, type);
                } else {
                    const slots = skill.getItemSlots(player);
                    const slotMenu = new ActionFormData()
                        .title(`${SKIN_LIST}通常スロット選択`)
                        .body(`セットするスロットを選んでください\n\n§7スロット1: ${getSkillSlotDisplay(slots[0])}\n§7スロット2: ${getSkillSlotDisplay(slots[1])}`)
                        .button("§bスロット 1", "textures/uig/sword")
                        .button("§bスロット 2", "textures/uig/sword")
                        .button("← 戻る", "textures/uig/left");

                    slotMenu.show(player).then(slotRes => {
                        if (slotRes.canceled || slotRes.selection === 2) {
                            showSetMenu(player, type);
                            return;
                        }
                        const result = skill.setSkill(player, selectedId, slotRes.selection);
                        if (result === true) {
                            player.sendMessage(`§a[Skill] §e${sData.name} §b[通常] §aをスロット${slotRes.selection + 1}にセットしました。`);
                        } else if (typeof result === "string") {
                            player.sendMessage(result);
                        }
                        showSetMenu(player, type);
                    });
                }
            } else {
                const result = skill.setSkill(player, selectedId);
                if (result === true) {
                    player.sendMessage(`§a[Skill] §e${skillData[selectedId].name} §aをセットしました。`);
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
        .title(`${SKIN_LIST}${isPassive ? "パッシブスキル一覧" : "アクティブスキル一覧"}`)
        .body(`§f習得済みスキル: §e${typeIds.length}個`);

    for (const id of typeIds) {
        const sd = skillData[id];
        const setTag = skill.isSet(player, id) ? " §a[SET]" : "";
        const chargeTag = sd.isCharge ? " §6[チャージ]" : "";
        form.button(`§f${sd.name}${setTag}${chargeTag}\n§7${sd.description?.substring(0, 24) || ""}`, "textures/uig/book");
    }
    form.button("← 戻る", "textures/uig/left");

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
        levelLine = `§7レベル: §e${cur?.name ?? "-"} §7(${stage + 1} / ${sd.level.length})\n`;
        if (next) levelLine += `§7次: §b${next.name ?? "?"}\n`;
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
        : (isCharge ? "§6チャージスキル §7(スニーク維持で発動)" : "§b通常スキル §7(Shift+クリックで発動)");

    const lines = [
        `§e【 基本情報 】§r`,
        `§7タイプ: ${typeText}`,
        `§7属性: §f${sd.element || "無"}`,
        `§7装備制限: §f${readableTags}`,
        levelLine ? levelLine.trim() : null,
        `\n§e【 スキル詳細 】§r`,
        `§f${sd.description ?? "説明なし"}`,
        sd.getdescription ? `\n§e【 習得条件 】§r\n§a${sd.getdescription}` : null,
        `\n§e【 装備状態 】§r\n${isSet ? "§a● セット中" : "§7○ 未セット"}`
    ].filter(l => l !== null).join("\n");

    new ActionFormData()
        .title(`${SKIN_LIST}${displayName}`)
        .body(lines)
        .button("← 戻る", "textures/uig/left")
        .show(player).then(() => { if (backCallback) backCallback(); });
}
