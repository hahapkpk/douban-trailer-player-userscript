# 豆瓣电影预告片播放器优化（Tampermonkey 用户脚本）

针对豆瓣电影预告片播放页 `https://movie.douban.com/trailer/*`（桌面版）与 `https://m.douban.com/movie/trailer/*`（手机版）的播放器与预告片列表增强。

## 安装 / 更新

- 安装地址：https://raw.githubusercontent.com/hahapkpk/douban-trailer-player-userscript/main/douban-trailer-player.user.js
- 脚本头部里的 `@downloadURL` / `@updateURL` 指向同一地址，装一次后 Tampermonkey 会自动检查更新。
- 依赖：Tampermonkey（或兼容的用户脚本管理器）；`@grant GM_addStyle`、`GM_setClipboard`。

## 功能（v8.0）

**手机版支持（`https://m.douban.com/movie/trailer/*`）**
- 自动识别手机版页面（`html.db-mobile`），桌面版样式不再影响手机页
- 手机页视频外层包一层 `#db-mobile-player`，接入同一条常驻控制条（播放/暂停、时间、进度条、音量、倍速、画中画、复制直链、帮助、连续播放）
- 触屏手势：左右滑调进度、上下滑调音量、长按 2x、轻点播放/暂停
- 列表：当前预告片 `db-current` 高亮、已看完 ✓ 标记、连续播放跳到下一段
- **屏蔽「播完换源广告」**：手机页 inline 脚本 `dale_movie_trailer_after_play` 会在预告片结束后把 `<video>` 换成广告视频自动播放 → 覆盖 `window.attachAdvertisment` 并兜底：发现 source/currentSrc 不再是原预告片地址就暂停并还原

**其它**
- 去掉看完后弹出的「其它预告片」推荐浮层（桌面版 `#player-cover`，ended 时由豆瓣 show_recommend 显示 → 脚本隐藏）

## 功能（v7.5）

**手势**
- 画面双击分区：左 1/3 快退 10 秒、右 1/3 快进 10 秒、中 1/3 全屏（鼠标；触屏双击忽略）；`F` 键全屏不变
- 触屏滑动（`pointerType === 'touch'`）：水平滑 = 拖动进度（整屏宽约 60 秒，HUD 实时显示目标时间，松手提交）；垂直滑 = 音量（整屏高约 100%，上滑加下滑减，静音时先解除静音）
- 触屏长按 ≥350ms 仍为 2x 加速；滑动/长按互不干扰，轻点仍走原生点击

**进度条**
- hover 时间气泡（跟随鼠标显示 mm:ss / h:mm:ss）；拖动时同样显示
- 已缓冲段（`video.buffered` 浅色段）+ 已播放段 + 滑块；hover 轨道变粗、滑块变大

**图标与细节**
- 音量/静音/全屏/退出全屏/画中画/复制直链/帮助统一成一套线性 SVG（同 viewBox、stroke 2、currentColor）
- 静音按钮 hover（或键盘 focus-within）展开音量条，离开收起；触屏常驻
- 按钮 hover 轻微浮起 + 亮底，过渡统一 0.15s；HUD 与右下角状态条同为深色胶囊

**缩略图列表**
- 已看完标记：看到 ≥90% 或播完 → `localStorage['dbtrailer.watched']` 记录 trailer id，对应缩略图灰度 + 左上角 ✓ 角标（刷新后仍在）
- hover 缩略图显示完整标题气泡（fixed 悬浮层，不挡点击；触屏不显示）

## 功能（v7.3）

**广告屏蔽**
- 屏蔽豆瓣预告片页的广告位（`dale_movie_*` 槽位）：清空并锁死 `window.DoubanAdSlots` / `DoubanAdRequest`，删除已插入的广告节点并持续观察新增；CSS 兜底隐藏
- 媒体兜底：任何非主播放器的 `<video>/<audio>` 一旦开播立即静音 + 暂停（防止广告等其它声音混进来）

**常驻控制条（播放器下方，不遮挡画面，非全屏时取代 video.js 自带控制条）**
- 播放 / 暂停按钮（▶ / ⏸，`ended` 后点它从头重播）
- 时间显示 `当前 / 总时长`（mm:ss，未就绪显示 `--:--`）
- 可拖动进度条（拖动中显示预览时间、不被 `timeupdate` 拉回）
- 静音按钮 + 音量滑块（与 `M` / `+` / `-` 及音量记忆联动；静音时拖滑块自动解除静音）
- 全屏按钮（进 / 出）
- 上述之外：倍速按钮、画中画、复制直链、`?` 帮助、连续播放开关、⌨️ 快捷键提示都在同一条控制条里

