import { world, system } from "@minecraft/server";
import Shoot, { projectileHit } from "../../../projectile/shoot.js";
import util from "../../../../util.js";
import { DyPro } from "../../../../dypro.js";
import entityPatch from "../../../entityPatch.js";

/** @type {import("../skill.js").ActiveSkillDefinition} */
export default {
    id: "charge_shot",
    name: "チャージショット",
    description: "スニークでチャージしてから放つ強力な一矢。命中時に強烈な貫通ダメージを与える。",
    getdescription: "AGIを30以上、STRを10以上にする",
    element: "無",
    isCharge: true, // チャージスキルフラグ：スニークで発動
    weaponTags: ["rpg.bow"], // 弓専用スキル
    sc: {
        getconditions: "#status.agi >= 30 && #status.str >= 10"
    },
    execute(player, skillVar, { checkCost }) {
        if (!checkCost(25, 60)) return; // MP 25 / Cooldown 60ticks (3秒)

        if (Shoot.fire(player, {
            customId: "charge_shot",
            speed: 4.5,       // 高速発射
            subSteps: 3,      // 貫通精度向上
            penetrateEntity: true,
            penetrateBlock: false,
            maxLife: 40,      // 約25ブロック射程
            offset: { x: 0, y: 0.1, z: 0 },
            onTick: (projectile) => {
                const dim = projectile.dimension;
                const pos = projectile.location;
                // 軌跡パーティクル
                util.expandParticle(dim, pos, 2, 0.3, "minecraft:basic_crit_particle");
                dim.spawnParticle("rpg:impact", pos);
            }
        })) {
            // 発射SE
            player.playSound("item.trident.throw", { pitch: 0.8, volume: 1.0 });
            player.playSound("random.bow", { pitch: 1.5, volume: 1.0 });
            player.playSound("player.attack.sweep", { pitch: 0.6, volume: 0.8 });
        }
    }
}

// 着弾時の爆発処理
projectileHit.emit("charge_shot", (projectile, ev) => {
    const dy = new DyPro("projectile", projectile);
    const owner = world.getEntity(dy.get("ownerId"));
    /** @type {import("@minecraft/server").Dimension} */
    const dim = projectile.dimension;
    const pos = projectile.location;

    // 着弾エフェクト
    dim.spawnParticle("rpg:impact", pos);
    util.expandParticle(dim, pos, 10, 0.8, "minecraft:basic_crit_particle");
    dim.playSound("player.attack.strong", pos, { pitch: 0.8, volume: 1.5 });

    util.getEntities(dim, pos, 1.5, null, {
        excludeIds: [owner?.id, projectile.id]
    }).forEach(entity => {
        entityPatch.damage(entity, 0, {
            reference: "rpg.str_do * 3.5",
            damagerId: owner?.id,
            damageType: "physic"
        });
        // 吹き飛ばし
        util.knockbackFromPoint(pos, entity, 0.8);
    });
});