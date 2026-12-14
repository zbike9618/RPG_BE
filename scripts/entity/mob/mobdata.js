export default {
    // 裏ボス: 巫覡（四神・黄龍を憑依させて戦う）
    "rpg:fugeki": {
        "name": "巫覡",
        "maxhp": 5000,
        "str": 80,
        "def": 30,
        "int": 80,
        "agi": 20,
        "res": 30,
        "exp": 5000,
        "money": 10000,
        "element": "無",
        "physical_resistance": 0.8,
        "magic_resistance": 0.8,
        "perLevel": {}
    },
    "minecraft:zombie": {
        "name": "ゾンビ",
        "maxhp": 200,
        "str": 50,
        "def": 5,
        "int": 1,
        "agi": 1,
        "res": 1,
        "exp": 10,
        "money": 10,
        // 新しい属性システム設定
        "element": "土",            // ゾンビ自身の属性（土属性。風ダメージが弱点1.5倍になる）
        "physical_resistance": 1.0, // 物理耐性倍率 (1.0 = 100%ダメージ)
        "magic_resistance": 0.8,    // 魔法耐性倍率 (0.8 = 20%カット)
        "perLevel": {
            "maxhp": 20,
            "str": 2,
            "def": 1,
            "int": 0,
            "agi": 1,
            "res": 1,
            "exp": 5,
            "money": 5
        }
    }
}