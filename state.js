// Data Caches (KMB master list + per-operator stop details)
const cache = { kmb: { stops: {} }, ctb: { stops: {} } };
let kmbRouteListCache = null;

// App State
const appState = {
    lang: localStorage.getItem('hkBusLang') || 'zh',
    route: '',
    availableDirs: [],
    selectedDirObj: null,
    availableStops: [],
    selectedStopId: '',
    etas: [],
    searchOpen: false,
    editFavoritesMode: false,
    editingBookmarkId: null,
    expandedFavIds: new Set(),
    favoriteEtas: {},     // { [bookmarkId]: Array<etaObj> }
    favoriteErrors: {}    // { [bookmarkId]: boolean }
};

let countdownInterval = null;
let secondsLeft = 30;
let lastUpdatedTime = '--:--';
