import { ActionFormResponse } from "@minecraft/server-ui";
import { ActionForm } from "./form_class";
import { typeIdToID } from "./typeIds";
import { itemIdToPath } from "../texture_config";
import Util from "../util";

const ActionFormData = ActionForm;

/**
 * @param {string} str 
 * @returns {import("@minecraft/server").RawMessage}
 */
function formatStr(str) {
    if (typeof str !== "string") return { text: String(str || "") };
    if (str.includes(".") || str.includes(":") || str.includes(" ")) {
        if (!str.includes(" ") || str.startsWith("item.") || str.startsWith("tile.")) {
            return { translate: str };
        }
    }
    return { text: str };
}

/**
 * アイテムIDまたはテクスチャパスを取得
 * @param {string|number} iconPath 
 */
function getTexturePathOrId(iconPath) {
    if (typeof iconPath === "number") return iconPath;
    if (typeof iconPath !== "string") return undefined;
    if (iconPath.startsWith("textures/")) return iconPath;
    if (itemIdToPath && itemIdToPath[iconPath]) return itemIdToPath[iconPath];
    if (typeIdToID && typeIdToID.has(iconPath)) return typeIdToID.get(iconPath);
    return iconPath;
}

/**
 * ItemStack を UIボタンデータに変換
 * @param {import("@minecraft/server").ItemStack} itemStack 
 */
function convertItemStackToData(itemStack) {
    if (!itemStack) return null;
    let isGlint = false;
    try {
        isGlint = itemStack.hasComponent("minecraft:glint") || false;
    } catch (_) { }
    return {
        iconPath: itemStack.typeId,
        name: itemStack.nameTag || itemStack.typeId,
        stackAmount: itemStack.amount,
        lore: itemStack.getLore() || [],
        isGlint: isGlint
    };
}

export class GeneralMenuFormData {
    /** @type {ActionFormData} */
    #formData

    /** @type {{ text: string, icon: string|number }[]} */
    #buttons

    /** @type {string} */
    #type

    /** @type {Record<number, string>} */
    #upperTypeIds = {}

