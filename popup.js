/* ==========================================================================
   popup:收藏/编辑当前标签页
   依赖:common.js
   ========================================================================== */
(function () {
  const $ = (id) => document.getElementById(id);
  const htmlEl = document.documentElement;
  const pageIcon = $("pageIcon");
  const pageTitle = $("pageTitle");
  const pageDomain = $("pageDomain");
  const editFlag = $("editFlag");
  const editCat = $("editCat");
  const fCategory = $("fCategory");
  const fSubCategory = $("fSubCategory");
  const fNewCategory = $("fNewCategory");
  const fNewSubCategory = $("fNewSubCategory");
  const newCatBox = $("newCat");
  const newSubCatBox = $("newSubCat");
  const fName = $("fName");
  const fUrl = $("fUrl");
  const fDesc = $("fDesc");
  const fAccount = $("fAccount");
  const fError = $("fError");
  const saveBtn = $("saveBtn");
  const removeBtn = $("removeBtn");
  const form = $("form");

  const NEW_CAT = "__new__";
  const NEW_SUB_CAT = "__new_sub__";
  let currentTab = null;
  let editing = null; // 已收藏的站点对象或 null

  let storageState = {
    sites: [],
    catOrder: [],
    catMap: {},
    subMap: {},
    customSubgroups: {},
    subOrder: {},
  };

  // 主题跟随系统
  function applyScheme() {
    htmlEl.setAttribute(
      "data-scheme",
      window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"
    );
  }
  applyScheme();
  window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", applyScheme);

  function domainOf(url) {
    return typeof navGetDisplayHost === "function" ? navGetDisplayHost(url) : (function () {
      try { return new URL(url).host.replace(/^www\./i, ""); } catch (e) { return url; }
    })();
  }

  function setIconPreview(iconUrl, initial) {
    if (iconUrl) {
      const img = document.createElement("img");
      img.src = iconUrl;
      img.onerror = () => { img.remove(); pageIcon.textContent = initial; };
      pageIcon.innerHTML = "";
      pageIcon.appendChild(img);
    } else {
      pageIcon.textContent = initial;
    }
  }

  function fillSubCategorySelect(majorName, selectedSub) {
    if (!fSubCategory) return;
    fSubCategory.innerHTML = "";
    const subs = (typeof navGetSubgroups === "function")
      ? navGetSubgroups(majorName, {
          categoryMap: storageState.catMap,
          subgroupMap: storageState.subMap,
          customSubgroups: storageState.customSubgroups,
          subgroupOrder: storageState.subOrder,
          sites: storageState.sites,
        })
      : [];

    const noneOpt = document.createElement("option");
    noneOpt.value = "";
    noneOpt.textContent = "(无二级分类 / 默认)";
    fSubCategory.appendChild(noneOpt);

    subs.forEach((s) => {
      const opt = document.createElement("option");
      opt.value = s;
      opt.textContent = s;
      fSubCategory.appendChild(opt);
    });

    const newOpt = document.createElement("option");
    newOpt.value = NEW_SUB_CAT;
    newOpt.textContent = "＋ 新建二级分类…";
    fSubCategory.appendChild(newOpt);

    if (selectedSub && subs.includes(selectedSub)) {
      fSubCategory.value = selectedSub;
      if (newSubCatBox) newSubCatBox.classList.remove("show");
    } else if (selectedSub) {
      fSubCategory.value = NEW_SUB_CAT;
      if (fNewSubCategory) fNewSubCategory.value = selectedSub;
      if (newSubCatBox) newSubCatBox.classList.add("show");
    } else {
      fSubCategory.value = "";
      if (newSubCatBox) newSubCatBox.classList.remove("show");
    }
  }

  function fillCategorySelect(allCategoryNames, selectedMajor, selectedSub) {
    const seen = new Set();
    fCategory.innerHTML = "";
    allCategoryNames.forEach((n) => {
      if (!n || seen.has(n)) return;
      seen.add(n);
      const opt = document.createElement("option");
      opt.value = n;
      opt.textContent = n;
      fCategory.appendChild(opt);
    });
    const newOpt = document.createElement("option");
    newOpt.value = NEW_CAT;
    newOpt.textContent = "＋ 新建大组…";
    fCategory.appendChild(newOpt);

    if (selectedMajor && seen.has(selectedMajor)) {
      fCategory.value = selectedMajor;
    } else if (selectedMajor) {
      fCategory.value = NEW_CAT;
      if (fNewCategory) fNewCategory.value = selectedMajor;
    } else {
      fCategory.value = allCategoryNames[0] || NEW_CAT;
    }

    const isNew = fCategory.value === NEW_CAT;
    if (newCatBox) newCatBox.classList.toggle("show", isNew);

    fillSubCategorySelect(fCategory.value, selectedSub || "");
  }

  function getStorageData() {
    return navStorage.get([
      NAV_STORAGE_KEY,
      NAV_CAT_ORDER_KEY,
      NAV_CAT_MAP_KEY,
      NAV_SUB_MAP_KEY,
      NAV_CUSTOM_SUB_KEY,
      NAV_SUB_ORDER_KEY,
    ]).then((res) => {
      return {
        sites: Array.isArray(res && res[NAV_STORAGE_KEY]) ? res[NAV_STORAGE_KEY] : [],
        catOrder: Array.isArray(res && res[NAV_CAT_ORDER_KEY]) ? res[NAV_CAT_ORDER_KEY] : [],
        catMap: (res && res[NAV_CAT_MAP_KEY] && typeof res[NAV_CAT_MAP_KEY] === "object") ? res[NAV_CAT_MAP_KEY] : {},
        subMap: (res && res[NAV_SUB_MAP_KEY] && typeof res[NAV_SUB_MAP_KEY] === "object") ? res[NAV_SUB_MAP_KEY] : {},
        customSubgroups: (res && res[NAV_CUSTOM_SUB_KEY] && typeof res[NAV_CUSTOM_SUB_KEY] === "object") ? res[NAV_CUSTOM_SUB_KEY] : {},
        subOrder: (res && res[NAV_SUB_ORDER_KEY] && typeof res[NAV_SUB_ORDER_KEY] === "object") ? res[NAV_SUB_ORDER_KEY] : {},
      };
    });
  }

  function getSites() {
    return navStorage.get([NAV_STORAGE_KEY]).then((res) => {
      return Array.isArray(res && res[NAV_STORAGE_KEY]) ? res[NAV_STORAGE_KEY] : [];
    });
  }

  function finish(btnText) {
    saveBtn.disabled = true;
    saveBtn.textContent = btnText;
    setTimeout(() => window.close(), 650);
  }

  async function init() {
    // 支持自动化测试通过 URL 参数注入 mock tab
    const testUrlParam = typeof window !== "undefined" && window.location
      ? new URLSearchParams(window.location.search).get("testUrl")
      : null;

    let tab = null;
    if (testUrlParam) {
      tab = {
        url: testUrlParam,
        title: new URLSearchParams(window.location.search).get("testTitle") || domainOf(testUrlParam),
        favIconUrl: "",
      };
    } else if (typeof chrome !== "undefined" && chrome.tabs && chrome.tabs.query) {
      const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
      tab = activeTab;
    }
    currentTab = tab;

    if (!tab || !navIsCollectableUrl(tab.url)) {
      document.body.classList.add("mode-unsupported");
      return;
    }

    storageState = await getStorageData();
    const { sites, catOrder, catMap } = storageState;
    editing = navFindSite(sites, tab.url) || null;

    // 页面预览
    const iconUrl = (editing && editing.icon) || tab.favIconUrl || "";
    const displayName = editing ? editing.name : tab.title || domainOf(tab.url);
    pageTitle.textContent = displayName;
    pageDomain.textContent = domainOf(tab.url);
    setIconPreview(iconUrl, (displayName || "✦").trim().charAt(0).toUpperCase());

    // 获取所有一级分类并排序
    const sortedCatNames = (typeof navGetAllCategoryNames === "function")
      ? navGetAllCategoryNames({ categoryOrder: catOrder, categoryMap: catMap, sites })
      : [];

    let targetMajor = "";
    let targetSub = "";
    if (editing && editing.category) {
      const parsed = typeof navParseCategory === "function"
        ? navParseCategory(editing.category)
        : { major: editing.category, sub: "" };
      targetMajor = parsed.major;
      targetSub = parsed.sub;
    } else {
      const lastCat = localStorage.getItem("nav-last-cat");
      if (lastCat) {
        const parsed = typeof navParseCategory === "function"
          ? navParseCategory(lastCat)
          : { major: lastCat, sub: "" };
        targetMajor = parsed.major;
        targetSub = parsed.sub;
      }
    }

    fillCategorySelect(sortedCatNames, targetMajor, targetSub);

    // 表单预填
    fName.value = displayName;
    fUrl.value = editing ? editing.url : tab.url;
    fDesc.value = editing ? editing.desc || "" : "";
    fAccount.value = editing ? editing.account || "" : "";

    if (editing) {
      editFlag.classList.add("show");
      editCat.textContent = editing.category;
      saveBtn.textContent = "保存修改";
      removeBtn.classList.add("show");
    }

    fName.focus();
    fName.select();
  }

  fCategory.addEventListener("change", () => {
    const isNew = fCategory.value === NEW_CAT;
    newCatBox.classList.toggle("show", isNew);
    fillSubCategorySelect(fCategory.value, "");
    if (isNew) fNewCategory.focus();
  });

  if (fSubCategory) {
    fSubCategory.addEventListener("change", () => {
      const isNewSub = fSubCategory.value === NEW_SUB_CAT;
      if (newSubCatBox) newSubCatBox.classList.toggle("show", isNewSub);
      if (isNewSub && fNewSubCategory) {
        fNewSubCategory.value = "";
        fNewSubCategory.focus();
      }
    });
  }

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    fError.textContent = "";

    const name = fName.value.trim();
    const url = fUrl.value.trim();
    if (!name || !url) {
      fError.textContent = "名称和网址不能为空";
      return;
    }
    try {
      new URL(url);
    } catch (err) {
      fError.textContent = "网址格式无效,需以 http(s):// 开头";
      return;
    }

    let major = fCategory.value;
    if (major === NEW_CAT) {
      major = fNewCategory.value.trim();
      if (!major) {
        fError.textContent = "请填写新大组名称";
        return;
      }
    }

    let sub = fSubCategory ? fSubCategory.value : "";
    if (sub === NEW_SUB_CAT) {
      sub = fNewSubCategory ? fNewSubCategory.value.trim() : "";
    }

    const category = (typeof navFormatCategory === "function")
      ? navFormatCategory(major, sub)
      : (sub ? `${major}/${sub}` : major);

    navStorage.get([NAV_STORAGE_KEY, NAV_CUSTOM_SUB_KEY]).then((res) => {
      const sites = Array.isArray(res && res[NAV_STORAGE_KEY]) ? res[NAV_STORAGE_KEY] : [];
      let customSubgroups = (res && res[NAV_CUSTOM_SUB_KEY] && typeof res[NAV_CUSTOM_SUB_KEY] === "object")
        ? res[NAV_CUSTOM_SUB_KEY]
        : (storageState.customSubgroups || {});

      // 重复检测(编辑自身除外):URL 可能被手动改成了另一条已收藏地址
      const dup = navFindSite(sites, url);
      if (dup && (!editing || dup.id !== editing.id)) {
        fError.textContent = `该网址已在导航中（${dup.category}）`;
        return null;
      }

      // 如果填入了新的二级分类，持久化到 customSubgroups
      let customSubgroupsChanged = false;
      if (sub && major) {
        if (!customSubgroups[major]) customSubgroups[major] = [];
        if (!customSubgroups[major].includes(sub)) {
          customSubgroups[major] = [...customSubgroups[major], sub];
          customSubgroupsChanged = true;
        }
      }

      // 网址被修改时丢弃旧 favicon,让导航页按新域名自动获取
      const origUrl = editing ? editing.url : (currentTab && currentTab.url) || "";
      const urlChanged = !origUrl || navNormalizeUrl(url) !== navNormalizeUrl(origUrl);
      let iconUrl = urlChanged
        ? ""
        : ((editing && editing.icon) || (currentTab && currentTab.favIconUrl) || "");
      if (iconUrl.startsWith("data:") && iconUrl.length > 2048) {
        iconUrl = "";
      }

      const record = {
        id: editing ? editing.id : navSiteId(),
        name,
        url,
        desc: fDesc.value.trim(),
        account: fAccount.value.trim(),
        icon: iconUrl,
        category,
        pinned: editing ? !!editing.pinned : false,
        addedAt: editing ? editing.addedAt : Date.now(),
        updatedAt: Date.now(),
      };

      let next;
      if (editing) {
        next = sites.map((s) => (s.id === editing.id ? record : s));
      } else {
        next = [...sites, record];
      }
      localStorage.setItem("nav-last-cat", category);

      const toSave = { [NAV_STORAGE_KEY]: next };
      if (customSubgroupsChanged) {
        toSave[NAV_CUSTOM_SUB_KEY] = customSubgroups;
      }
      return navStorage.set(toSave);
    }).then((res) => {
      if (res === null) return; // 校验未通过
      finish(editing ? "✓ 已更新" : "✓ 已添加");
    });
  });

  // 移除(二次确认,3 秒未确认自动解除)
  let removeArmed = false;
  let removeTimer = null;
  removeBtn.addEventListener("click", () => {
    if (!editing) return;
    if (!removeArmed) {
      removeArmed = true;
      removeBtn.textContent = "确认移除?";
      removeTimer = setTimeout(() => {
        removeArmed = false;
        removeBtn.textContent = "移除";
      }, 3000);
      return;
    }
    clearTimeout(removeTimer);
    getSites().then((sites) => navStorage.set({ [NAV_STORAGE_KEY]: sites.filter((s) => s.id !== editing.id) }))
      .then(() => finish("✓ 已移除"));
  });

  init();
})();