**播放器**
- 布局优化：16:9 播放器、列表横向滚动、标题可见、当前项 `sellect` 高亮
- 双击画面 / `F` 全屏（只切一次）
- 控制栏自动隐藏（video.js 的 user-active/inactive）
- **长按 2x 加速**：按住 `Shift` 或按住画面 ≥350ms → 2x，松开还原用户倍速
- **倍速控制 + 记忆**：`[` / `]` 调档（0.5x–3x），`0` 重置 1.0x；`#db-rate-btn` 按钮显示当前倍速并点击循环
- **音量 / 静音记忆**：`+` / `-` 调音量（静音时自动解除静音）；音量与静音状态跨页面记住
- 自动播放策略回退：有声自动播放被浏览器拦截时自动静音播放并提示，首次交互后恢复有声
- **画中画**：`I` 或「画中画」按钮（浏览器不支持时不显示按钮）
- **复制直链**：`C` 或「复制直链」按钮，复制当前预告片 mp4 直链
- 顶部居中 HUD 提示（倍速 / 音量 / 到头提示等）

**列表 / 连播**
- 连续播放开关（首次默认关），状态会被记住
- 播完且连播开 → 屏幕中央「连续播放 · N 秒后播放：{下一个标题}」浮层，3 秒倒计时，可 `Esc` / 点取消；切后台计时暂停
- 已经是第一个 / 最后一个预告片时用居中 HUD 提示
- 页面加载后自动把当前播放项水平居中到列表视口

**帮助**
- `?`（Shift + /）或「? 帮助」按钮 / ⌨️ 图标 → 快捷键帮助面板（× / `Esc` / 点遮罩关闭）
- ⌨️ hover 提示与帮助面板共用同一份快捷键数据

## 快捷键

| 键 | 功能 |
|---|---|
| 空格 / K | 播放 / 暂停 |
| F / 双击画面 | 全屏 |
| 按住 Shift / 长按画面 | 2x 加速（松开还原） |
| M | 静音 / 取消静音 |
| ← / → | 快退 / 快进 5 秒 |
| J / L | 快退 / 快进 10 秒 |
| + / - | 音量 + / - 10% |
| [ / ] | 倍速 - / + 一档 |
| 0 | 倍速重置 1.0x |
| N / P | 下一个 / 上一个预告片 |
| I | 画中画 |
| C | 复制视频直链 |
| ? | 打开 / 关闭帮助面板 |
| Esc | 关闭浮层 / 取消连播倒计时 |

## 本地记忆（localStorage，键前缀 `dbtrailer.`）

| key | 说明 |
|---|---|
| `dbtrailer.rate` | 倍速（全局） |
| `dbtrailer.volume` | 音量 0–1（全局） |
| `dbtrailer.muted` | 静音 `'0'` / `'1'`（全局） |
| `dbtrailer.autonext` | 连续播放开关 `'0'` / `'1'`（全局） |

## 选装说明

- 只匹配 `https://movie.douban.com/trailer/*`（预告片页）。
- 单文件、无构建、无外部依赖，直接由 Tampermonkey 加载。

## Changelog

### 8.1

- 手机版 iOS 全屏：iPhone/iPad 没有元素级全屏 API → 自动退回 `<video>` 原生全屏（`webkitEnterFullscreen`），退出/结束同步图标；支持 F / 全屏按钮
- 手机版控制条压成两行紧凑布局：第一行 播放 / 时间 / 进度条 / 全屏，第二行 连续播放开关 + 倍速/画中画/复制/帮助（只留图标）；按钮 44px 高、进度条加粗滑块加大；去掉音量组（iOS volume 只读，用机身键或上下滑）
- 手机版帮助面板改显示触屏手势说明（不再列键盘快捷键）
- 手机版按视频真实宽高比调整画面高度（宽银幕预告不再留大黑边）
- 次要：动作按钮补 aria-label

### 8.0

- 支持手机版 `m.douban.com/movie/trailer/*`：独立 CSS 隔离、`#db-mobile-player` 包装 + 控制条、触屏手势、列表当前/已看完标记
- 手机版屏蔽播完换源广告（覆盖 `attachAdvertisment` + source/currentSrc 变化兜底还原 + 广告位清理）
- 桌面版：去掉看完后弹出的「其它预告片」推荐浮层（`#player-cover`）
- `@match` 增加 `https://m.douban.com/movie/trailer/*`

