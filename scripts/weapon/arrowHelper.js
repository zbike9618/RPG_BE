import * as server from "@minecraft/server";
const { world, system } = server;

/**
 * @typedef {Object} ArrowShootOptions
 * @property {import("@minecraft/server").Vector3} [location] 発射位置（省略時はプレイヤーの視点前）
 * @property {import("@minecraft/server").Vector3} [velocity] 発射速度ベクトル（省略時は視線方向×speed）
 * @property {number} [speed=3.0] 矢の速度（velocity未指定時に使用）
 * @property {number} [damageRatio=0.8] ダメージ倍率（STRに対する倍率）
 * @property {string[]} [tags] 追加で付与するタグ
 */

/**
 * 矢（minecraft:arrow）を生成して発射するユーティリティ関数
 * @param {import("@minecraft/server").Player} player 発射者のプレイヤー
 * @param {ArrowShootOptions} [options] オプション
 * @returns {import("@minecraft/server").Entity | null} 生成された矢エンティティ
 */
export function shootArrow(player, options = {}) {
    if (!player || !player.isValid) return null;

    const dim = player.dimension;
    const speed = options.speed ?? 3.0;
    const viewDir = player.getViewDirection();
    const headLoc = player.getHeadLocation();

    // 発射位置の決定
    const spawnPos = options.location ?? {
        x: headLoc.x + viewDir.x * 0.8,
        y: headLoc.y + viewDir.y * 0.8,
        z: headLoc.z + viewDir.z * 0.8
    };

    // 発射速度ベクトルの決定
    const vel = options.velocity ?? {
        x: viewDir.x * speed,
        y: viewDir.y * speed,
        z: viewDir.z * speed
    };

    try {
        const arrow = dim.spawnEntity("minecraft:arrow", spawnPos);

        // 回収不可オプション（デフォルトは回収不可: noPickup !== false）
        if (options.noPickup !== false) {
            arrow.addTag("rpg.no_pickup");
        }

        // ダメージ倍率タグの付与
        if (options.damageRatio !== undefined) {
            arrow.addTag(`rpg.damage:${options.damageRatio}`);
        }

        // 追加タグの付与
        if (Array.isArray(options.tags)) {
            for (const tag of options.tags) {
                arrow.addTag(tag);
            }
        }

        // プロジェクタイルコンポーネントでオーナーと射出速度を設定
        const projComp = arrow.getComponent("minecraft:projectile");
        if (projComp) {
            projComp.owner = player;
            projComp.shoot(vel);
        } else {
            arrow.applyImpulse(vel);
        }

        // 回収不可の矢は接地または一定時間後に自動消去
        if (arrow.hasTag("rpg.no_pickup")) {
            let life = 0;
            const cleanTask = system.runInterval(() => {
                try {
                    life++;
                    if (!arrow.isValid) {
                        system.clearRun(cleanTask);
                        return;
                    }
                    if (arrow.isOnGround || life > 60) {
                        arrow.remove();
                        system.clearRun(cleanTask);
                    }
                } catch (e) {
                    system.clearRun(cleanTask);
                }
            }, 10);
        }

        return arrow;
    } catch (e) {
        console.error("Failed to shoot arrow:", e);
        return null;
    }
}


/**
 * 矢に付与されたタグからダメージ倍率を算出する関数
 * @param {import("@minecraft/server").Entity[]} arrows 周囲の矢
 * @param {number} defaultRatio デフォルト倍率 (0.8)
 * @returns {number}
 */
export function getArrowDamageRatio(arrows, defaultRatio = 0.8) {
    for (const arrow of arrows) {
        if (!arrow || !arrow.isValid) continue;
        const tags = arrow.getTags();
        for (const tag of tags) {
            // 例: "rpg.damage:0.25", "damage:1.5", "rpg.damage_0.5"
            if (tag.startsWith("rpg.damage:") || tag.startsWith("damage:") || tag.startsWith("rpg.damage_")) {
                const valStr = tag.replace("rpg.damage:", "").replace("damage:", "").replace("rpg.damage_", "");
                const val = parseFloat(valStr);
                if (!isNaN(val)) return val;
            }
            // プリセットタグ
            if (tag === "rpg.spread_arrow") return 0.35;
            if (tag === "rpg.heavy_arrow") return 1.5;
            if (tag === "rpg.snipe_arrow") return 2.0;
        }
    }
    return defaultRatio;
}

/**
 * プレイヤーのインベントリまたはオフハンドから矢を消費する関数
 * @param {import("@minecraft/server").Player} player 
 * @param {number} amount 消費本数
 * @returns {boolean} 消費できたか（クリエイティブの場合はtrue）
 */
export function consumeArrow(player, amount = 1) {
    if (player.getGameMode() === "creative") return true;

    const equippable = player.getComponent("minecraft:equippable");
    const offhandItem = equippable?.getEquipment(server.EquipmentSlot.Offhand);

    // 1. オフハンドの矢
    if (offhandItem && offhandItem.typeId === "minecraft:arrow") {
        if (offhandItem.amount > amount) {
            offhandItem.amount -= amount;
            equippable.setEquipment(server.EquipmentSlot.Offhand, offhandItem);
            return true;
        } else {
            amount -= offhandItem.amount;
            equippable.setEquipment(server.EquipmentSlot.Offhand, undefined);
            if (amount <= 0) return true;
        }
    }

    // 2. メインインベントリの矢
    const inv = player.getComponent("minecraft:inventory");
    const container = inv?.container;
    if (!container) return false;

    let totalCount = 0;
    for (let i = 0; i < container.size; i++) {
        const it = container.getItem(i);
        if (it && it.typeId === "minecraft:arrow") {
            totalCount += it.amount;
        }
    }
    if (totalCount < amount) return false;

    let remaining = amount;
    for (let i = 0; i < container.size && remaining > 0; i++) {
        const it = container.getItem(i);
        if (it && it.typeId === "minecraft:arrow") {
            if (it.amount > remaining) {
                it.amount -= remaining;
                container.setItem(i, it);
                remaining = 0;
            } else {
                remaining -= it.amount;
                container.setItem(i, undefined);
            }
        }
    }

    return true;
}