    constructor() {
        this.#formData = new ActionFormData();
        this.#buttons = new Array(45);
        for (let i = 0; i < 45; i++) {
            const tag = i < 9 ? "top#" : "bot#";
            this.#buttons[i] = {
                text: { rawtext: [{ text: `${tag}stack#01` }] },
                icon: ""
            };
        }
        this.#type = "§c§h§e§s§t§m§e§n§u§r";
    }

    /**
     * @param {string|Array<import("@minecraft/server").RawText>} title 
     * @returns {GeneralMenuFormData}
     */
    setTitle(title) {
        try {
            let titleRaw = [];
            if (typeof title === 'string') {
                titleRaw = [formatStr(title)];
            } else if (title && typeof title === 'object' && title.rawtext) {
                titleRaw = title.rawtext;
            } else if (Array.isArray(title)) {
                titleRaw = title;
            } else {
                titleRaw = [title];
            }
            this.#formData.title({ rawtext: [{ text: this.#type }, ...titleRaw] });
            return this;
        } catch (e) {
            console.error(e, e.stack);
        }
    }

    /**
     * スロットにアイテム/ボタンを配置（ItemStack または カスタムオブジェクトに対応）
     * @param {number} slot 
     * @param {import("@minecraft/server").ItemStack|{ iconPath: string|number, name: string|import("@minecraft/server").RawMessage[], stackAmount?: number, lore?: string[]|import("@minecraft/server").RawMessage[], editedName?: boolean, isGlint?: boolean }} itemData
     * @returns {GeneralMenuFormData}
     */
    setButton(slot, itemData) {
        try {
            const tag = slot < 9 ? "top#" : "bot#";
            if (!itemData) {
                this.#buttons.splice(slot, 1, {
                    text: { rawtext: [{ text: `${tag}stack#01` }] },
                    icon: ""
                });
                return this;
            }
            const item = itemData.typeId ? convertItemStackToData(itemData) : itemData;
            if (slot < 9 && item?.iconPath && typeof item.iconPath === "string") {
                this.#upperTypeIds[slot] = item.iconPath;
            }
            const textureVal = getTexturePathOrId(item?.iconPath);
            let texture;
            if (typeof textureVal === "number") {
                texture = String(textureVal * 65536 + (item.isGlint ? 32768 : 0));
            } else {
                texture = String(textureVal || item.iconPath || "");
            }

            if (!item?.editedName && typeof item.name === "string") {
                item.name = Util.langChangeItemName(item.name);
            }

            const text = {
                rawtext: [
                    { text: `${tag}stack#${Math.min(Math.max(item.stackAmount || 1, 1), 64).toString().padStart(2, "0")}` },
                ]
            };

            if (typeof item.name === 'string') {
                text.rawtext.push(formatStr(item.name), { text: `§r` });
            } else if (item.name && typeof item.name === 'object' && item.name.rawtext) {
                for (const r of item.name.rawtext) text.rawtext.push(r);
            } else if (Array.isArray(item.name)) {
                for (const r of item.name) text.rawtext.push(r);
            } else if (item.name) {
                text.rawtext.push(item.name);
            }

            // lore のフォーマット処理
            const formattedLore = [];
            if (item.lore) {
                const loreArray = typeof item.lore === 'string' ? [item.lore] : item.lore;
                if (loreArray.length > 0) {
                    if (loreArray.rawtext) {
                        formattedLore.push({ text: "\n§r" });
                        for (const r of loreArray.rawtext) formattedLore.push(r);
                    } else if (typeof loreArray[0] === 'string') {
                        for (const l of loreArray) {
                            formattedLore.push({ text: "\n§r" }, formatStr(l));
                        }
                    } else {
                        for (const l of loreArray) formattedLore.push({ text: "\n§r" }, l);
                    }
                }
            }

            for (const f of formattedLore) text.rawtext.push(f);

            this.#buttons.splice(slot, 1, { text: text, icon: texture });
            return this;
        } catch (e) {
            console.error(e, e.stack);
        }
    }

    /**
     * ItemStackまたはアイテムデータを直接スロットに配置
     * @param {number} slot 
     * @param {import("@minecraft/server").ItemStack|object} item 
     * @returns {GeneralMenuFormData}
     */
    setItem(slot, item) {
        return this.setButton(slot, item);
    }

    /**
     * 上の枠（スロット 0〜8）にアイテムを配置
     * @param {number} slot 
     * @param {import("@minecraft/server").ItemStack|object} itemData 
     * @returns {GeneralMenuFormData}
     */
    setUpperSlot(slot, itemData) {
        if (slot >= 0 && slot < 9) {
            return this.setButton(slot, itemData);
        }
        return this;
    }

    /**
     * プレイヤーのインベントリの全アイテムを自動で下部枠（スロット 9〜44）に配置
     * （上の枠に配置されたアイテムタイプは自動的に除外します）
     * @param {import("@minecraft/server").Player} player 
     * @param {number|{ startSlot?: number, excludeTypeIds?: string[], excludeUpper?: boolean }} [options=9] 
     * @param {string[]} [excludeTypeIds=[]]
     * @returns {GeneralMenuFormData}
     */
    setInventory(player, options = 9, excludeTypeIds = []) {
        try {
            const inventory = player.getComponent("minecraft:inventory")?.container;
            if (!inventory) return this;

            let startSlot = 9;
            let excludeList = Array.isArray(excludeTypeIds) ? [...excludeTypeIds] : [];
            let excludeUpper = true;

            if (typeof options === "number") {
                startSlot = options;
            } else if (options && typeof options === "object") {
                if (typeof options.startSlot === "number") startSlot = options.startSlot;
                if (Array.isArray(options.excludeTypeIds)) excludeList.push(...options.excludeTypeIds);
                if (typeof options.excludeUpper === "boolean") excludeUpper = options.excludeUpper;
            }

            if (excludeUpper) {
                for (let i = 0; i < 9; i++) {
                    const rawType = this.#upperTypeIds[i];
                    if (rawType) excludeList.push(rawType);
                }
            }

            const isExcluded = (item) => {
                if (!item) return true;
                return excludeList.includes(item.typeId);
            };

            // メインインベントリ (スロット 9..35) -> UIスロット 9..35 (下部グリッドの上3段)
            for (let i = 9; i < 36; i++) {
                const item = inventory.getItem(i);
                if (item && !isExcluded(item)) {
                    const uiSlot = startSlot + (i - 9);
                    if (uiSlot < 45) {
                        this.setItem(uiSlot, item);
                    }
                }
            }
            // ホットバー (スロット 0..8) -> UIスロット 36..44 (下部グリッドの最下段/ホットバー枠)
            for (let i = 0; i < 9; i++) {
                const item = inventory.getItem(i);
                if (item && !isExcluded(item)) {
                    const uiSlot = startSlot + 27 + i;
                    if (uiSlot < 45) {
                        this.setItem(uiSlot, item);
                    }
                }
            }
            return this;
        } catch (e) {
            console.error(e, e.stack);
        }
    }

    /**
     * @param {{ slot: number, itemData: { iconPath: string, name: string, stackAmount: number, lore: string[], isGlint: boolean } }[]} buttons
     * @returns {GeneralMenuFormData}
     */
    setButtons(buttons) {
        try {
            for (let { slot, itemData } of buttons) this.setButton(slot, itemData);
            return this;
        } catch (e) {
            console.error(e, e.stack);
        }
    }

    /**
     * @param {[ height: number, width: number ]} from 
     * @param {string[]} pattern 
     * @param {{ [key: string]: { slot?: number, itemData: { iconPath: string, name: string, stackAmount?: number, lore?: string[], isGlint?: boolean } } }} key 
     * @returns {GeneralMenuFormData}
     */
    setPattern(from, pattern, key) {
        try {
            pattern.forEach((row, i) => {
                [...row].forEach((letter, j) => {
                    const data = key[letter];
                    if (data) {
                        const slot = (from[1] + j) + ((from[0] + i) * 9);
                        this.setButton(slot, data);
                    }
                });
            });
            return this;
        } catch (e) {
            console.error(e, e.stack);
        }
    }

    /**
     * @param {import("@minecraft/server").Player} player 
     * @returns {Promise<ActionFormResponse>}
     */
    async show(player) {
        try {
            for (let button of this.#buttons) this.#formData.button(button.text, button.icon);
            return this.#formData.show(player);
        } catch (e) {
            console.error(e, e.stack);
        }
    }
}
