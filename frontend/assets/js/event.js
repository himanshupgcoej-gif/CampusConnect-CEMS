
/* =========================================
   CAMPUSCONNECT - EXPLORE EVENTS
   Dynamic events from Flask API
========================================= */

"use strict";

/* =========================================
   1. API CONFIGURATION
========================================= */

const API_BASE = window.CEMS_API_BASE_URL;
const EVENTS_API = `${API_BASE}/events`;


/* =========================================
   1A. AUTHENTICATION AND DYNAMIC HEADER
========================================= */

const DASHBOARD_URLS = {
    Student: "student-dashboard.html",
    Organizer: "organizer-dashboard.html",
    Admin: "admin-dashboard.html"
};

function getAuthToken() {
    return (
        localStorage.getItem("cemsToken") ||
        sessionStorage.getItem("cemsToken")
    );
}

function getLoggedInUser() {
    const userData =
        localStorage.getItem("cemsUser") ||
        sessionStorage.getItem("cemsUser");

    if (!userData) return null;

    try {
        return JSON.parse(userData);
    } catch (error) {
        console.error("Unable to read saved user information:", error);
        return null;
    }
}

function clearAuthData() {
    localStorage.removeItem("cemsToken");
    localStorage.removeItem("cemsUser");
    sessionStorage.removeItem("cemsToken");
    sessionStorage.removeItem("cemsUser");
}

function logoutUser() {
    clearAuthData();
    window.location.reload();
}

function updateHeaderAuth() {
    const token = getAuthToken();
    const user = getLoggedInUser();
    const isLoggedIn = Boolean(token && user);
    const dashboardURL = user ? DASHBOARD_URLS[user.role] : null;

    const desktopNav = document.querySelector(".desktop-nav");
    const mobileLinks = document.querySelector(".mobile-menu .menu-links");

    let desktopLogin = document.getElementById("headerLogin") ||
        document.querySelector(".desktop-nav .nav-login");

    let desktopDashboard = document.getElementById("headerDashboard");
    let desktopLogout = document.getElementById("headerLogout");

    if (desktopNav && isLoggedIn && dashboardURL) {
        if (!desktopDashboard) {
            desktopDashboard = document.createElement("a");
            desktopDashboard.id = "headerDashboard";
            desktopDashboard.className = "nav-dashboard";
            desktopNav.appendChild(desktopDashboard);
        }

        if (!desktopLogout) {
            desktopLogout = document.createElement("button");
            desktopLogout.type = "button";
            desktopLogout.id = "headerLogout";
            desktopLogout.className = "nav-logout";
            desktopNav.appendChild(desktopLogout);
        }
    }

    if (desktopLogin) {
        desktopLogin.hidden = isLoggedIn;
    }

    if (desktopDashboard) {
        desktopDashboard.hidden = !isLoggedIn || !dashboardURL;

        if (dashboardURL) {
            desktopDashboard.href = dashboardURL;
            desktopDashboard.textContent =
                user.full_name || user.name || "Dashboard";
        }
    }

    if (desktopLogout) {
        desktopLogout.hidden = !isLoggedIn;
        desktopLogout.textContent = "Logout";
        desktopLogout.onclick = logoutUser;
    }

    if (mobileLinks) {
        const originalLoginLinks = [
            ...mobileLinks.querySelectorAll('a[href="login.html"]')
        ];

        originalLoginLinks.forEach(link => {
            link.hidden = isLoggedIn;
        });

        let mobileDashboard =
            document.getElementById("mobileDashboard");

        let mobileLogout =
            document.getElementById("mobileLogout");

        if (isLoggedIn && dashboardURL) {
            if (!mobileDashboard) {
                mobileDashboard = document.createElement("a");
                mobileDashboard.id = "mobileDashboard";
                mobileLinks.appendChild(mobileDashboard);
            }

            if (!mobileLogout) {
                mobileLogout = document.createElement("a");
                mobileLogout.id = "mobileLogout";
                mobileLogout.href = "#";
                mobileLinks.appendChild(mobileLogout);
            }
        }

        if (mobileDashboard) {
            mobileDashboard.hidden = !isLoggedIn || !dashboardURL;

            if (dashboardURL) {
                mobileDashboard.href = dashboardURL;
                mobileDashboard.textContent =
                    `♙  ${user.full_name || user.name || "Dashboard"}`;
            }
        }

        if (mobileLogout) {
            mobileLogout.hidden = !isLoggedIn;
            mobileLogout.textContent = "↪  Logout";
            mobileLogout.href = "#";

            mobileLogout.onclick = event => {
                event.preventDefault();
                logoutUser();
            };
        }
    }
}

updateHeaderAuth();

window.addEventListener("pageshow", updateHeaderAuth);


/* =========================================
   2. DOM REFERENCES
========================================= */

const $ = selector => document.querySelector(selector);

const searchInput = $("#searchInput");
const clearSearch = $("#clearSearch");

const filtersPanel = $("#filtersPanel");
const filterToggle = $("#filterToggle");
const filterBadge = $("#filterBadge");

