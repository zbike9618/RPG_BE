import * as server from "@minecraft/server";
import util from "../../util";
import { getRequiredExp } from "./levelUp";
import skill from "./skill/skill";
import skillData from "./skill/skillData";
import Memory from "../memory";
import { applyHPbar } from "../mob/hpbar";
import { setHud, getHudConfig } from "../../uig/hud";

const { world, system } = server;

system.runInterval(() => {
    const now = system.currentTick;

    for (const player of world.getAllPlayers()) {
        if (!player.isValid) continue;

        const scutil = util.score;
        const hp = scutil.get(player, "rpg.hp") ?? 0;
        const maxhp = scutil.get(player, "rpg.maxhp_do") ?? 100;
        const lv = scutil.get(player, "rpg.level") || 1;
        const exp = scutil.get(player, "rpg.exp") ?? 0;
        const nxt_exp = getRequiredExp(lv);
        const money = scutil.get(player, "rpg.money") ?? 0;

        // プレイヤーの頭上nameTagにHPバーを表示
        applyHPbar(player);

        const cfg = getHudConfig(player);

        // 1. ホットバー左: ❤ 183/183 (※先頭が数字だとJSON UIの式評価で数値変換されラベルが消えるため §f を付与)
        setHud(player, "hp", cfg.hp !== false ? `§f${hp}§7/${maxhp}` : "");

        // 2. 満腹度上: Lv.41(4308/17650) ／ 満腹度右: 5863G [金塊アイコン]
        if (cfg.lv !== false) {
            setHud(player, "lv", `§fLv.${lv}(§a${exp}§7/${nxt_exp}§f)`);
            setHud(player, "gold", `§f${money}G`);
        } else {
            setHud(player, "lv", "");
            setHud(player, "gold", "");
        }

        // 3. 左下すぐ: スキルのCL（装備中スロット＋クールダウン中の全スキルを即時表示）
        if (cfg.cd === false) {
            setHud(player, "cd", "");
            continue;
        }

        const slots = skill.getItemSlots(player);
        const shownIds = new Set();
        const cdLines = [];
        const slotLabels = ["§9[S1]", "§9[S2]", "§6[C]"];

        for (let i = 0; i < slots.length; i++) {
            const sId = slots[i];
            if (!sId) continue;
            const sData = skillData[sId];
            if (!sData) continue;
            shownIds.add(sId);

            const endTime = Memory.get(player, `cool_${sId}`) || 0;
            const prefix = slotLabels[i] ?? "§7[•]";
            if (endTime > now) {
                const remaining = Math.ceil((endTime - now) / 20);
                cdLines.push(`${prefix} §c${sData.name}: ${remaining}s`);
            } else {
                cdLines.push(`${prefix} §a${sData.name}: OK`);
            }
        }

        // 持ち替えた別武器のスキルやパッシブスキル(食いしばり等)がCL中の場合も左下に表示
        for (const [sId, sData] of Object.entries(skillData)) {
            if (shownIds.has(sId)) continue;
            const endTime = Memory.get(player, `cool_${sId}`) || 0;
            if (endTime > now) {
                const remaining = Math.ceil((endTime - now) / 20);
                const tag = sData.type === 0 ? "§a[P]" : sData.isCharge ? "§6[C]" : "§7[CT]";
                cdLines.push(`${tag} §c${sData.name}: ${remaining}s`);
            }
        }

        setHud(player, "cd", cdLines.join("\n"));
    }
}, 2);
