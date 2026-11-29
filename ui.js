// --- UI Rendering & Visual State ---
function showLoading(show) {
    document.getElementById('loadingOverlay').style.display = show ? 'flex' : 'none';
}

function renderDirectionsDropdown() {
    const dirSelect = document.getElementById('directionSelect');
    dirSelect.innerHTML = `<option value="">1. ${getDisplayName('Select Direction', '選擇方向')}</option>`;

    appState.availableDirs.forEach((dir, index) => {
        const opTag = dir.operator === 'kmb' ? '[KMB]' : '[CTB]';
        const destName = getDisplayName(dir.dest_en, dir.dest_tc);
        dirSelect.add(new Option(`${opTag} To: ${destName}`, index));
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
    const etaContainer = document.getElementById('etaContainer');

    if (!appState.route || !appState.selectedDirObj || !appState.selectedStopId) {
        etaContainer.innerHTML = `<div class="message-box" id="txtEmptyBox">${getDisplayName('Enter a route to see real-time arrivals.', '請輸入路線以查看實時預計抵達時間。')}</div>`;
        return;
    }

    if (appState.etas.length === 0) {
        etaContainer.innerHTML = `<div class="message-box">${getDisplayName('No upcoming buses. Service may have ended.', '暫無班次，可能已過服務時間。')}</div>`;
        return;
    }

    let html = '';
    appState.etas.forEach(e => {
        const etaDate = new Date(e.eta);
        const diffMins = Math.max(0, Math.floor((etaDate - new Date()) / 60000));

        const minText = getDisplayName('min', '分鐘');
        const nowText = getDisplayName('Now', '即將抵達');
        let timeOutput = diffMins === 0 ? `<span style="font-size:1.8rem;">${nowText}</span>` : `${diffMins}<span>${minText}</span>`;

        const dest = getDisplayName(e.dest_en, e.dest_tc) || 'Terminus';
        const remark = getDisplayName(e.rmk_en, e.rmk_tc);
        const remarkHtml = remark ? `<div class="eta-remark">${remark}</div>` : '';
        const themeClass = appState.selectedDirObj.operator === 'ctb' ? 'ctb' : 'kmb';

        let timeFormatted = etaDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

        html += `<div class="eta-card ${themeClass}">
                    <div class="eta-info">
                        <div class="eta-dest">To: ${dest}</div>
                        ${remarkHtml}
                    </div>
                    <div class="eta-time-block">
                        <div class="eta-time ${diffMins < 5 ? 'urgent' : ''}">${timeOutput}</div>
                        <div class="eta-timestamp">${timeFormatted}</div>
                    </div>
                 </div>`;
    });
    etaContainer.innerHTML = html;
}

function resetLiveStatus() {
    document.getElementById('liveStatus').style.display = 'none';
    document.getElementById('refreshText').innerText = '';
    if (countdownInterval) clearInterval(countdownInterval);
}
