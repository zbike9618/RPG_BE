import { world, system } from "@minecraft/server";
import skillData from "./skillData";
import util from "../../../util";
import activeSkills from "./activeSkills/index.js";
import Memory from "../../memory";
import skill from "./skill";
import config from "../../../config";

const scutil = util.score;

/**
 * アクティブスキルの実行を管理するシステム
 */
export default class ActiveSkillSystem {
    /**
     * 指定したアクティブスキルを実行する外部呼び出し用メソッド
     * @param {import("@minecraft/server").Player} player 実行者
     * @param {string} skillId 実行するスキルID
     * @param {Record<string, any>} skillVar スキルの保有変数（レベル、威力等）
     */
    static execute(player, skillId, skillVar) {
        const sData = skillData[skillId];
        if (!sData || sData.type !== 1) return;

        const skillDef = activeSkills[skillId];
        if (skillDef) {
            skillDef.execute(player, skillVar, {
                checkCost: (mp, cool) => checkCost(player, skillId, mp, cool)
            });
        } else {
            console.warn(`Skill ${skillId} not found in activeSkills`);
        }
    }

    /**
     * スキルがチャージスキルかどうか判定
     * @param {string} skillId 
     * @returns {boolean}
     */
    static isChargeSkill(skillId) {
        const skillDef = activeSkills[skillId];
        return skillDef?.isCharge === true || skillDef?.charge === true || (skillDef?.chargeTime || 0) > 0;
    }

    /**
     * 全チャージスキル共通のチャージ時間（秒）を取得
     * @returns {number}
     */
    static getChargeTime() {
        return config.chargeSkillDuration ?? 1.5;
    }

    /**
     * プレイヤーがチャージ完了状態にあるか判定
     * @param {import("@minecraft/server").Player} player 
     * @returns {string | null} チャージ完了しているスキルID、無ければnull
     */
    static getReadyChargedSkill(player) {
        const state = sneakStates.get(player.id);
        if (state && state.isReady) {
            return state.skillId;
        }
        return null;
    }

    /**
     * チャージ完了状態を消費・解除する
     * @param {import("@minecraft/server").Player} player 
     */
    static consumeChargedState(player) {
        sneakStates.delete(player.id);
    }

    /**
     * プレイヤーの装備中武器にセットされているチャージスキルIDを取得
     * @param {import("@minecraft/server").Player} player 
     * @returns {string | null} チャージスキルID、無ければnull
     */
    static getChargeSkillId(player) {
        const slots = skill.getItemSlots(player);
        // チャージ枠（インデックス 2）優先、なければ全スロットを走査
        const chargeSkillId = (slots[2] && this.isChargeSkill(slots[2]))
            ? slots[2]
            : slots.find(id => id && this.isChargeSkill(id));
        return chargeSkillId ?? null;
    }
}

// プレイヤーのスニークチャージ状態管理
const sneakStates = new Map(); // playerId -> { skillId, ticks, maxTicks, isReady, readySoundPlayed }

