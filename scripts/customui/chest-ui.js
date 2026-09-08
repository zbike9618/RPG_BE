import { ActionFormResponse } from "@minecraft/server-ui";
import { ActionForm } from "./form_class";
import { typeIdToID } from "./typeIds";
import { itemIdToPath } from "../texture_config";
import Util from "../util";

const ActionFormData = ActionForm;
const sizes = new Map([
    ["single", 27],
    ["double", 54],
    ["small", 27],
    ["large", 54]
]);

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

export class ChestFormData {
    /** @type {ActionFormData} */
    #formData

    /** @type {{ text: string, icon: string|number }[]} */
    #buttons

    /** @type {string} */
    #type

    /** @param {("single"|"double"|"small"|"large")} size */
    constructor(size = "large") {
        this.#formData = new ActionFormData();
        this.#buttons = new Array(sizes.get(size)).fill({ text: "", icon: undefined });
        this.#type =
            ["small", "single"].includes(size) ? "§c§h§e§s§t§s§m§a§l§l§r" :
                ["double", "large"].includes(size) ? "§c§h§e§s§t§l§a§r§g§e§r" : "";
    }

    /**
     * 
     * @param {string|Array<import("@minecraft/server").RawText>} title 
     * @returns {ChestFormData}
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
     * 
     * @param {number} slot 
     * @param {{ iconPath: string|number, name: string|import("@minecraft/server").RawMessage[], stackAmount?: number, lore?: string[]|import("@minecraft/server").RawMessage[], editedName?: boolean, isGlint?: boolean }} itemData
     * @returns {ChestFormData}
     */
    setButton(slot, itemData) {
        try {
            const item = itemData;
            const textureVal = getTexturePathOrId(item?.iconPath);
            let texture;
            if (typeof textureVal === "number") {
                texture = String(textureVal * 65536 + (item.isGlint ? 32768 : 0));
            } else {
                texture = String(textureVal || item.iconPath || "");
            }

            if (!item?.editedName && typeof item.name === "string") {
                item.name = Util.langChangeItemName(item.name);
            };
            const text = {
                rawtext: [
                    { text: `stack#${Math.min(Math.max(item.stackAmount || 1, 1), 64).toString().padStart(2, "0")}§r` },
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

            // formattedLore を rawtext に追加
            for (const f of formattedLore) text.rawtext.push(f);

            this.#buttons.splice(slot, 1, { text: text, icon: texture });
            return this;
        } catch (e) {
            console.error(e, e.stack);
        }
    }

    /**
     * @param {{ slot: number, itemData: { iconPath: string, name: string, stackAmount: number, lore: string[], isGlint: boolean } }[]} buttons
     * @returns {ChestFormData}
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
     * 
     * @param {[ height: number, width: number ]} from 
     * @param {string[]} pattern 
     * @param {{ slot: number, itemData: { iconPath: string, name: string, stackAmount: number, lore: string[], isGlint: boolean }}} key - { key: { data: { name: string, lore: string[], stackAmount: number, isGlint: boolean }, iconPath: string } } 
     * @returns {ChestFormData}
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
     * 
     * @param {Player} player 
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
