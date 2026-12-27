/* POST /api/push (token)
   key                        khoá công khai để trình duyệt đăng ký
   subscribe {device, sub}    bật thông báo trên thiết bị này
   unsubscribe {device}
   message {peer, id}         báo tin nhắn vừa gửi (máy chủ tự đọc tin trong chats/, không nhận nội dung từ trình duyệt)
   friend {peer}              báo lời mời kết bạn
   mail {id}                  báo thư mới trong hòm thư của chính mình
   news {id}                  (admin) báo thông báo mới tới mọi người */
import { handler, httpErr, authenticate, val, pairId } from "./_lib.js";
import { pushTo, vapidKeys, validEndpoint } from "./_push.js";
import { newsText } from "../js/news-links.js";

const okKey = (k) => { k = String(k || ""); if (!k || k.length > 120 || /[.#$\[\]\/]/.test(k)) throw httpErr(400, "Yêu cầu không hợp lệ."); return k; };
const okDevice = (d) => { d = String(d || ""); if (!/^[a-z0-9-]{8,40}$/i.test(d)) throw httpErr(400, "Thiết bị không hợp lệ."); return d; };
const chatUrl = (name) => "/messenger/" + encodeURIComponent(name);

export default handler(async (req, body, db) => {
  const me = await authenticate(req, db);
  switch (body.action) {
    case "key": return { key: vapidKeys().publicKey };
    case "subscribe": {
      const device = okDevice(body.device), s = body.sub || {}, keys = s.keys || {};
      const endpoint = String(s.endpoint || ""), p256dh = String(keys.p256dh || ""), auth = String(keys.auth || "");
      if (endpoint.length > 1000 || !validEndpoint(endpoint) || !p256dh || p256dh.length > 200 || !auth || auth.length > 100) throw httpErr(400, "Đăng ký thông báo không hợp lệ.");
      /* 1 trình duyệt chỉ thuộc 1 tài khoản: gỡ đăng ký cũ cùng địa chỉ */
      const all = (await val(db, "secrets/push")) || {};
      for (const [k, list] of Object.entries(all))
        for (const [id, x] of Object.entries(list || {}))
          if (x && x.sub && x.sub.endpoint === endpoint && (k !== me.key || id !== device)) await db.ref(`secrets/push/${k}/${id}`).remove();
      await db.ref(`secrets/push/${me.key}/${device}`).set({ sub: { endpoint, keys: { p256dh, auth } }, at: Date.now() });
      return {};
    }
    case "unsubscribe": {
      await db.ref(`secrets/push/${me.key}/${okDevice(body.device)}`).remove();
      return {};
    }
    case "mail": {                                         // thư do trình duyệt ghi (thưởng làm bài…): chỉ báo cho chính mình
      const m = await val(db, `profiles/${me.key}/mail/${okKey(body.id)}`);
      if (!m || m.read) return {};
      const last = "secrets/pushLast/" + me.key + "/mail";
      if (Date.now() - Number((await val(db, last)) || 0) < 5000) return {};
      await db.ref(last).set(Date.now());
      await pushTo(req, db, me.key, { title: String(m.title).slice(0, 100), body: String(m.body).slice(0, 120), url: "/?mail=1", tag: "mail-" + body.id });
      return {};
    }
    case "message": {
      const peer = okKey(body.peer), id = okKey(body.id);
      const msg = await val(db, `chats/${pairId(me.key, peer)}/msgs/${id}`);
      if (peer === me.key || !msg || msg.f !== me.key) throw httpErr(400, "Không tìm thấy tin nhắn.");
      const last = `secrets/pushLast/${me.key}/${peer}`;
      if (Number(msg.at) <= Number((await val(db, last)) || 0)) return {};          // mỗi tin chỉ báo 1 lần
      await db.ref(last).set(Number(msg.at));
      if (await val(db, `chatBlocks/${peer}/${me.key}`)) return {};
      if ((await val(db, `inbox/${peer}/${me.key}/m`)) === true) return {};          // người nhận đã tắt thông báo
      await pushTo(req, db, peer, { title: "💬 " + me.name, body: String(msg.t || "").slice(0, 120), url: chatUrl(me.username), tag: "chat-" + me.key });
      return {};
    }
    case "friend": {
      const peer = okKey(body.peer);
      const r = await val(db, `freqs/${peer}/${me.key}`);
      if (!r) throw httpErr(400, "Không tìm thấy lời mời.");
      const last = `secrets/pushLast/${me.key}/freq_${peer}`;
      if (Date.now() - Number((await val(db, last)) || 0) < 10 * 60000) return {};
      await db.ref(last).set(Date.now());
      if (await val(db, `chatBlocks/${peer}/${me.key}`)) return {};
      await pushTo(req, db, peer, { title: "👋 Lời mời kết bạn", body: me.name + " muốn kết bạn với bạn.", url: "/messenger", tag: "freq-" + me.key });
      return {};
    }
    case "news": {
      if (!me.isAdmin) throw httpErr(403, "Chỉ admin.");
      const id = okKey(body.id), a = await val(db, "config/announcements/" + id);
      if (!a) throw httpErr(400, "Không tìm thấy thông báo.");
      if (await val(db, "secrets/pushNews/" + id)) return {};
      await db.ref("secrets/pushNews/" + id).set(Date.now());
      const keys = Object.keys((await val(db, "secrets/push")) || {});
      for (let i = 0; i < keys.length; i += 40)
        await Promise.all(keys.slice(i, i + 40).map((k) => pushTo(req, db, k, { title: "📢 " + String(a.title).slice(0, 80), body: newsText(a.content).slice(0, 120), url: "/?news=1", tag: "news-" + id })));
      return {};
    }
    default: throw httpErr(400, "Yêu cầu không hợp lệ.");
  }
});
