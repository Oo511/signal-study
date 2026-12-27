// Browser storage is a local cache. Only changed fields are submitted.
const dbKey = "signals-queue-1",
  urlBase = new URL("./", location.href);
const header = document.querySelector("header");
const deviceBar = document.createElement("div");
deviceBar.className = "devicebar web";
deviceBar.innerHTML =
  '<a class="brand" href="#home"><img alt="" src="./icon.png">信号复习</a><span id="connection" role="status">连接中</span><button id="resume" hidden></button><button class="primary" id="devices">' +
  (isComputer ? "连接 iPad" : "同步与备份") +
  "</button>";
header.before(deviceBar);
const panel = document.createElement("dialog");
panel.id = "devicesDialog";
panel.innerHTML =
  '<div class="panelhead"><b>' +
  (isComputer ? "连接 iPad" : "同步与备份") +
  '</b><button id="dismiss" aria-label="关闭面板">关闭</button></div><div id="invite"></div><div id="net"></div>' +
  '<section><h3>学习记录</h3><p>双端版共用电脑上的一份进度。备份包含笔记、收藏、做题标记和模拟分数。</p><div class="actions"><button id="backup">导出备份</button><button id="restore">导入备份</button><input id="choose" hidden type="file" accept=".json,application/json"></div><small>导入仅补充空缺项，保留双端版已有记录。</small><p id="transfer" role="status"></p></section>' +
  (isComputer
    ? '<section class="footact"><button id="shutdown">退出双端版</button><small>先确认两端都显示已同步</small></section>'
    : "");
document.body.append(panel);
const nativeRender = render,
  nativeSave = save;
let cache = {},
  queue = {},
  seen = 0,
  uid = "",
  last = "",
  working = false,
  timer,
  badStorage = false,
  gotFirst = false,
  reading = false,
  stopped = false;
