// --- UI Interactions, Auto-Refresh & App Bootstrap ---
async function handleSearch() {
    const input = document.getElementById('routeInput').value.trim().toUpperCase();
    if (!input) return;

    document.getElementById('routeInput').blur();
    showLoading(true);

    appState.route = input;
    appState.selectedDirObj = null;
    appState.selectedStopId = '';
    appState.etas = [];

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
    renderStopsDropdown();
    renderEtas();
    updateBookmarkBtn();
}

function handleStopSelect() {
    appState.selectedStopId = document.getElementById('stopSelect').value;
    updateBookmarkBtn();

    if (!appState.selectedStopId) {
        appState.etas = [];
        renderEtas();
        return;
    }

    fetchEtaData();
    ensureAutoRefreshRunning();
}

async function refreshAllLiveEtas() {
    secondsLeft = 30;
    updateCountdownDisplay();

    const tasks = [];
    if (getBookmarks().length > 0) {
        tasks.push(fetchAllFavoriteEtas());
    }
    if (appState.route && appState.selectedDirObj && appState.selectedStopId) {
        tasks.push(fetchEtaData());
    }
    if (tasks.length > 0) {
        await Promise.all(tasks);
    }
}

function handleManualRefresh() {
    refreshAllLiveEtas();
}

function ensureAutoRefreshRunning() {
    if (countdownInterval) return;
    secondsLeft = 30;
    updateCountdownDisplay();

    countdownInterval = setInterval(() => {
        secondsLeft--;
        if (secondsLeft <= 0) {
            refreshAllLiveEtas();
        } else {
            updateCountdownDisplay();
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
});

document.getElementById('routeInput').addEventListener('keypress', function (e) {
    if (e.key === 'Enter') { e.preventDefault(); handleSearch(); }
});

// Init: Open route picker automatically only when no favorites exist yet
const initialBookmarks = getBookmarks();
setSearchPanelOpen(initialBookmarks.length === 0);
applyTranslations();
if (initialBookmarks.length > 0) {
    refreshAllLiveEtas();
    ensureAutoRefreshRunning();
}
