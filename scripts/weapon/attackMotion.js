import * as server from "@minecraft/server";
import weapondata from "./weapondata";
import util from "../util";
import entityPatch from "../entity/entityPatch";
import Shoot, { projectileHit } from "../entity/projectile/shoot";
import { DyPro } from "../dypro";
import Memory from "../entity/memory";
import { shootArrow, getArrowDamageRatio, consumeArrow } from "./arrowHelper";
const { world, system } = server;

const swordAttackRange = [
    //{ x: -2.5, y: 1.0, z: 3.5, scale: 1, fromSelf: true },
    { x: -1.5, y: 1.0, z: 1, scale: 2, fromSelf: true },
    { x: 0, y: 1.0, z: 1, scale: 2, fromSelf: true },
    { x: 1.5, y: 1.0, z: 1, scale: 2, fromSelf: true },
    //{ x: 2.5, y: 1.0, z: 3.5, scale: 1, fromSelf: true },
]
const spearAttackRange = [

    { x: 0, y: 1.5, z: 5.0, scale: 0.3, fromSelf: false },
    { x: 0, y: 1.5, z: 4.0, scale: 0.3, fromSelf: false },
    { x: 0, y: 1.5, z: 3.0, scale: 0.3, fromSelf: false },
    { x: 0, y: 1.5, z: 2.0, scale: 0.3, fromSelf: false },
    { x: 0, y: 1.5, z: 1.0, scale: 0.3, fromSelf: false },
]
const axeAttackRange = [
    { x: 0, y: 1.0, z: 2, scale: 2, fromSelf: false },
]
const daggerAttackRange = [
    { x: 0, y: 1.0, z: 2, scale: 1.5, fromSelf: true },
]
/**
 * 
 * @param {import("@minecraft/server").Player} player 
 * @param {string[]} tags 
 */
export function attackMotion(player, tags) {
    if (!tags.includes("rpg.weapon")) return;

    // クールダウン中かどうかの判定
    const inv = player.getComponent("minecraft:inventory");
    const item = inv?.container?.getItem(player.selectedSlotIndex);
    if (!item) return;

    const maxCool = weapondata[item.typeId]?.cl || 1;
    const currentCool = player.getItemCooldown(item.typeId);

    // チャージ率 (0.0 〜 1.0)
    const baseRatio = (maxCool - currentCool) / maxCool;

    // クールタイム中の威力をさらに激減させる (3乗計算にすることで、溜まる直前まで威力が極端に低くなる仕様)
    const ratio = Math.max(0.05, Math.pow(baseRatio, 2));
    const isCooldown = currentCool > 0;

    if (tags.includes("rpg.sword")) {
        const damaged = new Set();
        const results = Inside.getSetPosition(player, swordAttackRange);

        const loc = util.getForwardPosition(player, 0, 1, 3);
        player.dimension.spawnParticle("rpg:sweep", loc);
        player.playSound("player.attack.sweep");

        for (const res of results) {
            Inside.apply(res.pos, res.scale, player, damaged, (p) => {
                entityPatch.damage(p, 0, { reference: `(rpg.str_do)*${ratio.toFixed(2)}`, damagerId: player.id });
                if (!isCooldown) util.knockbackFromPoint(player.location, p);
            }, res.fromSelf);
        }
    }
    if (tags.includes("rpg.spear")) {
        const damaged = new Set();
        const results = Inside.getSetPosition(player, spearAttackRange);

        player.playSound("item.trident.throw");

        for (const res of results) {
            util.expandParticle(player.dimension, res.pos, 3, 0.3, "minecraft:basic_crit_particle");
            Inside.apply(res.pos, res.scale, player, damaged, (p) => {
                entityPatch.damage(p, 0, { reference: `(rpg.str_do)*${ratio.toFixed(2)}`, damagerId: player.id });
                if (!isCooldown) util.knockbackFromPoint(player.location, p);
            }, res.fromSelf);
        }
    }
    if (tags.includes("rpg.axe")) {
        const damaged = new Set();
        const results = Inside.getSetPosition(player, axeAttackRange);

        player.playSound("mob.zombie.wood", { location: player.location, volume: 0.1, pitch: 1 });
        player.playSound("game.player.attack.strong", { location: player.location, volume: 10, pitch: 1 });
        const loc = util.getForwardPosition(player, 0, 1, 3);
        player.dimension.spawnParticle("rpg:impact", loc);
        for (const res of results) {
            Inside.apply(res.pos, res.scale, player, damaged, (p) => {
                entityPatch.damage(p, 0, { reference: `(rpg.str_do)*${ratio.toFixed(2)}`, damagerId: player.id });
                if (!isCooldown) {
                    util.knockbackFromPoint(player.location, p, 0.7);
                    p.applyKnockback({ x: 0, z: 0 }, 0.5)
                }
            }, res.fromSelf);
        }
    }
    if (tags.includes("rpg.dagger")) {
        const damaged = new Set();
        const results = Inside.getSetPosition(player, daggerAttackRange);

        player.playSound("player.attack.sweep", { location: player.location, volume: 0.5, pitch: 1.5 });
        const loc = util.getForwardPosition(player, 0, 1, 3);
        util.expandParticle(player.dimension, loc, 25, 1, "minecraft:basic_crit_particle");
        for (const res of results) {
            Inside.apply(res.pos, res.scale, player, damaged, (p) => {
                entityPatch.damage(p, Math.max(1, Math.floor(2 * ratio)), { reference: `(rpg.str_do)*${ratio.toFixed(2)}`, damagerId: player.id });
                if (!isCooldown) util.knockbackFromPoint(player.location, p, 0.3);
            }, res.fromSelf);
        }
    }
    if (tags.includes("rpg.bow")) {
        const currentStacks = Memory.get(player, "bow_extra_arrows") || 0;
        if (currentStacks > 0) {
            Memory.set(player, "bow_extra_arrows", currentStacks - 1);

            const viewDir = player.getViewDirection();

            // 3方向の角度オフセット（左: -12度, 中央: 0度, 右: +12度）
            const angleOffsets = [-12, 0, 12];

            for (const angleDeg of angleOffsets) {
                if (!consumeArrow(player, 1)) break;

                const rad = angleDeg * Math.PI / 180;
                const cos = Math.cos(rad);
                const sin = Math.sin(rad);

                // Y軸まわりの回転で扇状に拡散
                const dir = {
                    x: viewDir.x * cos - viewDir.z * sin,
                    y: viewDir.y,
                    z: viewDir.x * sin + viewDir.z * cos
                };

                shootArrow(player, {
                    velocity: { x: dir.x * 3.0, y: dir.y * 3.0, z: dir.z * 3.0 },
                    damageRatio: 0.35,
                    tags: ["rpg.spread_arrow"]
                });
            }

            player.playSound("random.bow", { pitch: 1.5 });
        }
    }
}



