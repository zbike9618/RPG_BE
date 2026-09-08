export default {
    // 装備できるアクティブスキルの最大数 (通常2 + チャージ1)
    maxActiveSkills: 3,
    // 装備できるパッシブスキルの最大数
    maxPassiveSkills: 5,
    // スキル選択・実行に使用するアイテムのタグ（このタグを持つアイテムで操作可能にする）
    // 例: "minecraft:stick" に "rpg:skill_tool" タグを付与して使用するなど
    skillToolTag: ["rpg.weapon"],
    // チャージスキルのチャージ時間（秒数、全チャージスキルで一定）
    chargeSkillDuration: 1.5
};
