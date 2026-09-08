import { system } from "@minecraft/server";
import util from "../../../../util.js";
import entityPatch from "../../../entityPatch.js";

/** @type {import("../skill.js").ActiveSkillDefinition} */
export default {
    id: "earth_spike",
    name: "アーススパイク",
    description: "大地の魔力を操り、地中から鋭利な無数の岩棘を連続で突き出させる",
    getdescription: "INTを35以上にする",
    element: "土",
    sc: {
        getconditions: "#status.int >= 35"
    },
    execute(player, skillVar, { checkCost }) {
        if (!checkCost(18, 40)) return; // MP 18 / Cooldown 40ticks (2.0秒)

        const dim = player.dimension;
        const startPos = player.location;
        const viewDir = player.getViewDirection();

        // 水平方向の進行ベクトル
        const len = Math.sqrt(viewDir.x ** 2 + viewDir.z ** 2);
        const dir = {
            x: len > 0 ? viewDir.x / len : 0,
            z: len > 0 ? viewDir.z / len : 0
        };

        player.playSound("dig.stone", { pitch: 0.7 });
        player.playSound("item.trident.throw", { pitch: 0.6 });

        let step = 0;
        const totalSteps = 7; // 7連続で岩棘が隆起
        const stepDistance = 1.6;
        const damagedEntities = new Set();

        const intervalId = system.runInterval(() => {
            if (!player || !player.isValid) {
                system.clearRun(intervalId);
                return;
            }

            step++;
            if (step > totalSteps) {
                system.clearRun(intervalId);
                return;
            }

            const currentDist = step * stepDistance;
            const spikePos = {
                x: startPos.x + dir.x * currentDist,
                y: startPos.y,
                z: startPos.z + dir.z * currentDist
            };

            // 岩棘の隆起音と地響き
            dim.playSound("dig.stone", spikePos, { pitch: 0.6 + step * 0.05, volume: 1.2 });
            dim.playSound("random.explode", spikePos, { pitch: 1.5, volume: 0.8 });

            // 垂直に突き出る岩棘パーティクル
            for (let h = 0.2; h <= 2.2; h += 0.5) {
                const pPos = { x: spikePos.x, y: spikePos.y + h, z: spikePos.z };
                dim.spawnParticle("minecraft:dust_plume_particle", pPos);
                dim.spawnParticle("minecraft:basic_crit_particle", pPos);
            }
            dim.spawnParticle("rpg:impact", { x: spikePos.x, y: spikePos.y + 0.1, z: spikePos.z });

            // 範囲内の敵にダメージと打ち上げ判定
            const targets = dim.getEntities({
                location: spikePos,
                maxDistance: 2.0
            });

            targets.forEach(entity => {
                if (entity.id === player.id) return;
                if (damagedEntities.has(entity.id)) return;

                const family = entity.getComponent("minecraft:type_family");
                if (entity.typeId !== "minecraft:player" && (!family || !family.hasTypeFamily("mob"))) return;

                damagedEntities.add(entity.id);

                // INTの1.5倍の土属性魔法ダメージ
                entityPatch.damage(entity, 0, {
                    reference: "rpg.int_do * 1.5",
                    damagerId: player.id,
                    damageType: "magic",
                    element: "土"
                });

                // 上空へ打ち上げノックバック
                try {
                    entity.applyImpulse({
                        x: dir.x * 0.2,
                        y: 0.6,
                        z: dir.z * 0.2
                    });
                } catch (e) {
                    util.knockbackFromPoint(spikePos, entity, 0.5);
                }
            });
        }, 2);
    }
}
