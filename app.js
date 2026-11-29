// --- UI Interactions & App Bootstrap ---
async function handleSearch() {
    const input = document.getElementById('routeInput').value.trim().toUpperCase();
    if (!input) return;

    document.getElementById('routeInput').blur();
    showLoading(true);

    appState.route = input;
    appState.selectedDirObj = null;
    appState.selectedStopId = '';
    appState.etas = [];
    resetLiveStatus();

    await populateMatches();
    showLoading(false);

    if (appState.availableDirs.length === 0) {
        alert(getDisplayName(`Route ${appState.route} not found.`, `找不到路線 ${appState.route}。`));
        return;
    }

    renderDirectionsDropdown();
    renderStopsDropdown();
    renderEtas();
    updateBookmarkBtn();
}

async function handleDirectionSelect() {
    const selectedIdx = document.getElementById('directionSelect').value;

    if (selectedIdx === "") {
        appState.selectedDirObj = null;
        appState.availableStops = [];
    } else {
        appState.selectedDirObj = appState.availableDirs[selectedIdx];
        document.getElementById('stopSelect').innerHTML = `<option value="">${getDisplayName('Loading...', '載入中...')}</option>`;
        await populateStopsForDir();
    }

    appState.selectedStopId = '';
    appState.etas = [];
    resetLiveStatus();
    renderStopsDropdown();
    renderEtas();
    updateBookmarkBtn();
}

function handleStopSelect() {
    appState.selectedStopId = document.getElementById('stopSelect').value;
    updateBookmarkBtn();

    if (!appState.selectedStopId) {
        resetLiveStatus();
        appState.etas = [];
        renderEtas();
        return;
    }

    document.getElementById('liveStatus').style.display = 'flex';
    fetchEtaData();

    if (countdownInterval) clearInterval(countdownInterval);
    let secondsLeft = 30;
    document.getElementById('refreshText').innerText = `${getDisplayName('Sync in', '更新於')} ${secondsLeft}s`;

    countdownInterval = setInterval(() => {
        secondsLeft--;
        document.getElementById('refreshText').innerText = `${getDisplayName('Sync in', '更新於')} ${secondsLeft}s`;
        if (secondsLeft <= 0) {
            secondsLeft = 30;
            fetchEtaData();
        }
    }, 1000);
}

document.getElementById('routeInput').addEventListener('input', function () {
    appState.route = '';
    appState.availableDirs = [];
    appState.selectedDirObj = null;
    appState.availableStops = [];
    appState.selectedStopId = '';
    appState.etas = [];

    renderDirectionsDropdown();
    renderStopsDropdown();
    renderEtas();
    updateBookmarkBtn();
    resetLiveStatus();
});

document.getElementById('routeInput').addEventListener('keypress', function (e) {
    if (e.key === 'Enter') { e.preventDefault(); handleSearch(); }
});

// Init
applyTranslations();
renderBookmarks();
