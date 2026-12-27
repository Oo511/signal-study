// Both local files and static hosting use browser storage only.
const controls = document.createElement("div");
controls.className = "devicebar web";
controls.innerHTML =
  '<a class="brand" href="#home"><img alt="" src="./icon.png">信号复习</a><span id="connection">单机版</span><button id="records">学习记录</button>';
document.querySelector("header").before(controls);
const dialog = document.createElement("dialog");
dialog.innerHTML =
  '<div class="panelhead"><b>学习记录</b><button>关闭</button></div><section><p>记录保存在当前浏览器。可导出备份，带到另一台设备或双端版。导入只补充空缺的记录。</p><div class="actions"><button id="export" class="primary">导出备份</button><button id="import">导入备份</button><input id="file" type="file" accept=".json,application/json" hidden></div><p id="message" role="status"></p></section>';
document.body.append(dialog);
$("records").onclick = () => dialog.showModal();
dialog.querySelector("button").onclick = () => dialog.close();
$("export").onclick = () => {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([JSON.stringify({ version: 1, S, stars })], { type: "application/json" }),
  );
  a.download = "信号复习记录-" + new Date().toISOString().slice(0, 10) + ".json";
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
};
$("import").onclick = () => $("file").click();
$("file").onchange = async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  try {
    if (file.size > 12 * 1024 * 1024) throw Error();
    const data = JSON.parse(await file.text());
    if (!data || data.version !== 1 || !data.S || !Array.isArray(data.stars)) throw Error();
    const ids = new Set(all.map((x) => x.id));
    const merged = { ...S };
    let added = 0;
    for (const [key, value] of Object.entries(data.S)) {
      if (key in merged) continue;
      const note = key.startsWith("n"),
        id = note ? key.slice(1) : key;
      const exam = /^[AB](?:[0-9]|1[0-7])$/.test(id);
      if (!ids.has(id) && !exam) continue;
      if (note) {
        if (typeof value !== "string" || value.length > 60000) continue;
      } else if (exam) {
        if (!/^\d{1,2}(\.\d{1,8})?$/.test(String(value)) || Number(value) > score(+id.slice(1)))
          continue;
      } else if (![0, 1, 2].includes(value)) continue;
      merged[key] = value;
      added++;
    }
    const next = [...new Set([...stars, ...data.stars.filter((id) => starItems.has(id))])];
    added += next.length - stars.length;
    localStorage.setItem("signals-first-1", JSON.stringify(merged));
    localStorage.setItem(starKey, JSON.stringify(next));
    S = merged;
    stars = next;
    render();
    $("message").textContent = "已补充 " + added + " 项记录。";
  } catch (e) {
    $("message").textContent = "请检查备份文件格式和浏览器存储权限。";
  } finally {
    e.target.value = "";
  }
};
