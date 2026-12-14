/* 验证二级分类与标签优化特性:
   1. 顶部 Tab 无序号 0123
   2. 分类管理弹窗支持二级分类查看、新建、重命名、删除
   3. 站点编辑弹窗支持大组/小组级联选择与保存
   4. 二级分类支持上下移动及拖拽调整顺序
*/
import { chromium } from "playwright-core";
import fs from "node:fs";

const EXEC = process.env.HOME +
  "/Library/Caches/ms-playwright/chromium-1223/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing";
const EXT = "/Users/tcy/projects/nav-guide";

fs.rmSync("/tmp/nav-test/profile-subgroups", { recursive: true, force: true });

let pass = 0, fail = 0;
function ok(cond, name) {
  if (cond) { pass++; console.log("  PASS " + name); }
  else { fail++; console.error("  FAIL " + name); }
}

const ctx = await chromium.launchPersistentContext("/tmp/nav-test/profile-subgroups", {
  executablePath: EXEC,
  headless: true,
  args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`],
});

let sw = ctx.serviceWorkers().find((w) => w.url().includes("background.js"));
if (!sw) sw = await ctx.waitForEvent("serviceworker", { timeout: 10000 });
const page = await ctx.newPage();
await page.setViewportSize({ width: 1280, height: 800 });
await page.goto(`chrome-extension://${new URL(sw.url()).host}/index.html`);
await page.waitForSelector(".site-card");
await page.waitForTimeout(400);

if (await page.locator("#cloudModal.open").count() > 0) {
  await page.keyboard.press("Escape");
}

console.log("\n== 1. 顶部 Tab 检查 ==");
// 检查顶部 Tab 无 kbd 序号
const kbdCount = await page.locator("#majorTabsNav kbd, #majorTabsNav .major-tab-key").count();
ok(kbdCount === 0, "顶部 Tab 无数字按键序号 (0123)");
const tabTexts = await page.locator("#majorTabsNav .major-tab-btn span:first-child").allTextContents();
ok(tabTexts.includes("全部") && tabTexts.includes("常用"), "顶部 Tab 正常展示各分类名与全部标签");

console.log("\n== 2. 编辑/添加站点二级分类选择 ==");
await page.click("#addBtn");
await page.waitForSelector("#editModal.open");
ok(await page.locator("#mSubCategory").count() === 1, "站点编辑模态框包含二级分类选择器 #mSubCategory");

// 切换到「开发」
await page.selectOption("#mCategory", "开发");
await page.waitForTimeout(100);
const subOptions = await page.locator("#mSubCategory option").allTextContents();
ok(subOptions.some((o) => o.includes("文档与社区") || o.includes("环境与镜像")), "切换大组后，二级分类选项自动联动对应小组 (文档与社区/环境与镜像)");

// 测试选择新建二级分类
await page.selectOption("#mSubCategory", "__new_sub__");
ok(await page.locator("#mNewSubCat").evaluate((el) => el.classList.contains("show")), "选择新建二级分类后展开输入框");

await page.fill("#mName", "Vite 官网");
await page.fill("#mUrl", "https://vite.dev");
await page.fill("#mNewSubCategory", "构建利器");
await page.click("#mSaveBtn");
await page.waitForTimeout(400);

// 验证落盘数据
const sites = await page.evaluate(() => new Promise((r) => chrome.storage.local.get(["navSites"], (x) => r(x.navSites))));
const savedSite = sites.find((s) => s.url === "https://vite.dev");
ok(savedSite && savedSite.category === "开发/构建利器", "新站点分类成功保存为「大组/小组」格式 (开发/构建利器)");

// 验证页面生成对应的小组区块
const subBlockHeader = await page.locator('.subgroup-block[data-sub-name="构建利器"] .subgroup-title').textContent();
ok(subBlockHeader === "构建利器", "页面主区成功渲染「构建利器」二级分类分组区块");

console.log("\n== 3. 分类管理中的二级分类编辑 ==");
await page.click("#settingsBtn");
await page.click("#manageCatsBtn");
await page.waitForSelector("#catModal.open");

// 找到「开发」对应行
const devRow = page.locator('.cat-row[data-cat-name="开发"]');
ok(await devRow.locator(".cat-subgroups-panel").count() === 1, "大组行内包含二级分类管理面板");

// 验证包含新建的「构建利器」
const subEditInput = devRow.locator('.subgroup-edit-row[data-sub-name="构建利器"] .subgroup-edit-input');
ok(await subEditInput.inputValue() === "构建利器", "二级分类列表中可查看「构建利器」并支持修改");

// 测试直接重命名二级分类: 构建利器 -> 打包神器
await subEditInput.fill("打包神器");
await subEditInput.press("Enter");
await page.waitForTimeout(300);

// 重新获取站点数据验证
const sitesAfterRename = await page.evaluate(() => new Promise((r) => chrome.storage.local.get(["navSites"], (x) => r(x.navSites))));
const renamedSite = sitesAfterRename.find((s) => s.url === "https://vite.dev");
ok(renamedSite && renamedSite.category === "开发/打包神器", "二级分类重命名后，所属站点分类自动同步为「开发/打包神器」");

// 测试在分类管理中添加二级分类
const addSubInput = devRow.locator(".cat-subgroup-add-input");
await addSubInput.fill("组件库");
await devRow.locator(".cat-subgroup-add-btn").click();
await page.waitForTimeout(300);
const newSubRow = devRow.locator('.subgroup-edit-row[data-sub-name="组件库"]');
ok(await newSubRow.count() === 1, "分类管理中可通过添加栏新增二级分类「组件库」");

// 测试删除二级分类: 删除刚刚创建的「组件库」
await newSubRow.locator(".subgroup-edit-del").click();
await page.waitForTimeout(300);
ok(await devRow.locator('.subgroup-edit-row[data-sub-name="组件库"]').count() === 0, "点击 × 按钮成功删除二级分类「组件库」");

console.log("\n== 4. 二级分类排序功能检查 ==");
// 此时「开发」大组下的二级分类应为: ["文档与社区", "环境与镜像", "打包神器"]
let subRows = devRow.locator(".subgroup-edit-row");
ok(await subRows.count() === 3, "「开发」分类下包含 3 个二级分类");
let subNames = await subRows.evaluateAll((els) => els.map((el) => el.dataset.subName));
ok(JSON.stringify(subNames) === JSON.stringify(["文档与社区", "环境与镜像", "打包神器"]), "初始二级分类排序正确");

// 检查每个二级分类都有拖拽手柄与微调排序按钮组
const handleCount = await devRow.locator(".subgroup-drag-handle").count();
const upBtnCount = await devRow.locator(".subgroup-up-btn").count();
const downBtnCount = await devRow.locator(".subgroup-down-btn").count();
ok(handleCount === 3 && upBtnCount === 3 && downBtnCount === 3, "二级分类具备拖拽手柄与上下排序按钮");

// 第一项的上移按钮应为 disabled
const firstUpDisabled = await devRow.locator(".subgroup-edit-row").first().locator(".subgroup-up-btn").isDisabled();
ok(firstUpDisabled, "第一项二级分类的 ▲ 按钮处于禁用状态");

// 最后一项的下移按钮应为 disabled
const lastDownDisabled = await devRow.locator(".subgroup-edit-row").last().locator(".subgroup-down-btn").isDisabled();
ok(lastDownDisabled, "最后一项二级分类的 ▼ 按钮处于禁用状态");

// 点击第一项「文档与社区」的下移按钮 ▼
await devRow.locator('.subgroup-edit-row[data-sub-name="文档与社区"] .subgroup-down-btn').click();
await page.waitForTimeout(300);

// 检查弹窗内顺序变更为 ["环境与镜像", "文档与社区", "打包神器"]
let newSubRows = page.locator('.cat-row[data-cat-name="开发"] .subgroup-edit-row');
let newSubNames = await newSubRows.evaluateAll((els) => els.map((el) => el.dataset.subName));
ok(JSON.stringify(newSubNames) === JSON.stringify(["环境与镜像", "文档与社区", "打包神器"]), "点击 ▼ 后弹窗中二级分类顺序更新为「环境与镜像、文档与社区、打包神器」");

// 检查 storage 中 navSubgroupOrder 数据
const storageOrder1 = await page.evaluate(() => new Promise((r) => chrome.storage.local.get(["navSubgroupOrder"], (x) => r(x.navSubgroupOrder))));
ok(storageOrder1 && JSON.stringify(storageOrder1["开发"]) === JSON.stringify(["环境与镜像", "文档与社区", "打包神器"]), "二级分类新排序成功落盘到 storage (navSubgroupOrder)");

// 关闭分类弹窗，检查主页面上渲染的二级分组顺序联动
await page.keyboard.press("Escape");
await page.waitForTimeout(300);

const devSectionBlocks = page.locator('.category-section[data-cat-name="开发"] .subgroup-block');
const pageSubTitles = await devSectionBlocks.locator(".subgroup-title").allTextContents();
ok(JSON.stringify(pageSubTitles) === JSON.stringify(["环境与镜像", "文档与社区", "打包神器"]), "主页面对应大组区块中二级分类渲染顺序同步生效");

// 再次打开分类弹窗，测试使用 ▲ 按钮将「打包神器」上移
await page.click("#settingsBtn");
await page.click("#manageCatsBtn");
await page.waitForSelector("#catModal.open");
const devRowAgain = page.locator('.cat-row[data-cat-name="开发"]');
await devRowAgain.locator('.subgroup-edit-row[data-sub-name="打包神器"] .subgroup-up-btn').click();
await page.waitForTimeout(300);

const afterUpSubNames = await page.locator('.cat-row[data-cat-name="开发"] .subgroup-edit-row').evaluateAll((els) => els.map((el) => el.dataset.subName));
ok(JSON.stringify(afterUpSubNames) === JSON.stringify(["环境与镜像", "打包神器", "文档与社区"]), "点击 ▲ 后二级分类顺序更新为「环境与镜像、打包神器、文档与社区」");

// 测试拖拽排序: 将「文档与社区」(当前在末尾) 拖拽到「环境与镜像」(当前在开头)
const srcRow = page.locator('.cat-row[data-cat-name="开发"] .subgroup-edit-row[data-sub-name="文档与社区"]');
const targetRow = page.locator('.cat-row[data-cat-name="开发"] .subgroup-edit-row[data-sub-name="环境与镜像"]');
await srcRow.dragTo(targetRow);
await page.waitForTimeout(300);

const afterDragSubNames = await page.locator('.cat-row[data-cat-name="开发"] .subgroup-edit-row').evaluateAll((els) => els.map((el) => el.dataset.subName));
ok(JSON.stringify(afterDragSubNames) === JSON.stringify(["文档与社区", "环境与镜像", "打包神器"]), "拖拽后二级分类成功重排");

// 测试「恢复默认分类」清空二级分类排序
await page.click("#catResetBtn");
await page.waitForTimeout(400);
const resetOrder = await page.evaluate(() => new Promise((r) => chrome.storage.local.get(["navSubgroupOrder"], (x) => r(x.navSubgroupOrder))));
ok(!resetOrder || Object.keys(resetOrder).length === 0, "点击恢复默认分类后清空二级分类自定义排序");

await page.keyboard.press("Escape");

console.log("\n== 5. Popup 扩展弹窗支持二级分类选择 ==");
const extHost = new URL(sw.url()).host;
const popupPage = await ctx.newPage();
await popupPage.setViewportSize({ width: 400, height: 600 });

// 5.1 访问收藏页面，验证级联下拉框存在
await popupPage.goto(`chrome-extension://${extHost}/popup.html?testUrl=https%3A%2F%2Freact.dev&testTitle=React`);
await popupPage.waitForSelector("#fCategory");
ok(await popupPage.locator("#fSubCategory").count() === 1, "Popup 包含二级分类选择器 #fSubCategory");

// 5.2 切换大组到「开发」，验证二级分类包含「文档与社区」
await popupPage.selectOption("#fCategory", "开发");
await popupPage.waitForTimeout(100);
const popupDevSubs = await popupPage.locator("#fSubCategory option").allTextContents();
ok(popupDevSubs.some((s) => s.includes("文档与社区")), "切换为「开发」后，二级分类列表联动显示对应小组 (文档与社区)");

// 5.3 选择「文档与社区」并提交添加
await popupPage.selectOption("#fSubCategory", "文档与社区");
await popupPage.click("#saveBtn");
await popupPage.waitForTimeout(400);

const sitesAfterPopupAdd = await page.evaluate(() => new Promise((r) => chrome.storage.local.get(["navSites"], (x) => r(x.navSites))));
const savedReact = sitesAfterPopupAdd.find((s) => s.url === "https://react.dev");
ok(savedReact && savedReact.category === "开发/文档与社区", "Popup 添加站点成功保存二级分类「开发/文档与社区」");

// 5.4 再次打开已收藏页面，验证回显大组与二级分类
await popupPage.goto(`chrome-extension://${extHost}/popup.html?testUrl=https%3A%2F%2Freact.dev`);
await popupPage.waitForSelector("#fCategory");
ok(await popupPage.locator("#editFlag").evaluate((el) => el.classList.contains("show")), "已收藏站点打开 Popup 展示已在导航中提示");
ok(await popupPage.locator("#fCategory").inputValue() === "开发", "Popup 编辑态正确回显一级分类「开发」");
ok(await popupPage.locator("#fSubCategory").inputValue() === "文档与社区", "Popup 编辑态正确回显二级分类「文档与社区」");

// 5.5 测试在 Popup 中新建二级分类
await popupPage.goto(`chrome-extension://${extHost}/popup.html?testUrl=https%3A%2F%2Fsvelte.dev&testTitle=Svelte`);
await popupPage.waitForSelector("#fCategory");
await popupPage.selectOption("#fCategory", "开发");
await popupPage.waitForTimeout(100);
await popupPage.selectOption("#fSubCategory", "__new_sub__");
ok(await popupPage.locator("#newSubCat").evaluate((el) => el.classList.contains("show")), "选择新建二级分类后展开新二级分类输入框");
await popupPage.fill("#fNewSubCategory", "新兴前端");
await popupPage.click("#saveBtn");
await popupPage.waitForTimeout(400);

const sitesAfterNewSub = await page.evaluate(() => new Promise((r) => chrome.storage.local.get(["navSites", "navCustomSubgroups"], (x) => r(x))));
const savedSvelte = sitesAfterNewSub.navSites.find((s) => s.url === "https://svelte.dev");
ok(savedSvelte && savedSvelte.category === "开发/新兴前端", "Popup 新建二级分类保存站点分类为「开发/新兴前端」");
ok(sitesAfterNewSub.navCustomSubgroups && Array.isArray(sitesAfterNewSub.navCustomSubgroups["开发"]) && sitesAfterNewSub.navCustomSubgroups["开发"].includes("新兴前端"), "Popup 新建二级分类成功持久化到 navCustomSubgroups");

await popupPage.close();
await ctx.close();

console.log(`\n二级分类特性断言: ${pass} 通过 / ${fail} 失败`);
process.exit(fail ? 1 : 0);
