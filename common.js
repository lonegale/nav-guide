/* ==========================================================================
   nav-guide 共享层:全局配置 + 常量 + 纯工具函数
   被 index.html(新标签页)、popup.html(扩展弹窗)、background.js(右键菜单)共用,
   不得依赖页面 DOM 或 chrome.* API。
   ========================================================================== */

const NAV_STORAGE_KEY = "navSites";          // chrome.storage.local 键:用户站点数组
const NAV_HIDDEN_KEY = "navHiddenDefaults";  // chrome.storage.local 键:已隐藏的默认站点(normalized url 数组)
const NAV_RECENT_KEY = "navRecent";          // chrome.storage.local 键:最近使用记录 [{url,name,at}]
const NAV_CAT_ORDER_KEY = "navCategoryOrder"; // chrome.storage 键:分类名称及顺序数组
const NAV_CAT_MAP_KEY = "navCategoryMap";     // chrome.storage 键:默认分类重命名映射 { "原分类名": "新分类名" }
const NAV_SUB_MAP_KEY = "navSubgroupMap";     // chrome.storage 键:二级分组映射 { "大组/原小组": "新小组" }
const NAV_CUSTOM_SUB_KEY = "navCustomSubgroups"; // chrome.storage 键:自定义空二级分组 { "大组名": ["小组名1", ...] }
const NAV_SUB_ORDER_KEY = "navSubgroupOrder"; // chrome.storage 键:二级分组显示顺序 { "大组名": ["小组名1", ...] }
const NAV_QUICK_CATEGORY = "快速收藏";        // 右键快捷添加/分类删除时的默认归属分类

const CONFIG = {
  title: "nav-guide · 导航",
  background: "", // 可选：自定义壁纸 URL，留空使用纯 CSS 动态渐变光斑
  engines: [
    { name: "Google", url: "https://www.google.com/search?q=%s" },
    { name: "Bing",   url: "https://www.bing.com/search?q=%s" },
    { name: "百度",   url: "https://www.baidu.com/s?wd=%s" },
    { name: "DuckDuckGo", url: "https://duckduckgo.com/?q=%s" },
  ],
  categories: [
    {
      name: "常用",
      sites: [
        { name: "GitHub", url: "https://github.com", desc: "代码托管与全球开源社区", icon: "", subgroup: "代码协作" },
        { name: "Vercel", url: "https://vercel.com", desc: "现代 Web 应用部署平台", icon: "", subgroup: "代码协作" },
        { name: "Gmail", url: "https://mail.google.com", desc: "Google 邮箱服务", icon: "", subgroup: "日常与资讯" },
        { name: "YouTube", url: "https://www.youtube.com", desc: "全球流媒体视频网站", icon: "", subgroup: "日常与资讯" },
        { name: "哔哩哔哩", url: "https://www.bilibili.com", desc: "国内优质弹幕视频平台", icon: "", subgroup: "日常与资讯" },
        { name: "知乎", url: "https://www.zhihu.com", desc: "中文互联网深度问答社区", icon: "", subgroup: "日常与资讯" },
      ],
    },
    {
      name: "开发",
      sites: [
        { name: "MDN Web", url: "https://developer.mozilla.org", desc: "权威前端开发权威参考", icon: "", subgroup: "文档与社区" },
        { name: "Stack Overflow", url: "https://stackoverflow.com", desc: "程序员技术问答平台", icon: "", subgroup: "文档与社区" },
        { name: "Node.js", url: "https://nodejs.org", desc: "JavaScript 服务端运行时", icon: "", subgroup: "环境与镜像" },
        { name: "npm", url: "https://www.npmjs.com", desc: "JavaScript 开源包管理", icon: "", subgroup: "环境与镜像" },
        { name: "Docker Hub", url: "https://hub.docker.com", desc: "容器镜像仓库与分发", icon: "", subgroup: "环境与镜像" },
        { name: "Devv AI", url: "https://devv.ai", desc: "面向开发者的下一代 AI 搜索", icon: "", subgroup: "文档与社区" },
      ],
    },
    {
      name: "工具",
      sites: [
        { name: "ChatGPT", url: "https://chatgpt.com", desc: "OpenAI 智能对话助手", icon: "", subgroup: "AI 助手与翻译" },
        { name: "Claude", url: "https://claude.ai", desc: "Anthropic 智能助手", icon: "", subgroup: "AI 助手与翻译" },
        { name: "Figma", url: "https://www.figma.com", desc: "云端协作界面原型设计", icon: "", subgroup: "设计与前端" },
        { name: "DeepL", url: "https://www.deepl.com/translator", desc: "极高准确度 AI 翻译", icon: "", subgroup: "AI 助手与翻译" },
        { name: "TinyPNG", url: "https://tinypng.com", desc: "高效智能图片压缩工具", icon: "", subgroup: "设计与前端" },
        { name: "Can I use", url: "https://caniuse.com", desc: "前端特性浏览器兼容性查验", icon: "", subgroup: "设计与前端" },
      ],
    },
    {
      name: "娱乐",
      sites: [
        { name: "Spotify", url: "https://open.spotify.com", desc: "全球音乐播客流媒体", icon: "", subgroup: "影音流媒体" },
        { name: "Netflix", url: "https://www.netflix.com", desc: "优质影视剧流媒体", icon: "", subgroup: "影音流媒体" },
        { name: "Steam", url: "https://store.steampowered.com", desc: "全球最大 PC 游戏社区", icon: "", subgroup: "影音流媒体" },
        { name: "豆瓣", url: "https://www.douban.com", desc: "电影书影音评分社区", icon: "", subgroup: "社区与阅读" },
        { name: "少数派", url: "https://sspai.com", desc: "优质高效数字生活指南", icon: "", subgroup: "社区与阅读" },
        { name: "掘金", url: "https://juejin.cn", desc: "掘金技术成长社区", icon: "", subgroup: "社区与阅读" },
      ],
    },
  ],
};