const dateFilter = $("#dateFilter");
const typeFilter = $("#typeFilter");
const availabilityFilter = $("#availabilityFilter");
const organizerFilter = $("#organizerFilter");

const fromDate = $("#fromDate");
const toDate = $("#toDate");
const sortFilter = $("#sortFilter");

const eventsGrid = $("#eventsGrid");
const savedGrid = $("#savedGrid");
const savedEmpty = $("#savedEmpty");
const savedCount = $("#savedCount");

const resultsCount = $("#resultsCount");
const activeFilters = $("#activeFilters");
const emptyState = $("#emptyState");
const loadMore = $("#loadMore");
const viewToggle = $("#viewToggle");

const toast = $("#toast");

const eventModal = $("#eventModal");
const modalVisual = $("#modalVisual");
const modalCategory = $("#modalCategory");
const modalTitle = $("#modalTitle");
const modalDescription = $("#modalDescription");
const modalDetails = $("#modalDetails");
const modalNotice = $("#modalNotice");
const modalSave = $("#modalSave");
const modalRegister = $("#modalRegister");

// NEW: Top registration button beside event title.
const modalRegisterTop = document.createElement("button");

modalRegisterTop.type = "button";
modalRegisterTop.className =
    `${modalRegister.className} modal-register-top`;

modalRegisterTop.hidden = true;
modalRegisterTop.textContent = "Register to Login →";

modalRegisterTop.setAttribute(
    "aria-label",
    "Register for this event"
);

// NEW: Title and registration button wrapper.
const modalTitleRow = document.createElement("div");

modalTitleRow.className = "modal-title-register-row";

modalTitle.parentNode.insertBefore(
    modalTitleRow,
    modalTitle
);

modalTitleRow.append(modalTitle, modalRegisterTop);

const menuToggle = $("#menuToggle");
const mobileMenu = $("#mobileMenu");
const menuOverlay = $("#menuOverlay");
const menuClose = $("#menuClose");


/* =========================================
   3. STATE
========================================= */

let events = [];
let selectedCategory = "all";
let visibleLimit = 12;
let listView = false;
let currentModalId = null;
let lastFocusedElement = null;
let toastTimer = null;


/* =========================================
   4. CATEGORY CONFIGURATION
========================================= */

const categoryNames = {
    technical: "Technical",
    cultural: "Cultural",
    sports: "Sports",
    workshop: "Workshop",
    seminar: "Seminar",
    other: "Other",
    general: "General"
};

const categorySymbols = {
    technical: "</>",
    cultural: "♫",
    sports: "⚽",
    workshop: "✦",
    seminar: "▤",
    other: "◈",
    general: "🎉"
};


/* =========================================
   5. GENERAL HELPERS
========================================= */

function localDateString(date = new Date()) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
}

function getCategorySlug(categoryName) {
    if (!categoryName) return "general";

    return String(categoryName)
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "") || "general";
}

function getCategoryName(categorySlug) {
    if (categoryNames[categorySlug]) {
        return categoryNames[categorySlug];
    }

    return categorySlug
        .split("-")
        .map(word =>
            word.charAt(0).toUpperCase() + word.slice(1)
        )
        .join(" ");
}

function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, character => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    })[character]);
}

function getEventDate(event) {
    if (!event.start_at) return null;

    const date = new Date(event.start_at);

    if (Number.isNaN(date.getTime())) return null;

    return localDateString(date);
}

function formatDate(dateValue) {
    if (!dateValue) return "To be announced";

    const date = new Date(dateValue);

    if (Number.isNaN(date.getTime())) {
        return "To be announced";
    }

    return new Intl.DateTimeFormat("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric"
    }).format(date);
}

function formatDateTime(dateValue) {
    if (!dateValue) return "To be announced";

    const date = new Date(dateValue);

    if (Number.isNaN(date.getTime())) {
        return "To be announced";
    }

    return new Intl.DateTimeFormat("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit"
    }).format(date);
}

function formatShortDate(dateValue) {
    if (!dateValue) {
        return {
            day: "--",
            month: "TBA"
        };
    }

    const date = new Date(dateValue);

    if (Number.isNaN(date.getTime())) {
        return {
            day: "--",
            month: "TBA"
        };
    }

    return {
        day: new Intl.DateTimeFormat("en-IN", {
            day: "2-digit"
        }).format(date),

        month: new Intl.DateTimeFormat("en-IN", {
            month: "short"
        }).format(date).toUpperCase()
    };
}

function showToast(message) {
    if (!toast) return;

    clearTimeout(toastTimer);

    toast.textContent = message;
    toast.classList.add("show");

    toastTimer = setTimeout(() => {
        toast.classList.remove("show");
    }, 2600);
}


/* =========================================
   6. NORMALIZE DATABASE EVENTS
========================================= */

