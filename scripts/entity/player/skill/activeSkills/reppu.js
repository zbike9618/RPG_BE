import { world, system } from "@minecraft/server";
import Shoot, { projectileHit } from "../../../projectile/shoot.js";
import util from "../../../../util.js";
import entityPatch from "../../../entityPatch.js";
import { DyPro } from "../../../../dypro.js";

/** @type {import("../skill.js").ActiveSkillDefinition} */
export default {
    id: "reppu",
    name: "烈風",
    description: "前方に渦状の竜巻を放ち、上空の敵も巻き込んで切り裂く",
    getdescription: "INTを30以上、AGIを20以上にする",
    element: "風",
    sc: {
        getconditions: "#status.int >= 30 && #status.agi >= 20"
    },
    execute(player, skillVar, { checkCost }) {
        if (!checkCost(20, 50)) return; // MP 20 / Cooldown 50ticks (2.5秒)

        player.playSound("mob.enderdragon.flap", { pitch: 1.5, volume: 0.8 });
        player.playSound("player.attack.sweep", { pitch: 1.0, volume: 0.7 });
        if (Shoot.fire(player, {
            customId: "reppu",
            speed: 1.2,
            subSteps: 2,
            penetrateEntity: true, // 敵を貫通しながら渦で巻き込む
            penetrateBlock: true,
            maxLife: 25, // 約15〜18ブロック射程
            offset: { x: 0, y: 0.2, z: 0 },
            onTick: (projectile) => {
                if (!projectile || !projectile.isValid) return;

                const dim = projectile.dimension;
                const pos = projectile.location;

                util.expandParticle(dim, pos, 2.3, 4, "rpg:sweep");

            }
        })) {
            player.playSound("mob.enderdragon.flap", { pitch: 1.2 });
            player.playSound("player.attack.sweep", { pitch: 0.6 });
        }
    }
}

// 壁やブロックに衝突した際の演出
projectileHit.emit("reppu", (projectile, ev) => {
    const dy = new DyPro("projectile", projectile);
    const owner = world.getEntity(dy.get("ownerId"));
    /** @type {import("@minecraft/server").Dimension} */
    const dim = projectile.dimension;
    const pos = projectile.location;
    dim.spawnParticle("rpg:impact", pos);
    util.getEntities(dim, pos, 4, null, {
        excludeIds: [owner?.id, projectile.id]
    }).forEach(entity => {
        entityPatch.damage(entity, 0, { reference: "rpg.int_do * 0.2", damagerId: owner?.id, damageType: "magic", element: "風" });
        entity.addEffect("levitation", 5, { amplifier: 20, showParticles: false })
    })
});
