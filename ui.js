// --- UI Rendering & Visual State ---
function showLoading(show) {
    document.getElementById('loadingOverlay').style.display = show ? 'flex' : 'none';
}

function setSearchPanelOpen(open) {
    appState.searchOpen = open;
    if (!open && appState.editingBookmarkId) {
        appState.editingBookmarkId = null;
        renderEditorModeBanner();
        updateBookmarkBtn();
        renderBookmarks();
    }
    const panel = document.getElementById('searchPanel');
    const toggleBtn = document.getElementById('toggleSearchBtn');
    panel.classList.toggle('hidden', !open);
    toggleBtn.classList.toggle('active', open);
    toggleBtn.innerText = open
        ? getDisplayName('Close', '收起')
        : getDisplayName('+ Route', '+ 路線');
}

function renderEditorModeBanner() {
    const banner = document.getElementById('editorModeBanner');
    const textEl = document.getElementById('editorModeText');
    if (!appState.editingBookmarkId) {
        banner.classList.add('hidden');
        textEl.innerText = '';
        return;
    }
    const target = getBookmarks().find(b => b.id === appState.editingBookmarkId);
    const label = target
        ? `${target.route} (${target.dirObj.operator.toUpperCase()})`
        : '';
    textEl.innerText = `${getDisplayName('Modifying:', '修改中：')} ${label}`;
    banner.classList.remove('hidden');
}

function toggleSearchPanel() {
    setSearchPanelOpen(!appState.searchOpen);
    if (appState.searchOpen) {
        document.getElementById('routeInput').focus();
    }
}

function renderDirectionsDropdown() {
    const dirSelect = document.getElementById('directionSelect');
    dirSelect.innerHTML = `<option value="">1. ${getDisplayName('Select Direction', '選擇方向')}</option>`;

    appState.availableDirs.forEach((dir, index) => {
        const opTag = dir.operator === 'kmb' ? '[KMB]' : '[CTB]';
        const destName = getDisplayName(dir.dest_en, dir.dest_tc);
        dirSelect.add(new Option(`${opTag} → ${destName}`, index));
    });

    dirSelect.disabled = appState.availableDirs.length === 0;

    if (appState.selectedDirObj) {
        const index = appState.availableDirs.findIndex(d => d.bound === appState.selectedDirObj.bound && d.operator === appState.selectedDirObj.operator);
        if (index > -1) dirSelect.value = index;
    }
}

function renderStopsDropdown() {
    const stopSelect = document.getElementById('stopSelect');
    stopSelect.innerHTML = `<option value="">2. ${getDisplayName('Select Bus Stop', '選擇車站')}</option>`;

    appState.availableStops.forEach(stop => {
        const stopName = getDisplayName(stop.name_en, stop.name_tc);
        stopSelect.add(new Option(`${stop.seq}. ${stopName}`, stop.id));
    });

    stopSelect.disabled = appState.availableStops.length === 0;

    if (appState.selectedStopId) {
        stopSelect.value = appState.selectedStopId;
    }
}

function renderEtas() {
    const section = document.getElementById('searchEtaSection');
    const etaContainer = document.getElementById('etaContainer');
    const metaEl = document.getElementById('searchRouteMeta');

    if (!appState.route || !appState.selectedDirObj || !appState.selectedStopId) {
        section.classList.add('hidden');
        etaContainer.innerHTML = '';
        return;
    }

    section.classList.remove('hidden');
    metaEl.innerText = `${appState.route} (${appState.selectedDirObj.operator.toUpperCase()})`;

    if (appState.etas.length === 0) {
        etaContainer.innerHTML = `<div class="message-box">${getDisplayName('No upcoming buses. Service may have ended.', '暫無班次，可能已過服務時間。')}</div>`;
        return;
    }

    const nowMs = Date.now();
    const minUnit = getDisplayName('m', '分');
    const nowText = getDisplayName('Now', '即將');
    const themeClass = appState.selectedDirObj.operator === 'ctb' ? 'ctb' : 'kmb';

    etaContainer.innerHTML = appState.etas.map(e => {
        const etaDate = new Date(e.eta);
        const diffMins = Math.max(0, Math.floor((etaDate.getTime() - nowMs) / 60000));
        const timeOutput = diffMins === 0 ? nowText : `${diffMins}${minUnit}`;
        const dest = getDisplayName(e.dest_en, e.dest_tc) || 'Terminus';
        const remark = getDisplayName(e.rmk_en, e.rmk_tc);
        const remarkHtml = remark ? `<span class="eta-remark-inline">· ${remark}</span>` : '';
        const timeFormatted = etaDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

        return `<div class="eta-row ${themeClass}">
            <div class="eta-row-left">
                <span class="eta-dest-inline">→ ${dest}</span>
                ${remarkHtml}
            </div>
            <div class="eta-row-right">
                <span class="eta-min-inline ${diffMins < 5 ? 'urgent' : ''}">${timeOutput}</span>
                <span class="eta-clock-inline">${timeFormatted}</span>
            </div>
        </div>`;
    }).join('');
}

function updateCountdownDisplay(instantReset) {
    const secUnit = getDisplayName('s', '秒');
    document.getElementById('refreshText').innerText = `${secondsLeft}${secUnit}`;
    document.getElementById('lastUpdatedText').innerText = lastUpdatedTime;

    const bar = document.getElementById('countdownBar');
    if (!bar) return;
    const pct = Math.max(0, Math.min(100, (secondsLeft / 30) * 100));
    if (instantReset) {
        bar.classList.add('instant');
        bar.style.width = `${pct}%`;
        // Force reflow so subsequent 1s ticks animate smoothly
        void bar.offsetWidth;
        bar.classList.remove('instant');
    } else {
        bar.style.width = `${pct}%`;
    }
}
