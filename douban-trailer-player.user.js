// ==UserScript==
// @name         豆瓣电影预告片播放器优化
// @namespace    http://tampermonkey.net/
// @version      8.3
// @description  优化豆瓣电影预告片播放器布局和控制栏显示：常驻控制条（播放/暂停、进度气泡与缓冲段、音量折叠、全屏、播放时自动隐藏）、屏蔽播放页广告位、画面双击/触摸手势、已看完标记与标题气泡、双击全屏、键盘快捷键、长按 2x 加速、倍速记忆、音量记忆、连播倒计时、画中画、复制直链；支持手机版 m.douban.com 预告片页（屏蔽播完换源广告、两行紧凑控制条、iOS 原生全屏）
// @author       Flywind
// @match        https://movie.douban.com/trailer/*
// @match        https://m.douban.com/movie/trailer/*
// @grant        GM_addStyle
// @grant        GM_setClipboard
// @grant        unsafeWindow
// @homepageURL  https://github.com/hahapkpk/douban-trailer-player-userscript
// @supportURL   https://github.com/hahapkpk/douban-trailer-player-userscript/issues
// @downloadURL  https://raw.githubusercontent.com/hahapkpk/douban-trailer-player-userscript/main/douban-trailer-player.user.js
// @updateURL    https://raw.githubusercontent.com/hahapkpk/douban-trailer-player-userscript/main/douban-trailer-player.user.js
// @license      MIT
// @run-at       document-end
// ==/UserScript==

