/* js/settings.js — công tắc trong Admin → Cài đặt (config/settings). Chưa đặt thì dùng mặc định. */
import { db } from "/js/core.js";
import { ref, get } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";
export const DEFAULTS = { requireCode: false, quizReward: true, daily: true, masta: true, aiReady: false };
export async function getSettings() {
  try { return Object.assign({}, DEFAULTS, (await get(ref(db, "config/settings"))).val() || {}); }
  catch (e) { return Object.assign({}, DEFAULTS); }
}
