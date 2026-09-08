import { world } from "@minecraft/server";
import Shoot, { projectileHit } from "../../../projectile/shoot.js";
import util from "../../../../util.js";
import { DyPro } from "../../../../dypro.js";
import entityPatch from "../../../entityPatch.js";

/** @type {import("../skill.js").ActiveSkillDefinition} */
export default {
    id: "windslash",
    name: "真空波",
    description: "前方に飛ぶ斬撃の風波を放つ",
    getdescription: "AGIを30以上にする",
    element: "風",
    weaponTags: ["rpg.sword", "rpg.dagger"], // 刀剣と短剣(ダガー)で装備可能
    sc: {
        getconditions: "#status.agi >= 30"
    },
    execute(player, skillVar, { checkCost }) {
        if (!checkCost(15, 30)) return; // MP 15 / Cooldown 30ticks (1.5秒)

        if (Shoot.fire(player, {
            customId: "windslash",
            speed: 2.0,
            subSteps: 2,
            onTick: (projectile) => {
                const dim = projectile.dimension;
                const pos = projectile.location;
                // 斬撃波エフェクトと風の粒子を発生させる
                dim.spawnParticle("rpg:sweep", pos);
                util.expandParticle(dim, pos, 2, 0.1, "minecraft:sparkler_particle");
            },
            maxLife: 30, // 1.5秒射程
            offset: { x: 0, y: 0.8, z: 0 } // 目線の高さから発射
        })) {
            player.playSound("player.attack.sweep", { pitch: 1.2 });
        }
    }
}

// 弾頭が衝突した際のイベントリスナー
projectileHit.emit("windslash", (projectile, ev) => {
    const dy = new DyPro("projectile", projectile);
    const owner = world.getEntity(dy.get("ownerId"));
    const dim = projectile.dimension;
    const pos = projectile.location;

    // ヒット時の効果音とパーティクル
    dim.playSound("player.attack.strong", pos, { pitch: 1.1 });
    util.expandParticle(dim, pos, 15, 0.5, "minecraft:basic_crit_particle");

    // 衝突点の周囲の敵にダメージ
    util.getEntities(dim, pos, 2.5, null, {
        excludeIds: [owner?.id, projectile.id]
    }).forEach(entity => {
        const family = entity.getComponent("minecraft:type_family");
        if (entity.typeId !== "minecraft:player" && (!family || !family.hasTypeFamily("mob"))) return;

        entityPatch.damage(entity, 0, {
            reference: "rpg.str_do * 1.3", // STRの1.3倍の物理ダメージ
            damagerId: owner?.id,
            damageType: "physic"
        });

        // 進行方向（あるいは爆発中心）からの微細なノックバック
        util.knockbackFromPoint(pos, entity, 0.35);
    });
});
