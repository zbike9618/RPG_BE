import Buff from "../../buff.js";
import Interval from "../../../interval.js";
import util from "../../../../util.js";

/** @type {import("../skill").ActiveSkillDefinition} */
export default {
    id: "tenjoutenge",
    name: "天井天下唯我独尊",
    description: "発動すると30秒間、周囲の自分より劣る者の戦闘能力を半減させる。",
    getdescription: "STRとVITを100以上にする",
    sc: {
        getconditions: "#status.str >= 100 && #status.def >= 100"
    },
    execute(player, skillVar, { checkCost }) {
        if (!checkCost(50, 600)) return;

        player.sendMessage("§c天上天下唯我独尊...");
        player.dimension.spawnParticle("rpg:impact", player.location);

        // 10秒間 (200 ticks)、1秒 (20 ticks) ごとに周囲にデバフオーラを展開
        Interval.add(player, (p) => {
            const dim = p.dimension;
            const pos = p.location;
            const entities = dim.getEntities({
                location: pos,
                maxDistance: 10,
                excludeIds: [p.id]
            });

            const stats = ["maxhp", "str", "def", "int", "luk", "agi"];

            // 自分のステータスを取得
            const myStats = {};
            for (const s of stats) {
                myStats[s] = util.score.get(p, `rpg.${s}_do`) ?? util.score.get(p, `rpg.${s}`) ?? 0;
            }

            entities.forEach(entity => {
                const family = entity.getComponent("minecraft:type_family");
                if (entity.typeId !== "minecraft:player" && (!family || !family.hasTypeFamily("mob"))) return;

                // 相手のステータスを取得
                const targetStats = {};
                let hasAnyStat = false;
                for (const s of stats) {
                    const val = util.score.get(entity, `rpg.${s}_do`) ?? util.score.get(entity, `rpg.${s}`) ?? 0;
                    targetStats[s] = val;
                    if (val > 0) hasAnyStat = true;
                }

                // 相手がステータス持ちの場合のみ比較
                if (!hasAnyStat) return;

                // 自分が勝っている/負けているステータスの数をカウント
                let winCount = 0;
                let loseCount = 0;
                for (const s of stats) {
                    if (myStats[s] > targetStats[s]) {
                        winCount++;
                    } else if (myStats[s] < targetStats[s]) {
                        loseCount++;
                    }
                }

                // 3個以上勝っている場合、対象の全ステータスを半分にするデバフを適用
                if (winCount >= 3) {
                    for (const s of stats) {
                        Buff.add(entity, "tenjoutenge_debuff_" + s, s, -50, "percent", 2);
                    }

                    // 演出：対象の足元に黒い煙パーティクル
                    dim.spawnParticle("minecraft:squid_ink_bubble", {
                        x: entity.location.x,
                        y: entity.location.y + 0.5,
                        z: entity.location.z
                    });
                }
                // 3個以上負けている場合、自分の全ステータスを半分にするデバフを適用
                else if (loseCount >= 3) {
                    for (const s of stats) {
                        Buff.add(p, "tenjoutenge_debuff_self_" + s, s, -50, "percent", 2);
                    }

                    // 演出：自分の足元に黒い煙パーティクル
                    dim.spawnParticle("minecraft:squid_ink_bubble", {
                        x: p.location.x,
                        y: p.location.y + 0.5,
                        z: p.location.z
                    });
                }
            });
        }, 20, 400);
    }
}