(function() {
    'use strict';

    // v8.0：手机版（m.douban.com）与桌面版是两套完全不同的 DOM —— 用 html class 做 CSS 隔离：
    //   html.db-desktop：桌面版专用样式（下方主 GM_addStyle 只在非手机页注入）
    //   html.db-mobile ：手机版专用样式（installMobileStyles）
    const IS_MOBILE = location.hostname === 'm.douban.com';

    // 注意：脚本可能在 <html> 还没解析出来时就执行（document-start 注入 / addScriptToEvaluateOnNewDocument），
    // 所以这里只在 documentElement 已存在时立即加，否则等 DOM 可用（initialize / initializeMobile 里会再补一次）
    function applyPageClass() {
        try {
            const de = document.documentElement;
            if (!de || !de.classList) return false;
            de.classList.add(IS_MOBILE ? 'db-mobile' : 'db-desktop');
            return true;
        } catch (e) { return false; }
    }
    if (!applyPageClass()) {
        document.addEventListener('readystatechange', applyPageClass, { once: true });
        document.addEventListener('DOMContentLoaded', applyPageClass, { once: true });
    }

    // 添加样式（桌面版专用；手机页 DOM 不同，跳过这整块，否则 #content / h1 等选择器会砸到手机页）
    if (!IS_MOBILE) GM_addStyle(`
        /* 页面布局优化 */
        #content {
            width: 100% !important;
            max-width: 1600px !important;
            margin: 0 auto !important;
            padding: 10px !important;
            box-sizing: border-box !important;
        }

        /* 优化播放器容器（v7.4：与下方 #db-control-bar 连成一张卡片：底部无外边距、下角直角、不单独投阴影） */
        #player {
            width: 100% !important;
            height: 0 !important;
            padding-bottom: 56.25% !important;  /* 16:9比例 */
            position: relative !important;
            background: #000 !important;
            margin: 0 auto !important;
            cursor: pointer !important;
            box-shadow: none !important;
            border-radius: 8px 8px 0 0 !important;
            overflow: hidden !important;
            max-width: 1440px !important;  /* 增大最大宽度 */
            box-sizing: border-box !important;
        }

        /* v8.0：去掉每次看完后弹出的「其它预告片」推荐浮层（#player-cover，ended 时由豆瓣 show_recommend 显示） */
        html.db-ended #player-cover { display: none !important; }

        /* 视频元素样式 */
        .video-js {
            position: absolute !important;
            top: 0 !important;
            left: 0 !important;
            width: 100% !important;
            height: 100% !important;
            background-color: #000 !important;
        }

        /* 控制栏样式 */
        .video-js .vjs-control-bar {
            visibility: visible !important;
            opacity: 1 !important;
            display: flex !important;
            position: absolute !important;
            bottom: 0 !important;
            left: 0 !important;
            right: 0 !important;
            background-color: rgba(0, 0, 0, 0.7) !important;
            height: 40px !important;
            z-index: 2147483647 !important;
            padding: 0 10px !important;
            transition: opacity 0.3s ease-in-out !important;
        }

        /* 隐藏控制栏时的样式 */
        .video-js.vjs-user-inactive .vjs-control-bar {
            opacity: 0 !important;
            visibility: hidden !important;
            transition: opacity 0.3s ease-in-out !important;
        }

        /* 鼠标移动时显示控制栏 */
        .video-js.vjs-user-active .vjs-control-bar {
            opacity: 1 !important;
            visibility: visible !important;
        }

        /* 进度条样式 */
        .video-js .vjs-progress-control {
            position: absolute !important;
            width: 100% !important;
            height: 5px !important;
            bottom: 40px !important;
            background: rgba(0, 0, 0, 0.5) !important;
            transition: height 0.2s !important;
        }

        .video-js .vjs-progress-control:hover {
            height: 10px !important;
            transform: translateY(2.5px);
        }

        /* 视频列表容器样式 */
        #video-list {
            width: 100% !important;
            max-width: 1200px !important;
            margin: 10px auto !important;
            position: relative !important;
            overflow: visible !important;
            height: auto !important;
            min-height: 0 !important;
            padding: 0 !important;
            background: transparent !important;
        }

        #video-list-wp {
            display: flex !important;
            flex-wrap: nowrap !important;
            gap: 10px !important;
            padding: 0 40px !important;
            margin: 0 !important;
            position: relative !important;
            overflow-x: auto !important;
            overflow-y: hidden !important;
            scrollbar-width: thin !important;
            scrollbar-color: rgba(0, 0, 0, 0.2) transparent !important;
            -webkit-overflow-scrolling: touch !important;
            height: auto !important;
            min-height: 0 !important;
            background: transparent !important;
            z-index: 1 !important;
        }

        /* 自定义滚动条样式 */
        #video-list-wp::-webkit-scrollbar {
            height: 6px !important;
            background: transparent !important;
        }

        #video-list-wp::-webkit-scrollbar-thumb {
            background: rgba(0, 0, 0, 0.2) !important;
            border-radius: 3px !important;
        }

        #video-list-wp::-webkit-scrollbar-track {
            background: transparent !important;
        }

        /* 列表项基础样式 */
        .video-list-col {
            display: flex !important;
            flex: 0 0 auto !important;
            gap: 10px !important;
            padding: 0 !important;
            margin: 0 !important;
            list-style: none !important;
            background: transparent !important;
        }

        /* 单个视频项样式 */
        .video-list-col li {
            position: relative !important;
            width: 180px !important;
            margin: 0 !important;
            padding: 0 !important;
            background: transparent !important;
            border-radius: 4px !important;
            overflow: hidden !important;
            transition: all 0.2s ease !important;
            box-shadow: 0 2px 8px rgba(0,0,0,0.1) !important;
        }

        /* 缩略图容器样式 */
        .video-list-col li a.pr-video {
            display: block !important;
            position: relative !important;
            text-decoration: none !important;
            background: transparent !important;
            width: 100% !important;
            height: auto !important;
            overflow: hidden !important;
        }

        /* 缩略图样式 */
        .video-list-col li a.pr-video img {
            display: block !important;
            width: 180px !important;
            height: 101px !important;
            object-fit: cover !important;
            border-radius: 4px 4px 0 0 !important;
            margin: 0 !important;
            border: none !important;
            transition: transform 0.3s ease !important;
            backface-visibility: hidden !important;
            transform: translateZ(0) !important;
        }

        /* 时长标签样式 */
        .video-list-col li em {
            position: absolute !important;
            right: 8px !important;
            bottom: 44px !important;
            background: rgba(0, 0, 0, 0.75) !important;
            color: #fff !important;
            padding: 2px 6px !important;
            font-size: 12px !important;
            line-height: 1.5 !important;
            border-radius: 3px !important;
            font-style: normal !important;
            z-index: 3 !important;
            font-family: -apple-system, BlinkMacSystemFont, "Helvetica Neue", "PingFang SC", "Microsoft YaHei", sans-serif !important;
            backdrop-filter: blur(4px) !important;
            -webkit-backdrop-filter: blur(4px) !important;
            box-shadow: 0 1px 3px rgba(0,0,0,0.2) !important;
            opacity: 0.9 !important;
            transition: opacity 0.2s ease !important;
        }

        /* 悬停效果 */
        .video-list-col li:hover {
            transform: translateY(-2px) !important;
            box-shadow: 0 4px 12px rgba(0,0,0,0.15) !important;
        }

        .video-list-col li:hover a.pr-video img {
            transform: scale(1.05) !important;
        }

        .video-list-col li:hover em {
            opacity: 1 !important;
        }

        /* 标题样式优化 */
        .video-list-col li a.pr-video strong {
            display: block !important;
            width: 100% !important;
            font-size: 13px !important;
            line-height: 1.5 !important;
            color: #37a !important;
            padding: 8px 10px !important;
            margin: 0 !important;
            overflow: hidden !important;
            text-overflow: ellipsis !important;
            white-space: nowrap !important;
            font-weight: normal !important;
            font-family: -apple-system, BlinkMacSystemFont, "Helvetica Neue", "PingFang SC", "Microsoft YaHei", sans-serif !important;
            text-decoration: none !important;
            background: #fff !important;
            position: relative !important;
            z-index: 2 !important;
            visibility: visible !important;
            opacity: 1 !important;
            border-radius: 0 0 4px 4px !important;
            box-shadow: 0 1px 3px rgba(0,0,0,0.1) !important;
            transition: all 0.2s ease !important;
        }

        /* 直接为标题容器应用额外样式 */
        .pr-video strong,
        .video-list-col li strong,
        .video-list-col li a strong {
            display: block !important;
            visibility: visible !important;
            opacity: 1 !important;
            z-index: 999 !important;
            pointer-events: auto !important;
            position: relative !important;
        }

        /* 当前播放项样式 */
        .video-list-col li.sellect {
            box-shadow: 0 0 0 2px #37a, 0 4px 12px rgba(0,0,0,0.15) !important;
        }

        .video-list-col li.sellect a.pr-video strong {
            color: #37a !important;
            font-weight: bold !important;
            background-color: #f0f6fc !important;
        }

        .video-list-col li.sellect::after {
            content: "正在播放" !important;
            position: absolute !important;
            top: 8px !important;
            right: 8px !important;
            background: rgba(0, 0, 0, 0.75) !important;
            color: #fff !important;
            padding: 2px 6px !important;
            font-size: 12px !important;
            line-height: 1.5 !important;
            border-radius: 3px !important;
            z-index: 3 !important;
            font-family: -apple-system, BlinkMacSystemFont, "Helvetica Neue", "PingFang SC", "Microsoft YaHei", sans-serif !important;
            backdrop-filter: blur(4px) !important;
            -webkit-backdrop-filter: blur(4px) !important;
            box-shadow: 0 1px 3px rgba(0,0,0,0.2) !important;
        }

        /* 移除所有遮罩和覆盖 */
        .video-list-col li *::before,
        .video-list-col li *::after {
            display: none !important;
            content: none !important;
            background: none !important;
            opacity: 0 !important;
            visibility: hidden !important;
        }

        /* 移除所有可能的背景遮罩 */
        #video-list::after,
        #video-list::before,
        .video-list-col::after,
        .video-list-col::before,
        .video-list-col li::after,
        .video-list-col li::before {
            display: none !important;
            content: none !important;
            background: none !important;
        }

        /* 导航按钮样式 */
        #video-list-op {
            position: absolute !important;
            top: 50% !important;
            left: 0 !important;
            right: 0 !important;
            transform: translateY(-50%) !important;
            z-index: 2 !important;
            pointer-events: none !important;
            height: 0 !important;
        }

        #video-list-op span {
            width: 32px !important;
            height: 32px !important;
            background: rgba(255, 255, 255, 0.9) !important;
            border-radius: 50% !important;
            border: 1px solid #eee !important;
            cursor: pointer !important;
            position: absolute !important;
            display: flex !important;
            align-items: center !important;
            justify-content: center !important;
            transition: all 0.3s ease !important;
            pointer-events: auto !important;
            color: #666 !important;
            font-family: monospace !important;
            font-size: 18px !important;
            user-select: none !important;
            box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1) !important;
            opacity: 0 !important;
        }

        #video-list:hover #video-list-op span {
            opacity: 1 !important;
        }

        #video-list-op span:hover {
            background: #fff !important;
            color: #333 !important;
            box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15) !important;
        }

        #video-list-op span.l {
            left: 4px !important;
        }

        #video-list-op span.r {
            right: 4px !important;
        }

        #video-list-op span.dis {
            opacity: 0.5 !important;
            cursor: not-allowed !important;
            pointer-events: none !important;
        }

        /* 隐藏原有的错误显示 */
        .vjs-error-display {
            display: none !important;
        }

        /* 标题样式优化 */
        h1 {
            font-size: 24px !important;
            margin: 10px 0 !important;
            color: #333 !important;
            font-weight: bold !important;
        }

        /* 优化移动端显示 */
        @media (max-width: 768px) {
            #content {
                padding: 10px !important;
            }

            #video-list {
                margin: 10px auto !important;
            }

            #video-list-wp {
                padding: 0 20px !important;
                gap: 10px !important;
            }

            .video-list-col {
                gap: 10px !important;
            }

            .video-list-col li {
                width: 140px !important;
            }

            .video-list-col li img {
                width: 140px !important;
                height: 79px !important;
            }

            #video-list-op span {
                width: 28px !important;
                height: 28px !important;
                font-size: 16px !important;
            }
        }

        /* 视频列表容器背景清除 */
        #video-list,
        #video-list-wp,
        .video-list-col {
            background: transparent !important;
        }

        .enhanced-title {
            all: initial !important;
            display: block !important;
            visibility: visible !important;
            opacity: 1 !important;
            color: #111 !important;
            background: transparent !important;
            position: relative !important;
            z-index: 999 !important;
            text-align: left !important;
            padding: 4px 0 !important;
            margin: 4px 0 !important;
            font-size: 13px !important;
            line-height: 1.5 !important;
            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif !important;
            text-overflow: ellipsis !important;
            white-space: nowrap !important;
            overflow: hidden !important;
            width: 100% !important;
            pointer-events: auto !important;
            user-select: text !important;
            cursor: text !important;
        }

        /* 全屏修正：元素自己进入全屏时，忽略外层 #player 的 padding-bottom 比例 hack，直接占满屏幕 */
        .video-js:fullscreen,
        .video-js:-webkit-full-screen {
            position: fixed !important;
            top: 0 !important;
            left: 0 !important;
            width: 100vw !important;
            height: 100vh !important;
            max-width: none !important;
            max-height: none !important;
            border-radius: 0 !important;
        }

        #player:fullscreen,
        #player:-webkit-full-screen {
            width: 100vw !important;
            height: 100vh !important;
            max-width: none !important;
            padding-bottom: 0 !important;
            border-radius: 0 !important;
        }

        #player:fullscreen .video-js,
        #player:-webkit-full-screen .video-js {
            position: absolute !important;
            top: 0 !important;
            left: 0 !important;
            width: 100% !important;
            height: 100% !important;
        }
    `);

    // 添加全局错误日志（用 addEventListener，避免覆盖页面自己的 window.onerror）
    window.addEventListener('error', function(event) {
        console.log('脚本错误:', event.message, event.filename, event.lineno, event.colno, event.error);
    });

    // 取当前 video 元素。已实测：点列表里其他预告片是整页跳转（新页面、新 video 元素），
    // 页面内不会换源重建 video；这里仍按需重新查询，防止元素被重建后旧引用失效。
    function getVideoElement() {
        return document.querySelector('video.vjs-tech, #player video') || document.querySelector('video.video, video');
    }

    // =========================================================================
    // v7.3 广告屏蔽（豆瓣播放页广告位 dale_movie_* & 非主播放器媒体出声）
    //   - 页面 inline script 在解析阶段把广告槽写进 window.DoubanAdSlots / DoubanAdRequest，
    //     再异步加载 ad.release.js 去投放；本脚本 document-end 立刻把槽位锁空，广告脚本读到空数组。
    //   - 另有 CSS 兑底隐藏 + MutationObserver 清理 + 捕获阶段 play 监听：任何非主播放器的
    //     <video>/<audio> 一旦开播就静音 + 暂停（媒体事件不冒泡，但捕获阶段能收到）。
    // =========================================================================
    const pageWin = (typeof unsafeWindow !== 'undefined' && unsafeWindow) ? unsafeWindow : window;

    function neutralizeDoubanAds() {
        try {
            // 把 DoubanAdSlots 换成「读永远返回空数组、写全部丢弃」的访问器：
            // 页面后面再执行 (DoubanAdSlots || []).concat(slots) 也写不进去。
            if (!pageWin.__dbAdSlotLocked) {
                try {
                    Object.defineProperty(pageWin, 'DoubanAdSlots', {
                        configurable: true,
                        get() { return []; },
                        set() { /* 丢弃页面写入的广告槽位 */ }
                    });
                    pageWin.__dbAdSlotLocked = true;
                } catch (e) { /* 不可配置就退回普通清空 */ }
            }
            const slots = pageWin.DoubanAdSlots;
            if (Array.isArray(slots)) slots.length = 0;
            try { pageWin.DoubanAdSlots = []; } catch (e) {}
            try { pageWin.DoubanAdRequest = null; } catch (e) {}
            ['DoubanAdGet', 'DoubanAdLoaders'].forEach(name => {
                if (pageWin[name]) { try { pageWin[name] = null; } catch (e) {} }
            });
        } catch (e) { /* 还有 CSS / observer 兜底 */ }
    }

    function isAdElement(el) {
        if (!el || el.nodeType !== 1) return false;
        if ((el.id || '').indexOf('dale_movie_') === 0) return true;
        if (el.tagName === 'IFRAME') {
            const name = el.getAttribute('name') || '';
            const src = el.getAttribute('src') || '';
            if (/dale_movie/i.test(name)) return true;
            if (/erebor\.douban\.com/i.test(src)) return true;
        }
        return false;
    }

    function purgeAdNodes(root) {
        const scope = (root && root.querySelectorAll) ? root : document;
        try {
            scope.querySelectorAll('[id^="dale_movie_"]').forEach(el => { try { el.remove(); } catch (e) {} });
            scope.querySelectorAll('iframe').forEach(f => { if (isAdElement(f)) { try { f.remove(); } catch (e) {} } });
        } catch (e) {}
    }

    function muteIfNotMainMedia(el) {
        if (!el || el.nodeType !== 1) return;
        if (el.tagName !== 'VIDEO' && el.tagName !== 'AUDIO') return;
        const main = getVideoElement();
        if (main && el === main) return;
        try { el.muted = true; if (!el.paused) el.pause(); } catch (e) {}
    }

    function setupAdBlock() {
        neutralizeDoubanAds();
        purgeAdNodes(document);

        // v8.0 手机页：inline script 定义了全局 attachAdvertisment(src)（预告片播完换 source 自动放广告），
        //   这里直接覆盖成空函数：后面 ajax 成功回调里再调用它也不会生效
        if (IS_MOBILE) {
            try { pageWin.attachAdvertisment = function () {}; } catch (e) {}
            try { pageWin.DoubanAdSlots = []; } catch (e) {}
        }

        // 观察后续插入的广告节点 / 非主播放器媒体
        try {
            const observer = new MutationObserver((mutations) => {
                for (const m of mutations) {
                    for (const node of m.addedNodes) {
                        if (node.nodeType !== 1) continue;
                        if (isAdElement(node)) { try { node.remove(); } catch (e) {} continue; }
                        if (!node.querySelectorAll) continue;
                        if (node.querySelector('[id^="dale_movie_"]')) purgeAdNodes(node);
                        node.querySelectorAll('video, audio').forEach(muteIfNotMainMedia);
                    }
                }
                // 广告脚本若又把槽位写回来，顺手再锁一次
                if (Array.isArray(pageWin.DoubanAdSlots) && pageWin.DoubanAdSlots.length) neutralizeDoubanAds();
            });
            observer.observe(document.documentElement || document, { childList: true, subtree: true });
        } catch (e) {}

        // 捕获阶段监听 play：媒体事件不冒泡，但捕获能收到；非主播放器的 video/audio 立刻静音 + 暂停
        document.addEventListener('play', (e) => {
            const t = e.target;
            if (!t || (t.tagName !== 'VIDEO' && t.tagName !== 'AUDIO')) return;
            const main = getVideoElement();
            if (main && t === main) return;
            try { t.muted = true; t.pause(); } catch (err) {}
            console.log('已屏蔽非主播放器的媒体播放:', t.tagName, t.id || t.className || '');
        }, true);

        // 广告位样式兑底（尽早）
        GM_addStyle(`
            [id^="dale_movie_"],
            iframe[name^="dale_movie_"],
            iframe[src*="erebor.douban.com"] {
                display: none !important;
                visibility: hidden !important;
                width: 0 !important;
                height: 0 !important;
                pointer-events: none !important;
            }
        `);
    }

    // 初始化和配置播放器
    async function initializePlayer() {
        showScriptStatus('正在增强播放器...');

        // 等待视频元素加载
        const waitForPlayer = async () => {
            const maxAttempts = 10;

            // 寻找视频元素
            for (let attempts = 0; attempts < maxAttempts; attempts++) {
                const player = getVideoElement();

                if (player) {
                    console.log('找到视频元素:', player);
                    return player;
                }

                console.log(`等待视频元素... (${attempts + 1}/${maxAttempts})`);
                await new Promise(resolve => setTimeout(resolve, 1000));
            }

            throw new Error('未能找到视频元素');
        };

        try {
            // 等待播放器加载
            const player = await waitForPlayer();
            console.log('播放器准备完成');

            // 播放完成事件：只在开启「连续播放」时跳到下一个预告片。
            // 注意：旧版在这里之外的 pause 监听里 100ms 后无条件 play()，会在视频自然结束时
            // 把已结束的视频从头重播（连播跳转时旧页面还在重播、新页面已自动播放 -> 两个声音叠加），
            // 也会把空格 / K / 点击画面的暂停立刻顶回去。该自动恢复逻辑已整段删除，
            // 播放状态完全交给 video.js 和用户操作。
            player.addEventListener('ended', () => {
                console.log('视频播放完成');

                // v8.0：隐藏豆瓣 ended 后弹出的「其它预告片」推荐浮层（show_recommend 会显示 #player-cover）
                document.documentElement.classList.add('db-ended');

                // 兜底：结束时长按加速的临时倍速要还原（pause 事件通常已经先触发过一次）
                stopSpeedBoost();

                // 检查是否启用了连续播放：v7.1 起改为 3 秒倒计时浮层（可取消），到点再跳
                if (autoPlayNextVideo) {
                    requestAutoNext();
                }
            });

            // 添加双击全屏功能
            setupDoubleClickFullscreen(player);

            // 添加键盘快捷键控制
            setupKeyboardControls(player);

            // 添加连续播放控制UI
            addContinuousPlayControls();

            // v7.1 新功能：长按 2x、倍速记忆、音量记忆、画中画、复制直链、帮助面板、自动滚动
            initFeatures(player);

            // 输出播放器功能增强完成
            showScriptStatus('播放器增强完成');
            return player;

        } catch (error) {
            console.error('播放器初始化出错:', error);
            showScriptStatus('播放器初始化失败');
            throw error;
        }
    }

    // 全局变量，用于控制连续播放功能（v7.1：从 localStorage 读取上次的开关，首次访问默认仍为关）
    let autoPlayNextVideo = dbGet('dbtrailer.autonext') === '1';

    // 控制条内部 HTML（桌面版与手机版共用；元素 id 一致，共用同一套 init* 模块）
    function controlBarInnerHTML() {
        return `
            <div class="db-transport-row">
                <button type="button" id="db-play-btn" class="db-ctrl-btn" title="播放/暂停（空格）" aria-label="播放"></button>
                <span id="db-time" class="db-time" title="当前时间 / 总时长">--:-- / --:--</span>
                <div class="db-seek-wrap" id="db-seek-wrap">
                    <div class="db-seek-track">
                        <div class="db-seek-buffered" id="db-seek-buffered"></div>
                        <div class="db-seek-played" id="db-seek-played"></div>
                    </div>
                    <div class="db-seek-thumb" id="db-seek-thumb"></div>
                    <div class="db-seek-bubble" id="db-seek-bubble">00:00</div>
                    <input type="range" id="db-seek" class="db-range db-seek" min="0" max="1000" step="1" value="0" aria-label="播放进度" title="拖动跳转">
                </div>
                <div class="db-volume-group" id="db-volume-group">
                    <button type="button" id="db-mute-btn" class="db-ctrl-btn" title="静音/取消静音（M）" aria-label="静音"></button>
                    <input type="range" id="db-volume" class="db-range db-volume" min="0" max="100" step="1" value="100" aria-label="音量" title="音量">
                </div>
                <button type="button" id="db-fullscreen-btn" class="db-ctrl-btn db-fs-btn" title="全屏/退出全屏（F）" aria-label="全屏"></button>
            </div>
            <div class="db-secondary-row">
                <label class="db-continuous-play-label">
                    <input type="checkbox" id="db-continuous-play-toggle" ${autoPlayNextVideo ? 'checked' : ''}>
                    <span>连续播放</span>
                </label>
                <div class="db-actions" id="db-actions"></div>
            </div>
        `;
    }

    // 添加连续播放控制UI
    function addContinuousPlayControls() {
        // 检查是否已存在控制按钮
        if (document.getElementById('db-continuous-play-toggle')) {
            return;
        }

        // 创建控制条
        const controlsDiv = document.createElement('div');
        controlsDiv.className = 'db-player-controls db-control-bar';
        controlsDiv.id = 'db-control-bar';
        controlsDiv.innerHTML = controlBarInnerHTML();

        // 为控制区域添加样式
        GM_addStyle(`
            .db-player-controls {
                display: flex;
                align-items: center;
                justify-content: space-between;
                padding: 8px 12px;
                background: #f5f5f5;
                border-radius: 4px;
                margin: 10px 0;
                box-shadow: 0 1px 3px rgba(0,0,0,0.1);
                font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif;
            }

            .db-continuous-play-label {
                display: flex;
                align-items: center;
                cursor: pointer;
                user-select: none;
                font-size: 14px;
                color: #333;
            }

            .db-continuous-play-label input {
                margin-right: 6px;
            }

            .db-keyboard-tips {
                position: relative;
                display: flex;
                align-items: center;
            }

            .db-keyboard-icon {
                cursor: pointer;
                font-size: 16px;
                padding: 4px;
                border-radius: 4px;
                background: #eee;
                transition: all 0.2s ease;
            }

            .db-keyboard-icon:hover {
                background: #ddd;
            }

            .db-keyboard-tooltip {
                display: none;
                position: absolute;
                bottom: 100%;
                right: 0;
                width: 280px;
                background: white;
                border-radius: 4px;
                padding: 12px;
                box-shadow: 0 3px 12px rgba(0,0,0,0.15);
                font-size: 13px;
                line-height: 1.5;
                z-index: 1000;
                margin-bottom: 8px;
                border: 1px solid #eee;
            }

            .db-keyboard-tips:hover .db-keyboard-tooltip {
                display: block;
            }

            .db-keyboard-tooltip h4 {
                margin: 0 0 8px 0;
                font-size: 14px;
                color: #333;
            }

            .db-keyboard-tooltip ul {
                margin: 0;
                padding: 0 0 0 18px;
            }

            .db-keyboard-tooltip li {
                margin-bottom: 4px;
            }

            .db-keyboard-tooltip kbd {
                display: inline-block;
                padding: 2px 4px;
                background: #f0f0f0;
                border: 1px solid #ddd;
                border-radius: 3px;
                font-family: monospace;
                font-size: 11px;
                box-shadow: 0 1px 1px rgba(0,0,0,0.1);
            }
        `);

        // 在播放器下方插入控制区域
        const playerContainer = document.querySelector('#player');
        if (playerContainer) {
            playerContainer.parentNode.insertBefore(controlsDiv, playerContainer.nextSibling);

            // 添加事件监听，切换连续播放状态
            const toggleCheckbox = document.getElementById('db-continuous-play-toggle');
            if (toggleCheckbox) {
                toggleCheckbox.addEventListener('change', function() {
                    autoPlayNextVideo = this.checked;
                    dbSet('dbtrailer.autonext', autoPlayNextVideo ? '1' : '0');
                    showScriptStatus(autoPlayNextVideo ? '已开启连续播放' : '已关闭连续播放');
                    console.log('连续播放状态:', autoPlayNextVideo);
                    // 失焦：避免焦点留在 checkbox 上导致后续快捷键被 INPUT 守卫拦掉
                    this.blur();
                });
            }
        }
    }

    // 全屏目标：优先 .video-js 播放器容器（video.js 自带全屏按钮全屏的也是它），没有就用 #player；
    // v8.0 手机页：用 #db-mobile-player（包住 video + 控制条的 wrapper）
    function getFullscreenContainer(player) {
        if (player && player.closest) {
            const container = player.closest('.video-js') || player.closest('#player') || player.closest('#db-mobile-player');
            if (container) return container;
        }
        return document.querySelector('.video-js') || document.querySelector('#player') || document.querySelector('#db-mobile-player');
    }

    // v8.1：iPhone / iPad 的 WebKit 不给普通元素（div）全屏 API —— target.requestFullscreen 不存在，
    //   document.fullscreenElement 恒为 null，以前直接 return，所以点全屏按钮毫无反应。
    //   兜底：元素全屏不可用 / 被拒时，改用 <video> 自己的 webkitEnterFullscreen()（iOS 原生全屏播放器）。
    let nativeVideoFSControlsBackup = null;

    function isNativeVideoFullscreen() {
        const v = getVideoElement();
        if (!v) return false;
        return !!(v.webkitDisplayingFullscreen || v.webkitPresentationMode === 'fullscreen');
    }

    function isFullscreenActive() {
        return !!(document.fullscreenElement ||
            document.webkitFullscreenElement ||
            document.mozFullScreenElement ||
            document.msFullscreenElement ||
            isNativeVideoFullscreen());
    }

    function enterNativeVideoFullscreen() {
        const v = getVideoElement();
        if (!v || typeof v.webkitEnterFullscreen !== 'function') return false;
        try {
            // 部分 iOS 版本只有带 controls 的 video 才能进原生全屏；先临时加上，退出时还原
            if (!v.controls) {
                nativeVideoFSControlsBackup = false;
                v.controls = true;
            }
            v.webkitEnterFullscreen();
            return true;
        } catch (err) {
            if (nativeVideoFSControlsBackup === false) {
                try { v.controls = false; } catch (e) {}
                nativeVideoFSControlsBackup = null;
            }
            console.warn('video 原生全屏失败:', err);
            return false;
        }
    }

    // 原生全屏开始 / 结束时：还原 controls、同步全屏按钮图标
    function handleNativeVideoFullscreenChange() {
        if (!isNativeVideoFullscreen() && nativeVideoFSControlsBackup !== null) {
            const v = getVideoElement();
            if (v) { try { v.controls = nativeVideoFSControlsBackup; } catch (e) {} }
            nativeVideoFSControlsBackup = null;
        }
        updateFullscreenButton();
    }

    // 进入 / 退出全屏
    function toggleFullscreen(container) {
        if (!isFullscreenActive()) {
            // 进入全屏
            const target = container || getFullscreenContainer(getVideoElement());
            if (!target) return;
            const requestFullscreen = target.requestFullscreen ||
                target.webkitRequestFullscreen ||
                target.mozRequestFullScreen ||
                target.msRequestFullscreen;
            if (!requestFullscreen) {
                // iOS：没有元素级全屏 API → 走 video 原生全屏
                if (!enterNativeVideoFullscreen()) showHud('当前浏览器不支持全屏');
                return;
            }

            let result;
            try { result = requestFullscreen.call(target); } catch (err) { result = undefined; }
            if (result && typeof result.then === 'function') {
                result.then(() => showScriptStatus('进入全屏模式'))
                    .catch(err => {
                        // 标准 API 被拒（iOS WebKit / 内置浏览器常见）→ 退回 video 原生全屏
                        if (!enterNativeVideoFullscreen()) console.warn('进入全屏失败:', err);
                    });
            } else {
                showScriptStatus('进入全屏模式');
                // 旧 webkit 实现没有返回值、失败也不抛：稍后确认真的进了全屏，没进就退回原生全屏
                setTimeout(() => {
                    if (!isFullscreenActive()) enterNativeVideoFullscreen();
                }, 250);
            }
        } else {
            // 退出全屏：video 原生全屏用 video.webkitExitFullscreen()
            if (isNativeVideoFullscreen()) {
                const v = getVideoElement();
                if (v && typeof v.webkitExitFullscreen === 'function') {
                    try { v.webkitExitFullscreen(); return; } catch (err) { /* 继续走标准退出 */ }
                }
            }
            const exitFullscreen = document.exitFullscreen ||
                document.webkitExitFullscreen ||
                document.mozCancelFullScreen ||
                document.msExitFullscreen;
            if (!exitFullscreen) return;

            const result = exitFullscreen.call(document);
            if (result && typeof result.then === 'function') {
                result.then(() => showScriptStatus('退出全屏模式'))
                    .catch(err => console.warn('退出全屏失败:', err));
            } else {
                showScriptStatus('退出全屏模式');
            }
        }
    }

    // 设置画面双击（v7.5：按位置三分区，YouTube 习惯）
    //   左 1/3 → 快退 10 秒；右 1/3 → 快进 10 秒；中 1/3 → 全屏（F 键全屏不变）。
    //   只用原生 dblclick 这一套逻辑（旧版曾在 video 的 click 里手数双击次数又监听 dblclick，会双触发）。
    //   触屏双击在部分浏览器也会发 dblclick —— 按最近一次 pointerdown 的 pointerType 区分，触屏的 dblclick 直接忽略。
    let lastPointerType = 'mouse';
    document.addEventListener('pointerdown', (e) => {
        lastPointerType = e.pointerType || 'mouse';
    }, true);

    function setupDoubleClickFullscreen(player) {
        if (!player) return;

        const playerContainer = getFullscreenContainer(player);
        if (!playerContainer) return;

        playerContainer.addEventListener('dblclick', function(e) {
            // 双击控制栏（播放按钮 / 音量 / 进度条等）不处理，避免误触
            if (e.target && e.target.closest && e.target.closest('.vjs-control-bar')) {
                return;
            }
            // 双击我们自己的常驻控制条也不处理
            if (e.target && e.target.closest && e.target.closest('#db-control-bar')) {
                return;
            }

            e.preventDefault();
            e.stopPropagation();

            // 触屏双击：不分区 seek、也不切全屏，避免和滑动 / 长按打架
            if (lastPointerType === 'touch') return;

            const rect = playerContainer.getBoundingClientRect();
            if (!rect.width) {
                toggleFullscreen(playerContainer);
                return;
            }
            const ratio = (e.clientX - rect.left) / rect.width;
            if (ratio < 1 / 3) {
                if (seekRelative(-10) !== null) showHud('快退 10 秒');
            } else if (ratio > 2 / 3) {
                if (seekRelative(10) !== null) showHud('快进 10 秒');
            } else {
                toggleFullscreen(playerContainer);
            }
        });
    }

    // 设置键盘快捷键控制
    // 已实测页面自身没有 document 级 keydown 快捷键：video.js 6.2.5 只有按钮聚焦时的原生空格/回车
    // （Button.handleKeyPress 对 32/13 不做处理，靠 <button> 原生 click），这里对处理过的键统一
    // preventDefault，既阻止页面滚动，也阻止聚焦的播放按钮被原生空格再点一次导致双触发。
    function setupKeyboardControls(player) {
        if (!player) return;

        // 取当前 video 元素（页面若重建 video，旧引用会失效）
        const getPlayer = () => (player.isConnected ? player : getVideoElement());

        // 安全跳转：duration 还没加载好（NaN）时不能把 currentTime 设成 NaN
        const seekBy = (delta) => {
            const p = getPlayer();
            if (!p) return null;
            const duration = p.duration;
            const limit = Number.isFinite(duration) && duration > 0 ? duration : Infinity;
            const target = Math.min(Math.max(0, p.currentTime + delta), limit);
            if (!Number.isFinite(target)) return null;
            p.currentTime = target;
            return target;
        };

        document.addEventListener('keydown', function(e) {
            // 输入法组合中不处理
            if (e.isComposing) return;

            // 只有当焦点不在输入框中时才处理快捷键
            const target = e.target;
            if (target && (target.isContentEditable ||
                target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
                return;
            }

            // 防止特殊按键组合
            if (e.ctrlKey || e.altKey || e.metaKey) {
                return;
            }

            const p = getPlayer();
            if (!p) return;

            switch (e.code) {
                case 'Space': // 空格 - 播放/暂停
                case 'KeyK': // K - 播放/暂停
                    e.preventDefault();
                    if (e.repeat) return; // 按住不放不要来回切换
                    if (p.paused) {
                        p.play().catch(err => console.warn('播放失败:', err));
                        showScriptStatus('播放');
                    } else {
                        p.pause();
                        showScriptStatus('暂停');
                    }
                    break;

                case 'KeyF': // F - 全屏
                    e.preventDefault();
                    if (e.repeat) return;
                    toggleFullscreen(getFullscreenContainer(p));
                    break;

                case 'KeyM': // M - 静音
                    e.preventDefault();
                    if (e.repeat) return;
                    p.muted = !p.muted;
                    showScriptStatus(p.muted ? '已静音' : '已取消静音');
                    break;

                case 'ArrowLeft': // 左箭头 - 快退5秒
                    e.preventDefault();
                    if (seekBy(-5) !== null) showScriptStatus('快退5秒');
                    break;

                case 'ArrowRight': // 右箭头 - 快进5秒
                    e.preventDefault();
                    if (seekBy(5) !== null) showScriptStatus('快进5秒');
                    break;

                case 'KeyJ': // J - 快退10秒
                    e.preventDefault();
                    if (seekBy(-10) !== null) showScriptStatus('快退10秒');
                    break;

                case 'KeyL': // L - 快进10秒
                    e.preventDefault();
                    if (seekBy(10) !== null) showScriptStatus('快进10秒');
                    break;

                case 'Equal': // + 键 - 增加音量（静音时先解除静音）
                case 'NumpadAdd':
                    e.preventDefault();
                    if (p.muted) p.muted = false;
                    p.volume = Math.min(1, Math.round((p.volume + 0.1) * 100) / 100);
                    showHud(`🔊 ${Math.round(p.volume * 100)}%`);
                    break;

                case 'Minus': // - 键 - 减小音量（静音时先解除静音）
                case 'NumpadSubtract':
                    e.preventDefault();
                    if (p.muted) p.muted = false;
                    p.volume = Math.max(0, Math.round((p.volume - 0.1) * 100) / 100);
                    showHud(`🔊 ${Math.round(p.volume * 100)}%`);
                    break;

                case 'KeyN': // N - 播放下一个预告片
                    e.preventDefault();
                    if (e.repeat) return;
                    playNextVideo();
                    break;

                case 'KeyP': // P - 播放上一个预告片
                    e.preventDefault();
                    if (e.repeat) return;
                    playPreviousVideo();
                    break;

                // ---- v7.1 新增快捷键 ----
                case 'KeyI': // I - 画中画
                    e.preventDefault();
                    if (e.repeat) return;
                    togglePip();
                    break;

                case 'KeyC': // C - 复制当前预告片直链
                    e.preventDefault();
                    if (e.repeat) return;
                    copyDirectLink();
                    break;

                case 'BracketLeft': // [ - 倍速减一档
                    e.preventDefault();
                    stepRate(-1);
                    break;

                case 'BracketRight': // ] - 倍速加一档
                    e.preventDefault();
                    stepRate(1);
                    break;

                case 'Digit0': // 0 - 倍速重置 1.0x
                    e.preventDefault();
                    if (e.repeat) return;
                    resetRate();
                    break;

                case 'Slash': // ?（Shift + /）- 打开 / 关闭帮助面板
                    if (e.shiftKey || e.key === '?') {
                        e.preventDefault();
                        if (e.repeat) return;
                        toggleHelp();
                    }
                    break;

                case 'ShiftLeft': // Shift 按住 - 2 倍速加速，松开在 keyup 里恢复
                case 'ShiftRight':
                    if (e.repeat) return;
                    startSpeedBoost();
                    break;

                case 'Escape': // Esc - 关闭帮助面板 / 取消连播倒计时
                    if (closeTopLayer()) e.preventDefault();
                    break;
            }
        });

        // 松开 Shift：恢复用户倍速（长按加速）
        document.addEventListener('keyup', function(e) {
            if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
                stopSpeedBoost();
            }
        });
    }

    // v8.0：手机页 trailer 列表（section.trailers .photo-list li）—— 按 DOM 顺序展开所有 li
    function getMobileTrailerLis() {
        return Array.from(document.querySelectorAll('section.trailers .photo-list li'))
            .filter(li => li.querySelector('a[href*="/movie/trailer/"]'));
    }

    // 当前正在看的 trailer 对应的 li（桌面：li.sellect；手机：按 URL 里的 trailer id 匹配）
    function getCurrentTrailerLi() {
        if (IS_MOBILE) {
            const m = /\/trailer\/(\d+)/.exec(location.pathname);
            const id = m ? m[1] : null;
            if (!id) return null;
            const re = new RegExp('/movie/trailer/' + id + '(?:[/?#]|$)');
            return getMobileTrailerLis().find(li => {
                const a = li.querySelector('a[href*="/movie/trailer/"]');
                return a && re.test(a.getAttribute('href') || '');
            }) || null;
        }
        return document.querySelector('.video-list-col li.sellect');
    }

    // 取 li 里的 trailer id（桌面 a.pr-video / 手机 a[href*="/movie/trailer/"]）
    function getLiTrailerId(li) {
        if (!li) return null;
        const a = li.querySelector('a.pr-video') || li.querySelector('a[href*="/movie/trailer/"]');
        return trailerIdFromHref(a && a.getAttribute('href'));
    }

    // 取当前项相邻的预告片 li（dir: 1 下一个 / -1 上一个）；桌面跨列时取相邻列的开头/末尾
    function getAdjacentLi(dir) {
        if (IS_MOBILE) {
            const lis = getMobileTrailerLis();
            const i = lis.indexOf(getCurrentTrailerLi());
            if (i < 0) return null;
            return lis[i + dir] || null;
        }

        const currentVideo = document.querySelector('.video-list-col li.sellect');
        if (!currentVideo) return null;

        if (dir > 0) {
            let nextVideo = currentVideo.nextElementSibling;
            if (!nextVideo) {
                const currentCol = currentVideo.closest('.video-list-col');
                const nextCol = currentCol && currentCol.nextElementSibling;
                if (nextCol && nextCol.matches('.video-list-col')) {
                    nextVideo = nextCol.querySelector('li');
                }
            }
            return nextVideo || null;
        }

        let prevVideo = currentVideo.previousElementSibling;
        if (!prevVideo) {
            const currentCol = currentVideo.closest('.video-list-col');
            const prevCol = currentCol && currentCol.previousElementSibling;
            if (prevCol && prevCol.matches('.video-list-col')) {
                const videos = prevCol.querySelectorAll('li');
                prevVideo = videos[videos.length - 1];
            }
        }
        return prevVideo || null;
    }

    // li → { href, title, li }；没有链接时返回 null（v8.0：兼容手机页 a.title）
    function getNavTarget(li) {
        if (!li) return null;
        const videoLink = li.querySelector('a.pr-video') || li.querySelector('a.title[href]') || li.querySelector('a[href*="/movie/trailer/"]');
        if (!videoLink) return null;
        const href = videoLink.getAttribute('href');
        if (!href) return null;
        const strong = li.querySelector('strong');
        const titleAnchor = li.querySelector('a.title');
        const title = strong ? (strong.textContent || '').trim()
            : (titleAnchor ? ((titleAnchor.textContent || '').trim() || (titleAnchor.getAttribute('title') || '').trim()) : '');
        return { href, title, li };
    }

    // 播放下一个预告片
    function playNextVideo() {
        cancelCountdown();
        // 查找当前视频
        const currentVideo = getCurrentTrailerLi();
        if (!currentVideo) {
            console.log('未找到当前播放项');
            return;
        }

        const target = getNavTarget(getAdjacentLi(1));
        if (target) {
            console.log('播放下一个预告片:', target.href);
            showScriptStatus('正在播放下一个预告片');
            window.location.href = target.href;
        } else {
            console.log('已经是最后一个预告片');
            showHud('已是最后一个预告片');
        }
    }

    // 播放上一个预告片
    function playPreviousVideo() {
        cancelCountdown();
        // 查找当前视频
        const currentVideo = getCurrentTrailerLi();
        if (!currentVideo) {
            console.log('未找到当前播放项');
            return;
        }

        const target = getNavTarget(getAdjacentLi(-1));
        if (target) {
            console.log('播放上一个预告片:', target.href);
            showScriptStatus('正在播放上一个预告片');
            window.location.href = target.href;
        } else {
            console.log('已经是第一个预告片');
            showHud('已是第一个预告片');
        }
    }

    // 添加初始化样式
    function addLabelStyles() {
        const styleElement = document.createElement('style');
        styleElement.id = 'douban-video-label-styles';
        styleElement.innerHTML = `
            /* 模拟豆瓣原始标签样式 */
            .video-list-col li a.pr-video strong {
                display: block !important;
                visibility: visible !important;
                opacity: 1 !important;
                position: absolute !important;
                bottom: 0 !important;
                left: 0 !important;
                right: 0 !important;
                background-color: rgba(0, 0, 0, 0.7) !important;
                color: white !important;
                padding: 6px 8px !important;
                font-size: 12px !important;
                line-height: 1.4 !important;
                text-align: center !important;
                font-weight: normal !important;
                white-space: nowrap !important;
                overflow: hidden !important;
                text-overflow: ellipsis !important;
                border: none !important;
                margin: 0 !important;
                z-index: 999 !important;
            }

            /* 确保包含标题的链接有正确的定位 */
            .video-list-col li a.pr-video {
                position: relative !important;
                display: block !important;
                overflow: visible !important;
            }

            /* 调整视频列表项样式 */
            .video-list-col li {
                position: relative !important;
                margin-bottom: 10px !important;
            }

            /* 覆盖强制标签样式 */
            .db-video-title {
                position: absolute !important;
                bottom: 0 !important;
                left: 0 !important;
                right: 0 !important;
                background-color: rgba(0, 0, 0, 0.7) !important;
                color: white !important;
                padding: 6px 8px !important;
                font-size: 12px !important;
                line-height: 1.4 !important;
                text-align: center !important;
                white-space: nowrap !important;
                overflow: hidden !important;
                text-overflow: ellipsis !important;
                border: none !important;
                margin: 0 !important;
                z-index: 999 !important;
                font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif !important;
            }

            /* 调试指示器样式 */
            #db-script-status {
                position: fixed !important;
                bottom: 10px !important;
                right: 10px !important;
                background: rgba(0, 0, 0, 0.7) !important;
                color: white !important;
                padding: 5px 10px !important;
                border-radius: 4px !important;
                font-size: 12px !important;
                z-index: 9999999 !important;
                pointer-events: none !important;
                transition: opacity 0.5s !important;
                opacity: 0.7 !important;
            }
        `;
        document.head.appendChild(styleElement);
        console.log('已添加样式表');
    }

    // 状态提示：同一个 div 复用，重复调用时重置隐藏计时器（旧版每次新建 div、旧定时器还会把新提示提前隐藏）
    let statusHideTimer = null;
    let statusRemoveTimer = null;

    function showScriptStatus(message) {
        let statusDiv = document.getElementById('db-script-status');
        if (!statusDiv) {
            statusDiv = document.createElement('div');
            statusDiv.id = 'db-script-status';
            document.body.appendChild(statusDiv);
        }

        statusDiv.textContent = `豆瓣预告片增强: ${message}`;
        // CSS 里 #db-script-status 的 opacity 是 !important，这里要用 important 才能覆盖（渐隐才会生效）
        statusDiv.style.setProperty('opacity', '0.7', 'important');
        console.log(`脚本状态: ${message}`);

        // 自动隐藏（先清掉上一次的计时器）
        clearTimeout(statusHideTimer);
        clearTimeout(statusRemoveTimer);
        statusHideTimer = setTimeout(() => {
            statusDiv.style.setProperty('opacity', '0', 'important');
            statusRemoveTimer = setTimeout(() => {
                statusDiv.remove();
            }, 500);
        }, 3000);
    }

    // 标题样式（与 CSS 一致；只在第一次处理某个 strong 时写入一次，之后不再重复写）
    const TITLE_STYLE = {
        position: 'absolute',
        bottom: '0',
        left: '0',
        right: '0',
        backgroundColor: 'rgba(0, 0, 0, 0.7)',
        color: 'white',
        padding: '6px 8px',
        fontSize: '12px',
        lineHeight: '1.4',
        textAlign: 'center',
        fontWeight: 'normal',
        whiteSpace: 'nowrap',
        overflow: 'hidden',
        textOverflow: 'ellipsis',
        border: 'none',
        margin: '0',
        zIndex: '999'
    };

    // 已经写过样式的 strong 记在这里，避免反复写 style（旧版每秒重写 style，自己触发
    // MutationObserver(attributes) 又 setTimeout 200ms 调自己，形成死循环 + DOM 刷屏）
    const styledTitleElements = new WeakSet();

    // 直接模拟豆瓣原始样式为视频添加标题
    // 只在真的缺标题 / 缺样式时改 DOM，返回值是本次改动的元素个数（0 表示无事可做）
    function fixVideoTitles() {
        // 查找豆瓣原始预告片列表
        const videoItems = document.querySelectorAll('.video-list-col li a.pr-video');
        if (videoItems.length === 0) return 0;

        let changed = 0;
        videoItems.forEach((link, index) => {
            // 确保链接有相对定位
            if (link.style.position !== 'relative') {
                link.style.position = 'relative';
                changed++;
            }

            // 标题在 strong 标签里；没有就补一个
            let titleElem = link.querySelector('strong');
            if (!titleElem) {
                titleElem = document.createElement('strong');
                link.appendChild(titleElem);
                changed++;
            }

            const existTitle = (titleElem.textContent || '').trim();
            const title = existTitle || link.getAttribute('title') || `预告片 ${index + 1}`;
            if (titleElem.textContent !== title) {
                titleElem.textContent = title;
                changed++;
            }

            // 样式只在第一次处理时写一次
            if (!styledTitleElements.has(titleElem)) {
                titleElem.style.display = 'block';
                titleElem.style.visibility = 'visible';
                titleElem.style.opacity = '1';
                Object.assign(titleElem.style, TITLE_STYLE);
                styledTitleElements.add(titleElem);
                changed++;
            }
        });

        return changed;
    }

    // 设置标题修复的定期检查
    function setupTitleFixer() {
        // 立即执行一次
        fixVideoTitles();

        // 列表是服务端渲染的静态 DOM（翻页箭头只是移动 #video-list-wp），
        // 不再需要 setInterval(1s) 轮询；只监听列表内节点增删（childList），
        // 不监听 attributes，fixVideoTitles 也不再重写 style，所以不会自激。
        const list = document.getElementById('video-list');
        if (!list) return () => {};

        let timer = null;
        const schedule = () => {
            clearTimeout(timer);
            timer = setTimeout(() => {
                const changed = fixVideoTitles();
                if (changed) console.log(`标题修复: 更新 ${changed} 项`);
            }, 200);
        };

        const observer = new MutationObserver((mutations) => {
            const hasRelevantChanges = mutations.some(m => m.type === 'childList' &&
                (m.addedNodes.length || m.removedNodes.length));
            if (hasRelevantChanges) schedule();
        });

        // 开始观察列表节点变化
        observer.observe(list, {
            childList: true,
            subtree: true
        });

        // 返回清理函数
        return () => {
            clearTimeout(timer);
            observer.disconnect();
        };
    }

    // =========================================================================
    // v7.1 新功能（F1–F8）
    //   F1 长按 2x 加速 | F2 倍速控制+记忆 | F3 音量/静音记忆 | F4 连播记忆+倒计时
    //   F5 自动滚动到当前项 | F6 画中画 | F7 帮助面板 | F8 复制直链
    // =========================================================================

    // ---- localStorage 小工具（整页跳转之间靠它记忆；隐私模式不抛错）----
    function dbGet(key) {
        try { return localStorage.getItem(key); } catch (e) { return null; }
    }

    function dbSet(key, value) {
        try { localStorage.setItem(key, String(value)); } catch (e) { /* 忽略 */ }
    }

    // 快捷键的唯一数据源：帮助面板与 ⌨️ 悬浮提示都由它渲染
    const SHORTCUTS = [
        { group: '播放', items: [
            ['空格 / K', '播放 / 暂停'],
            ['F / 双击画面', '全屏'],
            ['Shift 长按 / 长按画面', '2x 加速（松开还原）'],
            ['M', '静音 / 取消静音']
        ] },
        { group: '跳转', items: [
            ['← / →', '快退 / 快进 5 秒'],
            ['J / L', '快退 / 快进 10 秒']
        ] },
        { group: '音量 / 倍速', items: [
            ['+ / -', '音量 + / - 10%'],
            ['[ / ]', '倍速 - / + 一档'],
            ['0', '倍速重置 1.0x']
        ] },
        { group: '列表 / 其他', items: [
            ['N / P', '下一个 / 上一个预告片'],
            ['I', '画中画'],
            ['C', '复制视频直链'],
            ['?', '打开 / 关闭本帮助'],
            ['Esc', '关闭浮层 / 取消连播倒计时']
        ] }
    ];

    // v8.1：手机版没有键盘。帮助面板改显示触屏手势与控制条说明，别给手机用户看一堆键盘快捷键
    const MOBILE_GESTURES = [
        { group: '画面手势', items: [
            ['轻点画面', '播放 / 暂停'],
            ['长按画面', '2x 加速（松开还原）'],
            ['左右滑动', '快进 / 快退'],
            ['上下滑动', '音量']
        ] },
        { group: '控制条', items: [
            ['播放', '播放 / 暂停（播完后再点 = 从头重播）'],
            ['进度条', '拖动跳转，松手生效'],
            ['1x', '切换倍速（1 → 1.25 → 1.5 → 2 → 0.75）'],
            ['连续播放', '播完后 3 秒自动播下一个预告片'],
            ['全屏', 'iPhone 用系统播放器全屏（支持的话直接进页面全屏）']
        ] }
    ];

    function shortcutListHtml(groups) {
        return (groups || SHORTCUTS).map(group => {
            const rows = group.items.map(([keys, desc]) => {
                const kbds = keys.split(' / ').map(k => `<kbd>${k}</kbd>`).join(' / ');
                return `<li><span class="db-sc-keys">${kbds}</span><span class="db-sc-desc">${desc}</span></li>`;
            }).join('');
            return `<div class="db-shortcut-group"><h4>${group.group}</h4><ul>${rows}</ul></div>`;
        }).join('');
    }

    // ---- 顶部居中 HUD（比右下角 showScriptStatus 更醒目；全屏时挂到全屏元素里）----
    let hudTimer = null;

    function overlayRoot() {
        return document.fullscreenElement || document.body;
    }

    function showHud(text, opts) {
        opts = opts || {};
        const sticky = !!opts.sticky;
        const ms = opts.ms || 1500;
        let hud = document.getElementById('db-hud');
        if (!hud) {
            hud = document.createElement('div');
            hud.id = 'db-hud';
        }
        const root = overlayRoot();
        if (hud.parentNode !== root) root.appendChild(hud);
        hud.textContent = text;
        hud.style.opacity = '1';
        clearTimeout(hudTimer);
        if (!sticky) {
            hudTimer = setTimeout(() => {
                const el = document.getElementById('db-hud');
                if (el) el.style.opacity = '0';
            }, ms);
        }
    }

    function hideHud() {
        clearTimeout(hudTimer);
        const hud = document.getElementById('db-hud');
        if (hud) hud.style.opacity = '0';
    }

    // ---- F2 倍速控制 + 记忆 ----
    const RATE_STEPS = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.5, 3];
    const RATE_CYCLE = [1, 1.25, 1.5, 2, 0.75];
    let userRate = 1;        // 用户设定倍速（被 localStorage 记住的那个）
    let boostActive = false; // 长按 2x 临时加速中
    let rateButton = null;
    let pipButton = null;
    let featuresInited = false;
    let featureStylesInstalled = false;

    function formatRate(r) {
        return (Math.round(r * 100) / 100) + 'x';
    }

    function nearestRate(v) {
        let best = 1;
        let bestDiff = Infinity;
        RATE_STEPS.forEach(step => {
            const d = Math.abs(step - v);
            if (d < bestDiff) { bestDiff = d; best = step; }
        });
        return best;
    }

    function loadSavedRate() {
        const raw = dbGet('dbtrailer.rate');
        if (raw === null) return 1;
        const v = Number(raw);
        if (!Number.isFinite(v) || v < 0.5 || v > 3) return 1;
        return nearestRate(v);
    }

    function updateRateButton() {
        if (!rateButton) return;
        rateButton.textContent = formatRate(userRate);
        rateButton.title = `当前倍速 ${formatRate(userRate)}（点击切换；[ / ] 调整，0 重置）`;
    }

    // 应用并记住用户倍速；announce === false 时不弹 HUD
    function applyRate(rate, announce) {
        userRate = rate;
        const p = getVideoElement();
        if (p) {
            try {
                p.defaultPlaybackRate = rate;
                p.playbackRate = rate;
            } catch (e) { /* 元数据未就绪时个别浏览器会抛，loadedmetadata 后会再应用一次 */ }
        }
        if (announce !== false) showHud(`倍速 ${formatRate(rate)}`);
        dbSet('dbtrailer.rate', String(rate));
        updateRateButton();
    }

    function stepRate(dir) {
        const idx = Math.max(0, RATE_STEPS.indexOf(nearestRate(userRate)));
        const nextIdx = Math.max(0, Math.min(RATE_STEPS.length - 1, idx + dir));
        const next = RATE_STEPS[nextIdx];
        if (next === userRate) {
            showHud(`倍速 ${formatRate(userRate)}（${dir > 0 ? '已是最快' : '已是最慢'}）`);
            return;
        }
        applyRate(next);
    }

    function resetRate() {
        applyRate(1);
    }

    function cycleRate() {
        const idx = RATE_CYCLE.indexOf(userRate);
        let next;
        if (idx >= 0) next = RATE_CYCLE[(idx + 1) % RATE_CYCLE.length];
        else next = RATE_CYCLE.find(v => v > userRate) || RATE_CYCLE[0];
        applyRate(next);
    }

    // ---- F1 长按 2x 加速（键盘 Shift / 鼠标-触屏长按画面）----
    function startSpeedBoost() {
        if (boostActive) return;
        const p = getVideoElement();
        if (!p || p.paused) return;
        boostActive = true;
        try { p.playbackRate = Math.max(2, userRate); } catch (e) {}
        showHud(`⏩ ${formatRate(p.playbackRate)}`, { sticky: true });
    }

    function stopSpeedBoost() {
        if (!boostActive) return;
        boostActive = false;
        const p = getVideoElement();
        if (p) {
            try { p.playbackRate = userRate; } catch (e) {}
        }
        hideHud();
    }

    function initSpeedBoostPointer(player) {
        // 画面手势：长按 ≥350ms = 临时 2x（鼠标 / 触屏）；v7.5 加触屏滑动：
        //   水平滑 = 拖动进度（整屏宽 ≈ 60 秒），垂直滑 = 音量（整屏高 ≈ 100%，上滑加下滑减）；
        //   位移 > 12px 取消长按判定改滑动；轻点（<12px）不拦，走原生点击。
        // 松手时吞掉紧跟的 click / mousedown（否则 video.js / 豆瓣会把手势当成单击暂停）
        const container = player.closest('#player') || document.getElementById('player') || player;
        if (!container) return;

        let pressTimer = null;
        let suppressClick = false;
        let suppressTimer = null;
        let touch = null; // 触屏手势状态：{ id, x0, y0, w, h, ct0, vol0, mode: null|'h'|'v', target }

        const canBoost = (e) => {
            if (e.pointerType !== 'touch' && e.button !== undefined && e.button !== 0) return false;
            const p = getVideoElement();
            if (!p || p.paused) return false;
            const t = e.target;
            if (t && t.closest && (t.closest('.vjs-control-bar') || t.closest('.vjs-big-btn'))) return false;
            return true;
        };

        const armSuppress = (ms) => {
            suppressClick = true;
            clearTimeout(suppressTimer);
            suppressTimer = setTimeout(() => { suppressClick = false; }, ms || 400);
        };

        const beginLongPress = () => {
            pressTimer = null;
            // 实测：豆瓣播放器在 mousedown 时就会把正在播放的视频暂停（不是 video.js 的 click）。
            // 长按成立时把它恢复并立刻进入 2x；松手由 endPress 恢复倍速、吞掉紧随的 click。
            const pNow = getVideoElement();
            if (!pNow) return;
            if (pNow.paused) {
                const pr = pNow.play();
                if (pr && pr.catch) pr.catch(() => {
                    // 恢复失败（极少数自动播放策略场景）：撤销加速状态
                    boostActive = false;
                    hideHud();
                });
            }
            boostActive = true;
            try { pNow.playbackRate = Math.max(2, userRate); } catch (err) {}
            showHud(`⏩ ${formatRate(pNow.playbackRate)}`, { sticky: true });
            suppressClick = true;
        };

        container.addEventListener('pointerdown', (e) => {
            if (e.pointerType === 'touch') {
                const p = getVideoElement();
                const t = e.target;
                if (!p || (t && t.closest && (t.closest('.vjs-control-bar') || t.closest('#db-control-bar')))) return;
                const rect = container.getBoundingClientRect();
                touch = {
                    id: e.pointerId,
                    x0: e.clientX, y0: e.clientY,
                    w: rect.width || 1, h: rect.height || 1,
                    ct0: p.currentTime,
                    vol0: p.volume,
                    mode: null,
                    target: null
                };
                if (canBoost(e)) {
                    clearTimeout(pressTimer);
                    pressTimer = setTimeout(beginLongPress, 350);
                }
                return;
            }
            if (!canBoost(e)) return;
            clearTimeout(pressTimer);
            pressTimer = setTimeout(beginLongPress, 350);
        });

        container.addEventListener('pointermove', (e) => {
            if (!touch || e.pointerId !== touch.id) return;
            const dx = e.clientX - touch.x0;
            const dy = e.clientY - touch.y0;
            if (!touch.mode) {
                if (Math.abs(dx) <= 12 && Math.abs(dy) <= 12) return;
                // 位移超过阈值：取消长按（若已进 2x 则先退出），判定滑动方向
                if (pressTimer) { clearTimeout(pressTimer); pressTimer = null; }
                if (boostActive) stopSpeedBoost();
                touch.mode = Math.abs(dx) >= Math.abs(dy) ? 'h' : 'v';
            }
            const p = getVideoElement();
            if (!p) return;
            if (touch.mode === 'h') {
                // 水平滑：整屏宽 ≈ 60 秒；HUD 实时显示目标时间，松手才提交
                const deltaSec = (dx / touch.w) * 60;
                const dur = Number.isFinite(p.duration) && p.duration > 0 ? p.duration : Infinity;
                const target = Math.min(Math.max(0, touch.ct0 + deltaSec), dur);
                touch.target = target;
                showHud(`${deltaSec < 0 ? '快退' : '快进'} ${fmtTime(target)}`, { sticky: true });
            } else {
                // 垂直滑：上滑加音量、下滑减音量；整屏高 ≈ 100%；静音时先解除静音
                const v = Math.min(1, Math.max(0, touch.vol0 + (-dy / touch.h)));
                if (p.muted) p.muted = false;
                p.volume = Math.round(v * 100) / 100;
                showHud(`音量 ${Math.round(v * 100)}%`, { sticky: true });
            }
        });

        const endPress = (e) => {
            if (pressTimer) {
                clearTimeout(pressTimer);
                pressTimer = null;
            }
            if (touch && (!e || e.pointerId === undefined || e.pointerId === touch.id)) {
                const t = touch;
                touch = null;
                if (t.mode === 'h') {
                    const p = getVideoElement();
                    if (p && t.target !== null && Number.isFinite(t.target)) {
                        try { p.currentTime = t.target; } catch (err) {}
                        showHud(`${t.target >= t.ct0 ? '快进' : '快退'}至 ${fmtTime(t.target)}`);
                    }
                    armSuppress(500);
                } else if (t.mode === 'v') {
                    const p = getVideoElement();
                    if (p) showHud(`音量 ${Math.round(p.volume * 100)}%`);
                    armSuppress(500);
                }
                // mode === null（轻点）：不拦截，原生 click 生效
            }
            if (boostActive) {
                stopSpeedBoost();
                armSuppress(400);
            }
        };
        container.addEventListener('pointerup', endPress);
        container.addEventListener('pointercancel', endPress);
        container.addEventListener('pointerleave', endPress);

        // 捕获阶段吞掉长按 / 滑动之后紧跟的 click 与 mousedown：
        //   video.js 的 handleTechClick_ 在目标/冒泡阶段；豆瓣的「点画面暂停」挂在 mousedown 上；
        //   触屏的兼容鼠标事件（mousedown → click）也会走这里
        document.addEventListener('mousedown', (e) => {
            if (!suppressClick) return;
            e.stopPropagation();
            e.preventDefault();
        }, true);
        document.addEventListener('click', (e) => {
            if (!suppressClick) return;
            suppressClick = false;
            clearTimeout(suppressTimer);
            e.stopPropagation();
            e.preventDefault();
        }, true);
    }

    function initSpeedControl(player) {
        userRate = loadSavedRate();
        applyRate(userRate, false);
        // loadedmetadata 之后再应用一次（video.js 初始化时可能把 playbackRate 重置回 1）
        player.addEventListener('loadedmetadata', () => {
            if (!boostActive) applyRate(userRate, false);
        });
        player.addEventListener('ratechange', () => {
            if (!boostActive) updateRateButton();
        });
        // 暂停 / 结束 / 失焦 / 切后台 时兜底恢复
        player.addEventListener('pause', stopSpeedBoost);
        window.addEventListener('blur', stopSpeedBoost);
        document.addEventListener('visibilitychange', () => {
            if (document.hidden) stopSpeedBoost();
        });
        initSpeedBoostPointer(player);
    }

    // ---- F3 音量 / 静音记忆 ----
    let audioSaveGuardUntil = 0; // 自动播放策略回退静音时，短时间内不回写用户偏好
    let autoplayFallbackActive = false; // 已因自动播放策略回退为静音播放，等用户首次交互后再恢复「有声」偏好

    function applySavedAudio(p) {
        if (!p) return;
        const rawVol = dbGet('dbtrailer.volume');
        if (rawVol !== null) {
            const v = Number(rawVol);
            if (Number.isFinite(v)) {
                const vol = Math.min(1, Math.max(0, Math.round(v * 100) / 100));
                if (Math.abs(p.volume - vol) > 0.001) p.volume = vol;
            }
        }
        // Chrome 策略：被浏览器拦下的自动播放回退成静音播放后，如果 JS 立刻取消静音，
        // 浏览器会把视频暂停。所以回退期间不在这里改 muted，等用户首次交互后（onFirstGesture）再恢复。
        const rawMuted = dbGet('dbtrailer.muted');
        if (!autoplayFallbackActive && (rawMuted === '1' || rawMuted === '0')) {
            const muted = rawMuted === '1';
            if (p.muted !== muted) p.muted = muted;
        }
    }

    function saveAudioPrefs(p) {
        if (!p || Date.now() < audioSaveGuardUntil) return;
        const vol = String(Math.round(p.volume * 100) / 100);
        if (dbGet('dbtrailer.volume') !== vol) dbSet('dbtrailer.volume', vol);
        const muted = p.muted ? '1' : '0';
        if (dbGet('dbtrailer.muted') !== muted) dbSet('dbtrailer.muted', muted);
    }

    // 用户第一次和页面交互：此时浏览器允许有声播放，恢复用户保存的静音偏好
    function onFirstGesture(e) {
        if (!autoplayFallbackActive) return;
        autoplayFallbackActive = false;
        document.removeEventListener('pointerdown', onFirstGesture, true);
        document.removeEventListener('keydown', onFirstGesture, true);
        // 音量类快捷键（M / + / -）自己会处理 muted，别抢在它前面改
        if (e && e.type === 'keydown' &&
            (e.code === 'KeyM' || e.code === 'Equal' || e.code === 'NumpadAdd' || e.code === 'Minus' || e.code === 'NumpadSubtract')) {
            return;
        }
        const p = getVideoElement();
        const rawMuted = dbGet('dbtrailer.muted');
        if (p && (rawMuted === '1' || rawMuted === '0')) {
            const muted = rawMuted === '1';
            if (p.muted !== muted) p.muted = muted;
        }
    }

    // 页面 video 自带 autoplay；用户偏好是「有声」但浏览器拦截时，回退静音播放并提示
    function ensureAutoplayFallback(p) {
        if (!p || !p.autoplay || !p.paused) return;
        let attempt;
        try { attempt = p.play(); } catch (e) { return; }
        if (!attempt || typeof attempt.catch !== 'function') return;
        attempt.catch(err => {
            if (err && err.name === 'NotAllowedError' && !p.muted) {
                autoplayFallbackActive = true;
                audioSaveGuardUntil = Date.now() + 800;
                p.muted = true;
                const retry = p.play();
                if (retry && retry.catch) retry.catch(() => {});
                showHud('浏览器限制有声自动播放，已静音开始（点一下页面恢复有声）');
            }
        });
    }

    function initAudioMemory(player) {
        applySavedAudio(player);
        player.addEventListener('loadedmetadata', () => applySavedAudio(player));
        player.addEventListener('volumechange', () => saveAudioPrefs(player));
        ensureAutoplayFallback(player);
        document.addEventListener('pointerdown', onFirstGesture, true);
        document.addEventListener('keydown', onFirstGesture, true);
    }

    // ---- F4 连播倒计时 + 到头 HUD ----
    let countdown = null; // { target, remaining, timer, el, textEl }

    function setCountdownText() {
        if (!countdown) return;
        const title = countdown.target.title || '下一个预告片';
        countdown.textEl.textContent = `${countdown.remaining} 秒后播放：${title}`;
    }

    function startCountdown(target) {
        cancelCountdown();
        if (isHelpOpen()) closeHelp();

        const el = document.createElement('div');
        el.id = 'db-countdown';
        el.className = 'db-overlay';
        el.innerHTML = `
            <div class="db-overlay-card db-countdown-card">
                <div class="db-countdown-title">连续播放</div>
                <div class="db-countdown-text"></div>
                <button type="button" class="db-countdown-cancel">取消（Esc）</button>
            </div>`;
        const textEl = el.querySelector('.db-countdown-text');
        el.querySelector('.db-countdown-cancel').addEventListener('click', () => {
            cancelCountdown();
            showHud('已取消连续播放');
        });

        countdown = { target, remaining: 3, timer: null, el, textEl };
        setCountdownText();
        overlayRoot().appendChild(el);
        countdown.timer = setInterval(() => {
            if (!countdown) return;
            if (document.hidden) return; // 切到别的标签页时暂停计时
            countdown.remaining -= 1;
            if (countdown.remaining <= 0) {
                const href = countdown.target.href;
                cancelCountdown();
                window.location.href = href;
                return;
            }
            setCountdownText();
        }, 1000);
    }

    function cancelCountdown() {
        if (!countdown) return;
        clearInterval(countdown.timer);
        if (countdown.el && countdown.el.parentNode) countdown.el.remove();
        countdown = null;
    }

    // ended 且开了连播时调用：有下一个 → 3 秒倒计时浮层；没有 → HUD 提示
    function requestAutoNext() {
        const target = getNavTarget(getAdjacentLi(1));
        if (!target) {
            console.log('已经是最后一个预告片');
            showHud('已是最后一个预告片');
            return;
        }
        startCountdown(target);
    }

    // ---- F5 自动滚动到当前项 ----
    function scrollCurrentIntoView(smooth) {
        const wrap = document.getElementById('video-list-wp');
        const cur = document.querySelector('.video-list-col li.sellect');
        if (!wrap || !cur) return;
        const wr = wrap.getBoundingClientRect();
        const cr = cur.getBoundingClientRect();
        if (!wr.width) return;
        const delta = (cr.left + cr.width / 2) - (wr.left + wr.width / 2);
        if (Math.abs(delta) < 2) return;
        const left = wrap.scrollLeft + delta;
        try {
            wrap.scrollTo({ left, behavior: smooth ? 'smooth' : 'auto' });
        } catch (e) {
            wrap.scrollLeft = left;
        }
    }

    function initAutoScroll() {
        // 首次直接定位（不闪动），图片加载/布局稳定后再平滑校正
        requestAnimationFrame(() => scrollCurrentIntoView(false));
        setTimeout(() => scrollCurrentIntoView(true), 300);
        setTimeout(() => scrollCurrentIntoView(true), 1000);
        window.addEventListener('load', () => scrollCurrentIntoView(false));
        document.querySelectorAll('#video-list img').forEach(img => {
            if (!img.complete) {
                img.addEventListener('load', () => scrollCurrentIntoView(false), { once: true });
            }
        });
    }

    // ---- F6 画中画 ----
    function pipAvailable(p) {
        return !!(document.pictureInPictureEnabled && p &&
            !p.disablePictureInPicture && typeof p.requestPictureInPicture === 'function');
    }

    async function togglePip() {
        const p = getVideoElement();
        if (!pipAvailable(p)) {
            showHud('当前浏览器不支持画中画');
            return;
        }
        try {
            if (document.pictureInPictureElement === p) {
                await document.exitPictureInPicture();
            } else {
                // Chrome：全屏中不能进 PiP，先退出全屏
                if (document.fullscreenElement) {
                    try { await document.exitFullscreen(); } catch (e) {}
                }
                await p.requestPictureInPicture();
            }
        } catch (err) {
            console.warn('画中画切换失败:', err);
            showHud('画中画不可用');
        }
    }

    function updatePipButton() {
        if (!pipButton) return;
        const p = getVideoElement();
        const active = !!(p && document.pictureInPictureElement === p);
        const label = active ? '退出画中画' : '画中画';
        if (pipButton.dataset.label !== label) {
            pipButton.dataset.label = label;
            pipButton.innerHTML = `${ICONS.pip}<span>${label}</span>`;
        }
    }

    function initPip(player) {
        if (!player) return;
        player.addEventListener('enterpictureinpicture', updatePipButton);
        player.addEventListener('leavepictureinpicture', updatePipButton);
    }

    // ---- F7 帮助面板 ? ----
    function isHelpOpen() {
        return !!document.getElementById('db-help-overlay');
    }

    function closeHelp() {
        const el = document.getElementById('db-help-overlay');
        if (el) el.remove();
    }

    function toggleHelp() {
        if (isHelpOpen()) {
            closeHelp();
            return;
        }
        const helpTitle = IS_MOBILE ? '手机操作' : '键盘快捷键';
        const overlay = document.createElement('div');
        overlay.id = 'db-help-overlay';
        overlay.className = 'db-overlay';
        overlay.innerHTML = `
            <div class="db-overlay-card db-help-card" role="dialog" aria-label="${helpTitle}">
                <button type="button" class="db-overlay-close" aria-label="关闭">×</button>
                <h3 class="db-help-title">${helpTitle}</h3>
                <div class="db-shortcut-grid">${shortcutListHtml(IS_MOBILE ? MOBILE_GESTURES : SHORTCUTS)}</div>
            </div>`;
        overlay.addEventListener('click', (e) => {
            const t = e.target;
            if (t === overlay || (t && t.closest && t.closest('.db-overlay-close'))) closeHelp();
        });
        overlayRoot().appendChild(overlay);
    }

    // Esc 用：先关最上层的浮层（帮助面板 > 连播倒计时）
    function closeTopLayer() {
        if (isHelpOpen()) {
            closeHelp();
            return true;
        }
        if (countdown) {
            cancelCountdown();
            showHud('已取消连续播放');
            return true;
        }
        return false;
    }

    // ---- F8 复制当前预告片直链 ----
    function getDirectSrc(p) {
        if (!p) return '';
        if (p.currentSrc) return p.currentSrc;
        const source = p.querySelector('source');
        return (source && source.src) || p.src || '';
    }

    function copyText(text) {
        const fallbackCopy = (t) => {
            try {
                if (typeof GM_setClipboard === 'function') {
                    GM_setClipboard(t, 'text');
                    return true;
                }
            } catch (e) { /* 继续尝试 execCommand */ }
            try {
                const ta = document.createElement('textarea');
                ta.value = t;
                ta.style.position = 'fixed';
                ta.style.opacity = '0';
                document.body.appendChild(ta);
                ta.select();
                const ok = document.execCommand('copy');
                ta.remove();
                return ok;
            } catch (e) {
                return false;
            }
        };

        return new Promise((resolve) => {
            if (navigator.clipboard && navigator.clipboard.writeText) {
                navigator.clipboard.writeText(text)
                    .then(() => resolve(true))
                    .catch(() => resolve(fallbackCopy(text)));
            } else {
                resolve(fallbackCopy(text));
            }
        });
    }

    function copyDirectLink() {
        const p = getVideoElement();
        const src = getDirectSrc(p);
        if (!src) {
            showHud('未获取到视频直链');
            return;
        }
        copyText(src).then(ok => {
            showHud(ok ? '已复制视频直链' : '复制失败，请手动复制');
        });
    }

    // ---- 控制栏按钮（.db-actions）----
    function initActions(player) {
        const bar = document.getElementById('db-actions');
        if (!bar || bar.childElementCount) return;

        // 倍速按钮：点击按档位循环
        rateButton = document.createElement('button');
        rateButton.type = 'button';
        rateButton.id = 'db-rate-btn';
        rateButton.className = 'db-action-btn';
        rateButton.addEventListener('click', (e) => {
            e.currentTarget.blur();
            cycleRate();
        });
        bar.appendChild(rateButton);
        updateRateButton();

        // 画中画按钮：浏览器不支持时不渲染
        if (pipAvailable(player)) {
            pipButton = document.createElement('button');
            pipButton.type = 'button';
            pipButton.id = 'db-pip-btn';
            pipButton.className = 'db-action-btn';
            pipButton.title = '画中画（I）';
            pipButton.setAttribute('aria-label', '画中画');
            pipButton.addEventListener('click', (e) => {
                e.currentTarget.blur();
                togglePip();
            });
            bar.appendChild(pipButton);
            updatePipButton();
        }

        // 复制直链按钮
        const copyBtn = document.createElement('button');
        copyBtn.type = 'button';
        copyBtn.id = 'db-copy-btn';
        copyBtn.className = 'db-action-btn';
        copyBtn.title = '复制视频直链（C）';
        copyBtn.setAttribute('aria-label', '复制视频直链');
        copyBtn.innerHTML = `${ICONS.copy}<span>复制直链</span>`;
        copyBtn.addEventListener('click', (e) => {
            e.currentTarget.blur();
            copyDirectLink();
        });
        bar.appendChild(copyBtn);

        // 帮助按钮
        const helpBtn = document.createElement('button');
        helpBtn.type = 'button';
        helpBtn.id = 'db-help-btn';
        helpBtn.className = 'db-action-btn';
        helpBtn.title = '快捷键帮助（?）';
        helpBtn.setAttribute('aria-label', '帮助');
        helpBtn.innerHTML = `${ICONS.help}<span>帮助</span>`;
        helpBtn.addEventListener('click', (e) => {
            e.currentTarget.blur();
            toggleHelp();
        });
        bar.appendChild(helpBtn);
    }

    // ---- 全屏切换时把浮层（HUD / 帮助 / 倒计时）搬到新的全屏根，否则全屏下不显示 ----
    function initOverlayFullscreenSync() {
        document.addEventListener('fullscreenchange', () => {
            const root = overlayRoot();
            ['db-hud', 'db-help-overlay', 'db-countdown'].forEach(id => {
                const el = document.getElementById(id);
                if (el && el.parentNode !== root) root.appendChild(el);
            });
        });
    }

    // ---- v7.1 功能样式（HUD / 浮层 / 按钮 / 帮助面板）----
    function installFeatureStyles() {
        if (featureStylesInstalled) return;
        featureStylesInstalled = true;
        GM_addStyle(`
            /* 顶部居中 HUD */
            #db-hud {
                position: fixed !important;
                left: 50% !important;
                top: 14% !important;
                transform: translateX(-50%) !important;
                background: #0b0c0e !important;
                color: #e8eaed !important;
                border: 1px solid #222 !important;
                padding: 7px 16px !important;
                border-radius: 999px !important;
                font-size: 15px !important;
                line-height: 1.4 !important;
                font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif !important;
                z-index: 2147483646 !important;
                pointer-events: none !important;
                opacity: 0;
                transition: opacity 0.2s ease !important;
                white-space: nowrap !important;
                box-shadow: 0 4px 16px rgba(0, 0, 0, 0.35) !important;
            }

            /* 模态浮层（帮助 / 连播倒计时） */
            .db-overlay {
                position: fixed !important;
                top: 0 !important;
                left: 0 !important;
                right: 0 !important;
                bottom: 0 !important;
                background: rgba(0, 0, 0, 0.55) !important;
                display: flex !important;
                align-items: center !important;
                justify-content: center !important;
                z-index: 2147483647 !important;
                font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif !important;
            }

            .db-overlay-card {
                position: relative !important;
                background: #fff !important;
                color: #222 !important;
                border-radius: 8px !important;
                padding: 20px 24px !important;
                box-shadow: 0 8px 30px rgba(0, 0, 0, 0.35) !important;
                max-width: 92vw !important;
                max-height: 86vh !important;
                overflow: auto !important;
                box-sizing: border-box !important;
                text-align: left !important;
            }

            /* 帮助面板 */
            .db-help-card {
                width: 640px !important;
            }

            .db-help-title {
                margin: 0 0 12px !important;
                padding: 0 !important;
                font-size: 18px !important;
                font-weight: bold !important;
                color: #222 !important;
            }

            .db-overlay-close {
                position: absolute !important;
                top: 8px !important;
                right: 12px !important;
                border: none !important;
                background: transparent !important;
                font-size: 26px !important;
                line-height: 1 !important;
                color: #888 !important;
                cursor: pointer !important;
                padding: 2px 6px !important;
            }

            .db-overlay-close:hover {
                color: #222 !important;
            }

            .db-shortcut-grid {
                display: grid !important;
                grid-template-columns: 1fr 1fr !important;
                gap: 4px 24px !important;
            }

            .db-shortcut-group h4 {
                margin: 10px 0 4px !important;
                font-size: 14px !important;
                color: #3377aa !important;
            }

            .db-shortcut-group ul {
                list-style: none !important;
                margin: 0 !important;
                padding: 0 !important;
            }

            .db-shortcut-group li {
                display: flex !important;
                align-items: baseline !important;
                gap: 8px !important;
                font-size: 13px !important;
                line-height: 1.9 !important;
                color: #333 !important;
            }

            .db-shortcut-group kbd {
                display: inline-block !important;
                padding: 1px 6px !important;
                background: #f0f0f0 !important;
                border: 1px solid #d5d5d5 !important;
                border-radius: 3px !important;
                font-family: monospace !important;
                font-size: 12px !important;
                color: #222 !important;
                box-shadow: 0 1px 1px rgba(0, 0, 0, 0.1) !important;
            }

            .db-sc-desc {
                color: #666 !important;
                font-size: 13px !important;
            }

            /* 连播倒计时：点透（pointer-events:none），不遮挡下方常驻控制条；卡片本身可点 */
            #db-countdown.db-overlay {
                background: rgba(0, 0, 0, 0.18) !important;
                pointer-events: none !important;
            }

            #db-countdown .db-countdown-card {
                pointer-events: auto !important;
            }

            .db-countdown-card {
                min-width: 320px !important;
                text-align: center !important;
            }

            .db-countdown-title {
                font-size: 13px !important;
                color: #888 !important;
                letter-spacing: 1px !important;
                margin-bottom: 6px !important;
            }

            .db-countdown-text {
                font-size: 17px !important;
                color: #222 !important;
                margin-bottom: 14px !important;
                line-height: 1.5 !important;
            }

            .db-countdown-cancel {
                border: 1px solid #ccc !important;
                background: #f6f6f6 !important;
                border-radius: 4px !important;
                padding: 6px 16px !important;
                font-size: 14px !important;
                cursor: pointer !important;
                color: #333 !important;
            }

            .db-countdown-cancel:hover {
                background: #eee !important;
            }

            /* 控制栏按钮 */
            .db-actions {
                display: flex !important;
                align-items: center !important;
                gap: 6px !important;
                flex-wrap: wrap !important;
                margin: 0 10px !important;
            }

            .db-action-btn {
                border: 1px solid #d0d0d0 !important;
                background: #fff !important;
                border-radius: 4px !important;
                padding: 4px 10px !important;
                font-size: 13px !important;
                line-height: 1.3 !important;
                color: #333 !important;
                cursor: pointer !important;
                font-family: inherit !important;
            }

            .db-action-btn:hover {
                background: #eaf2fa !important;
                border-color: #3377aa !important;
                color: #3377aa !important;
            }

            #db-rate-btn {
                min-width: 52px !important;
            }

            /* ⌨️ 悬浮提示：内容变多，加宽一点 */
            .db-keyboard-tooltip {
                width: 340px !important;
            }

            /* ===== v7.2 常驻控制条（#db-control-bar）· v7.4 与播放器一体卡片 ===== */
            .db-player-controls.db-control-bar {
                display: flex !important;
                flex-direction: column !important;
                align-items: stretch !important;
                justify-content: flex-start !important;
                gap: 6px !important;
                width: 100% !important;
                max-width: 1440px !important;
                margin: 0 auto !important;
                padding: 8px 14px 10px !important;
                background: #0b0c0e !important;
                color: #cfd2d6 !important;
                border: none !important;
                border-top: 1px solid #222 !important;
                border-radius: 0 0 8px 8px !important;
                box-sizing: border-box !important;
                box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15) !important;
                font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif !important;
            }

            .db-transport-row {
                display: flex !important;
                align-items: center !important;
                gap: 8px !important;
                flex-wrap: wrap !important;
                width: 100% !important;
            }

            .db-secondary-row {
                display: flex !important;
                align-items: center !important;
                justify-content: space-between !important;
                gap: 8px !important;
                flex-wrap: wrap !important;
                width: 100% !important;
                padding-top: 6px !important;
                border-top: 1px solid #1b1c20 !important;
            }

            .db-ctrl-btn {
                display: inline-flex !important;
                align-items: center !important;
                justify-content: center !important;
                min-width: 34px !important;
                height: 32px !important;
                padding: 0 8px !important;
                border: none !important;
                border-radius: 6px !important;
                background: transparent !important;
                color: #cfd2d6 !important;
                font-size: 13px !important;
                line-height: 1 !important;
                cursor: pointer !important;
                font-family: inherit !important;
                box-sizing: border-box !important;
                flex: 0 0 auto !important;
                transition: background 0.15s ease, color 0.15s ease, transform 0.15s ease !important;
            }

            .db-ctrl-btn:hover {
                background: rgba(255, 255, 255, 0.1) !important;
                color: #fff !important;
                transform: translateY(-1px) !important;
            }

            .db-ctrl-btn:active {
                background: rgba(255, 255, 255, 0.16) !important;
            }

            #db-play-btn {
                min-width: 44px !important;
                border-radius: 8px !important;
                background: #3377aa !important;
                border-color: transparent !important;
                color: #fff !important;
            }

            #db-play-btn:hover {
                background: #3b87c0 !important;
                border-color: transparent !important;
            }

            #db-play-btn:active {
                background: #2e6c9a !important;
            }

            #db-play-btn svg {
                display: block !important;
                pointer-events: none !important;
            }

            .db-time {
                flex: 0 0 auto !important;
                font-size: 12.5px !important;
                font-variant-numeric: tabular-nums !important;
                letter-spacing: 0.3px !important;
                color: #cfd2d6 !important;
                white-space: nowrap !important;
                min-width: 96px !important;
                text-align: center !important;
            }

            .db-range {
                accent-color: #4a9ad4 !important;
                cursor: pointer !important;
                height: 24px !important;
                margin: 0 !important;
                padding: 0 !important;
                background: transparent !important;
                box-sizing: border-box !important;
                min-width: 0 !important;
            }

            input.db-seek {
                flex: 1 1 200px !important;
                width: auto !important;
                min-width: 120px !important;
            }

            input.db-volume {
                flex: 0 0 90px !important;
                width: 90px !important;
            }

            /* 第二行：连续播放 + 右侧文字按钮组（轻量 ghost 样式） */
            .db-control-bar .db-continuous-play-label {
                display: inline-flex !important;
                align-items: center !important;
                gap: 6px !important;
                color: #cfd2d6 !important;
                font-size: 12.5px !important;
                cursor: pointer !important;
                user-select: none !important;
                flex: 0 0 auto !important;
            }

            .db-control-bar .db-continuous-play-label input {
                accent-color: #4a9ad4 !important;
                margin: 0 !important;
            }

            .db-control-bar .db-actions {
                display: flex !important;
                align-items: center !important;
                gap: 2px !important;
                flex-wrap: wrap !important;
                margin: 0 0 0 auto !important;
                justify-content: flex-end !important;
            }

            .db-control-bar .db-action-btn {
                display: inline-flex !important;
                align-items: center !important;
                gap: 4px !important;
                height: 26px !important;
                padding: 0 8px !important;
                border: none !important;
                border-radius: 6px !important;
                background: transparent !important;
                color: #cfd2d6 !important;
                font-size: 12px !important;
                line-height: 1 !important;
                cursor: pointer !important;
                font-family: inherit !important;
                box-sizing: border-box !important;
                transition: background 0.15s ease, color 0.15s ease, transform 0.15s ease !important;
            }

            .db-control-bar .db-action-btn svg {
                display: block !important;
                pointer-events: none !important;
                flex: 0 0 auto !important;
            }

            .db-control-bar .db-action-btn:hover {
                background: rgba(255, 255, 255, 0.1) !important;
                color: #fff !important;
                transform: translateY(-1px) !important;
            }

            .db-control-bar .db-action-btn:active {
                background: rgba(255, 255, 255, 0.16) !important;
            }

            #db-rate-btn {
                min-width: 44px !important;
                font-variant-numeric: tabular-nums !important;
            }

            /* v7.3：非全屏时隐藏 video.js 自带控制条（下方 #db-control-bar 已覆盖全部功能）；全屏时保留它 */
            .video-js:not(:fullscreen) .vjs-control-bar {
                display: none !important;
                visibility: hidden !important;
                opacity: 0 !important;
            }

            /* 窄屏：进度条独占一行，触控目标放大，第二行可换行 */
            @media (max-width: 768px) {
                .db-control-bar .db-ctrl-btn {
                    height: 40px !important;
                    min-width: 40px !important;
                }

                .db-control-bar input.db-seek {
                    flex: 1 1 100% !important;
                    order: 10 !important;
                    min-width: 0 !important;
                }

                .db-control-bar input.db-volume {
                    flex: 0 0 84px !important;
                    width: 84px !important;
                    min-width: 0 !important;
                }

                .db-control-bar .db-range {
                    height: 32px !important;
                }

                .db-control-bar .db-time {
                    min-width: 86px !important;
                }

                .db-control-bar .db-secondary-row {
                    justify-content: flex-start !important;
                }

                .db-control-bar .db-actions {
                    margin-left: 0 !important;
                    justify-content: flex-start !important;
                }

                .db-control-bar .db-action-btn {
                    height: 34px !important;
                }
            }

            /* ===== v7.5 手势 / 进度条气泡与缓冲 / 图标按钮 / 音量折叠 / 标题气泡 / 已看完 ===== */
            #player,
            #player .video-js {
                touch-action: none !important; /* 触屏滑动调进度/音量不被页面滚动抢走 */
            }

            /* 进度条（自绘 track + 透明原生 range 叠在上面负责交互） */
            .db-seek-wrap {
                position: relative !important;
                flex: 1 1 200px !important;
                min-width: 120px !important;
                height: 24px !important;
                display: flex !important;
                align-items: center !important;
                cursor: pointer !important;
            }

            .db-seek-track {
                position: absolute !important;
                left: 0 !important;
                right: 0 !important;
                top: 50% !important;
                transform: translateY(-50%) !important;
                height: 4px !important;
                border-radius: 2px !important;
                background: rgba(255, 255, 255, 0.16) !important;
                pointer-events: none !important;
                transition: height 0.15s ease !important;
            }

            .db-seek-buffered {
                position: absolute !important;
                left: 0 !important;
                top: 0 !important;
                bottom: 0 !important;
                width: 0%;
                background: rgba(255, 255, 255, 0.3) !important;
                border-radius: 2px !important;
            }

            .db-seek-played {
                position: absolute !important;
                left: 0 !important;
                top: 0 !important;
                bottom: 0 !important;
                width: 0%;
                background: #4a9ad4 !important;
                border-radius: 2px !important;
            }

            .db-seek-thumb {
                position: absolute !important;
                top: 50% !important;
                left: 0%;
                width: 10px !important;
                height: 10px !important;
                margin: -5px 0 0 -5px !important;
                border-radius: 50% !important;
                background: #fff !important;
                box-shadow: 0 1px 3px rgba(0, 0, 0, 0.45) !important;
                pointer-events: none !important;
                transform: scale(0.85) !important;
                transition: transform 0.15s ease !important;
                z-index: 2 !important;
            }

            .db-seek-wrap:hover .db-seek-track,
            .db-seek-wrap.seeking .db-seek-track {
                height: 6px !important;
            }

            .db-seek-wrap:hover .db-seek-thumb,
            .db-seek-wrap.seeking .db-seek-thumb {
                transform: scale(1.25) !important;
            }

            .db-seek-bubble {
                position: absolute !important;
                bottom: 22px !important;
                left: 0%;
                transform: translateX(-50%) !important;
                background: #0b0c0e !important;
                color: #e8eaed !important;
                border: 1px solid #222 !important;
                border-radius: 4px !important;
                padding: 2px 6px !important;
                font-size: 11px !important;
                font-variant-numeric: tabular-nums !important;
                white-space: nowrap !important;
                pointer-events: none !important;
                opacity: 0 !important;
                visibility: hidden !important;
                transition: opacity 0.12s ease !important;
                z-index: 6 !important;
            }

            .db-seek-bubble.show {
                opacity: 1 !important;
                visibility: visible !important;
            }

            input.db-seek {
                position: absolute !important;
                left: 0 !important;
                top: 0 !important;
                width: 100% !important;
                height: 100% !important;
                min-width: 0 !important;
                flex: none !important;
                margin: 0 !important;
                padding: 0 !important;
                opacity: 0 !important;
                cursor: pointer !important;
            }

            /* 窄屏：进度条 wrapper 独占一行（沿用之前 input 的规则） */
            @media (max-width: 768px) {
                .db-control-bar .db-seek-wrap {
                    flex: 1 1 100% !important;
                    order: 10 !important;
                    min-width: 0 !important;
                    height: 32px !important;
                }
            }

            /* 音量折叠：桌面（hover:hover + pointer:fine）默认收起，hover / focus-within 展开；触屏常驻 */
            .db-volume-group {
                display: flex !important;
                align-items: center !important;
                gap: 4px !important;
                flex: 0 0 auto !important;
            }

            @media (hover: hover) and (pointer: fine) {
                .db-volume-group input.db-volume {
                    opacity: 0 !important;
                    transform: scaleX(0) !important;
                    transform-origin: left center !important;
                    pointer-events: none !important;
                    transition: opacity 0.18s ease, transform 0.18s ease !important;
                }

                .db-volume-group:hover input.db-volume,
                .db-volume-group:focus-within input.db-volume {
                    opacity: 1 !important;
                    transform: scaleX(1) !important;
                    pointer-events: auto !important;
                }
            }

            /* 右下角状态提示与 HUD 同风格（胶囊 / 同底色 / 同边框） */
            #db-script-status {
                background: #0b0c0e !important;
                color: #e8eaed !important;
                border: 1px solid #222 !important;
                border-radius: 999px !important;
                padding: 5px 12px !important;
                font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif !important;
                box-shadow: 0 4px 12px rgba(0, 0, 0, 0.25) !important;
            }

            /* 缩略图列表：已看完（灰度 + ✓ 角标；踏用真实元素，不靠伪元素） */
            .video-list-col li.db-watched a.pr-video img {
                filter: grayscale(1) brightness(0.78) !important;
            }

            .db-watched-badge {
                position: absolute !important;
                top: 8px !important;
                left: 8px !important;
                width: 20px !important;
                height: 20px !important;
                display: flex !important;
                align-items: center !important;
                justify-content: center !important;
                background: rgba(51, 119, 170, 0.95) !important;
                color: #fff !important;
                font-size: 12px !important;
                font-weight: bold !important;
                line-height: 1 !important;
                border-radius: 50% !important;
                z-index: 9 !important;
                visibility: visible !important;
                opacity: 1 !important;
                pointer-events: none !important;
                box-shadow: 0 1px 3px rgba(0, 0, 0, 0.3) !important;
            }

            /* 缩略图 hover 完整标题气泡（fixed 悬浮层，不受列表 overflow 裁剪） */
            #db-title-tip {
                position: fixed !important;
                left: 0 !important;
                top: 0 !important;
                max-width: 320px !important;
                background: #0b0c0e !important;
                color: #f0f1f3 !important;
                border: 1px solid #222 !important;
                border-radius: 6px !important;
                padding: 6px 10px !important;
                font-size: 12px !important;
                line-height: 1.5 !important;
                font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif !important;
                white-space: normal !important;
                word-break: break-word !important;
                z-index: 2147483645 !important;
                pointer-events: none !important;
                opacity: 0 !important;
                visibility: hidden !important;
                transition: opacity 0.12s ease !important;
                box-shadow: 0 4px 14px rgba(0, 0, 0, 0.3) !important;
            }

            #db-title-tip.show {
                opacity: 1 !important;
                visibility: visible !important;
            }

            /* ===== v8.2 播放时自动隐藏控制条（收起后不占位；鼠标移上去/暂停/触摸时出现） ===== */
            #db-control-bar.db-bar-hidden,
            html.db-mobile #db-mobile-player #db-control-bar.db-bar-hidden {
                display: none !important;
            }
            /* 桌面：控制条收起时 #player 自己四角圆角并接回阴影（v7.4 的阴影在控制条上） */
            #player.db-bar-hidden {
                border-radius: 8px !important;
                box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15) !important;
            }
        `);
    }

    // =========================================================================
    // v7.2 常驻控制条：播放/暂停、时间、进度条、音量滑块、全屏
    //   元素由 addContinuousPlayControls 建好（#db-control-bar），initFeatures 里接上
    // =========================================================================
    const ICON_PLAY = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M8 5v14l11-7z"/></svg>';
    const ICON_PAUSE = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M6 5h4v14H6zm8 0h4v14h-4z"/></svg>';
    // v7.5：统一线性 SVG 图标集（viewBox 24 / stroke-width 2 / currentColor / 圆头）
    function svgWrap(inner, size) {
        return `<svg viewBox="0 0 24 24" width="${size || 18}" height="${size || 18}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;
    }
    const ICONS = {
        volume: svgWrap('<path d="M11 5 6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M18.5 5.5a9 9 0 0 1 0 13"/>'),
        mute: svgWrap('<path d="M11 5 6 9H3v6h3l5 4z"/><path d="m16 9 5 6M21 9l-5 6"/>'),
        fullscreen: svgWrap('<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>'),
        exitFullscreen: svgWrap('<path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/>'),
        pip: svgWrap('<rect x="3" y="5" width="18" height="14" rx="2"/><rect x="12" y="11" width="6" height="5" rx="1"/>', 14),
        copy: svgWrap('<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h8"/>', 14),
        help: svgWrap('<circle cx="12" cy="12" r="9"/><path d="M9.4 9.3a2.8 2.8 0 1 1 4.4 2.3c-.9.6-1.6 1.2-1.6 2.3"/><circle cx="12" cy="17.2" r=".7" fill="currentColor" stroke="none"/>', 14)
    };
    let seekDragging = false; // 进度条拖动中：timeupdate 不能把滑块拉回去

    function fmtTime(sec) {
        if (!Number.isFinite(sec) || sec < 0) return '--:--';
        const total = Math.floor(sec);
        const h = Math.floor(total / 3600);
        const m = Math.floor((total % 3600) / 60);
        const s = total % 60;
        const mm = String(m).padStart(2, '0');
        const ss = String(s).padStart(2, '0');
        return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
    }

    function updatePlayButton() {
        const btn = document.getElementById('db-play-btn');
        const p = getVideoElement();
        if (!btn || !p) return;
        const playing = !p.paused && !p.ended;
        if (btn.dataset.state !== (playing ? 'playing' : 'paused')) {
            btn.dataset.state = playing ? 'playing' : 'paused';
            btn.innerHTML = playing ? ICON_PAUSE : ICON_PLAY;
        }
        btn.title = playing ? '暂停（空格）' : '播放（空格）';
        btn.setAttribute('aria-label', playing ? '暂停' : '播放');
    }

    function updateTimeUI() {
        const p = getVideoElement();
        if (!p) return;
        const dur = p.duration;
        const timeEl = document.getElementById('db-time');
        const seek = document.getElementById('db-seek');
        // 拖动中：时间文本和滑块都不动（保留 input 事件里写的预览值），松手 commitSeek 后再恢复同步
        if (timeEl && !seekDragging) {
            const txt = `${fmtTime(p.currentTime)} / ${fmtTime(dur)}`;
            if (timeEl.textContent !== txt) timeEl.textContent = txt;
        }
        if (!seekDragging) {
            if (Number.isFinite(dur) && dur > 0) {
                const frac = Math.min(1, Math.max(0, p.currentTime / dur));
                if (seek) {
                    const v = String(Math.round(frac * 1000));
                    if (seek.value !== v) seek.value = v;
                }
                setSeekVisual(frac);
            } else {
                setSeekVisual(0);
            }
        }
    }

    function updateVolumeUI() {
        const p = getVideoElement();
        const muteBtn = document.getElementById('db-mute-btn');
        const vol = document.getElementById('db-volume');
        if (!p || !muteBtn || !vol) return;
        const v = String(Math.round(Math.min(1, Math.max(0, p.volume)) * 100));
        if (vol.value !== v) vol.value = v;
        const silent = p.muted || p.volume === 0;
        const iconKey = silent ? 'mute' : 'volume';
        if (muteBtn.dataset.icon !== iconKey) {
            muteBtn.dataset.icon = iconKey;
            muteBtn.innerHTML = ICONS[iconKey];
        }
        muteBtn.title = silent ? '取消静音（M）' : '静音（M）';
        muteBtn.setAttribute('aria-label', silent ? '取消静音' : '静音');
    }

    function updateFullscreenButton() {
        const btn = document.getElementById('db-fullscreen-btn');
        if (!btn) return;
        const fs = isFullscreenActive();
        const key = fs ? 'exitFullscreen' : 'fullscreen';
        if (btn.dataset.icon !== key) {
            btn.dataset.icon = key;
            btn.innerHTML = ICONS[key];
        }
        btn.title = fs ? '退出全屏（F）' : '全屏（F）';
        btn.setAttribute('aria-label', fs ? '退出全屏' : '全屏');
    }

    function initTransportBar(player) {
        const bar = document.getElementById('db-control-bar');
        if (!bar || bar.dataset.dbTransport === '1') return;
        bar.dataset.dbTransport = '1';

        const playBtn = document.getElementById('db-play-btn');
        const timeEl = document.getElementById('db-time');
        const seek = document.getElementById('db-seek');
        const muteBtn = document.getElementById('db-mute-btn');
        const vol = document.getElementById('db-volume');
        const fsBtn = document.getElementById('db-fullscreen-btn');

        // 1) 播放/暂停（ended 状态点它从头重播）
        playBtn.addEventListener('click', () => {
            const p = getVideoElement();
            playBtn.blur();
            if (!p) return;
            if (p.paused || p.ended) {
                if (p.ended) {
                    // 用户主动重播：取消还没到点的连播倒计时
                    cancelCountdown();
                    try { p.currentTime = 0; } catch (e) {}
                }
                p.play().catch(err => console.warn('播放失败:', err));
            } else {
                p.pause();
            }
        });

        // 2) 进度条：拖动中 seekDragging=true（timeupdate 不覆盖滑块），松手（change/pointerup）才提交 seek
        //    v7.5：hover 时间气泡 + 已缓冲段 + 自绘进度轨道（原生 range 透明叠在上面负责交互）
        const seekWrap = document.getElementById('db-seek-wrap');
        const seekBubble = document.getElementById('db-seek-bubble');

        const bubbleAt = (frac, text) => {
            if (!seekBubble) return;
            seekBubble.textContent = text;
            seekBubble.style.left = (Math.min(1, Math.max(0, frac)) * 100).toFixed(3) + '%';
            seekBubble.classList.add('show');
        };
        const hideBubble = () => {
            if (seekBubble) seekBubble.classList.remove('show');
        };

        const commitSeek = () => {
            const p = getVideoElement();
            if (p) {
                const dur = p.duration;
                if (Number.isFinite(dur) && dur > 0) {
                    const target = (Number(seek.value) / 1000) * dur;
                    if (Number.isFinite(target)) p.currentTime = Math.min(dur, Math.max(0, target));
                }
            }
            seekDragging = false;
            seek.blur();
            hideBubble();
            updateTimeUI();
        };
        seek.addEventListener('input', () => {
            const p = getVideoElement();
            if (!p) return;
            seekDragging = true;
            const dur = p.duration;
            const frac = Number(seek.value) / 1000;
            const target = Number.isFinite(dur) && dur > 0 ? frac * dur : NaN;
            if (timeEl) timeEl.textContent = `${fmtTime(target)} / ${fmtTime(dur)}`;
            setSeekVisual(frac);
            bubbleAt(frac, fmtTime(target));
        });
        seek.addEventListener('change', commitSeek);
        seek.addEventListener('pointerup', () => { if (seekDragging) commitSeek(); });
        seek.addEventListener('pointercancel', () => { seekDragging = false; hideBubble(); updateTimeUI(); });

        // hover 气泡：跟随鼠标，离开隐藏（拖动中不抢）
        if (seekWrap) {
            seekWrap.addEventListener('pointermove', (e) => {
                if (e.pointerType === 'touch' || seekDragging) return;
                const p = getVideoElement();
                if (!p) return;
                const r = seekWrap.getBoundingClientRect();
                if (!r.width) return;
                const frac = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
                const dur = p.duration;
                bubbleAt(frac, fmtTime(Number.isFinite(dur) && dur > 0 ? frac * dur : NaN));
            });
            seekWrap.addEventListener('pointerleave', () => {
                if (!seekDragging) hideBubble();
            });
        }

        // 3) 静音按钮
        muteBtn.addEventListener('click', () => {
            const p = getVideoElement();
            muteBtn.blur();
            if (!p) return;
            p.muted = !p.muted;
        });

        // 4) 音量滑块（静音时拖滑块 → 先解除静音）
        vol.addEventListener('input', () => {
            const p = getVideoElement();
            if (!p) return;
            if (p.muted) p.muted = false;
            p.volume = Math.min(1, Math.max(0, Number(vol.value) / 100));
            updateVolumeUI();
        });
        vol.addEventListener('change', () => vol.blur());

        // 5) 全屏按钮（复用 v7.0 的 toggleFullscreen）
        fsBtn.addEventListener('click', () => {
            fsBtn.blur();
            toggleFullscreen(getFullscreenContainer(getVideoElement()));
        });

        // 6) 状态同步
        const sync = () => {
            updatePlayButton();
            updateTimeUI();
            updateVolumeUI();
            updateBufferedUI();
        };
        ['play', 'playing', 'pause', 'ended', 'timeupdate', 'durationchange', 'progress',
            'loadedmetadata', 'seeked', 'emptied', 'volumechange', 'ratechange'].forEach(ev => {
            player.addEventListener(ev, sync);
        });
        // ended 后用户又点播放 / 按空格重播：取消还没到点的连播倒计时，别 3 秒后被强跳走
        player.addEventListener('play', () => { document.documentElement.classList.remove('db-ended'); if (countdown) cancelCountdown(); });
        ['fullscreenchange', 'webkitfullscreenchange'].forEach(ev => document.addEventListener(ev, updateFullscreenButton));
        // v8.1：iOS 原生 video 全屏（webkitEnterFullscreen）不会发 fullscreenchange，只发这两个事件
        ['webkitbeginfullscreen', 'webkitendfullscreen'].forEach(ev => player.addEventListener(ev, handleNativeVideoFullscreenChange));

        // 初始状态
        updatePlayButton();
        updateTimeUI();
        updateVolumeUI();
        updateBufferedUI();
        updateFullscreenButton();

        // v8.2：播放时自动隐藏控制条
        initBarAutoHide(player);
    }

    // =========================================================================
    // v8.2 播放时自动隐藏控制条
    //   播放中 2.5s 无操作 → 收起（display:none，不占位）；暂停/结束/鼠标移上来/触摸画面/按键 → 重新出现
    // =========================================================================
    let barHideTimer = null;
    let barHovering = false;
    let barLastShowAt = 0;

    function setBarHidden(hidden) {
        const bar = document.getElementById('db-control-bar');
        if (!bar) return;
        if (hidden) {
            if (barHovering) return; // 鼠标还在控制条上，不藏
            if (bar.contains(document.activeElement)) return; // 键盘焦点在控制条里，不藏
        }
        bar.classList.toggle('db-bar-hidden', !!hidden);
        // 桌面：#player 底部圆角/阴影跟着变（控制条收起时播放器自己当卡片）
        const pl = document.getElementById('player');
        if (pl) pl.classList.toggle('db-bar-hidden', !!hidden);
    }

    // v8.3：自动隐藏延时（Flywind：2.5s 太长，改 1s）
    const BAR_AUTO_HIDE_MS = 1000;

    function scheduleBarHide(ms) {
        clearTimeout(barHideTimer);
        const p = getVideoElement();
        if (!p || p.paused || p.ended) return; // 暂停 / 播完不隐藏
        if (barHovering) return;
        barHideTimer = setTimeout(() => {
            const pp = getVideoElement();
            if (!pp || pp.paused || pp.ended) return;
            setBarHidden(true);
        }, ms || BAR_AUTO_HIDE_MS);
    }

    function showBarTemporarily(ms) {
        setBarHidden(false);
        scheduleBarHide(ms || BAR_AUTO_HIDE_MS);
    }

    function initBarAutoHide(player) {
        const bar = document.getElementById('db-control-bar');
        if (!bar || bar.dataset.dbAutoHide === '1') return;
        bar.dataset.dbAutoHide = '1';

        const container = player.closest('#player') || player.closest('#db-mobile-player') || player;

        // 播放状态：开播 → 1s 后收起；暂停/播完 → 立即显示（不藏）
        player.addEventListener('play', () => { showBarTemporarily(BAR_AUTO_HIDE_MS); });
        player.addEventListener('playing', () => { scheduleBarHide(BAR_AUTO_HIDE_MS); });
        player.addEventListener('pause', () => { clearTimeout(barHideTimer); setBarHidden(false); });
        player.addEventListener('ended', () => { clearTimeout(barHideTimer); setBarHidden(false); });

        // 鼠标在画面区域移动 → 显示（节流，只在隐藏时调）
        container.addEventListener('pointermove', (e) => {
            if (e.pointerType === 'touch') return;
            const now = Date.now();
            if (now - barLastShowAt < 250) return;
            barLastShowAt = now;
            if (bar.classList.contains('db-bar-hidden')) showBarTemporarily(BAR_AUTO_HIDE_MS);
        });

        // 触屏：碰一下画面就显示（手机上轻点也会暂停 → 暂停后控制条就常显了）
        container.addEventListener('pointerdown', (e) => {
            if (e.pointerType !== 'touch') return;
            if (!bar.classList.contains('db-bar-hidden')) { scheduleBarHide(BAR_AUTO_HIDE_MS); return; }
            showBarTemporarily(BAR_AUTO_HIDE_MS);
        });

        // 鼠标悬停在控制条上：不藏；离开后重新计时
        bar.addEventListener('pointerenter', () => { barHovering = true; clearTimeout(barHideTimer); });
        bar.addEventListener('pointerleave', () => { barHovering = false; scheduleBarHide(BAR_AUTO_HIDE_MS); });
        // 键盘焦点进入控制条（Tab）→ 不藏
        bar.addEventListener('focusin', () => { clearTimeout(barHideTimer); setBarHidden(false); });
        bar.addEventListener('focusout', () => { scheduleBarHide(BAR_AUTO_HIDE_MS); });

        // 键盘快捷键操作时也把控制条叫出来（暂停态不会被 scheduleBarHide 隐藏）
        document.addEventListener('keydown', (e) => {
            if (e.ctrlKey || e.altKey || e.metaKey) return;
            showBarTemporarily(BAR_AUTO_HIDE_MS);
        });

        // 初始化时如果已经在播（autoplay）→ 1s 后收起
        scheduleBarHide(BAR_AUTO_HIDE_MS);
    }

    // =========================================================================
    // v7.5 辅助：手势 seek、进度条可视化（played/thumb/buffered）、已看完标记、标题气泡
    // =========================================================================
    function seekRelative(delta) {
        const p = getVideoElement();
        if (!p) return null;
        const d = p.duration;
        const limit = Number.isFinite(d) && d > 0 ? d : Infinity;
        const target = Math.min(Math.max(0, p.currentTime + delta), limit);
        if (!Number.isFinite(target)) return null;
        p.currentTime = target;
        return target;
    }

    function setSeekVisual(fraction) {
        const f = Math.min(1, Math.max(0, Number.isFinite(fraction) ? fraction : 0));
        const pct = (f * 100).toFixed(3) + '%';
        const played = document.getElementById('db-seek-played');
        const thumb = document.getElementById('db-seek-thumb');
        if (played) played.style.width = pct;
        if (thumb) thumb.style.left = pct;
    }

    function updateBufferedUI() {
        const p = getVideoElement();
        const el = document.getElementById('db-seek-buffered');
        if (!p || !el) return;
        const dur = p.duration;
        let frac = 0;
        if (Number.isFinite(dur) && dur > 0 && p.buffered && p.buffered.length) {
            const b = p.buffered;
            let end = 0;
            for (let i = 0; i < b.length; i++) {
                if (b.start(i) <= p.currentTime + 0.5 && b.end(i) >= p.currentTime) { end = b.end(i); break; }
            }
            if (!end) {
                for (let i = 0; i < b.length; i++) end = Math.max(end, b.end(i));
            }
            frac = Math.min(1, end / dur);
        }
        el.style.width = (frac * 100).toFixed(2) + '%';
    }

    // ---- 已看完标记：localStorage['dbtrailer.watched'] = JSON { trailerId: 1 } ----
    const WATCHED_KEY = 'dbtrailer.watched';
    let watchedMarkedCurrent = false;

    function getWatchedMap() {
        try {
            const j = JSON.parse(dbGet(WATCHED_KEY) || '{}');
            return (j && typeof j === 'object') ? j : {};
        } catch (e) {
            return {};
        }
    }

    function trailerIdFromHref(href) {
        const m = /\/trailer\/(\d+)/.exec(href || '');
        return m ? m[1] : null;
    }

    function applyWatchedMarks() {
        const map = getWatchedMap();
        const mark = (li) => {
            const id = getLiTrailerId(li);
            const on = !!(id && map[id]);
            li.classList.toggle('db-watched', on);
            // v8.0：✓ 角标用真实元素（手机页的伪元素会被页面样式盖掉，不可靠）
            let badge = li.querySelector('.db-watched-badge');
            if (on) {
                if (!badge) {
                    badge = document.createElement('span');
                    badge.className = 'db-watched-badge';
                    badge.textContent = '✓';
                    li.appendChild(badge);
                }
            } else if (badge) {
                badge.remove();
            }
        };
        if (IS_MOBILE) {
            getMobileTrailerLis().forEach(mark);
        } else {
            document.querySelectorAll('.video-list-col li').forEach(mark);
        }
    }

    function markCurrentWatched() {
        if (watchedMarkedCurrent) return;
        const cur = getCurrentTrailerLi();
        if (!cur) return;
        const id = getLiTrailerId(cur);
        if (!id) return;
        const map = getWatchedMap();
        if (!map[id]) {
            map[id] = 1;
            dbSet(WATCHED_KEY, JSON.stringify(map));
        }
        watchedMarkedCurrent = true;
        applyWatchedMarks();
    }

    function checkWatchedProgress() {
        const p = getVideoElement();
        if (!p) return;
        if (p.ended) { markCurrentWatched(); return; }
        if (Number.isFinite(p.duration) && p.duration > 0 && p.currentTime / p.duration >= 0.9) {
            markCurrentWatched();
        }
    }

    function initWatchedMarks() {
        if (IS_MOBILE) {
            const cur = getCurrentTrailerLi();
            if (cur) cur.classList.add('db-current');
        }
        applyWatchedMarks();
        const p = getVideoElement();
        if (p) {
            p.addEventListener('ended', checkWatchedProgress);
            p.addEventListener('timeupdate', checkWatchedProgress);
        }
    }

    // ---- 列表缩略图 hover 完整标题气泡（鼠标；触屏不显示）----
    function initTitleTooltip() {
        if (!window.matchMedia || !window.matchMedia('(hover: hover)').matches) return;
        const list = document.getElementById('video-list');
        if (!list || list.dataset.dbTitleTip === '1') return;
        list.dataset.dbTitleTip = '1';

        let tip = document.getElementById('db-title-tip');
        if (!tip) {
            tip = document.createElement('div');
            tip.id = 'db-title-tip';
            tip.className = 'db-title-tip';
            document.body.appendChild(tip);
        }

        const show = (li) => {
            const strong = li.querySelector('strong');
            const text = strong ? (strong.textContent || '').trim() : '';
            if (!text) return;
            tip.textContent = text;
            tip.classList.add('show');
            const r = li.getBoundingClientRect();
            const tr = tip.getBoundingClientRect();
            const cx = Math.min(Math.max(r.left + r.width / 2, tr.width / 2 + 8), window.innerWidth - tr.width / 2 - 8);
            let top = r.top - tr.height - 8;
            if (top < 4) top = r.bottom + 8;
            tip.style.left = Math.round(cx) + 'px';
            tip.style.top = Math.round(top) + 'px';
        };
        const hide = () => tip.classList.remove('show');

        list.addEventListener('pointerover', (e) => {
            if (e.pointerType === 'touch') return;
            const li = e.target && e.target.closest ? e.target.closest('.video-list-col li') : null;
            if (li) show(li);
        });
        list.addEventListener('pointerout', (e) => {
            const li = e.target && e.target.closest ? e.target.closest('.video-list-col li') : null;
            if (!li) return;
            if (e.relatedTarget && li.contains(e.relatedTarget)) return; // 在 li 内部移动不隐藏
            hide();
        });
        window.addEventListener('scroll', hide, true);
    }

    // ---- 所有 v7.1+ 功能的统一入口（initializePlayer 尾部调用一次）----
    function initFeatures(player) {
        if (featuresInited) return;
        featuresInited = true;

        installFeatureStyles();
        initSpeedControl(player);
        initAudioMemory(player);
        initActions(player);
        initPip(player);
        initAutoScroll();
        initOverlayFullscreenSync();
        initTransportBar(player);
        initWatchedMarks();
        initTitleTooltip();
    }

    // =========================================================================
    // v8.0 手机版（m.douban.com/movie/trailer/*）
    //   手机页 DOM 完全不同：<video class="video" controls> + section.trailers 列表，没有 #player / video.js
    //   策略：跳过桌面版全部样式/初始化；在 video 正下方插同款 #db-control-bar（复用共用模块），
    //         包一层 #db-mobile-player（包 video + 条，兼作全屏目标）；盖掉 attachAdvertisment 防播完换源广告
    // =========================================================================
    let mobileStylesInstalled = false;
    let mobileTrailerSrc = null;
    let mobileAdRestoreAt = 0;

    function installMobileStyles() {
        if (mobileStylesInstalled) return;
        mobileStylesInstalled = true;
        GM_addStyle(`
            /* ===== v8.0 手机版（html.db-mobile） ===== */
            html.db-mobile #db-mobile-player {
                position: relative !important;
                margin: 12px 0 10px !important;
                background: #0b0c0e !important;
                border-radius: 8px !important;
                overflow: hidden !important;
            }
            html.db-mobile #db-mobile-player > video {
                display: block !important;
                width: 100% !important;
                margin: 0 !important;
                background: #000 !important;
            }
            /* 触屏手势（滑动 seek / 音量、长按 2x）不被页面滚动抢走 */
            html.db-mobile #db-mobile-player,
            html.db-mobile #db-mobile-player > video {
                touch-action: none !important;
                -webkit-user-select: none !important;
                user-select: none !important;
                -webkit-touch-callout: none !important;
            }
            html.db-mobile #db-mobile-player .db-player-controls.db-control-bar {
                max-width: none !important;
                width: 100% !important;
                margin: 0 !important;
                border-radius: 0 !important;
                border: none !important;
                border-top: 1px solid #222 !important;
                box-shadow: none !important;
                padding: 2px 8px 4px !important;
                gap: 0 !important;
            }

            /* ===== v8.1 手机版两行控制条 =====
                 第一行：[播放] [时间] [————进度条————] [全屏]
                 第二行：[连续播放 开关]                 [1x] [画中画] [复制] [?]
               进度条不再独占一行；按钮 44px 高，手指好点。 */
            html.db-mobile #db-mobile-player .db-transport-row {
                flex-wrap: nowrap !important;
                gap: 2px !important;
            }
            html.db-mobile #db-mobile-player .db-transport-row .db-seek-wrap {
                flex: 1 1 0% !important;
                min-width: 0 !important;
                order: 0 !important;
                height: 44px !important;
            }
            /* 手机版去掉音量组：iOS 上 video.volume 只读，拖了也没用；音量用机身按键 / 上下滑手势 */
            html.db-mobile .db-control-bar .db-volume-group {
                display: none !important;
            }
            html.db-mobile #db-mobile-player .db-ctrl-btn {
                min-width: 44px !important;
                height: 44px !important;
                border-radius: 10px !important;
            }
            html.db-mobile #db-mobile-player #db-play-btn {
                min-width: 46px !important;
                border-radius: 12px !important;
            }
            html.db-mobile #db-mobile-player .db-time {
                min-width: 0 !important;
                padding: 0 2px !important;
                font-size: 13px !important;
                letter-spacing: 0 !important;
            }
            /* 进度条：手指好按 —— 轨道加粗、滑块加大 */
            html.db-mobile #db-mobile-player .db-seek-track {
                height: 6px !important;
                border-radius: 3px !important;
            }
            html.db-mobile #db-mobile-player .db-seek-thumb {
                width: 14px !important;
                height: 14px !important;
                margin: -7px 0 0 -7px !important;
                transform: none !important;
                box-shadow: 0 1px 4px rgba(0, 0, 0, 0.5) !important;
            }
            html.db-mobile #db-mobile-player .db-seek-bubble {
                bottom: 28px !important;
            }

            /* 第二行：连续播放做成开关（隐藏原生 checkbox，用 span 的伪元素画）；动作按钮只留图标 */
            html.db-mobile #db-mobile-player .db-secondary-row {
                min-height: 40px !important;
                padding-top: 0 !important;
                gap: 2px !important;
                border-top: 1px solid #1b1c20 !important;
            }
            html.db-mobile .db-control-bar .db-continuous-play-label {
                position: relative !important;
                height: 40px !important;
                padding-right: 6px !important;
                font-size: 13px !important;
            }
            html.db-mobile .db-control-bar .db-continuous-play-label input {
                position: absolute !important;
                width: 1px !important;
                height: 1px !important;
                margin: 0 !important;
                opacity: 0 !important;
                pointer-events: none !important;
            }
            html.db-mobile .db-control-bar .db-continuous-play-label span {
                position: relative !important;
                display: inline-flex !important;
                align-items: center !important;
                height: 40px !important;
                padding-left: 42px !important;
                line-height: 1 !important;
            }
            html.db-mobile .db-control-bar .db-continuous-play-label span::before {
                content: "" !important;
                position: absolute !important;
                left: 0 !important;
                top: 50% !important;
                width: 34px !important;
                height: 20px !important;
                margin-top: -10px !important;
                border-radius: 10px !important;
                background: #3a3f46 !important;
                transition: background 0.15s ease !important;
            }
            html.db-mobile .db-control-bar .db-continuous-play-label span::after {
                content: "" !important;
                position: absolute !important;
                left: 2px !important;
                top: 50% !important;
                width: 16px !important;
                height: 16px !important;
                margin-top: -8px !important;
                border-radius: 50% !important;
                background: #fff !important;
                box-shadow: 0 1px 2px rgba(0, 0, 0, 0.45) !important;
                transition: transform 0.15s ease !important;
            }
            html.db-mobile .db-control-bar .db-continuous-play-label input:checked + span::before {
                background: #3377aa !important;
            }
            html.db-mobile .db-control-bar .db-continuous-play-label input:checked + span::after {
                transform: translateX(14px) !important;
            }
            html.db-mobile #db-mobile-player .db-actions {
                margin: 0 0 0 auto !important;
                gap: 0 !important;
            }
            html.db-mobile #db-mobile-player .db-action-btn {
                height: 40px !important;
                min-width: 40px !important;
                padding: 0 8px !important;
                justify-content: center !important;
                font-size: 13px !important;
            }
            html.db-mobile #db-mobile-player .db-action-btn span {
                display: none !important;
            }
            html.db-mobile #db-mobile-player .db-action-btn svg {
                width: 18px !important;
                height: 18px !important;
            }
            html.db-mobile #db-mobile-player #db-rate-btn {
                min-width: 44px !important;
            }
            /* 手机窄屏：HUD 不溢出 */
            html.db-mobile #db-hud {
                max-width: 90vw !important;
                white-space: normal !important;
                text-align: center !important;
                font-size: 13px !important;
                padding: 6px 12px !important;
            }
            html.db-mobile #db-script-status {
                max-width: 80vw !important;
                font-size: 11px !important;
            }
            /* 全屏：wrapper 进全屏，video 占满剩余高度，控制条贴底 */
            html.db-mobile #db-mobile-player:fullscreen {
                display: flex !important;
                flex-direction: column !important;
                justify-content: center !important;
                width: 100vw !important;
                height: 100vh !important;
                margin: 0 !important;
                border-radius: 0 !important;
            }
            html.db-mobile #db-mobile-player:fullscreen > video {
                flex: 1 1 auto !important;
                min-height: 0 !important;
                height: auto !important;
                object-fit: contain !important;
            }
            html.db-mobile #db-mobile-player:fullscreen .db-player-controls.db-control-bar {
                flex: 0 0 auto !important;
            }
            /* 手机列表：当前项高亮 + 已看完灰度 + ✓ */
            html.db-mobile section.trailers .photo-list li {
                position: relative !important;
            }
            html.db-mobile section.trailers .photo-list li.db-current a.title {
                color: #37a !important;
                font-weight: bold !important;
            }
            html.db-mobile section.trailers .photo-list li.db-current a.video {
                box-shadow: 0 0 0 2px #37a !important;
            }
            html.db-mobile section.trailers .photo-list li.db-watched a.video {
                filter: grayscale(1) brightness(0.8) !important;
            }
        `);
    }

    function buildMobilePlayer(video) {
        if (document.getElementById('db-mobile-player')) return;
        const wrap = document.createElement('div');
        wrap.id = 'db-mobile-player';
        video.parentNode.insertBefore(wrap, video);
        wrap.appendChild(video);

        const bar = document.createElement('div');
        bar.className = 'db-player-controls db-control-bar';
        bar.id = 'db-control-bar';
        bar.innerHTML = controlBarInnerHTML();
        wrap.appendChild(bar);

        // 连续播放 checkbox（桌面版在 addContinuousPlayControls 里接的 change；手机版单独接）
        const toggleCheckbox = document.getElementById('db-continuous-play-toggle');
        if (toggleCheckbox) {
            toggleCheckbox.addEventListener('change', function() {
                autoPlayNextVideo = this.checked;
                dbSet('dbtrailer.autonext', autoPlayNextVideo ? '1' : '0');
                showHud(autoPlayNextVideo ? '已开启连续播放' : '已关闭连续播放');
                this.blur();
            });
        }
    }

    function initMobileTapToggle(video) {
        // 隐藏原生 controls 后：轻点画面 = 播放/暂停（滑动/长按会被 initSpeedBoostPointer 的 click 抑制吞掉）
        video.addEventListener('click', () => {
            const p = getVideoElement();
            if (!p) return;
            if (p.paused || p.ended) {
                if (p.ended) {
                    cancelCountdown();
                    try { p.currentTime = 0; } catch (e) {}
                }
                p.play().catch(err => console.warn('播放失败:', err));
            } else {
                p.pause();
            }
        });
    }

    function initMobileAdGuard(video) {
        // 兑底：inline script 的「播完换 source 放广告」可能已经挂上（attachAdvertisment 在我们之前就调用过）
        //   → 一旦发现 video 的 source/currentSrc 不再是原始预告片地址，暂停并还原
        const s = video.querySelector('source');
        mobileTrailerSrc = (s && s.src) || video.currentSrc || '';
        let restoring = false;
        const check = () => {
            if (restoring || !mobileTrailerSrc) return;
            const cur = video.currentSrc || (video.querySelector('source') && video.querySelector('source').src) || '';
            if (!cur || cur === mobileTrailerSrc) return;
            restoring = true;
            try { video.pause(); } catch (e) {}
            try {
                video.querySelectorAll('source').forEach(x => x.remove());
                const ns = document.createElement('source');
                ns.setAttribute('src', mobileTrailerSrc);
                ns.setAttribute('type', 'video/mp4');
                video.appendChild(ns);
                video.load();
            } catch (e) {}
            mobileAdRestoreAt = Date.now();
            console.log('已拦截手机页换源广告:', cur.slice(0, 90));
            setTimeout(() => { restoring = false; }, 500);
        };
        ['loadstart', 'emptied', 'loadedmetadata', 'durationchange'].forEach(ev => video.addEventListener(ev, check));
        // 还原后 600ms 内若被广告处理器 play()，再按掉一次
        video.addEventListener('play', () => {
            if (mobileAdRestoreAt && Date.now() - mobileAdRestoreAt < 600) {
                try { video.pause(); } catch (e) {}
            }
        }, true);
        try {
            new MutationObserver(check).observe(video, { childList: true });
        } catch (e) {}
    }

    function initMobileAspect(video) {
        // v8.1：按视频真实宽高比调整画面高度（16:9 的盒子里放 2.39:1 宽银幕预告会留两条大黑边）
        const fit = () => {
            const w = video.videoWidth, h = video.videoHeight;
            if (!w || !h) return;
            const ratio = w / h;
            // 只对宽屏预告生效（1.2–2.6）；竖屏 / 异常比例保持原样，免得画面被拉太高
            if (ratio >= 1.2 && ratio <= 2.6) {
                video.style.setProperty('aspect-ratio', `${w} / ${h}`, 'important');
            }
        };
        video.addEventListener('loadedmetadata', fit);
        fit();
    }

    function initializeMobile() {
        console.log('开始初始化手机版播放器增强...');
        applyPageClass();
        neutralizeDoubanAds();
        purgeAdNodes(document);

        const findVideo = () => document.querySelector('video.video, video');
        const boot = (video) => {
            if (featuresInited) return;
            featuresInited = true;

            installFeatureStyles();
            installMobileStyles();

            buildMobilePlayer(video);
            // 原生 controls 关掉：控制权交给我们的常驻控制条 + 手势（轻点画面仍可播放/暂停）
            try { video.controls = false; video.removeAttribute('controls'); } catch (e) {}

            initMobileAdGuard(video);

            initSpeedControl(video);
            initAudioMemory(video);
            initActions(video);
            initPip(video);
            initOverlayFullscreenSync();
            initTransportBar(video);
            initWatchedMarks();
            initMobileTapToggle(video);
            initMobileAspect(video);

            // 播完：兑底停掉长按加速；连播开着 → 3 秒倒计时跳下一个
            video.addEventListener('ended', () => {
                stopSpeedBoost();
                if (autoPlayNextVideo) requestAutoNext();
            });
        };

        const v = findVideo();
        if (v) { boot(v); return; }
        const mo = new MutationObserver(() => {
            const v2 = findVideo();
            if (v2) { try { mo.disconnect(); } catch (e) {} boot(v2); }
        });
        try { mo.observe(document.documentElement || document, { childList: true, subtree: true }); } catch (e) {}
        setTimeout(() => {
            try { mo.disconnect(); } catch (e) {}
            const v3 = findVideo();
            if (v3) boot(v3);
        }, 3000);
    }

    // 初始化函数
    function initialize() {
        console.log('开始初始化播放器增强脚本...');
        applyPageClass();

        // v7.3：广告槽位再锁一次（脚本若在 inline script 之前跑过，这里兑底）+ 清掉已插入的广告节点
        neutralizeDoubanAds();
        purgeAdNodes(document);

        // 添加样式
        addLabelStyles();

        // 显示状态
        showScriptStatus('脚本已启动');

        // 标题修复不依赖播放器，先跑起来
        setupTitleFixer();

        // 初始化播放器
        initializePlayer().then(() => {
            console.log('播放器初始化成功');
        }).catch(error => {
            console.error('播放器初始化失败:', error);
        });
    }

    // v7.3：广告屏蔽尽早启动（document-end 时 inline script 已写好槽位，ad.release.js 异步还没跑）
    setupAdBlock();

    // 立即执行脚本（手机版走独立初始化流程）
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', IS_MOBILE ? initializeMobile : initialize);
    } else {
        (IS_MOBILE ? initializeMobile : initialize)();
    }
})();