### 7.5

- 手势：画面双击三分区（左快退 10s / 右快进 10s / 中全屏）；触屏水平滑动调进度、垂直滑动调音量（与长按 2x 共存，轻点不拦）
- 进度条：hover 时间气泡、已缓冲段 + 已播放段 + 滑块、hover 变粗；窄屏沿用 seek 独占一行
- 美化：统一线性 SVG 图标集（替换 emoji）、静音按钮 hover/focus-within 展开音量条（触屏常驻）、按钮 hover 浮起/亮底、HUD 与状态条深色胶囊
- 缩略图列表：已看完标记（`dbtrailer.watched`，灰度 + ✓ 角标，刷新保留）、hover 完整标题气泡
- 功能逻辑 / 快捷键 / 广告屏蔽 / 记忆 / 连播等均未改动

### 7.4

- 视觉一体化：播放器与下方控制条合成一张卡片（去掉 20px 空隙；`#player` 底角改直角、不再单独投阴影；控制条 `#0b0c0e` 近黑底 + 顶部 1px 分隔线 + 下圆角 + 共享阴影）
- 等宽对齐（实测 `#player` 与 `#db-control-bar` 宽度完全相等）
- 控件变轻：静音/全屏改无框图标按钮；第二行「倍速 / 画中画 / 复制直链 / ? 帮助」改 ghost 文字按钮（12px，hover 才亮底）；间距、内边距收紧；播放键保持 `#37a` 蓝底 8px 圆角
- 只改 CSS，功能逻辑与窄屏行为不变

### 7.3

- 新增豆瓣播放页广告位屏蔽：锁空 `DoubanAdSlots` / `DoubanAdRequest`（`@grant unsafeWindow`）、清理 `dale_movie_*` 广告节点 + MutationObserver、CSS 隐藏、捕获阶段 `play` 监听把非主播放器媒体静音 + 暂停
- 界面统一：非全屏隐藏 video.js 自带控制条（只留 `#db-control-bar`），全屏时恢复 video.js 自带条；去掉 ⌨️ 图标/悬浮提示，`? 帮助` 按钮与 `?` 键打开完整快捷键面板
- 第二行整理成「左：连续播放 / 右：倍速、画中画、复制直链、? 帮助」单行右对齐；深色控制条重绘（圆角、hover/active 过渡、主色播放键、分隔线、等宽数字时间）
- 窄屏 ≤768px 适配（进度条独占一行、按钮 40px、音量 84px）

### 7.2

- 新增播放器下方常驻控制条 `#db-control-bar`：播放/暂停按钮、时间显示、可拖动进度条、静音按钮 + 音量滑块、全屏按钮
- 原有按钮（倍速、画中画、复制直链、`? 帮助`）与连续播放开关、⌨️ 提示合并进同一条控制条；深色样式与播放器协调，窄屏自动换行、触控目标放大
- 控制条与键盘快捷键 / localStorage 记忆（`dbtrailer.volume` / `dbtrailer.muted`）双向同步
- 连播倒计时浮层改为点透，不再遮挡控制条；倒计时中点击播放/按空格重播会取消倒计时
- 修复：进度条拖动时时间文本被 `timeupdate` 覆盖（拖动中显示预览时间）

### 7.1

- 新增：长按 2x 加速（Shift / 画面长按）、倍速控制+记忆、音量/静音记忆、连续播放记忆+3 秒倒计时浮层、自动滚动到当前项、画中画、`?` 帮助面板、`C` 复制直链
- 修正：静音状态下按 `+` / `-` 先解除静音；`N`/`P` 到头改用居中 HUD 提示
- 头部：新增 `@homepageURL` / `@supportURL` / `@downloadURL` / `@updateURL` / `@license MIT`；新增 `@grant GM_setClipboard`

### 7.0

- 修复：暂停后 100ms 被自动 `play()` 顶回；播完/连播时新旧两路声音叠加
- 修复：双击全屏两次 toggle；`fixVideoTitles` 自激循环 + DOM/console 刷屏；`window.onerror` 覆盖页面处理器
- 修复：`duration` NaN 导致 seek 变成 NaN；`showScriptStatus` 计时器互踩；全屏 `:fullscreen` 兜底样式
- 清理：死代码（`getVideoUrl` / `createCustomControlBar` 等）与未用 grant

## License

MIT