world.beforeEvents.entityHurt.subscribe((ev) => {
    const damager = ev.damageSource.damagingEntity;
    if (!damager || !damager.isValid) return;

    if (damager.typeId === "minecraft:player") {
        const comp = damager.getComponent("minecraft:inventory");
        if (!comp) return;
        const item = comp.container.getItem(damager.selectedSlotIndex);
        if (!item) return;
        const tags = item.getTags();

        // 1. 近接武器の攻撃時のバニラダメージキャンセル
        if (tags.includes("rpg.weapon") && ev.damageSource.cause === server.EntityDamageCause.entityAttack) {
            ev.cancel = true;
        }

        // 2. 弓（矢）のヒット時のカスタムダメージ適用（貫通機能付き）
        if (tags.includes("rpg.bow") && ev.damageSource.cause === server.EntityDamageCause.projectile) {
            ev.cancel = true;

            const hitPos = ev.hurtEntity.location;
            const playerPos = damager.location;

            // プレイヤーから着弾地点への方向ベクトル（弾道方向）
            const dx = hitPos.x - playerPos.x;
            const dy = hitPos.y - playerPos.y;
            const dz = hitPos.z - playerPos.z;
            const dLen = Math.sqrt(dx ** 2 + dy ** 2 + dz ** 2);
            const viewDir = dLen > 0.01 ? { x: dx / dLen, y: dy / dLen, z: dz / dLen } : damager.getViewDirection();

            system.run(() => {
                const dim = ev.hurtEntity.dimension;

                // 着弾した矢エンティティを取得してタグを判定
                const nearbyArrows = dim.getEntities({
                    type: "minecraft:arrow",
                    location: hitPos,
                    maxDistance: 2.5
                });
                
                // タグからダメージ倍率を算出（デフォルト: 0.8倍）
                const damageRatio = getArrowDamageRatio(nearbyArrows, 0.8);

                for (const arrow of nearbyArrows) {
                    try {
                        arrow.remove();
                    } catch (e) { }
                }

                // メインターゲットへのダメージ
                entityPatch.damage(ev.hurtEntity, 0, {
                    reference: `rpg.str_do * ${damageRatio}`,
                    damagerId: damager.id,
                    damageType: "physic"
                });

                // 貫通処理：直線上の後方（5マス以内）にいる敵にダメージを波及させる
                const nearby = dim.getEntities({
                    location: hitPos,
                    maxDistance: 2.0
                });

                let piercedCount = 0;
                const maxPiercing = 2; // 最大2体まで貫通

                for (const entity of nearby) {
                    if (entity.id === ev.hurtEntity.id || entity.id === damager.id) continue;
                    if (piercedCount >= maxPiercing) break;

                    const family = entity.getComponent("minecraft:type_family");
                    if (entity.typeId !== "minecraft:player" && (!family || !family.hasTypeFamily("mob"))) continue;

                    // 衝突位置から対象エンティティへの方向ベクトル
                    const toEntity = {
                        x: entity.location.x - hitPos.x,
                        y: entity.location.y - hitPos.y,
                        z: entity.location.z - hitPos.z
                    };
                    const dist = Math.sqrt(toEntity.x ** 2 + toEntity.y ** 2 + toEntity.z ** 2);
                    if (dist < 0.1) continue;

                    const toEntityNorm = { x: toEntity.x / dist, y: toEntity.y / dist, z: toEntity.z / dist };

                    // 矢の進行方向と対象への方向の内積を計算（0.85以上 ≒ 約30度以内の背後に位置する）
                    const dot = toEntityNorm.x * viewDir.x + toEntityNorm.y * viewDir.y + toEntityNorm.z * viewDir.z;
                    if (dot > 0.85) {
                        // 貫通対象にも同等の物理ダメージを適用
                        entityPatch.damage(entity, 0, {
                            reference: `rpg.str_do * ${damageRatio}`,
                            damagerId: damager.id,
                            damageType: "physic"
                        });

                        // 貫通の軌跡としてクリティカル粒子を線状に生成
                        for (let d = 0.5; d < dist; d += 0.5) {
                            dim.spawnParticle("minecraft:basic_crit_particle", {
                                x: hitPos.x + toEntityNorm.x * d,
                                y: hitPos.y + toEntityNorm.y * d + 0.8,
                                z: hitPos.z + toEntityNorm.z * d
                            });
                        }

                        piercedCount++;
                    }
                }
            });
        }
    }
})

