const $ = (id) => document.getElementById(id),
  app = $("app"),
  pad = (n) => String(n).padStart(2, "0"),
  esc = (t) => String(t).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
let S = {},
  ok = true,
  printmode = false;
try {
  S = JSON.parse(localStorage.getItem("signals-first-1") || "{}");
} catch (e) {
  ok = false;
}
function save(k, v) {
  S[k] = v;
  try {
    localStorage.setItem("signals-first-1", JSON.stringify(S));
  } catch (e) {
    ok = false;
  }
  statusLine();
}
function statusLine() {
  $("status").textContent =
    "独立做对 " +
    all.filter((x) => S[x.id] === 2).length +
    " / " +
    all.length +
    "  ·  " +
    (ok ? "进度保存在本机浏览器" : "本次进度无法持久保存");
}
const all = D.flatMap((l, i) => l.q.map((q, j) => ({ q, i, j, id: "Q" + i + "_" + j })));
function m(t) {
  let s = "",
    i = 0;
  for (let a of t.matchAll(/(\${1,2})(.*?)\1/g)) {
    let big = a[1].length == 2;
    s +=
      esc(t.slice(i, a.index)) +
      '<span class="math' +
      (big ? " big" : "") +
      '">' +
      katex.renderToString(a[2], {
        displayMode: big,
        throwOnError: true,
        output: "html",
        strict: "ignore",
      }) +
      "</span>";
    i = a.index + a[0].length;
  }
  return s + esc(t.slice(i));
}
const link = (n) => '<a href="#L' + n + '">第 ' + pad(n) + " 讲</a>",
  head = (a, b) => '<div class="head"><span>' + b + "</span>" + a + "</div>",
  box = (t) => '<div class="lead">' + t + "</div>",
  table = (h, r) =>
    "<table><tr>" +
    h.map((s) => "<th>" + s + "</th>").join("") +
    "</tr>" +
    r.map((x) => "<tr>" + x.map((s) => "<td>" + s + "</td>").join("") + "</tr>").join("") +
    "</table>";
const fir = table(
  ["类型", "长度 N", "系数", "强制为零", "可用的常规类型"],
  [
    ["I", "奇", "对称", "无", "四种均可"],
    ["II", "偶", "对称", "π", "低通、带通"],
    ["III", "奇", "反对称", "0 和 π", "带通"],
    ["IV", "偶", "反对称", "0", "高通、带通"],
  ],
);
function demo(k) {
  if (k == "fir") return fir;
  return (
    '<div class="demo"><div class="row">' +
    (k == "period"
      ? '<b>比较正弦序列与平移后的样点</b><select id="wave" onchange="draw()"><option value="0">sin(πn/4)</option><option value="1">2cos(4πn/11)</option><option value="2">2sin(n/4)</option></select>'
      : "<b>两个矩形的重叠与卷积</b>") +
    '</div><svg id="plot" viewBox="0 0 620 182"></svg><div><input id="slider" oninput="draw()" aria-label="平移量" type="range" ' +
    (k == "period" ? 'min="1" max="25" value="4"' : 'min="4" max="9" value="5.5" step=".05"') +
    '> <output id="msg"></output></div></div>'
  );
}
function draw() {
  if (!$("plot")) return;
  let s = "",
    t = +$("slider").value,
    teal = "#087969",
    gold = "#c85e1f",
    ink = "#26495c",
    line = (x, y, a, b, c) =>
      (s +=
        '<path d="M' + x + " " + y + "L" + a + " " + b + '" stroke="' + c + '" stroke-width="1.7"/>'),
    dot = (x, y, c) => (s += '<circle cx="' + x + '" cy="' + y + '" r="4" fill="' + c + '"/>'),
    txt = (x, y, a, c = ink) =>
      (s += '<text x="' + x + '" y="' + y + '" fill="' + c + '" font-size="14">' + a + "</text>");
  if ($("wave")) {
    let j = +$("wave").value,
      f = [
        (n) => Math.sin((Math.PI * n) / 4),
        (n) => 2 * Math.cos((4 * Math.PI * n) / 11),
        (n) => 2 * Math.sin(n / 4),
      ][j],
      period = [8, 11, null][j];
    txt(356, 16, "振幅 " + (j ? 2 : 1) + "　每格 1 个样点", ink);
    txt(12, 16, "● 原序列", teal);
    txt(138, 16, "● 平移 " + t + " 步后", gold);
    line(12, 94, 604, 94, "#97b1bc");
    for (let n = 0; n < 16; n++) {
      let x = 22 + n * 38;
      txt(x - 5, 179, n);
      for (let a of [0, 1]) {
        let y = 94 - 29.5 * f(n + a * t),
          c = a ? gold : teal,
          b = x + a * 8;
        line(b, 94, b, y, c);
        dot(b, y, c);
      }
    }
    $("msg").textContent =
      t +
      " 步 · " +
      (!period
        ? "每步圈数为无理数，非周期"
        : t % period !== 0
          ? "存在不等点，不能作周期"
          : t === period
            ? "重合，且为最小正周期"
            : "重合，是周期，但还有更小的正周期");
  } else {
    let X = (n) => 115 + 85 * n,
      L = Math.max(1, t - 5),
      R = Math.min(3, t - 4),
      y = 2 * Math.max(0, R - L);
    txt(5, 15, "绿色为 x(τ)，橙色为 h(t−τ)，阴影为重叠部分");
    line(12, 84, 607, 84, ink);
    if (y)
      s += '<rect x="' + X(L) + '" y="56" width="' + (R - L) * 85 + '" height="28" fill="#b2e1d3"/>';
    for (let [a, b, h, c] of [
      [1, 3, 56, teal],
      [t - 5, t - 4, 28, gold],
    ]) {
      line(X(a), 84, X(a), h, c);
      line(X(a), h, X(b), h, c);
      line(X(b), h, X(b), 84, c);
    }
    for (let j = -1; j <= 5; j++) txt(X(j) - 3, 100, j);
    txt(585, 100, "τ");
    txt(12, 137, "y(t)");
    line(36, 161, 607, 161, ink);
    for (let j = 0; j < 4; j++) {
      let x = 160 + j * 100;
      txt(x - 3, 179, j + 5);
      if (j < 3) line(x, j ? 115 : 161, x + 106, j == 2 ? 161 : 115, teal);
    }
    dot(160 + (t - 5) * 100, 161 - 23 * y, gold);
    $("msg").textContent = "t = " + t + "，重叠长 " + (y / 2).toFixed(2) + "，y = " + y.toFixed(2);
  }
  $("plot").innerHTML = s;
}