function normalizeEvent(event) {
    const category = getCategorySlug(event.category_name);

    return {
        id: Number(event.event_id),

        title: event.event_title || "Untitled Event",

        description:
            event.description ||
            "More information about this event will be available soon.",

        category,

        categoryName: event.category_name || "General",

        startAt: event.start_at,
        endAt: event.end_at,
        date: getEventDate(event),
        deadline: event.registration_deadline,

        venue: event.venue || "Venue to be announced",

        organizer: event.organizer_name || "College Organizer",

        capacity: event.capacity,

        registeredCount: Number(event.registered_count || 0),

        remainingSeats: Number(event.remaining_seats || 0),

        registrationStatus: event.registration_status || "Closed",

        imageUrl: event.image_url || null,

        status: event.status || "Published"
    };
}


/* =========================================
   7. SAVED EVENTS
========================================= */

function loadSavedIds() {
    try {
        const saved = JSON.parse(
            localStorage.getItem("cemsSavedEvents") || "[]"
        );

        return Array.isArray(saved)
            ? saved.map(Number).filter(Number.isFinite)
            : [];

    } catch (error) {
        console.error("Saved events loading error:", error);
        return [];
    }
}

let savedIds = loadSavedIds();

function persistSavedIds() {
    try {
        localStorage.setItem(
            "cemsSavedEvents",
            JSON.stringify(savedIds)
        );

        return true;

    } catch (error) {
        console.error("Unable to save events:", error);

        showToast("Unable to save event in this browser.");

        return false;
    }
}

function toggleSavedEvent(id) {
    const wasSaved = savedIds.includes(id);
    const previousIds = [...savedIds];

    if (wasSaved) {
        savedIds = savedIds.filter(savedId => savedId !== id);
    } else {
        savedIds.push(id);
    }

    if (!persistSavedIds()) {
        savedIds = previousIds;
        return;
    }

    renderEvents();

    if (currentModalId === id) {
        updateModalSaveButton();
    }

    showToast(
        wasSaved
            ? "Event removed from saved events."
            : "Event added to saved events."
    );
}


/* =========================================
   8. REGISTRATION INFORMATION
========================================= */

function isRegistrationDeadlinePassed(event) {
    if (!event.deadline) return false;

    const deadline = new Date(event.deadline);

    if (Number.isNaN(deadline.getTime())) return false;

    return deadline < new Date();
}


/* =========================================
   8A. EVENT REGISTRATION
========================================= */

async function registerForEvent(eventId) {

    if (!API_BASE) {
        showToast("API configuration is missing. Please try again later.");
        return;
    }

    const selectedEvent = events.find(
        item => item.id === Number(eventId)
    );

    if (!selectedEvent) {
        showToast("Event details could not be found. Please refresh the page.");
        return;
    }

    const token = getAuthToken();
    const user = getLoggedInUser();

    // Redirect logged-out visitors to login.
    if (!token || !user) {
        window.location.href =
            `login.html?event=${encodeURIComponent(selectedEvent.id)}`;
        return;
    }

    if (user.role !== "Student") {
        showToast("Only student accounts can register for events.");
        return;
    }

    if (
        selectedEvent.registrationStatus !== "Open" ||
        selectedEvent.remainingSeats <= 0
    ) {
        showToast("Registration is not available for this event.");
        return;
    }

    // NEW: Handle both registration buttons together.
    const registrationButtons = [
        modalRegister,
        modalRegisterTop
    ];

    const originalButtonTexts = registrationButtons.map(
        button => button.textContent
    );

    registrationButtons.forEach(button => {
        button.textContent = "Registering...";
        button.setAttribute("aria-disabled", "true");
        button.style.pointerEvents = "none";
    });

    try {
        const response = await fetch(
            `${API_BASE}/registrations/events/${selectedEvent.id}`,
            {
                method: "POST",

                headers: {
                    "Authorization": `Bearer ${token}`,
                    "Content-Type": "application/json"
                }
            }
        );

        let result;

        try {
            result = await response.json();
        } catch {
            throw new Error("The server returned an invalid response.");
        }

        if (response.status === 401) {
            clearAuthData();
            updateHeaderAuth();

            showToast("Your session has expired. Please log in again.");

            window.location.href =
                `login.html?event=${encodeURIComponent(selectedEvent.id)}`;

            return;
        }

        if (response.status === 403) {
            throw new Error(
                result.message ||
                "Only approved student accounts can register."
            );
        }

        if (!response.ok || result.success === false) {
            throw new Error(
                result.message || "Registration failed. Please try again."
            );
        }

        showToast(
            result.message ||
            "Registration successful! Your request has been submitted."
        );

        // Refresh event information and seat availability.
        await loadEvents();

        if (currentModalId === selectedEvent.id) {
            openEventModal(selectedEvent.id);
        }

    } catch (error) {
        console.error("Event registration error:", error);

        showToast(
            error.message || "Unable to complete registration."
        );

    } finally {
        registrationButtons.forEach((button, index) => {
            button.textContent = originalButtonTexts[index];
            button.removeAttribute("aria-disabled");
            button.style.pointerEvents = "";
        });
    }
}


