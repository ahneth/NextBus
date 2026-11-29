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

function toggleLanguage() {
    appState.lang = appState.lang === 'zh' ? 'en' : 'zh';
    localStorage.setItem('hkBusLang', appState.lang);
    applyTranslations();
}

function applyTranslations() {
    document.getElementById('langToggle').innerText = appState.lang === 'zh' ? 'EN' : '繁';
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

    renderDirectionsDropdown();
    renderStopsDropdown();
    renderEtas();
    renderBookmarks();
}