const starKey = "signals-stars-1";
const starItems = new Map();
all.forEach((x) =>
  starItems.set(x.id, {
    group: "随堂题",
    page: "L" + (x.i + 1),
    title: "第 " + pad(x.i + 1) + " 讲 · " + D[x.i].t,
    x,
  }),
);
E.forEach(([n, t, r], i) => {
  const j = i % 18,
    k = i < 18 ? "A" : "B";
  starItems.set(k + j, {
    group: "模拟题",
    page: k,
    title: "模拟 " + k + " 卷 · 第 " + (j + 1) + " 题",
    j,
    n,
    t,
    r,
  });
});
D.forEach((d, i) =>
  starItems.set("ex" + i, {
    group: "例题",
    page: "L" + (i + 1),
    title: "第 " + pad(i + 1) + " 讲 · " + d.t,
    i,
  }),
);
G.forEach((g, i) =>
  starItems.set("topic" + i, {
    group: "综合专题",
    page: "advanced",
    title: "综合专题 " + pad(i + 1) + " · " + g[0].split("|")[1],
    i,
  }),
);
let stars = [],
  starFilter = "全部";
function starError() {
  $("starwarning").textContent = "浏览器存储不可用，收藏仅在当前页面有效。";
}
function readStars() {
  try {
    const ids = JSON.parse(localStorage.getItem(starKey) || "[]");
    stars = [...new Set(ids.filter((id) => starItems.has(id)))];
  } catch (e) {
    starError();
  }
}
function starLabel(on) {
  return '<span aria-hidden="true">' + (on ? "★" : "☆") + "</span>" + (on ? "已收藏" : "收藏");
}
function starButton(id) {
  const on = stars.includes(id);
  return (
    '<button type="button" class="starbtn" data-star="' +
    id +
    '" aria-pressed="' +
    on +
    '" title="' +
    (on ? "取消收藏" : "收藏此题") +
    '">' +
    starLabel(on) +
    "</button>"
  );
}
function starLine(id, title) {
  return '<div class="starline" data-star-item="' + id + '">' + title + starButton(id) + "</div>";
}
function syncStars() {
  const label = "我的收藏" + (stars.length ? " (" + stars.length + ")" : "");
  $("starlink").textContent = label;
  const nav = $("side").querySelector('a[href="#favorites"]');
  if (nav) nav.textContent = label;
  app.querySelectorAll("[data-star]").forEach((b) => {
    const on = stars.includes(b.dataset.star);
    if (String(on) === b.getAttribute("aria-pressed")) return;
    b.setAttribute("aria-pressed", String(on));
    b.innerHTML = starLabel(on);
    b.title = on ? "取消收藏" : "收藏此题";
  });
}
function examReview(id, item) {
  return (
    '<div class="q">' +
    starLine(id, '<span class="tag">' + kind(item.j) + " · " + score(item.j) + " 分</span>") +
    m(item.t) +
    notes(id) +
    "<details><summary>核对答案和推导</summary><p>" +
    m(item.r) +
    "</p>" +
    link(+item.n) +
    "</details></div>"
  );
}
function favoriteCard(id) {
  const it = starItems.get(id);
  let content;
  if (it.x) content = question(it.x);
  else if (it.group === "模拟题") content = examReview(id, it);
  else if (it.group === "例题") {
    const l = D[it.i].l,
      idx = l.findIndex((line) => line.startsWith("?"));
    content =
      '<div class="q">' +
      starLine(id, '<span class="tag">跟着做</span>') +
      m(l[idx].slice(1)) +
      "<details><summary>查看例题推导</summary>" +
      l
        .slice(idx + 1)
        .filter((a) => !a.startsWith("%"))
        .map((a) => "<p>" + m(a.replace(/^!/, "")) + "</p>")
        .join("") +
      "</details></div>";
  } else
    content =
      '<div class="q">' +
      starLine(id, '<span class="tag">综合专题</span>') +
      m(G[it.i][1]) +
      "<details><summary>展开完整过程</summary>" +
      deep(it.i, false) +
      "</details></div>";
  return (
    '<section data-card="' +
    id +
    '"><a class="starlink" href="#' +
    it.page +
    "/" +
    id +
    '">' +
    esc(it.title) +
    " ↗</a>" +
    content +
    "</section>"
  );
}
function favorites(filter = "全部") {
  starFilter = filter;
  return (
    head("我的收藏", "本机浏览器") +
    '<h1>收藏的题目</h1><p class="hint">最近收藏的排在前面。点击题目来源可回到原处，取消收藏会保留笔记和做题记录。</p><div id="starfilter"></div><div id="starlist">' +
    stars
      .filter((id) => filter === "全部" || starItems.get(id).group === filter)
      .map(favoriteCard)
      .join("") +
    "</div>"
  );
}
function refreshFavorites() {
  if (!$("starlist")) return;
  $("starfilter").innerHTML = ["全部", "随堂题", "模拟题", "例题", "综合专题"]
    .map((g) => {
      const num = stars.filter((id) => g === "全部" || starItems.get(id).group === g).length;
      return (
        '<button data-group="' +
        g +
        '" class="' +
        (starFilter === g ? "primary" : "") +
        '">' +
        g +
        " " +
        num +
        "</button>"
      );
    })
    .join("");
  const list = $("starlist");
  const visible = stars.filter((id) => starFilter === "全部" || starItems.get(id).group === starFilter);
  for (const el of [...list.children]) if (!visible.includes(el.dataset.card)) el.remove();
  visible.forEach((id, i) => {
    if (!list.querySelector('[data-card="' + id + '"]')) {
      const at = list.children[i];
      if (at) at.insertAdjacentHTML("beforebegin", favoriteCard(id));
      else list.insertAdjacentHTML("beforeend", favoriteCard(id));
    }
  });
  if (!visible.length)
    list.innerHTML = stars.length
      ? "<p>这一类还没有收藏。</p>"
      : box(
          "遇到值得再做的题，点题旁的「☆ 收藏」就能收进这里。可以从 " +
            link(1) +
            ' 或 <a href="#practice">分题型练习</a> 开始。',
        );
}
readStars();
app.addEventListener("click", (e) => {
  const filter = e.target.closest("[data-group]");
  if (filter) {
    app.innerHTML = favorites(filter.dataset.group);
    refreshFavorites();
    return;
  }
  const btn = e.target.closest("button[data-star]");
  if (!btn) return;
  const id = btn.dataset.star;
  stars = stars.includes(id) ? stars.filter((v) => v !== id) : [id, ...stars];
  if (typeof rememberStar === "function") rememberStar(id, stars.includes(id));
  try {
    localStorage.setItem(starKey, JSON.stringify(stars));
  } catch (e) {
    starError();
  }
  syncStars();
  refreshFavorites();
});
window.addEventListener("storage", (e) => {
  if (e.key === starKey) {
    readStars();
    syncStars();
    refreshFavorites();
  }
});
function notes(id) {
  return (
    '<textarea rows="2" placeholder="写下第一步、答案或错因，方便下次复盘" oninput="save(\'n' +
    id +
    "',this.value)\">" +
    esc(S["n" + id] || "") +
    "</textarea>"
  );
}
function mark(btn, id, v) {
  save(id, v);
  btn.parentElement.querySelectorAll("button").forEach((b) => b.classList.remove("active"));
  btn.classList.add("active");
}
function question(x, mode = "web") {
  let { i, j, id, q } = x,
    [type, stem, h, a, b] = q,
    k = pad(i + 1) + "-" + (j + 1),
    label = type + " " + k + (j === D[i].q.length - 1 ? " · 进阶" : "");
  if (mode == "ans")
    return '<div class="answer"><b class="tag">' + label + "</b>　" + m(a) + "<p>" + m(b) + "</p></div>";
  let tag = '<span class="tag">' + label + "</span>";
  let z = '<div class="q" data-id="' + id + '">' + (mode === "web" ? starLine(id, tag) : tag) + m(stem);
  if (type == "选择" && /A[ .　$]/.test(h)) z += "<div>" + m(h) + "</div>";
  else if (mode == "web") z += "<details><summary>只看第一步</summary><p>" + m(h) + "</p></details>";
  if (mode == "web")
    z +=
      notes(id) +
      "<details><summary>核对答案和推导</summary><p>" +
      m(a) +
      "<br>" +
      m(b) +
      '</p></details><div class="row">' +
      ["再练一次", "看提示做出", "独立做对"]
        .map(
          (s, v) =>
            '<button class="mark ' +
            (S[id] === v ? "active" : "") +
            '" onclick="mark(this,\'' +
            id +
            "'," +
            v +
            ')">' +
            s +
            "</button>",
        )
        .join("") +
      "</div>";
  return z + "</div>";
}
function lesson(i) {
  let d = D[i],
    z = head("第 " + pad(i + 1) + " 讲　" + C[d.c], "第 " + d.c + " 章") + "<h1>" + d.t + "</h1>",
    step = 0;
  for (let [j, l] of d.l.entries()) {
    if (j == 0) z += box(m(l));
    else if (l[0] == "?") {
      z +=
        (printmode ? "<h2>跟着做</h2>" : starLine("ex" + i, "<h2>跟着做</h2>")) +
        '<div class="prompt">' +
        m(l.slice(1)) +
        "</div>";
      step = 1;
    } else if (l[0] == "%") z += demo(l.slice(1));
    else if (l[0] == "!") z += '<div class="warn"><b>检查与迁移　</b>' + m(l.slice(1)) + "</div>";
    else if (step) z += '<div class="step"><span class="num">' + step++ + "</span>" + m(l) + "</div>";
    else z += "<p>" + m(l) + "</p>";
  }
  z +=
    "<h2>合上例题，自己写</h2>" +
    all
      .filter((x) => x.i == i)
      .map((x) => question(x, printmode ? "print" : "web"))
      .join("");
  return (
    z +
    '<footer class="row"><a href="' +
    (i ? "#L" + i : "#home") +
    '">← 上一讲</a><a href="#practice">分题型练习</a><a href="' +
    (i < 30 ? "#L" + (i + 2) : "#A") +
    '">' +
    (i < 30 ? "下一讲" : "进入 A 卷") +
    " →</a></footer>"
  );
}
function plan(a, b) {
  return P.slice(a, b)
    .map(([l, t, g, r], i) => {
      let [x, y] = l.split("–").map(Number);
      return (
        '<div class="plan"><span class="tag">单元 ' +
        pad(i + a + 1) +
        "</span><b>" +
        t +
        "</b>　" +
        (x ? "第 " + l + " 讲" : "试卷 " + l) +
        "<p>" +
        m(g) +
        '</p><div class="hint">' +
        m(r) +
        "</div>" +
        (x
          ? Array.from({ length: y - x + 1 }, (_, j) => link(x + j)).join("")
          : '<a href="#' + l + '">开始模拟</a>') +
        "</div>"
      );
    })
    .join("");
}
const intro = () =>
  head("第一轮复习　/　学习路线", "信号处理与系统分析") +
  "<h1>从读懂题目到独立作答</h1>" +
  box(
    "先从 " +
      link(1) +
      " 开始。每次只做一个单元，读完例题就遮住推导，在纸上重写一遍。能说清第一步，再做变式。",
  ) +
  "<p>31 讲覆盖信号与系统、傅里叶分析、拉普拉斯变换、Z 变换及数字滤波器设计。每讲都有例题和独立练习。</p><h2>一次练习怎么分配时间</h2>" +
  table(
    ["时间建议", "要做的事", "完成标志"],
    [
      ["10 分钟", "不看资料重做旧错题", "能解释上次错在哪里"],
      ["25 分钟", "读新讲，拆开每一行推导", "会说出这一步用了什么条件"],
      ["35 分钟", "遮住答案，做基础题和进阶题", "能写过程，能用另一种方式检查"],
      ["10 分钟", "分类记录错题，写下次第一步", "次日、3 天后和 7 天后各复测一次"],
    ],
  ) +
  "<p>建议标准：基础题全对，进阶题能独立列式且算对八成，再进入综合练习。若某题看提示才会，当天再做一次，次日换数复算。不要把刚看完答案时的熟悉感计为通过。</p>";