async function handlePendingEventRegistration() {

    const params = new URLSearchParams(window.location.search);

    const eventId = params.get("register_event");

    if (!eventId) return;

    // Remove the parameter before registration.
    params.delete("register_event");

    const newQuery = params.toString();

    const newURL = newQuery
        ? `${window.location.pathname}?${newQuery}${window.location.hash}`
        : `${window.location.pathname}${window.location.hash}`;

    window.history.replaceState({}, document.title, newURL);

    await registerForEvent(eventId);
}


/* =========================================
   9. CREATE EVENT CARD
   Entire card is clickable
========================================= */

function createEventCard(event) {

    const date = formatShortDate(event.startAt);

    const isSaved = savedIds.includes(event.id);

    const categorySymbol =
        categorySymbols[event.category] || "🎉";

    const registrationClass =
        String(event.registrationStatus || "Closed").toLowerCase();

    const imageStyle = event.imageUrl
        ? `style="background-image:url('${escapeHTML(event.imageUrl)}');background-size:cover;background-position:center;"`
        : "";

    return `
        <article
            class="event-card"
            data-event-card="${event.id}"
            tabindex="0"
            aria-label="View details for ${escapeHTML(event.title)}">

            <div class="event-visual ${escapeHTML(event.category)}" ${imageStyle}>

                <span class="event-category">
                    ${escapeHTML(event.categoryName)}
                </span>

                <span class="event-symbol" aria-hidden="true">
                    ${categorySymbol}
                </span>

                <div class="event-date">
                    <strong>${date.day}</strong>
                    <span>${date.month}</span>
                </div>

                <button
                    type="button"
                    class="save-btn ${isSaved ? "saved" : ""}"
                    data-save="${event.id}"
                    aria-label="${isSaved ? "Remove saved event" : "Save event"}"
                    aria-pressed="${isSaved}"
                    title="${isSaved ? "Remove saved event" : "Save event"}">

                    ${isSaved ? "♥" : "♡"}

                </button>

            </div>

            <div class="event-info">

                <p class="event-meta">
                    📍 ${escapeHTML(event.venue)}
                </p>

                <h3>${escapeHTML(event.title)}</h3>

                <p class="event-description">
                    ${escapeHTML(event.description)}
                </p>

                <p class="event-organizer">
                    ✦ Organized by ${escapeHTML(event.organizer)}
                </p>

                <span class="status-badge status-${registrationClass}">
                    ${escapeHTML(event.registrationStatus)}
                </span>

                <div class="event-bottom">

                    <span class="seats-text">
                        ${event.remainingSeats} seats remaining
                    </span>

                    <button
                        type="button"
                        class="details-btn"
                        data-details="${event.id}">

                        View Details →

                    </button>

                </div>

            </div>

        </article>
    `;
}


/* =========================================
   10. CATEGORY CHIPS
========================================= */

function createCategoryChips() {

    const container = $(".category-chips");

    if (!container) return;

    const existingCategories = new Set(
        [...container.querySelectorAll(".category-chip")]
            .map(button => button.dataset.category)
    );

    const databaseCategories = [
        ...new Set(events.map(event => event.category))
    ];

    databaseCategories.forEach(category => {

        if (existingCategories.has(category)) return;

        const button = document.createElement("button");

        button.type = "button";
        button.className = "category-chip";
        button.dataset.category = category;
        button.textContent = getCategoryName(category);

        container.appendChild(button);
    });

    container.querySelectorAll(".category-chip").forEach(button => {

        button.classList.toggle(
            "active",
            button.dataset.category === selectedCategory
        );

    });

    container.querySelectorAll(".category-chip").forEach(button => {

        button.addEventListener("click", () => {

            selectedCategory = button.dataset.category;

            visibleLimit = 12;

            updateCategoryChipSelection();

            renderEvents();
        });

    });
}


/* =========================================
   11. DYNAMIC ORGANIZER FILTER
========================================= */

function populateOrganizerFilter() {

    if (!organizerFilter) return;

    const previousValue = organizerFilter.value;

    organizerFilter.replaceChildren();

    const allOption = document.createElement("option");

    allOption.value = "all";
    allOption.textContent = "All organizers";

    organizerFilter.appendChild(allOption);

    const organizers = [

        ...new Set(
            events
                .map(event => event.organizer)
                .filter(Boolean)
        )

    ].sort((a, b) => a.localeCompare(b));

    organizers.forEach(organizer => {

        const option = document.createElement("option");

        option.value = organizer;
        option.textContent = organizer;

        organizerFilter.appendChild(option);
    });

    if (organizers.includes(previousValue)) {
        organizerFilter.value = previousValue;
    }
}


/* =========================================
   12. DATE FILTERING
========================================= */

