import util from "../../../../util.js"
import entityPatch from "../../../entityPatch.js";
import Buff from "../../buff.js"

/** @type {import("../skill.js").ActiveSkillDefinition} */
export default {
    id: "tyoukasoku",
    name: "超加速",
    description: "一定時間の間AGIが2倍になる",
    getdescription: "AGIを1以上にする",
    element: "",
    sc: {
        getconditions: "#status.agi >= 1"
    },
    execute(player, skillVar, { checkCost }) {
        if (!checkCost(30, 60)) return;
        Buff.add(player, "tyoukasoku", "agi", 100, "percent", 10)
    }
}