const mathbase = () =>
  head("预备知识　/　按需回看", "从符号到运算") +
  "<h1>做题会用到的六个数学动作</h1>" +
  [
    [
      "读序号和函数",
      "序列从 0 开始为 $[3,1,2]$，意味着 $x(0)=3,x(1)=1,x(2)=2$。令 $y(n)=x(n-1)$，则 $y(1)=x(0)=3$。先代括号再找数。序列若标了零点，要从标记位置向左右编号。",
    ],
    [
      "把角度换成圈数",
      "一圈 $360^\\circ=2\\pi$ 弧度，所以 $\\pi/3$ 是六分之一圈。当角度依次取 $0,\\pi/2,\\pi,3\\pi/2$ 时，正弦值依次为 $0,1,0,-1$，余弦依次为 $1,0,-1,0$。",
    ],
    [
      "计算复数",
      "工程上用 $j^2=-1$。$z=a+jb$ 的共轭为 $a-jb$，模为 $\\sqrt{a^2+b^2}$。例如 $1/(1+j)=(1-j)/2$，模为 $1/\\sqrt2$，相位 $-\\pi/4$。取角度要看象限。",
    ],
    [
      "展开正余弦",
      "由 $e^{jv}=\\cos v+j\\sin v$ 与 $e^{-jv}=\\cos v-j\\sin v$ 相加、相减，得到 $\\cos v=(e^{jv}+e^{-jv})/2$，$\\sin v=(e^{jv}-e^{-jv})/(2j)$。这就是双边谱为什么常出现一半。",
    ],
    [
      "算等比和积分",
      "将 $S=1+r+\\cdots+r^{N-1}$ 减去 $rS$，中间项抵消。$r\\ne1$ 时 $S=(1-r^N)/(1-r)$。$|r|<1$ 才能令 $N$ 趋于无穷得到 $1/(1-r)$。类似地 $\\int_0^t e^{-a\\tau}d\\tau=(1-e^{-at})/a$，$a\\ne0$。",
    ],
    [
      "拆有理式",
      "设 $1/[(s+1)(s+3)]=A/(s+1)+B/(s+3)$。同乘分母，$1=A(s+3)+B(s+1)$。分别代 $-1,-3$ 得 $A=1/2,B=-1/2$。若分子次数不低于分母，先长除。",
    ],
  ]
    .map(([a, b], i) => "<h3>" + pad(i + 1) + "　" + a + "</h3><p>" + m(b) + "</p>")
    .join("");
