// --- Bookmarks Logic ---
function getBookmarkId() {
    if (!appState.route || !appState.selectedDirObj || !appState.selectedStopId) return null;
    return `${appState.route}-${appState.selectedDirObj.operator}-${appState.selectedDirObj.bound}-${appState.selectedStopId}`;
}

function toggleBookmark() {
    const bId = getBookmarkId();
    if (!bId) return;

    let bookmarks = JSON.parse(localStorage.getItem('hkBusBookmarks') || '[]');
    const exists = bookmarks.some(b => b.id === bId);

    if (exists) {
        bookmarks = bookmarks.filter(b => b.id !== bId);
    } else {
        const currentStop = appState.availableStops.find(s => s.id === appState.selectedStopId);
        bookmarks.push({ id: bId, route: appState.route, dirObj: appState.selectedDirObj, stop: currentStop });
    }

    localStorage.setItem('hkBusBookmarks', JSON.stringify(bookmarks));
    updateBookmarkBtn();
    renderBookmarks();
}

function updateBookmarkBtn() {
    const btn = document.getElementById('btnBookmark');
    const bId = getBookmarkId();

    if (!bId) {
        btn.disabled = true;
        btn.classList.remove('saved');
        return;
    }

    btn.disabled = false;
    const bookmarks = JSON.parse(localStorage.getItem('hkBusBookmarks') || '[]');
    if (bookmarks.some(b => b.id === bId)) {
        btn.classList.add('saved');
    } else {
        btn.classList.remove('saved');
    }
}

function renderBookmarks() {
    const container = document.getElementById('bookmarksContainer');
    const bookmarks = JSON.parse(localStorage.getItem('hkBusBookmarks') || '[]');

    if (bookmarks.length === 0) {
        container.style.display = 'none';
        return;
    }

    container.style.display = 'flex';
    container.innerHTML = bookmarks.map(b => {
        const stopName = getDisplayName(b.stop.name_en, b.stop.name_tc);
        return `<div class="bookmark-chip" onclick="loadBookmark('${b.id}')">
            <strong>${b.route} (${b.dirObj.operator.toUpperCase()})</strong>
            <span>${stopName}</span>
        </div>`;
    }).join('');
}

async function loadBookmark(id) {
    const bookmarks = JSON.parse(localStorage.getItem('hkBusBookmarks') || '[]');
    const b = bookmarks.find(x => x.id === id);
    if (!b) return;

    showLoading(true);
    document.getElementById('routeInput').value = b.route;
    appState.route = b.route;

    await populateMatches();

    appState.selectedDirObj = appState.availableDirs.find(d =>
        d.operator === b.dirObj.operator && d.bound === b.dirObj.bound && d.service_type === b.dirObj.service_type
    ) || b.dirObj;

    renderDirectionsDropdown();

    await populateStopsForDir();
    appState.selectedStopId = b.stop.id;
    renderStopsDropdown();

    showLoading(false);
    handleStopSelect();
}
