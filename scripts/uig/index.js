// ============================================================
//  時計メニュー & UIイベント登録
//  ・時計 (minecraft:clock) 右クリック →「ステータス」「スキル装備」のみ表示
// ============================================================
import { world, system, ItemStack } from "@minecraft/server";
import { list, openSkinMenu } from "./skin";
import { openMasterStatus, openMasterMenu } from "./master";
import { showSkillMenu } from "../entity/player/skill/skillmenu";
import { openDduiMenu } from "./ddui";

/** 時計を使った時に開くメニュー（ステータス・スキル装備のみ） */
export function openClockMenu(player) {
    return list(player, "メニュー", "項目を選択してください", [
        ["ステータス\n§7レベル・能力値・ゲージを確認する", "person", () => openMasterStatus(player)],
        ["スキル装備\n§7パッシブ・武器スキルのセット管理", "sword", () => showSkillMenu(player)],
    ]);
}

// 時計 (minecraft:clock) 右クリックでメニュー表示
world.afterEvents.itemUse.subscribe((ev) => {
    const player = ev.source;
    if (player?.typeId !== "minecraft:player") return;
    if (ev.itemStack?.typeId === "minecraft:clock") {
        system.run(() => openClockMenu(player));
    }
});

// /scriptevent からの呼び出しにも対応
system.afterEvents.scriptEventReceive.subscribe((ev) => {
    const player = ev.sourceEntity;
    if (player?.typeId !== "minecraft:player") return;

    switch (ev.id) {
        case "rpg:ui":
        case "uig:menu":
            openClockMenu(player);
            break;
        case "rpg:clock": {
            const clock = new ItemStack("minecraft:clock", 1);
            clock.nameTag = "§r§e§lメニュー時計 §7(右クリック)";
            const bag = player.getComponent("minecraft:inventory")?.container;
            const rest = bag?.addItem(clock);
            if (rest) player.dimension.spawnItem(rest, player.location);
            player.playSound("random.pop");
            player.sendMessage("§a[UI] §eメニュー時計§a を受け取りました！");
            break;
        }
        case "uig:skin":
            openSkinMenu(player);
            break;
        case "uig:master":
            openMasterMenu(player);
            break;
        case "uig:ddui":
            openDduiMenu(player);
            break;
    }
});