const guide = () =>
  head("解题索引　/　先写哪一行", "闭卷练习后查阅") +
  "<h1>题目给了什么，先写什么</h1>" +
  table(
    ["题目信号", "第一步", "自检", "讲次"],
    [
      ["求最小周期", "先看 t 或 n，再写每步圈数", "离散结果必须为正整数", "02"],
      ["冲激、阶跃", "分别找零点、非负区间", "连续冲激缩放取绝对值", "04"],
      ["波形变换", "令新括号等于原横坐标", "检查宽度、方向与高度", "05"],
      ["连续卷积", "先写两个关于 τ 的不等式", "支撑端点相加，面积相乘", "06"],
      ["序列卷积", "列下标和为 n 的乘积", "长度、起点、所有项之和", "07"],
      ["系统性质", "两条移位路径都写出来", "否定性质只需一个反例", "08"],
      ["给初值求全响应", "拆零输入与零状态", "代回初值和原方程", "09–10"],
      ["周期谱图", "写基频和欧拉展开", "实信号双边共轭对称", "11"],
      ["移位、调制叠加", "先给内部波形取名", "相移与频移分清", "12"],
      ["无失真、采样", "画出输入谱的边缘", "角频率先换算成 Hz", "13–14"],
      ["离散频率响应", "延迟换为指数因子", "看 0 和 π 两点", "15–16"],
      ["拉氏反变换", "长除、拆分式，查 ROC", "看初值、虚轴和极点", "17–18"],
      ["信号流图", "圈通路和不接触环", "反馈符号只算一次", "19"],
      ["Z 反变换", "画极点与收敛环", "稳定要包含单位圆", "20–21"],
      ["N 点频谱", "先列旋转因子幂次", "直流是所有样本之和", "22–24"],
      ["分辨率与补零", "分清有效点数和 FFT 点数", "先算真实观测时长", "25"],
      ["分块处理", "先算 N−M+1", "重叠发生在输入还是输出", "26"],
      ["IIR 设计", "识别映射方法和指标单位", "阶数向上取整，验证两端", "27–29"],
      ["FIR 设计", "阶数加一得到长度", "检查对称性、中心值和零点", "30–31"],
    ],
  ) +
  '<div class="warn">计算题尽量留下四行证据。先列依据和条件，再代入，写明分段、范围或单位，最后做一次独立检查。简答题先给结论，再用定义、公式或反例支撑，最后说明适用条件。</div>';