/* 解析分类名: 支持 "大组/小组" 格式, 无斜杠时默认为大组本身 */
function navParseCategory(categoryStr) {
  if (!categoryStr || typeof categoryStr !== "string") {
    return { major: NAV_QUICK_CATEGORY, sub: "" };
  }
  const str = categoryStr.trim();
  const slashIdx = str.indexOf("/");
  if (slashIdx !== -1) {
    const major = str.slice(0, slashIdx).trim();
    const sub = str.slice(slashIdx + 1).trim();
    return { major: major || NAV_QUICK_CATEGORY, sub: sub || "" };
  }
  return { major: str, sub: "" };
}

/* 格式化两级分类为存储字符串 */
function navFormatCategory(major, sub) {
  const m = (major || "").trim();
  const s = (sub || "").trim();
  if (m && s && s !== "默认" && s !== m) {
    return `${m}/${s}`;
  }
  return m || NAV_QUICK_CATEGORY;
}

/* 获取所有一级分类名称列表 (按 categoryOrder 排序) */
function navGetAllCategoryNames(options = {}) {
  const { categoryOrder = [], categoryMap = {}, sites = [] } = options;
  const names = new Set();
  if (Array.isArray(categoryOrder)) {
    categoryOrder.forEach((n) => { if (n && n.trim()) names.add(n.trim()); });
  }
  if (CONFIG && Array.isArray(CONFIG.categories)) {
    CONFIG.categories.forEach((c) => {
      const n = (categoryMap && categoryMap[c.name]) || c.name;
      names.add(n);
    });
  }
  (sites || []).forEach((s) => {
    if (s.category && s.category.trim()) {
      const parsed = typeof navParseCategory === "function"
        ? navParseCategory(s.category)
        : { major: s.category.trim(), sub: "" };
      if (parsed.major) names.add(parsed.major);
    }
  });

  const orderList = Array.isArray(categoryOrder) ? categoryOrder : [];
  return Array.from(names).sort((a, b) => {
    const ia = orderList.indexOf(a);
    const ib = orderList.indexOf(b);
    if (ia !== -1 && ib !== -1) return ia - ib;
    if (ia !== -1) return -1;
    if (ib !== -1) return 1;
    return 0;
  });
}

