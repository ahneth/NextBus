// Utility: Bilingual English / Traditional Chinese (HK)
function getDisplayName(en, zh) {
    const lang = appState.lang;
    const validEn = en || '';
    const validZh = zh || '';

    if (lang === 'en') return validEn || validZh;
    if (lang === 'zh') return validZh || validEn;

    if (validEn && validZh && validEn !== validZh) return `${validEn} / ${validZh}`;
    return validEn || validZh;
}

function setLanguage(lang) {
    if (appState.lang === lang) return;
    appState.lang = lang;
    localStorage.setItem('hkBusLang', appState.lang);
    applyTranslations();
}

function applyTranslations() {
    document.getElementById('btnLangEn').classList.toggle('active', appState.lang === 'en');
    document.getElementById('btnLangZh').classList.toggle('active', appState.lang === 'zh');

    document.getElementById('txtAppTitle').innerText = getDisplayName('Next Bus HK', '巴士實時到站');
    document.getElementById('routeInput').placeholder = getDisplayName('Route (e.g. 298X)', '路線 (例如 298X)');
    document.getElementById('btnSearch').innerText = getDisplayName('Search', '搜尋');
    document.getElementById('txtFavorites').innerText = getDisplayName('Favorites', '常用路線');
    document.getElementById('txtSearchArrivals').innerText = getDisplayName('Arrival Times', '預計抵達時間');

    const toggleBtn = document.getElementById('toggleSearchBtn');
    toggleBtn.innerText = appState.searchOpen
        ? getDisplayName('Close', '收起')
        : getDisplayName('+ Route', '+ 路線');

    document.getElementById('btnExpandAll').innerText = getDisplayName('Expand All', '全部展開');
    document.getElementById('btnCollapseAll').innerText = getDisplayName('Collapse All', '全部收起');

    const editBtn = document.getElementById('btnEditFavs');
    editBtn.innerText = appState.editFavoritesMode
        ? getDisplayName('Done', '完成')
        : getDisplayName('Edit', '編輯');

    document.getElementById('btnCancelModify').innerText = getDisplayName('Cancel', '取消');

    // Bottom tabs & Find Route controls
    document.getElementById('txtTabEta').innerText = getDisplayName('ETA', '實時到站');
    document.getElementById('txtTabFind').innerText = getDisplayName('Find Route', '尋找路線');
    document.getElementById('txtLocate').innerText = appState.find.isLocating
        ? getDisplayName('Locating...', '定位中...')
        : getDisplayName('Locate', '定位');
    document.getElementById('btnToggleMap').innerText = appState.find.mapVisible
        ? getDisplayName('Hide Map', '隱藏地圖')
        : getDisplayName('Show Map', '顯示地圖');
    document.getElementById('findFilterInput').placeholder = getDisplayName(
        'Filter route, destination, or via stop...',
        '篩選路線、目的地或途經車站...'
    );
    if (typeof updateInactiveToggleBtn === 'function') {
        updateInactiveToggleBtn();
    }

    const footerEl = document.getElementById('appFooter');
    if (footerEl && typeof NEXTBUS_VERSION !== 'undefined') {
        footerEl.innerText = getDisplayName(
            `Open Data: DATA.GOV.HK · Auto-refreshes every 30s · ${NEXTBUS_VERSION.version} (${NEXTBUS_VERSION.build})`,
            `開放數據：香港政府資料一線通 (DATA.GOV.HK) · 每 30 秒自動更新 · ${NEXTBUS_VERSION.version} (${NEXTBUS_VERSION.build})`
        );
    }

    updateCountdownDisplay(false);
    renderEditorModeBanner();
    updateBookmarkBtn();
    renderDirectionsDropdown();
    renderStopsDropdown();
    renderEtas();
    renderBookmarks();
    if (typeof renderNearbyList === 'function') {
        renderNearbyList();
    }
}