function matchesDateFilter(event) {

    const today = localDateString();
    const eventDate = event.date;

    if (!eventDate) return false;

    const selected = dateFilter.value;

    if (selected === "today") {
        return eventDate === today;
    }

    if (selected === "week") {

        const lastDay = new Date();

        lastDay.setDate(lastDay.getDate() + 7);

        return eventDate >= today &&
            eventDate <= localDateString(lastDay);
    }

    if (selected === "month") {

        const lastDay = new Date();

        lastDay.setDate(lastDay.getDate() + 30);

        return eventDate >= today &&
            eventDate <= localDateString(lastDay);
    }

    if (selected === "future") {
        return eventDate >= today;
    }

    if (selected === "past") {
        return eventDate < today;
    }

    return true;
}


function matchesCustomDates(event) {

    if (!event.date) return false;

    if (fromDate.value && event.date < fromDate.value) {
        return false;
    }

    if (toDate.value && event.date > toDate.value) {
        return false;
    }

    return true;
}


/* =========================================
   13. AVAILABILITY FILTER
========================================= */

function matchesAvailabilityFilter(event) {

    const availability = availabilityFilter.value;

    const limitedThreshold = Math.max(
        5,
        Math.ceil(
            (Number(event.capacity) || 0) * 0.10
        )
    );

    if (availability === "open") {
        return event.registrationStatus === "Open" &&
            event.remainingSeats > limitedThreshold;
    }

    if (availability === "limited") {
        return event.registrationStatus === "Open" &&
            event.remainingSeats > 0 &&
            event.remainingSeats <= limitedThreshold;
    }

    if (availability === "full") {
        return event.registrationStatus === "Full";
    }

    if (availability === "closed") {
        return event.registrationStatus === "Closed";
    }

    return true;
}


/* =========================================
   14. SEARCH AND FILTER EVENTS
========================================= */

function getFilteredEvents() {

    const query = searchInput.value.trim().toLowerCase();

    let filtered = events.filter(event => {

        const searchableText = [
            event.title,
            event.description,
            event.venue,
            event.organizer,
            event.categoryName
        ].join(" ").toLowerCase();

        const matchesSearch =
            !query || searchableText.includes(query);

        const matchesCategory =
            selectedCategory === "all" ||
            event.category === selectedCategory;

        const matchesDate = matchesDateFilter(event);

        const matchesCustomDate = matchesCustomDates(event);

        const matchesOrganizer =
            organizerFilter.value === "all" ||
            event.organizer === organizerFilter.value;

        const matchesAvailability =
            matchesAvailabilityFilter(event);

        return matchesSearch &&
            matchesCategory &&
            matchesDate &&
            matchesCustomDate &&
            matchesOrganizer &&
            matchesAvailability;
    });

    switch (sortFilter.value) {

        case "dateDesc":

            filtered.sort((a, b) =>
                new Date(b.startAt) - new Date(a.startAt)
            );

            break;

        case "nameAsc":

            filtered.sort((a, b) =>
                a.title.localeCompare(b.title)
            );

            break;

        case "seats":

            // Fewest remaining seats first.
            filtered.sort((a, b) =>
                a.remainingSeats - b.remainingSeats
            );

            break;

        default:

            filtered.sort((a, b) =>
                new Date(a.startAt) - new Date(b.startAt)
            );
    }

    return filtered;
}


/* =========================================
   15. ACTIVE FILTERS
========================================= */

function updateActiveFilters() {

    const filters = [];

    if (searchInput.value.trim()) {

        filters.push({

            label: `Search: ${searchInput.value.trim()}`,

            clear: () => searchInput.value = ""

        });
    }

    if (selectedCategory !== "all") {

        filters.push({

            label: getCategoryName(selectedCategory),

            clear: () => selectedCategory = "all"

        });
    }

    const selectFilters = [

        [dateFilter, "Date"],
        [availabilityFilter, "Availability"],
        [organizerFilter, "Organizer"]

    ];

    selectFilters.forEach(([element, label]) => {

        if (element.value !== "all") {

            filters.push({

                label: `${label}: ${element.options[element.selectedIndex].text}`,

                clear: () => element.value = "all"

            });
        }
    });

    if (fromDate.value) {

        filters.push({

            label: `From: ${fromDate.value}`,

            clear: () => fromDate.value = ""

        });
    }

    if (toDate.value) {

        filters.push({

            label: `To: ${toDate.value}`,

            clear: () => toDate.value = ""

        });
    }

    activeFilters.innerHTML = filters.map((filter, index) => `

        <span class="active-filter">

            ${escapeHTML(filter.label)}

            <button
                type="button"
                data-remove-filter="${index}"
                aria-label="Remove filter">

                ×

            </button>

        </span>

    `).join("");

    activeFilters.querySelectorAll("[data-remove-filter]")
        .forEach(button => {

            button.addEventListener("click", () => {

                const filter = filters[
                    Number(button.dataset.removeFilter)
                ];

                if (!filter) return;

                filter.clear();

                visibleLimit = 12;

                updateCategoryChipSelection();

                renderEvents();
            });
        });

    const activeCount = filters.length;

    filterBadge.textContent = activeCount;
    filterBadge.hidden = activeCount === 0;

    clearSearch.classList.toggle(
        "visible",
        searchInput.value.length > 0
    );
}