/* 获取指定大组下的所有二级分类列表（包括内置、自定义、当前站点中已有的，并按自定义顺序排序） */
function navGetSubgroups(majorName, options = {}) {
  if (!majorName || majorName === "__new__") return [];
  const {
    categoryMap = {},
    subgroupMap = {},
    customSubgroups = {},
    subgroupOrder = {},
    sites = [],
  } = options;
  const subs = new Set();

  // 1. CONFIG.categories 内置站点对应的二级分类
  if (CONFIG && Array.isArray(CONFIG.categories)) {
    CONFIG.categories.forEach((c) => {
      const currentName = (categoryMap && categoryMap[c.name]) || c.name;
      if (currentName === majorName && Array.isArray(c.sites)) {
        c.sites.forEach((s) => {
          let sub = s.subgroup ? s.subgroup.trim() : "";
          if (subgroupMap && subgroupMap[majorName] && subgroupMap[majorName][sub] !== undefined) {
            sub = subgroupMap[majorName][sub];
          }
          if (sub) subs.add(sub);
        });
      }
    });
  }

  // 2. sites 中的二级分类
  (sites || []).forEach((s) => {
    const parsed = typeof navParseCategory === "function"
      ? navParseCategory(s.category)
      : { major: s.category || "", sub: "" };
    if (parsed.major === majorName) {
      let sub = parsed.sub || (s.subgroup ? s.subgroup.trim() : "");
      if (subgroupMap && subgroupMap[majorName] && subgroupMap[majorName][sub] !== undefined) {
        sub = subgroupMap[majorName][sub];
      }
      if (sub) subs.add(sub);
    }
  });

  // 3. customSubgroups 自建列表
  if (customSubgroups && Array.isArray(customSubgroups[majorName])) {
    customSubgroups[majorName].forEach((sub) => {
      if (sub && sub.trim()) {
        const s = sub.trim();
        const mapped = (subgroupMap && subgroupMap[majorName] && subgroupMap[majorName][s] !== undefined)
          ? subgroupMap[majorName][s]
          : s;
        if (mapped) subs.add(mapped);
      }
    });
  }

  const allSubs = Array.from(subs);
  const order = (subgroupOrder && Array.isArray(subgroupOrder[majorName])) ? subgroupOrder[majorName] : null;
  if (!order || !order.length) {
    return allSubs;
  }
  const ordered = [];
  order.forEach((s) => {
    if (subs.has(s) && !ordered.includes(s)) {
      ordered.push(s);
    }
  });
  allSubs.forEach((s) => {
    if (!ordered.includes(s)) {
      ordered.push(s);
    }
  });
  return ordered;
}

/* 站点可收藏协议(排除 chrome:// 等浏览器内部页面) */
function navIsCollectableUrl(url) {
  return typeof url === "string" && /^https?:/i.test(url);
}

/* URL 规范化:去 hash、去末尾斜杠,用于重复检测 */
function navNormalizeUrl(url) {
  try {
    const u = new URL(url);
    u.hash = "";
    return u.origin + u.pathname.replace(/\/+$/, "") + u.search;
  } catch (e) {
    return url;
  }
}

/* 提取展示用的域名或 IP 地址(含非默认端口号,去除 www.) */
function navGetDisplayHost(url) {
  if (!url) return "";
  try {
    const u = new URL(url);
    let host = u.host || u.hostname || "";
    return host.replace(/^www\./i, "");
  } catch (e) {
    return url;
  }
}

/* 在站点数组中查找与 url 匹配的站点(规范化比较),返回元素或 undefined */
function navFindSite(sites, url) {
  const n = navNormalizeUrl(url);
  return (sites || []).find(s => navNormalizeUrl(s.url) === n);
}

/* 生成站点唯一 id */
function navSiteId() {
  if (typeof crypto !== "undefined" && crypto.randomUUID) return crypto.randomUUID();
  return "site-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 10);
}

/* ==========================================================================
   navStorage: 统一存储抽象层 (Google 账号 Sync 优先 + Local 高速缓存兜底 + 自动迁移)
   ========================================================================== */
