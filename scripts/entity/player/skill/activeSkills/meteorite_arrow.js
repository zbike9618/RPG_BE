import { world, system } from "@minecraft/server";
import util from "../../../../util.js";
import { shootArrow } from "../../../../weapon/arrowHelper.js";

/** @type {import("../skill.js").ActiveSkillDefinition} */
export default {
    id: "meteorite_arrow",
    name: "メテオライトアロー",
    description: "頭上から無数の矢の雨を降り注がせる",
    getdescription: "STRを20以上、AGIを20以上にする",
    element: "無",
    isCharge: true, // チャージスキルフラグ
    weaponTags: ["rpg.bow"], // 弓専用スキル
    sc: {
        getconditions: "#status.str >= 20 && #status.agi >= 20"
    },
    execute(player, skillVar, { checkCost }) {
        if (!checkCost(20, 50)) return; // MP 20 / Cooldown 50ticks (2.5秒)

        const dim = player.dimension;
        // プレイヤーの前方8ブロックを中心地点に設定
        const targetCenter = util.getForwardPosition(player, 0, 0, 8);

        player.playSound("item.trident.throw", { pitch: 1.2 });
        player.playSound("random.bow", { pitch: 0.8 });

        // 範囲表示パーティクル（地面に目印の円を描画）
        util.expandParticle(dim, targetCenter, 20, 4.0, "minecraft:basic_crit_particle");

        let ticks = 0;
        const maxTicks = 80; // 12ティック（約0.6秒間）雨のように降らせる
        const arrowsPerTick = 10; // 1ティックあたり2本（合計24本）
        const radius = 6; // 散布半径

        const rainInterval = system.runInterval(() => {
            if (!player || !player.isValid) {
                system.clearRun(rainInterval);
                return;
            }

            for (let i = 0; i < arrowsPerTick; i++) {
                const angle = Math.random() * Math.PI * 2;
                const dist = Math.sqrt(Math.random()) * radius;
                const spawnX = targetCenter.x + Math.cos(angle) * dist;
                const spawnZ = targetCenter.z + Math.sin(angle) * dist;
                const spawnY = targetCenter.y + 10 + Math.random() * 3;

                // 共通関数で矢を射出（ダメージ倍率 0.25）
                shootArrow(player, {
                    location: { x: spawnX, y: spawnY, z: spawnZ },
                    velocity: {
                        x: (Math.random() - 0.5) * 0.3,
                        y: -2.8,
                        z: (Math.random() - 0.5) * 0.3
                    },
                    damageRatio: 1.2,
                    noPickup: true
                });
            }

            ticks++;
            if (ticks >= maxTicks) {
                system.clearRun(rainInterval);
            }
        }, 1);
    }
}
