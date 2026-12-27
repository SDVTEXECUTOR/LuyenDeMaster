/* api/_purge.js — xoá vĩnh viễn MỌI dữ liệu của 1 tài khoản (chỉ /api/admin gọi).
   Thêm chức năng mới có lưu dữ liệu theo người dùng thì nhớ bổ sung vào đây. */
import { val } from "./_lib.js";

export async function purgeAccount(db, key) {
  const acc = (await val(db, "accounts/" + key)) || {};
  const username = String(acc.username || decodeURIComponent(key)).trim().toLowerCase();
  const mine = (x) => x != null && (String(x) === key || String(x).trim().toLowerCase() === username);
  const inPair = (pair) => String(pair).split("|").includes(key);
  const del = {};                                                   /* đường dẫn → null, xoá 1 lần */
  const drop = (p) => { del[p] = null; };
  const each = async (node, fn) => Object.entries((await val(db, node)) || {}).forEach(([k, v]) => fn(k, v || {}));

  /* lưu thẳng theo khoá người dùng */
  ["accounts", "profiles", "usage", "friendCoins", "presence", "friendShop", "frozen", "lukariTurns", "aiReports", "aiInbox",
    "tower_active", "friends", "freqs", "inbox", "chatBlocks", "noel_hearts", "invites", "invitedBy", "rewardCaps/user", "rewardCaps/quiz", "rewardCaps/ai", "plusReqs", "summons", "secrets/devices", "secrets/pwCodes", "secrets/pwReq", "secrets/pwFail", "secrets/push", "secrets/pushLast"]
    .forEach((n) => drop(n + "/" + key));
  drop("bans/" + encodeURIComponent(username));
  drop("config/plus/" + key);
  drop("config/restLimit/exempt/" + key);

  /* nằm trong dữ liệu của người khác */
  for (const node of ["friends", "freqs", "inbox", "chatBlocks", "noel_hearts"])
    await each(node, (owner, v) => { if (owner !== key && v[key] !== undefined) drop(`${node}/${owner}/${key}`); });
  for (const node of ["chats", "gifts", "giftClaims", "streaks", "challenges", "rewardCaps/pair"])
    await each(node, (pair) => { if (inPair(pair)) drop(`${node}/${pair}`); });
  await each("friendCodeUsed", (code, v) => Object.keys(v).forEach((pair) => { if (inPair(pair)) drop(`friendCodeUsed/${code}/${pair}`); }));

  /* nhật ký, kết quả, báo cáo */
  for (const node of ["results", "results_khtn", "results_math", "tower"])
    await each(node, (id, v) => { if (mine(v.username)) drop(`${node}/${id}`); });
  await each("tower_active", (id, v) => { if (mine(v.username)) drop("tower_active/" + id); });
  await each("txlog", (id, v) => { if (v.u === key) drop("txlog/" + id); });
  await each("chatReports", (id, v) => { if (v.by === key || v.against === key) drop("chatReports/" + id); });
  await each("summonCodes", (code, v) => { if (v.u === key) drop("summonCodes/" + code); });
  await each("inviteCodes", (code, v) => { if (v.owner === key) drop("inviteCodes/" + code); });
  await each("inviteLog", (id, v) => { if (v.o === key || v.i === key) drop("inviteLog/" + id); });
  await each("invitedBy", (who, v) => { if (who !== key && v.by === key) drop("invitedBy/" + who); });
  await each("invites", (owner, v) => { if (owner !== key && v.list && v.list[key]) drop(`invites/${owner}/list/${key}`); });

  /* mã đã dùng: giữ mã (để không dùng lại được), chỉ gỡ tên */
  await each("config/codes", (code, v) => { if (mine(v.usedBy)) del[`config/codes/${code}/usedBy`] = "(đã xoá)"; });
  await each("config/giftCodes", (code, v) => {
    if (mine(v.usedBy)) del[`config/giftCodes/${code}/usedBy`] = "(đã xoá)";
    Object.keys(v.redeemedBy || {}).forEach((u) => { if (mine(u)) drop(`config/giftCodes/${code}/redeemedBy/${u}`); });
  });

  /* Firebase không cho cập nhật 2 đường dẫn lồng nhau trong 1 lần */
  const paths = Object.keys(del);
  const flat = paths.filter((p) => !paths.some((q) => q !== p && p.startsWith(q + "/")));
  await db.ref().update(Object.fromEntries(flat.map((p) => [p, del[p]])));
  return { removed: flat.length };
}
