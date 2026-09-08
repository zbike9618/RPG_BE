import { system } from "@minecraft/server";
import util from "../../../../util.js";
import entityPatch from "../../../entityPatch.js";

/** @type {import("../skill.js").ActiveSkillDefinition} */
export default {
    id: "earthquake",
    name: "地割れ",
    description: "地面に武器を叩きつけ、地を這う強力な衝撃波を前方に放つ",
    getdescription: "STRを40以上にする",
    weaponTags: ["rpg.axe"], // 斧・鈍器専用
    sc: {
        getconditions: "#status.str >= 40"
    },
    execute(player, skillVar, { checkCost }) {
        if (!checkCost(20, 60)) return; // MP 20 / Cooldown 60ticks (3秒)

        const dim = player.dimension;
        const startPos = player.location;
        const viewDir = player.getViewDirection();

        // 水平方向の向きベクトルを計算
        const len = Math.sqrt(viewDir.x ** 2 + viewDir.z ** 2);
        const dir = {
            x: len > 0 ? viewDir.x / len : 0,
            z: len > 0 ? viewDir.z / len : 0
        };

        // 地面叩きつけの初期効果音とパーティクル
        player.playSound("ambient.weather.thunder", { pitch: 0.85 });
        dim.spawnParticle("rpg:impact", { x: startPos.x, y: startPos.y + 0.1, z: startPos.z });

        let step = 0;
        const totalSteps = 8; // 8ステップ（約14〜15メートル先まで到達）
        const stepDistance = 1.8;
        const intervalTicks = 2; // 2ティックごとに衝撃波が前進
        const damagedEntities = new Set();

        const shockwaveId = system.runInterval(() => {
            if (!player || !player.isValid) {
                system.clearRun(shockwaveId);
                return;
            }

            try {
                step++;
                if (step > totalSteps) {
                    system.clearRun(shockwaveId);
                    return;
                }

                // 衝撃波の現在座標
                const currentDist = step * stepDistance;
                const pos = {
                    x: startPos.x + dir.x * currentDist,
                    y: startPos.y,
                    z: startPos.z + dir.z * currentDist
                };

                // 地響き音の再生
                dim.playSound("random.explode", pos, { pitch: 0.75, volume: 0.9 });

                // 大地が裂けるようなエフェクト群
                dim.spawnParticle("minecraft:explosion_particle", { x: pos.x, y: pos.y + 0.2, z: pos.z });
                util.expandParticle(dim, { x: pos.x, y: pos.y + 0.2, z: pos.z }, 4, 0.4, "minecraft:dust_plume_particle");
                util.expandParticle(dim, { x: pos.x, y: pos.y + 0.2, z: pos.z }, 3, 0.3, "minecraft:basic_crit_particle");

                // 衝撃波判定（各ステップ半径2.2マスの範囲）
                const targets = dim.getEntities({
                    location: pos,
                    maxDistance: 2.2
                });

                targets.forEach(entity => {
                    if (entity.id === player.id) return;
                    if (damagedEntities.has(entity.id)) return; // 重複ダメージの防止

                    const family = entity.getComponent("minecraft:type_family");
                    if (entity.typeId !== "minecraft:player" && (!family || !family.hasTypeFamily("mob"))) return;

                    damagedEntities.add(entity.id);

                    // STRの1.8倍の超強力な物理ダメージ
                    entityPatch.damage(entity, 0, {
                        reference: "rpg.str_do * 1.8",
                        damagerId: player.id,
                        damageType: "physic"
                    });

                    // 強力な吹っ飛ばし
                    util.knockbackFromPoint(pos, entity, 0.9);
                });

            } catch (e) {
                console.error(e);
                system.clearRun(shockwaveId);
            }
        }, intervalTicks);
    }
}