// 矢が地面（ブロック）またはモブ（エンティティ）に着弾した時に自動消去するイベント
world.afterEvents.projectileHitBlock.subscribe((ev) => {
    if (ev.projectile?.isValid && ev.projectile.typeId === "minecraft:arrow") {
        try {
            system.runTimeout(() => {
                if (ev.projectile?.isValid) ev.projectile.remove();
            }, 20)
        } catch (e) { }
    }
});

world.afterEvents.projectileHitEntity.subscribe((ev) => {
    if (ev.projectile?.isValid && ev.projectile.typeId === "minecraft:arrow") {
        try {
            ev.projectile.remove();
        } catch (e) { }
    }
});

// 弓を引き絞って放った時に追加矢スタックを付与（最大2スタック）
world.afterEvents.itemReleaseUse.subscribe((ev) => {
    const player = ev.source;
    if (!player || player.typeId !== "minecraft:player") return;
    const item = ev.itemStack;
    if (!item) return;

    if (item.getTags().includes("rpg.bow")) {

        const nextStacks = 2;
        if (!Memory.has(player, "bow_extra_arrows")) {
            Memory.use(player, "bow_extra_arrows");
        }
        Memory.set(player, "bow_extra_arrows", nextStacks);
        player.playSound("random.orb", { pitch: 1.2 + (nextStacks * 0.3) });

    }
});

class Inside {
    /**
     * @param {import("@minecraft/server").Vector3} pos 
     * @param {number} range 
     * @param {import("@minecraft/server").Player} damager 
     * @param {Set<string>} [damagedSet]
     * @param {(p: import("@minecraft/server").Player) => void} callback
     */
    static apply(pos, range, damager, damagedSet = null, callback, fromSelf = false) {
        const entities = util.getEntities(damager.dimension, pos, range, fromSelf ? damager.location : null);
        for (const entity of entities) {
            const families = entity.getComponent("minecraft:type_family");
            if (!entity.isValid || !families) continue;
            if (!families.hasTypeFamily("mob")) continue;
            if (entity.id === damager.id) continue;
            if (damagedSet && damagedSet.has(entity.id)) continue;

            callback(entity);
            if (damagedSet) damagedSet.add(entity.id);
        }
    }
    static getSetPosition(player, locs = [{ x: 0, y: 0, z: 0, scale: 1, fromSelf: false }]) {
        return locs.map(loc => {
            return {
                pos: util.getForwardPosition(player, loc.x, loc.y, loc.z),
                scale: loc.scale ?? 1.0,
                fromSelf: loc.fromSelf ?? false
            }
        });
    }
}
