import * as server from "@minecraft/server";
import weapondata from "./weapondata";
import util from "../util";
import { attackMotion } from "./attackMotion";
import ActiveSkillSystem from "../entity/player/skill/activeSkillSystem";
const { world, system } = server;

world.afterEvents.playerSwingStart.subscribe(async (ev) => {
    if (ev.swingSource != "Attack") return;
    const player = ev.player;
    const item = ev.heldItemStack;
    if (!item) return;
    const tags = item.getTags();
    const cool = item.getComponent("minecraft:cooldown");
    if (!cool && !tags.includes("rpg.bow")) return;

    // スニーク中かつチャージスキルがセットされている場合は通常攻撃を抑制
    // （チャージが未セットなら通常攻撃を通す）
    if (player.isSneaking && ActiveSkillSystem.isChargeSkill(ActiveSkillSystem.getChargeSkillId(player))) return;

    attackMotion(player, tags);
    if (!tags.includes("rpg.bow") && weapondata[item.typeId]?.cl) {
        player.startItemCooldown(item.typeId, weapondata[item.typeId].cl);
    }
});