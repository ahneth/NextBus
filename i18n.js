// Utility: Translate strings
function getDisplayName(en, zh) {
    const lang = document.getElementById('langToggle').value;
    const validEn = en || '';
    const validZh = zh || '';

    if (lang === 'en') return validEn || validZh;
    if (lang === 'zh') return validZh || validEn;

    if (validEn && validZh && validEn !== validZh) return `${validEn} / ${validZh}`;
    return validEn || validZh;
}

function applyTranslations() {
    document.getElementById('routeInput').placeholder = getDisplayName('Route (e.g. 298X)', '路線 (例如 298X)');
    document.getElementById('btnSearch').innerText = getDisplayName('Search', '搜尋');
    document.getElementById('txtLive').innerText = getDisplayName('Live', '實時');
    document.getElementById('txtArrivals').innerText = getDisplayName('Arrival Times', '預計抵達時間');

    if (appState.route === '') {
        document.getElementById('txtEmptyBox').innerText = getDisplayName('Enter a route to see real-time arrivals.', '請輸入路線以查看實時預計抵達時間。');
    } else if (appState.etas.length === 0 && appState.selectedStopId !== '') {
        document.getElementById('etaContainer').innerHTML = `<div class="message-box">${getDisplayName('No upcoming buses. Service may have ended.', '暫無班次，可能已過服務時間。')}</div>`;
    }

    renderDirectionsDropdown();
    renderStopsDropdown();
    renderBookmarks();
    renderEtas();
}