function updateCategoryChipSelection() {

    document.querySelectorAll(".category-chip").forEach(button => {

        button.classList.toggle(
            "active",
            button.dataset.category === selectedCategory
        );

    });
}


/* =========================================
   16. RENDER EVENTS
========================================= */

function renderEvents() {

    const filtered = getFilteredEvents();

    const visibleEvents = filtered.slice(0, visibleLimit);

    eventsGrid.innerHTML = visibleEvents
        .map(createEventCard)
        .join("");

    // GRID / LIST VIEW

    eventsGrid.classList.toggle("list-view", listView);

    viewToggle.textContent = listView ? "▦" : "☷";

    viewToggle.title = listView
        ? "Switch to grid view"
        : "Switch to list view";

    viewToggle.setAttribute(
        "aria-label",
        listView
            ? "Switch to grid view"
            : "Switch to list view"
    );

    // RESULTS COUNT

    resultsCount.textContent =
        `Showing ${visibleEvents.length} of ${filtered.length} events`;

    // EMPTY STATE

    emptyState.hidden = filtered.length !== 0;

    // LOAD MORE

    loadMore.hidden = visibleEvents.length >= filtered.length;

    loadMore.disabled = visibleEvents.length >= filtered.length;

    updateActiveFilters();

    renderSavedEvents();
}


/* =========================================
   17. RENDER SAVED EVENTS
========================================= */

function renderSavedEvents() {

    const savedEvents = savedIds

        .map(id => events.find(event => event.id === id))

        .filter(Boolean)

        .sort((a, b) =>
            new Date(a.startAt) - new Date(b.startAt)
        );

    savedCount.textContent = savedEvents.length;

    savedEmpty.hidden = savedEvents.length > 0;

    savedGrid.innerHTML = savedEvents
        .map(createEventCard)
        .join("");
}


/* =========================================
   18. MODAL SAVE BUTTON
========================================= */

function updateModalSaveButton() {

    if (currentModalId === null) return;

    const isSaved = savedIds.includes(currentModalId);

    modalSave.textContent = isSaved
        ? "♥ Saved"
        : "♡ Save Event";

    modalSave.classList.toggle("saved", isSaved);

    modalSave.setAttribute(
        "aria-pressed",
        String(isSaved)
    );
}


/* =========================================
   19. EVENT DETAILS MODAL
========================================= */

function openEventModal(id) {

    const event = events.find(item => item.id === id);

    if (!event) return;

    currentModalId = id;

    lastFocusedElement = document.activeElement;

    // EVENT VISUAL

    modalVisual.className =
        `modal-visual ${event.category}`;

    modalVisual.replaceChildren();

    if (event.imageUrl) {

        modalVisual.style.backgroundImage =
            `url("${event.imageUrl.replace(/["\\]/g, "")}")`;

        modalVisual.style.backgroundSize = "cover";

        modalVisual.style.backgroundPosition = "center";

    } else {

        modalVisual.style.backgroundImage = "";

        const symbol = document.createElement("span");

        symbol.className = "event-symbol";

        symbol.textContent =
            categorySymbols[event.category] || "🎉";

        modalVisual.appendChild(symbol);
    }

    // BASIC INFORMATION

    modalCategory.textContent = event.categoryName;

    modalTitle.textContent = event.title;

    modalDescription.textContent = event.description;

    // EVENT AND REGISTRATION DETAILS

    const details = [

        ["Category", event.categoryName],

        ["Start", formatDateTime(event.startAt)],

        ["End", formatDateTime(event.endAt)],

        ["Registration Deadline", formatDateTime(event.deadline)],

        ["Venue", event.venue],

        ["Organizer", event.organizer],

        ["Capacity", event.capacity ?? "Not specified"],

        ["Registered Students", event.registeredCount],

        ["Remaining Seats", event.remainingSeats],

        ["Registration Status", event.registrationStatus],

        ["Event Status", event.status]

    ];

    modalDetails.replaceChildren();

    details.forEach(([label, value]) => {

        const item = document.createElement("div");

        item.className = "detail-item";

        const title = document.createElement("span");

        title.textContent = label;

        const content = document.createElement("strong");

        content.textContent = value;

        if (label === "Registration Status") {

            content.classList.add(
                `registration-${String(event.registrationStatus).toLowerCase()}`
            );

        }

        item.append(title, content);

        modalDetails.appendChild(item);
    });

    // REGISTRATION INFORMATION

    const canRegister =
        event.registrationStatus === "Open" &&
        event.remainingSeats > 0;

    if (event.registrationStatus === "Full") {

        modalNotice.textContent =
            "This event is fully booked. No seats are currently available.";

    } else if (event.registrationStatus === "Closed") {

        modalNotice.textContent =
            "Registration for this event is closed.";

    } else {

        modalNotice.textContent =
            `Registration is open! ${event.remainingSeats} seats remaining. Sign in to register.`;
    }

    // REGISTRATION BUTTONS - TOP AND BOTTOM

    const registrationButtonText =
        getAuthToken() && getLoggedInUser()
            ? "Register Now →"
            : "Register to Login →";

    // Existing bottom registration button.

    modalRegister.hidden = !canRegister;

    modalRegister.href =
        `login.html?event=${encodeURIComponent(event.id)}`;

    modalRegister.textContent = registrationButtonText;

    // NEW: Registration button beside event title.

    modalRegisterTop.hidden = !canRegister;

    modalRegisterTop.textContent = registrationButtonText;

    // SAVE BUTTON

    updateModalSaveButton();

    // OPEN MODAL

    eventModal.hidden = false;

    document.body.style.overflow = "hidden";

    $("#modalClose").focus();
}