try {
  let p = JSON.parse(localStorage.getItem(dbKey) || "{}");
  queue = p.queue || {};
  uid = p.uid || "";
  cache = p.cache || {};
  seen = p.seen || 0;
} catch (e) {
  badStorage = true;
}
function persist() {
  try {
    localStorage.setItem(dbKey, JSON.stringify({ queue, uid, cache, seen }));
    badStorage = false;
  } catch (e) {
    badStorage = true;
  }
}
function notify(s, warn = false) {
  $("connection").textContent = s + (badStorage ? " · 缓存不可用" : "");
  $("connection").classList.toggle("unready", warn || badStorage);
}
function schedule(ms = 220) {
  clearTimeout(timer);
  timer = setTimeout(sync, ms);
}
function remember(key, value) {
  const old = queue[key] || cache[key];
  queue[key] = [value, old ? old[1] : 0];
  persist();
  notify("正在保存…", true);
  schedule();
}
function rememberStar(id, on) {
  remember("*" + id, on);
}
save = (key, v) => {
  nativeSave(key, v);
  remember(key, v);
};
statusLine = () => {
  $("status").textContent = "独立做对 " + all.filter((x) => S[x.id] === 2).length + " / " + all.length;
};
function resume() {
  last = queue.last?.[0] || cache.last?.[0] || "";
  const title = last.startsWith("L")
    ? "第 " + pad(+last.slice(1)) + " 讲"
    : {
        A: "A 卷",
        B: "B 卷",
        practice: "分题型练习",
        review: "错题本",
        favorites: "我的收藏",
        advanced: "综合专题",
        base: "数学基础",
        guide: "解题索引",
      }[last];
  $("resume").hidden = !title || location.hash === "#" + last;
  $("resume").textContent = "继续" + (title || "学习");
}
$("resume").onclick = () => (location.hash = "#" + last);
function setPage() {
  const route = location.hash.slice(1).split("/")[0];
  if (
    /^(L([1-9]|[12]\d|3[01])|[AB]|practice|review|favorites|advanced|base|guide)$/.test(route) &&
    last !== route
  )
    remember("last", route);
  resume();
}
window.addEventListener("hashchange", setPage);
function redraw(first = false) {
  let records = {},
    fav = [];
  for (const [k, x] of Object.entries({ ...cache, ...queue })) {
    if (k === "last") continue;
    if (k.startsWith("*")) {
      if (x[0] && starItems.has(k.slice(1)))
        fav.push([k.slice(1), queue[k] ? Number.MAX_SAFE_INTEGER : x[1]]);
    } else records[k] = x[0];
  }
  const prev = S;
  S = records;
  stars = fav.sort((a, b) => b[1] - a[1]).map((x) => x[0]);
  try {
    localStorage.setItem("signals-first-1", JSON.stringify(S));
    localStorage.setItem(starKey, JSON.stringify(stars));
  } catch (e) {
    badStorage = true;
  }
  if (first) {
    nativeRender();
  } else {
    syncStars();
    refreshFavorites();
    statusLine();
    if (
      location.hash === "#review" &&
      document.activeElement.tagName !== "TEXTAREA" &&
      JSON.stringify(prev) !== JSON.stringify(S)
    ) {
      const y = scrollY;
      app.innerHTML = review();
      window.scrollTo(0, y);
    }
    app.querySelectorAll(".q").forEach((el) => {
      const id = el.dataset.id || el.querySelector("[data-star]")?.dataset.star;
      if (!id) return;
      el.querySelectorAll(".mark").forEach((button, i) =>
        button.classList.toggle("active", S[id] === i),
      );
      const area = el.querySelector("textarea"),
        scoreBox = el.querySelector("input.score");
      if (area && area.value !== (S["n" + id] || "") && !queue["n" + id]) area.value = S["n" + id] || "";
      if (scoreBox && document.activeElement !== scoreBox) scoreBox.value = S[id] ?? "";
    });
    if ($("sum")) $("sum").textContent = total(location.hash.charAt(1));
  }
  resume();
}
async function rpc(path, params) {
  const ac = new AbortController(),
    kill = setTimeout(() => ac.abort(), 9000);
  try {
    const response = await fetch(new URL(path, urlBase), {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Study": "1" },
      body: JSON.stringify(params),
      signal: ac.signal,
      cache: "no-store",
    });
    if (!response.ok) throw Object.assign(new Error("请求失败"), { code: response.status });
    return await response.json();
  } finally {
    clearTimeout(kill);
  }
}
function accept(result, shipped = {}) {
  if (result.uid !== uid) {
    cache = {};
    uid = result.uid;
  }
  for (const [k, pair] of Object.entries(shipped)) {
    if (queue[k] === pair) delete queue[k];
    else if (queue[k] && result.items[k]) queue[k][1] = result.items[k][1];
  }
  Object.assign(cache, result.items);
  seen = result.rev;
  persist();
  if (!gotFirst || Object.keys(result.items).length || Object.keys(shipped).length) redraw(false);
  gotFirst = true;
  if (result.conflicts.length)
    $("starwarning").textContent = "同一题在两端有不同笔记，已保留两份内容，请核对。";
  notify(Object.keys(queue).length ? "正在保存…" : "已同步", !!Object.keys(queue).length);
}
async function sync() {
  if (working || stopped) return;
  working = true;
  let wait = 2500;
  try {
    const shipped = uid ? { ...queue } : {};
    const result = await rpc("sync", { after: seen, uid, updates: shipped });
    accept(result, shipped);
    if (Object.keys(queue).length) wait = 75;
  } catch (e) {
    wait = 4200;
    if (e.code === 409) {
      uid = "";
      seen = 0;
      cache = {};
      persist();
    }
    notify(
      e.code === 400 || e.code === 413
        ? "记录过长，请缩短笔记"
        : Object.keys(queue).length
          ? "未连接 · 有待同步记录"
          : "正在重连电脑",
      true,
    );
  } finally {
    working = false;
    if (!stopped) schedule(wait);
  }
}
function backup() {
  const blob = new Blob([JSON.stringify({ version: 1, S, stars })], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "信号复习记录-" + new Date().toISOString().slice(0, 10) + ".json";
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
async function restore(data) {
  const msg = $("transfer");
  if (!data || data.version !== 1 || typeof data.S !== "object" || !Array.isArray(data.stars)) {
    msg.textContent = "请选择本软件导出的 JSON 记录。";
    return;
  }
  const changes = {};
  for (const [k, v] of Object.entries(data.S))
    if (/^(n?Q\d+_\d+|n?[AB]\d+)$/.test(k)) changes[k] = [v, 0];
  for (const id of [...data.stars].reverse()) if (starItems.has(id)) changes["*" + id] = [true, 0];
  if (!Object.keys(changes).length) {
    msg.textContent = "没有可导入的记录。请在之前做题的电脑浏览器中打开旧网页。";
    return;
  }
  msg.textContent = "正在合并记录…";
  while (working) await new Promise((r) => setTimeout(r, 80));
  if (!gotFirst || Object.keys(queue).length) {
    msg.textContent = "请等待连接成功且待保存记录同步后再导入。";
    return;
  }
  working = true;
  try {
    const res = await rpc("sync", { after: seen, uid, merge: true, updates: changes });
    accept(res);
    msg.textContent = "已补充 " + res.added + " 项，双端版原有内容已保留。";
    $("invite").innerHTML = "";
  } catch (e) {
    msg.textContent = "导入未完成。请检查连接和备份文件。";
  } finally {
    working = false;
    schedule();
  }
}
$("backup").onclick = backup;
$("restore").onclick = () => $("choose").click();
$("choose").onchange = async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  try {
    await restore(JSON.parse(await file.text()));
  } catch (err) {
    $("transfer").textContent = "无法读取该备份文件。";
  } finally {
    e.target.value = "";
  }
};
let shownNet = null,
  checking;
function help() {
  return "<details><summary>扫码后打不开？</summary><p>先让两台设备接入同一个可信 Wi-Fi。校园网可能隔离设备，可改用同一个手机热点，或让 iPad 连接电脑的移动热点。更换网络后先关闭连接，再选新地址生成二维码。</p><p>临时放行仅限此程序、当前局域网和服务端口。若提示权限不足，请检查电脑的系统网络设置。</p></details>";
}
function networkUI(net) {
  shownNet = net;
  let s = "";
  if (!net.active) {
    s = "<p>电脑和 iPad 接入同一个可信 Wi-Fi 或个人热点。选择电脑当前连接的网卡。</p>";
    if (net.networks.length)
      s +=
        '<label>共享网络<select id="network">' +
        net.networks
          .map((x) => '<option value="' + x.ip + '">' + esc(x.name) + " · " + x.ip + "</option>")
          .join("") +
        '</select></label><p class="hint">仅在点击后提供局域网访问。使用 HTTP，未加密。请勿在不可信网络中使用或转发二维码。</p><button class="primary" data-net="enable">开启连接并显示二维码</button>';
    else s += "<p>未找到可用的局域网地址，请先连接 Wi-Fi 或开启电脑移动热点。</p>";
    s += ' <button data-net="info">刷新网络</button>';
  } else {
    s =
      '<div class="pairbox"><img id="qr" alt="用 iPad 相机扫描" src="' +
      net.qr +
      '"><div><b id="seen">' +
      (net.seen ? "iPad 已连接" : "等待 iPad 扫码") +
      "</b><p>用 iPad 相机扫码，在 Safari 打开。可点「分享」→「添加到主屏幕」。</p><small>" +
      esc(net.active.name) +
      " · " +
      net.active.ip +
      "</small></div></div>" +
      '<details><summary>查看专属地址</summary><p class="address">' +
      esc(net.url) +
      "</p></details>" +
      '<p class="hint">保留电脑服务窗口。请勿转发专属地址。关闭连接会暂停平板访问，重置链接可使旧二维码失效。</p>' +
      '<div class="actions"><button data-net="disable">关闭连接</button><button data-net="reset">重置链接并关闭</button></div>' +
      (!net.canFirewall
        ? ""
        : net.firewall
          ? "<small>已临时放行本次连接，关闭连接时撤销。</small>"
          : '<p>若同一热点仍打不开，可仅为本次连接临时放行 Windows 防火墙。</p><button data-net="firewall">临时放行本次连接</button>');
  }
  $("net").innerHTML = "<section>" + s + help() + '<p id="neterror" role="status"></p></section>';
}
async function admin(action) {
  if (!isComputer) return;
  const ip = $("network")?.value;
  panel.querySelectorAll("[data-net]").forEach((b) => (b.disabled = true));
  try {
    const net = await rpc("admin", { action, ip });
    if (action === "stop") {
      stopped = true;
      clearTimeout(timer);
      panel.close();
      notify("服务已退出，请重新启动", true);
      app.innerHTML = box("电脑服务已退出。再次学习时，请重新启动电脑服务。");
      return;
    }
    networkUI(net);
  } catch (e) {
    if (!$("neterror")) $("net").innerHTML = '<p id="neterror"></p>';
    $("neterror").textContent =
      action === "firewall"
        ? "未能临时放行。请查看连接帮助。"
        : "操作未完成。请检查服务窗口和网络后重试。";
  } finally {
    panel.querySelectorAll("[data-net]").forEach((b) => (b.disabled = false));
  }
}
function openPanel() {
  if (!panel.open) panel.showModal();
  if (isComputer) {
    if (!shownNet) $("net").innerHTML = "<p>正在检查本机连接…</p>";
    admin("info");
    clearInterval(checking);
    checking = setInterval(async () => {
      if (!panel.open || !shownNet?.active) return;
      try {
        const data = await rpc("admin", { action: "info" });
        if ($("seen")) $("seen").textContent = data.seen ? "iPad 已连接" : "等待 iPad 扫码";
      } catch (e) {}
    }, 4000);
  } else
    $("net").innerHTML =
      "<section><p>用 Safari 打开时，点「分享」→「添加到主屏幕」，如有「作为网页 App 打开」请开启。</p><p>电脑服务需保持运行。如地址变更，请重新扫码。断线后可继续使用当前已打开的页面，恢复连接后自动上传，请在显示已同步后再关闭。</p></section>";
}
panel.addEventListener("close", () => clearInterval(checking));
panel.addEventListener("click", (e) => {
  const b = e.target.closest("[data-net]");
  if (b) admin(b.dataset.net);
});
$("devices").onclick = openPanel;
$("dismiss").onclick = () => panel.close();
if (isComputer) {
  $("shutdown").onclick = async () => {
    await sync();
    if (Object.keys(queue).length || working) {
      $("transfer").textContent = "还有正在保存的内容，请稍后再试。";
      return;
    }
    admin("stop");
  };
  $("invite").innerHTML =
    "<details><summary>如何带入旧网页的进度？</summary><p>在单机版的「学习记录」中导出 JSON，再使用这里的「导入备份」。</p></details>";
}
redraw(true);
sync();
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) schedule(0);
});
window.addEventListener("online", () => schedule(0));
window.addEventListener("pagehide", () => {
  if (uid && Object.keys(queue).length && !working)
    fetch(new URL("sync", urlBase), {
      method: "POST",
      keepalive: true,
      headers: { "X-Study": "1", "Content-Type": "application/json" },
      body: JSON.stringify({ uid, after: seen, updates: queue }),
    }).catch(() => {});
});