system.runInterval(() => {
    for (const player of world.getAllPlayers()) {
        if (!player || !player.isValid) continue;

        const isSneaking = player.isSneaking;
        const slots = skill.getItemSlots(player); // 装備中武器のアクティブスキルスロット [slot0, slot1, chargeSlot]

        // チャージ枠（インデックス 2）のスキルを優先取得
        const chargeSkillId = (slots[2] && ActiveSkillSystem.isChargeSkill(slots[2]))
            ? slots[2]
            : slots.find(id => id && ActiveSkillSystem.isChargeSkill(id));

        if (isSneaking && chargeSkillId) {
            const skillDef = activeSkills[chargeSkillId];
            // 全チャージスキルで一定のチャージ時間（config.chargeSkillDuration秒）
            const chargeSeconds = config.chargeSkillDuration ?? 1.5;
            const maxTicks = Math.max(1, Math.round(chargeSeconds * 20));

            let state = sneakStates.get(player.id);
            if (!state || state.skillId !== chargeSkillId) {
                state = { skillId: chargeSkillId, ticks: 0, maxTicks, isReady: false, readySoundPlayed: false };
                sneakStates.set(player.id, state);
            }

            // クールタイム中チェック
            const memoryId = `cool_${chargeSkillId}`;
            const currentTime = system.currentTick;
            const endTime = Memory.get(player, memoryId) || 0;
            if (endTime > currentTime) {
                const remainSec = ((endTime - currentTime) / 20).toFixed(1);
                player.onScreenDisplay.setActionBar(`§c[ ${skillDef.name}: クールダウン中 (${remainSec}s) ]`);
                continue;
            }

            // MP不足チェック
            const currentMp = scutil.get(player, "rpg.mp") ?? 0;
            const requiredMp = 20; // 基礎MP目安
            if (currentMp < requiredMp) {
                player.onScreenDisplay.setActionBar(`§c[ ${skillDef.name}: MP不足 (${currentMp}/${requiredMp}) ]`);
                continue;
            }

            if (!state.isReady) {
                state.ticks++;

                // チャージ中演出（パーティクルのみ）
                if (state.ticks % 4 === 0) {
                    util.expandParticle(player.dimension, player.location, 2, 0.5, "minecraft:enchanting_table_particle");
                }

                // アクションバーにチャージ進行度ゲージを描画
                const percent = Math.min(1.0, state.ticks / maxTicks);
                const barLen = 10;
                const filled = Math.round(percent * barLen);
                const bar = "§a" + "■".repeat(filled) + "§7" + "□".repeat(barLen - filled);
                const curSec = (state.ticks / 20).toFixed(1);
                const maxSec = (maxTicks / 20).toFixed(1);
                player.onScreenDisplay.setActionBar(`§6[ ${skillDef.name} チャージ中: ${bar} §e${curSec}s/${maxSec}s §6]`);

                // チャージ完了！
                if (state.ticks >= maxTicks) {
                    state.isReady = true;
                    if (!state.readySoundPlayed) {
                        player.playSound("random.levelup", { pitch: 1.6, volume: 0.6 });
                        player.playSound("item.trident.return", { pitch: 1.2, volume: 0.5 });
                        state.readySoundPlayed = true;
                    }
                }
            } else {
                // チャージ完了待機状態：クリック（攻撃/使用）を待機
                util.expandParticle(player.dimension, player.getHeadLocation(), 3, 3, "minecraft:basic_crit_particle");

                player.onScreenDisplay.setActionBar(`§a[ ★ チャージ完了！ クリック（攻撃 / 使用）で発動！ ★ ]`);
            }
        } else {
            // スニーク解除または武器持ち替え時はチャージ状態をリセット
            if (sneakStates.has(player.id)) {
                sneakStates.delete(player.id);
            }
        }
    }
}, 1);

/**
 * MPとクールタイムのチェックおよび消費を一度に行う
 * @param {import("@minecraft/server").Player} player 
 * @param {string} skillId 
 * @param {number} mpAmount 
 * @param {number} cooldownTicks 
 * @returns {boolean} 両方満たしていれば消費してtrue、そうでなければfalse
 */
function checkCost(player, skillId, mpAmount, cooldownTicks) {
    // 1. MPチェック
    const currentMp = scutil.get(player, "rpg.mp") ?? 0;
    if (currentMp < mpAmount) {
        player.sendMessage("§cMPが足りません");
        return false;
    }

    // 2. クールタイムチェック
    const memoryId = `cool_${skillId}`;
    const currentTime = system.currentTick;
    const endTime = Memory.get(player, memoryId) || 0;
    if (endTime > currentTime) {
        return false;
    }

    // 消費とクールタイム設定の実行
    if (mpAmount > 0) {
        scutil.set(player, "rpg.mp", Math.max(0, currentMp - mpAmount));
    }

    if (cooldownTicks > 0) {
        if (!Memory.has(player, memoryId)) {
            Memory.use(player, memoryId);
        }
        Memory.set(player, memoryId, currentTime + cooldownTicks);
    }

    return true;
}