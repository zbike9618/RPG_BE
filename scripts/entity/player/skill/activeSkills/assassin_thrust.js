import { system } from "@minecraft/server";
import util from "../../../../util.js";
import entityPatch from "../../../entityPatch.js";

const scutil = util.score;

/** @type {import("../skill.js").ActiveSkillDefinition} */
export default {
    id: "assassin_thrust",
    name: "暗殺者の一突き",
    description: "敵の急所を突く高威力の一撃。敵の残りHPが5%以下なら即死させる",
    getdescription: "AGIを30以上、LUKを20以上にする",
    element: "無",
    weaponTags: ["rpg.dagger"], // 短剣専用スキル
    sc: {
        getconditions: "#status.agi >= 30 && #status.luk >= 20"
    },
    execute(player, skillVar, { checkCost }) {
        if (!checkCost(20, 180)) return; // MP 20 / Cooldown 180ticks (9.0秒、cl多め)

        const dim = player.dimension;
        const viewDir = player.getViewDirection();

        // 前方へ鋭い踏み込みダッシュ
        player.applyImpulse({
            x: viewDir.x * 0.7,
            y: 0.1,
            z: viewDir.z * 0.7
        });

        player.playSound("player.attack.sweep", { pitch: 1.8 });
        player.playSound("item.trident.throw", { pitch: 1.6 });

        // 正面への鋭い刺突エフェクト
        for (let d = 0.8; d <= 3.5; d += 0.5) {
            const pPos = util.getForwardPosition(player, 0, 1.0, d);
            dim.spawnParticle("minecraft:critical_hit_emitter", pPos);
            dim.spawnParticle("rpg:sweep", pPos);
        }

        const hitEntities = new Set();
        const checkPoints = [1.2, 2.2, 3.2];
        for (const d of checkPoints) {
            const checkPos = util.getForwardPosition(player, 0, 1.0, d);
            const targets = dim.getEntities({
                location: checkPos,
                maxDistance: 1.5
            });
            for (const target of targets) {
                if (target.id !== player.id) {
                    hitEntities.add(target);
                }
            }
        }

        let hitAny = false;
        hitEntities.forEach(target => {
            const family = target.getComponent("minecraft:type_family");
            if (target.typeId !== "minecraft:player" && (!family || !family.hasTypeFamily("mob"))) return;

            hitAny = true;

            // 敵の現在HPと最大HPを取得して残り割合（HP%）を算出
            const healthComp = target.getComponent("minecraft:health");
            const curHp = healthComp?.currentValue ?? scutil.get(target, "rpg.hp") ?? 100;
            const maxHp = healthComp?.effectiveMax ?? scutil.get(target, "rpg.maxhp_do") ?? 100;
            const hpRatio = maxHp > 0 ? (curHp / maxHp) : 1.0;

            if (hpRatio <= 0.05) {
                // --- 残りHP 5%以下：即死（暗殺成功） ---
                dim.playSound("entity.wither.break_block", target.location, { pitch: 1.2 });
                dim.playSound("random.explode", target.location, { volume: 1.5, pitch: 1.4 });

                dim.spawnParticle("minecraft:large_explosion_particle", target.location);
                util.expandParticle(dim, target.location, 30, 0.8, "minecraft:critical_hit_emitter");
                util.expandParticle(dim, target.location, 15, 0.5, "minecraft:soul_particle");

                entityPatch.damage(target, 999999, {
                    reference: "999999",
                    damagerId: player.id,
                    damageType: "physic"
                });
            } else {
                // --- 通常時：高火力の急所突き ---
                dim.playSound("player.attack.strong", target.location, { pitch: 1.3 });
                util.expandParticle(dim, target.location, 15, 0.5, "minecraft:critical_hit_emitter");

                // STR 2.8倍 + AGI 2.0倍の強力な物理ダメージ
                entityPatch.damage(target, 0, {
                    reference: "rpg.str_do * 2.8 + rpg.agi_do * 2.0",
                    damagerId: player.id,
                    damageType: "physic"
                });

                util.knockbackFromPoint(player.location, target, 0.4);
            }
        });

        if (hitAny) {
            player.playSound("item.trident.riptide_1", { pitch: 1.5 });
        }
    }
}