function sources() {
  return (
    head("复习记录", "完成后闭卷复测") +
    "<h1>我的复测计划</h1><p>把错题的第一处失误写下来，次日、3 天后和 7 天后各复测一次。</p>" +
    table(
      ["题号", "知识点", "错因", "下次先写哪一行", "复测"],
      Array(17).fill(["　", "　", "　", "　", "□ □ □"]),
    )
  );
}
const score = (j) => (j < 6 ? 3 : j < 12 ? 2 : j < 16 ? 13 : 9),
  kind = (j) => (j < 6 ? "选择" : j < 12 ? "填空" : j < 16 ? "计算" : "简答");
function total(k) {
  let n = 0;
  for (let i = 0; i < 18; i++) n += Math.max(0, Math.min(score(i), +S[k + i] || 0));
  return n;
}
function paper(k, a = 0, b = 18, answer = false) {
  let z = head(
    "模拟 " + k + " 卷　/　" + (answer ? "解析与参考给分" : "闭卷训练"),
    a == 0 ? "自拟 · 100 分 · 建议 100 分钟" : "第 " + (a + 1) + "–" + b + " 题",
  );
  if (!a)
    z += box(
      answer
        ? "按步骤给分。其他正确解法等价给分，同一处计算错误不重复扣分。"
        : "选择 18 分，填空 12 分，计算 52 分，简答 18 分。序列未标起点时从 0 开始。请在草稿纸上写完整过程。题型分值和时长用于自测。",
    );
  if (!printmode)
    z +=
      '<h2>参考得分　<span id="sum">' +
      total(k) +
      '</span> / 100</h2><p class="hint">先独立答完整卷，再逐题核对，自评录入分数。失分题会进入错题本。</p>';
  for (let j = a; j < b; j++) {
    let [n, t, r] = E[(k == "A" ? 0 : 18) + j],
      id = k + j,
      w = score(j);
    let tag =
      '<span class="tag">' +
      pad(j + 1) +
      "　" +
      kind(j) +
      " · " +
      w +
      " 分" +
      (answer ? "　回看第 " + n + " 讲" : "") +
      "</span>";
    z +=
      '<div class="q ' +
      (j >= 12 ? "long" : "") +
      '">' +
      (printmode ? tag : starLine(id, tag)) +
      m(answer ? r : t);
    if (!printmode)
      z +=
        notes(id) +
        "<details><summary>核对解答和分值</summary><p>" +
        m(r) +
        "</p>" +
        link(+n) +
        '　自评 <input class="score" type="number" min="0" max="' +
        w +
        '" value="' +
        esc(S[id] ?? "").replaceAll('"', "&quot;") +
        "\" onchange=\"this.value=this.value===''?'':Math.max(0,Math.min(" +
        w +
        ",+this.value));save('" +
        id +
        "',this.value);$('sum').textContent=total('" +
        k +
        "')\"> / " +
        w +
        "</details>";
    else if (!answer && j >= 12) z += '<div class="line"></div>'.repeat(j < 16 ? 4 : 2);
    z += "</div>";
  }
  return z;
}
function practice(type = "全部") {
  return (
    head("按题型复练", "70 题") +
    '<div class="row">' +
    ["全部", "选择", "填空", "计算", "简答"]
      .map(
        (x) =>
          "<button onclick=\"app.innerHTML=practice('" +
          x +
          '\')" class="' +
          (x == type ? "primary" : "") +
          '">' +
          x +
          "</button>",
      )
      .join("") +
    "</div>" +
    all
      .filter((x) => type == "全部" || type == x.q[0])
      .map((x) => link(x.i + 1) + question(x))
      .join("")
  );
}
function review() {
  let rev = all.filter((x) => S[x.id] < 2),
    p = "";
  for (let [i, [n, t, r]] of E.entries()) {
    let j = i % 18,
      k = i < 18 ? "A" : "B",
      id = k + j;
    if (S[id] !== "" && +S[id] < score(j))
      p +=
        '<div class="q">' +
        starLine(
          id,
          '<div><a href="#' +
            k +
            "/" +
            id +
            '">' +
            k +
            " 卷 " +
            (j + 1) +
            " 题</a>　" +
            link(+n) +
            "</div>",
        ) +
        m(t) +
        "<details><summary>查看解析</summary>" +
        m(r) +
        "</details></div>";
  }
  return (
    head("错题本", "本机记录") +
    "<h1>先独立重做，再核对</h1>" +
    box(
      "标记为“再练一次”“看提示做出”和模拟卷自评未满分的题会出现在这里。重新做对后，更新标记或原卷分数，重新进入错题本即可刷新。",
    ) +
    (p || rev.length ? "" : "<p>目前还没有记录。可从 " + link(1) + " 开始。</p>") +
    p +
    rev.map((x) => link(x.i + 1) + question(x)).join("")
  );
}
function deep(i, showStar = !printmode) {
  let [range, title] = G[i][0].split("|"),
    top = head("综合专题 " + pad(i + 1), "串联第 " + range + " 讲");
  return (
    (showStar ? starLine("topic" + i, top) : top) +
    "<h1>" +
    title +
    "</h1>" +
    G[i]
      .slice(1)
      .map((l, j) =>
        j == 0
          ? box(m(l))
          : l[0] == "?"
            ? "<h2>" + m(l.slice(1)) + "</h2>"
            : l[0] == "!"
              ? '<div class="warn">' + m(l.slice(1)) + "</div>"
              : "<p>" + m(l) + "</p>",
      )
      .join("")
  );
}
function advanced() {
  return (
    head("综合专题", "8 个完整过程") +
    "<h1>把几种方法用在同一道题里</h1>" +
    G.map(
      (d, i) =>
        '<details class="q"><summary>' +
        pad(i + 1) +
        "　" +
        d[0].split("|")[1] +
        "</summary>" +
        deep(i) +
        "</details>",
    ).join("")
  );
}
function render() {
  let [k, target] = (location.hash.slice(1) || "home").split("/");
  document.body.classList.remove("open");
  $("side").innerHTML =
    "<h2>信号处理与系统分析</h2><small>第一轮复习　/　31 讲</small>" +
    Object.entries({
      home: "学习路线",
      base: "数学基础",
      guide: "按题找方法",
      advanced: "8 个综合专题",
      practice: "分题型练习",
      A: "模拟 A 卷",
      B: "模拟 B 卷",
      favorites: "我的收藏",
      review: "错题本",
      source: "复测记录表",
    })
      .map(([s, t]) => '<a href="#' + s + '">' + t + "</a>")
      .join("") +
    "<nav>" +
    D.map(
      (d, i) =>
        (!i || D[i - 1].c != d.c ? "<b>第 " + d.c + " 章 · " + C[d.c] + "</b>" : "") +
        '<a href="#L' +
        (i + 1) +
        '">' +
        pad(i + 1) +
        "　" +
        d.t +
        "</a>",
    ).join("") +
    "</nav>";
  let a = $("side").querySelector('a[href="#' + k + '"]');
  if (a) {
    a.classList.add("on");
    $("side").scrollTop = Math.max(a.offsetTop - 265, 0);
  }
  let f = {
    home: () =>
      intro() +
      '<div class="row"><a class="primary" style="padding:7px 16px;border-radius:8px;text-decoration:none" href="#L1">开始第 01 讲 →</a><a href="#base">先补数学</a><a href="#guide">按题找方法</a><a href="#advanced">综合专题</a></div><h2>打印与闭卷自测</h2><div class="row">' +
      ["第一轮讲义", "随堂题解析", "模拟试卷", "模拟卷解析"]
        .map((name) => '<button onclick="printBook(this.textContent)">' + name + "</button>")
        .join("") +
      "</div><h2>15 个复习单元</h2>" +
      plan(0, 15),
    base: mathbase,
    guide,
    advanced,
    practice,
    review,
    favorites: () => favorites(),
    A: () => paper("A"),
    B: () => paper("B"),
    source: sources,
  };
  if (!Object.prototype.hasOwnProperty.call(f, k) && !/^L([1-9]|[12][0-9]|3[01])$/.test(k)) k = "home";
  app.innerHTML = f[k] ? f[k]() : lesson(+k.slice(1) - 1);
  draw();
  statusLine();
  syncStars();
  refreshFavorites();
  window.scrollTo(0, 0);
  if (target && starItems.get(target)?.page === k) {
    const el = app.querySelector('[data-star-item="' + target + '"]');
    if (el) {
      const detail = el.closest("details");
      if (detail) detail.open = true;
      el.scrollIntoView({ block: "start" });
    }
  }
}
function book(which) {
  printmode = true;
  let pages = [],
    add = (s, cls = "") =>
      pages.push(
        '<section class="sheet ' +
          cls +
          '"><div class="matter">' +
          s +
          '</div><div class="foot"><span>信号处理与系统分析　 /　' +
          which +
          "</span><b>" +
          pad(pages.length + 1) +
          "</b></div></section>",
      );
  if (which == "第一轮讲义") {
    add(intro() + plan(0, 3));
    for (let a of [3, 9])
      add(head("学习路线　/　按掌握程度推进", "单元 " + pad(a + 1) + "–" + pad(a + 6)) + plan(a, a + 6));
    add(mathbase());
    add(guide());
    D.forEach((d, i) => add(lesson(i)));
    add(sources());
    G.forEach((d, i) => add(deep(i)));
  } else if (which == "随堂题解析") {
    for (let a = 0; a < all.length; a += 7)
      add(
        head("随堂题与进阶题　/　解析", "编号对应讲次与题次") +
          '<div class="answers">' +
          all
            .slice(a, a + 7)
            .map((x) => question(x, "ans"))
            .join("") +
          "</div>",
      );
  } else
    for (let k of ["A", "B"])
      for (let [a, b] of [
        [0, 12],
        [12, 15],
        [15, 18],
      ])
        add(paper(k, a, b, which == "模拟卷解析"), "paper");
  app.innerHTML = pages.join("");
  document.querySelectorAll(".demo").forEach((e) => {
    for (let id of ["plot", "slider", "msg"]) {
      let a = e.querySelector("#" + id);
      if (a) a.id = id;
    }
    draw();
    for (let a of e.querySelectorAll("[id]")) a.id = "";
  });
  return pages.length;
}
function fitPages() {
  let stats = [];
  for (let e of document.querySelectorAll(".matter")) {
    let k = 1;
    while (
      e.getBoundingClientRect().bottom > e.nextElementSibling.getBoundingClientRect().top - 9 &&
      k > 0.65
    ) {
      k -= 0.015;
      e.style.zoom = k;
    }
    stats.push([
      e.parentElement.querySelector(".foot b").textContent,
      +k.toFixed(3),
      Math.round(e.getBoundingClientRect().height),
    ]);
  }
  return stats;
}
window.addEventListener("hashchange", () => {
  printmode = false;
  render();
});
document.addEventListener("click", (e) => {
  if (e.target.closest("a") || (!e.target.closest("aside") && !e.target.closest("#menu")))
    document.body.classList.remove("open");
});
render();
// Use the same lesson and question data for the print view.
function printBook(title) {
  const scroll = window.scrollY;
  book(title);
  const bar = document.createElement("div");
  bar.className = "web row";
  bar.innerHTML =
    '<button onclick="window.print()" class="primary">打印或另存为 PDF</button><button>返回复习</button>';
  app.prepend(bar);
  const done = () => {
    printmode = false;
    render();
    window.scrollTo(0, scroll);
  };
  bar.lastElementChild.onclick = done;
  window.scrollTo(0, 0);
}
window.addEventListener("beforeprint", () => {
  if (printmode) fitPages();
});
window.addEventListener("afterprint", () => {
  for (const block of document.querySelectorAll(".matter")) block.style.zoom = "";
});