const navStorage = {
  get hasSync() {
    return typeof chrome !== "undefined" && !!(chrome.storage && chrome.storage.sync);
  },
  get hasLocal() {
    return typeof chrome !== "undefined" && !!(chrome.storage && chrome.storage.local);
  },

  /* 读取数据:优先读 sync,若 sync 为空但 local 有数据则自动同步到 sync */
  async get(keys) {
    if (!this.hasLocal && !this.hasSync) return {};
    const keyList = Array.isArray(keys) ? keys : [keys];
    let syncRes = {};
    let localRes = {};

    if (this.hasSync) {
      try {
        syncRes = (await new Promise((resolve) => chrome.storage.sync.get(keyList, resolve))) || {};
      } catch (e) {
        console.warn("[navStorage] sync.get error:", e);
      }
    }

    if (this.hasLocal) {
      try {
        localRes = (await new Promise((resolve) => chrome.storage.local.get(keyList, resolve))) || {};
      } catch (e) {
        console.warn("[navStorage] local.get error:", e);
      }
    }

    const result = {};
    const needMigrateToSync = {};

    for (const k of keyList) {
      // navRecent 属于高频本地历史记录,主要走 local 存储
      if (k === NAV_RECENT_KEY) {
        result[k] = localRes[k] !== undefined ? localRes[k] : syncRes[k];
        continue;
      }

      // 核心站点数据安全策略：防空 sync 覆灭非空 local
      if (k === NAV_STORAGE_KEY) {
        const localArr = Array.isArray(localRes[k]) ? localRes[k] : [];
        const syncArr = Array.isArray(syncRes[k]) ? syncRes[k] : [];
        if (localArr.length > 0 && syncArr.length === 0) {
          // 本地有站点但云端为空：保留本地数据，触发向云端补写，绝对禁止清空本地！
          result[k] = localArr;
          needMigrateToSync[k] = localArr;
        } else if (syncArr.length > 0 && localArr.length === 0) {
          result[k] = syncArr;
          if (this.hasLocal) chrome.storage.local.set({ [k]: syncArr });
        } else if (syncArr.length > 0 && localArr.length > 0) {
          // 两端均有：取更新时间最新端
          const localMax = Math.max(...localArr.map((s) => s.updatedAt || s.addedAt || 0), 0);
          const syncMax = Math.max(...syncArr.map((s) => s.updatedAt || s.addedAt || 0), 0);
          if (syncMax >= localMax) {
            result[k] = syncArr;
            if (this.hasLocal && JSON.stringify(localRes[k]) !== JSON.stringify(syncArr)) {
              chrome.storage.local.set({ [k]: syncArr });
            }
          } else {
            result[k] = localArr;
            needMigrateToSync[k] = localArr;
          }
        } else {
          result[k] = [];
        }
        continue;
      }

      // 分类与规则数据：本地非空而 sync 为空时不覆盖
      if (Array.isArray(localRes[k]) && localRes[k].length > 0 && (!Array.isArray(syncRes[k]) || syncRes[k].length === 0)) {
        result[k] = localRes[k];
        needMigrateToSync[k] = localRes[k];
        continue;
      }

      if (syncRes && syncRes[k] !== undefined && syncRes[k] !== null) {
        result[k] = syncRes[k];
        // 保持 local 副本最新
        if (this.hasLocal && JSON.stringify(localRes[k]) !== JSON.stringify(syncRes[k])) {
          chrome.storage.local.set({ [k]: syncRes[k] });
        }
      } else if (localRes && localRes[k] !== undefined && localRes[k] !== null) {
        // 老用户升级或离线产生的数据: 自动同步至 Google Sync
        result[k] = localRes[k];
        needMigrateToSync[k] = localRes[k];
      } else {
        result[k] = undefined;
      }
    }

    if (this.hasSync && Object.keys(needMigrateToSync).length > 0) {
      try {
        await new Promise((resolve) => chrome.storage.sync.set(needMigrateToSync, resolve));
      } catch (e) {
        console.warn("[navStorage] auto-migrate to sync error:", e);
      }
    }

    return result;
  },

  /* 写入数据: 双写模式 (写入 sync + 镜像到 local) */
  async set(items) {
    if (!items || typeof items !== "object") return;
    const syncItems = {};
    const localItems = {};

    for (const [k, v] of Object.entries(items)) {
      let val = v;
      if (k === NAV_STORAGE_KEY && Array.isArray(v)) {
        // 图标轻量化防御：防止 Base64 撑爆 sync 8KB 配额
        val = v.map((s) => {
          if (!s || typeof s !== "object") return s;
          let icon = typeof s.icon === "string" ? s.icon : "";
          if (icon.startsWith("data:") && icon.length > 2048) {
            icon = "";
          }
          return { ...s, icon };
        });
      }
      localItems[k] = val;
      // navRecent 存 local,其余核心配置与站点存 sync
      if (k !== NAV_RECENT_KEY) {
        syncItems[k] = val;
      }
    }

    const promises = [];
    if (this.hasLocal && Object.keys(localItems).length > 0) {
      promises.push(new Promise((resolve) => chrome.storage.local.set(localItems, resolve)));
    }
    if (this.hasSync && Object.keys(syncItems).length > 0) {
      promises.push(
        new Promise((resolve) => {
          chrome.storage.sync.set(syncItems, () => {
            if (chrome.runtime && chrome.runtime.lastError) {
              console.warn("[navStorage] sync.set warning:", chrome.runtime.lastError.message);
            }
            resolve();
          });
        })
      );
    }

    await Promise.all(promises);
  },

  /* 移除特定键 */
  async remove(keys) {
    const keyList = Array.isArray(keys) ? keys : [keys];
    const promises = [];
    if (this.hasLocal) promises.push(new Promise((r) => chrome.storage.local.remove(keyList, r)));
    if (this.hasSync) promises.push(new Promise((r) => chrome.storage.sync.remove(keyList, r)));
    await Promise.all(promises);
  }
};