/* =========================================
   20. CLOSE EVENT MODAL
========================================= */

function closeEventModal() {

    if (eventModal.hidden) return;

    eventModal.hidden = true;

    document.body.style.overflow = "";

    currentModalId = null;

    if (
        lastFocusedElement &&
        document.contains(lastFocusedElement)
    ) {

        lastFocusedElement.focus();
    }
}


/* =========================================
   21. URL CATEGORY SUPPORT
========================================= */

function applyURLCategory() {

    const params = new URLSearchParams(window.location.search);

    const requestedCategory = params.get("category");

    if (requestedCategory) {

        selectedCategory = getCategorySlug(requestedCategory);
    }
}


/* =========================================
   22. RESET FILTERS
========================================= */

function resetFilters() {

    searchInput.value = "";

    selectedCategory = "all";

    dateFilter.value = "all";

    availabilityFilter.value = "all";

    organizerFilter.value = "all";

    fromDate.value = "";

    toDate.value = "";

    fromDate.max = "";

    toDate.min = localDateString();

    sortFilter.value = "dateAsc";

    visibleLimit = 12;

    updateCategoryChipSelection();

    renderEvents();
}


/* =========================================
   23. MOBILE NAVIGATION
========================================= */

function openMenu() {

    mobileMenu.classList.add("open");

    menuOverlay.classList.add("open");

    document.body.classList.add("menu-open");

    mobileMenu.setAttribute("aria-hidden", "false");

    menuToggle.setAttribute("aria-expanded", "true");

    menuClose.focus();
}


function closeMenu() {

    mobileMenu.classList.remove("open");

    menuOverlay.classList.remove("open");

    document.body.classList.remove("menu-open");

    mobileMenu.setAttribute("aria-hidden", "true");

    menuToggle.setAttribute("aria-expanded", "false");

    menuToggle.focus();
}


menuToggle.addEventListener("click", openMenu);

menuClose.addEventListener("click", closeMenu);

menuOverlay.addEventListener("click", closeMenu);


mobileMenu.querySelectorAll("a").forEach(link => {

    link.addEventListener("click", () => {

        mobileMenu.classList.remove("open");

        menuOverlay.classList.remove("open");

        document.body.classList.remove("menu-open");

        mobileMenu.setAttribute("aria-hidden", "true");

        menuToggle.setAttribute("aria-expanded", "false");
    });
});


/* =========================================
   24. EVENT LISTENERS
========================================= */

// Search

searchInput.addEventListener("input", () => {

    visibleLimit = 12;

    renderEvents();
});


// Clear search

clearSearch.addEventListener("click", () => {

    searchInput.value = "";

    searchInput.focus();

    renderEvents();
});


// Date, availability, organizer and sorting filters

[

    dateFilter,
    availabilityFilter,
    organizerFilter,
    fromDate,
    toDate,
    sortFilter

].forEach(element => {

    element.addEventListener("change", () => {

        visibleLimit = 12;

        renderEvents();
    });
});


// Advanced filters panel

filterToggle.addEventListener("click", () => {

    filtersPanel.hidden = !filtersPanel.hidden;

    filterToggle.setAttribute(
        "aria-expanded",
        String(!filtersPanel.hidden)
    );
});


// Reset filters

$("#resetFilters").addEventListener("click", resetFilters);

$("#emptyReset").addEventListener("click", resetFilters);


// Load more

loadMore.addEventListener("click", () => {

    visibleLimit += 12;

    renderEvents();
});


// Grid / list view

viewToggle.addEventListener("click", () => {

    listView = !listView;

    renderEvents();
});


/* =========================================
   24A. ENTIRE EVENT CARD CLICKABLE
========================================= */

document.addEventListener("click", event => {

    // Find clicked elements.

    const saveButton = event.target.closest("[data-save]");

    const detailsButton = event.target.closest("[data-details]");

    const eventCard = event.target.closest("[data-event-card]");


    // 1. SAVE BUTTON

    if (saveButton) {

        toggleSavedEvent(Number(saveButton.dataset.save));

        return;
    }


    // 2. VIEW DETAILS BUTTON

    if (detailsButton) {

        openEventModal(Number(detailsButton.dataset.details));

        return;
    }


    // 3. ENTIRE EVENT CARD

    if (eventCard) {

        if (event.target.closest("a, input, select, textarea, label")) {
            return;
        }

        openEventModal(Number(eventCard.dataset.eventCard));
    }

});


// Keyboard accessibility for event cards.

document.addEventListener("keydown", event => {

    const eventCard = event.target.closest("[data-event-card]");

    if (!eventCard || event.target !== eventCard) return;

    if (event.key === "Enter" || event.key === " ") {

        event.preventDefault();

        openEventModal(Number(eventCard.dataset.eventCard));
    }

});


// Existing bottom event registration button.

modalRegister.addEventListener("click", event => {

    event.preventDefault();

    if (currentModalId !== null) {

        registerForEvent(currentModalId);
    }
});


// NEW: Top registration button beside event title.

modalRegisterTop.addEventListener("click", () => {

    if (currentModalId !== null) {

        registerForEvent(currentModalId);
    }

});


// Modal close

$("#modalClose").addEventListener("click", closeEventModal);


eventModal.addEventListener("click", event => {

    if (event.target === eventModal) {

        closeEventModal();
    }
});


// Modal save button

modalSave.addEventListener("click", () => {

    if (currentModalId !== null) {

        toggleSavedEvent(currentModalId);
    }
});


// Footer category links

document.querySelectorAll("[data-footer-category]").forEach(link => {

    link.addEventListener("click", () => {

        selectedCategory = getCategorySlug(
            link.dataset.footerCategory
        );

        visibleLimit = 12;

        updateCategoryChipSelection();

        renderEvents();
    });
});


// Escape key

document.addEventListener("keydown", event => {

    if (event.key === "Escape") {

        if (!eventModal.hidden) {

            closeEventModal();

        } else if (mobileMenu.classList.contains("open")) {

            closeMenu();
        }
    }
});


/* =========================================
   25. LOAD EVENTS FROM FLASK API
========================================= */

async function loadEvents() {

    try {

        if (!API_BASE) {

            throw new Error(
                "API base URL is not configured in config.js."
            );
        }

        eventsGrid.innerHTML = "";

        emptyState.hidden = false;

        emptyState.querySelector("h3").textContent =
            "Loading events...";

        emptyState.querySelector("p").textContent =
            "Please wait while we fetch published events.";

        const response = await fetch(EVENTS_API);

        if (!response.ok) {

            throw new Error(
                `Events API returned HTTP ${response.status}`
            );
        }

        const result = await response.json();

        if (!result.success || !Array.isArray(result.events)) {

            throw new Error(
                "Invalid events response received from server."
            );
        }

        // Normalize database events.

        events = result.events

            .map(normalizeEvent)

            .filter(event =>

                Number.isInteger(event.id) &&

                event.startAt &&

                !Number.isNaN(new Date(event.startAt).getTime())

            );

        // Remove saved IDs for unavailable events.

        savedIds = savedIds.filter(id =>

            events.some(event => event.id === id)

        );

        persistSavedIds();

        // Update statistics.

        const today = localDateString();

        $("#totalEvents").textContent = events.length;

        $("#upcomingCount").textContent = events.filter(event =>

            event.date >= today

        ).length;

        // Category chips.

        createCategoryChips();

        // Organizer filter.

        populateOrganizerFilter();

        // Apply URL category.

        updateCategoryChipSelection();

        // Render events.

        renderEvents();

        if (events.length === 0) {

            emptyState.hidden = false;

            emptyState.querySelector("h3").textContent =
                "No published events";

            emptyState.querySelector("p").textContent =
                "There are currently no published events available.";
        }

    } catch (error) {

        console.error("Events loading error:", error);

        events = [];

        eventsGrid.replaceChildren();

        emptyState.hidden = false;

        emptyState.querySelector("h3").textContent =
            "Unable to load events";

        emptyState.querySelector("p").textContent =
            "Please check your connection and try again later.";

        resultsCount.textContent = "Events unavailable";

        loadMore.hidden = true;

        $("#totalEvents").textContent = "—";

        $("#upcomingCount").textContent = "—";
    }
}


/* =========================================
   26. INITIALIZE PAGE
========================================= */

async function initializePage() {

    $("#footerYear").textContent = new Date().getFullYear();

    // Event mode is not currently provided by the API.

    typeFilter.disabled = true;

    // Availability filter is supported by events.py.

    availabilityFilter.disabled = false;

    // Correct sorting label.

    const seatsOption = sortFilter.querySelector(
        'option[value="seats"]'
    );

    if (seatsOption) {

        seatsOption.textContent = "Fewest seats remaining";
    }

    // Date range restrictions.

    const today = localDateString();

    fromDate.min = today;

    toDate.min = today;

    fromDate.addEventListener("change", () => {

        toDate.min = fromDate.value || today;

        if (toDate.value && toDate.value < fromDate.value) {

            toDate.value = fromDate.value;
        }
    });

    toDate.addEventListener("change", () => {

        fromDate.max = toDate.value || "";
    });

    // Apply URL category.

    applyURLCategory();

    // Load database events.

    await loadEvents();

    // Automatically register after returning from login.

    await handlePendingEventRegistration();

    // Refresh header after authentication.

    updateHeaderAuth();
}


initializePage();
