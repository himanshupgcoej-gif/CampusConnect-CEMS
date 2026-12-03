
/* =========================================
   CAMPUSCONNECT - EXPLORE EVENTS
   Dynamic events from Flask API
   Shared Authentication & Navigation
========================================= */

"use strict";


/* =========================================
   1. API CONFIGURATION
========================================= */

const API_BASE = window.CEMS_API_BASE_URL;
const EVENTS_API = `${API_BASE}/events`;


/* =========================================
   1A. SHARED AUTHENTICATION
   Managed by auth-header.js
========================================= */

function getAuthData() {

    if (!window.CEMSAuthHeader) {

        console.error("auth-header.js is not loaded.");

        return {
            token: null,
            user: null,
            role: null,
            isLoggedIn: false,
            dashboardURL: null
        };
    }

    return window.CEMSAuthHeader.getAuthData();
}


function getAuthToken() {
    return getAuthData().token || null;
}


function getLoggedInUser() {
    return getAuthData().user || null;
}


function clearAuthData() {

    if (window.CEMSAuthHeader) {
        window.CEMSAuthHeader.clear();
    }
}


function updateHeaderAuth() {

    if (window.CEMSAuthHeader) {
        window.CEMSAuthHeader.refresh();
    }
}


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


/* =========================================
   2A. TOP REGISTRATION BUTTON
========================================= */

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


const modalTitleRow = document.createElement("div");

modalTitleRow.className = "modal-title-register-row";

modalTitle.parentNode.insertBefore(
    modalTitleRow,
    modalTitle
);

modalTitleRow.append(
    modalTitle,
    modalRegisterTop
);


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


/* =========================================
   5A. REGISTRATION FEE FORMATTER
========================================= */

function formatRegistrationFee(event) {

    const isPaid =
        event.isPaid === true ||
        event.isPaid === 1 ||
        String(event.isPaid).toLowerCase() === "true";

    if (!isPaid) {
        return "Free";
    }

    const fee = Number(event.registrationFee);

    if (
        event.registrationFee === null ||
        event.registrationFee === undefined ||
        event.registrationFee === "" ||
        !Number.isFinite(fee)
    ) {
        return "Fee information unavailable";
    }

    return `₹${fee.toFixed(2)}`;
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

        // NEW: PAID EVENT INFORMATION
        isPaid:
            event.is_paid === true ||
            event.is_paid === 1 ||
            String(event.is_paid).toLowerCase() === "true",

        registrationFee:
            event.registration_fee !== null &&
            event.registration_fee !== undefined
                ? Number(event.registration_fee)
                : null,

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

        showToast(
            "API configuration is missing. Please try again later."
        );

        return;
    }

    const selectedEvent = events.find(
        item => item.id === Number(eventId)
    );

    if (!selectedEvent) {

        showToast(
            "Event details could not be found. Please refresh the page."
        );

        return;
    }

    const token = getAuthToken();

    const user = getLoggedInUser();


    if (!token || !user) {

        window.location.href =
            `login.html?event=${encodeURIComponent(selectedEvent.id)}`;

        return;
    }


    if (
        String(user.role || "").toLowerCase() !== "student"
    ) {

        showToast(
            "Only student accounts can register for events."
        );

        return;
    }


    if (

        selectedEvent.registrationStatus !== "Open" ||

        selectedEvent.remainingSeats <= 0

    ) {

        showToast(
            "Registration is not available for this event."
        );

        return;
    }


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

            throw new Error(
                "The server returned an invalid response."
            );
        }


        if (response.status === 401) {

            clearAuthData();

            updateHeaderAuth();

            showToast(
                "Your session has expired. Please log in again."
            );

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

                result.message ||

                "Registration failed. Please try again."

            );
        }


        showToast(

            result.message ||

            "Registration successful! Your request has been submitted."

        );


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


/* =========================================
   8B. PENDING REGISTRATION AFTER LOGIN
========================================= */

async function handlePendingEventRegistration() {

    const params = new URLSearchParams(window.location.search);

    const eventId = params.get("register_event");

    if (!eventId) return;


    params.delete("register_event");

    const newQuery = params.toString();

    const newURL = newQuery

        ? `${window.location.pathname}?${newQuery}${window.location.hash}`

        : `${window.location.pathname}${window.location.hash}`;


    window.history.replaceState(
        {},
        document.title,
        newURL
    );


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


    updateCategoryChipSelection();


    if (!container.dataset.listenerAttached) {

        container.addEventListener("click", event => {

            const button = event.target.closest(".category-chip");

            if (!button || !container.contains(button)) return;


            selectedCategory = button.dataset.category;

            visibleLimit = 12;

            updateCategoryChipSelection();

            renderEvents();

        });

        container.dataset.listenerAttached = "true";
    }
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


    resultsCount.textContent =

        `Showing ${visibleEvents.length} of ${filtered.length} events`;


    emptyState.hidden = filtered.length !== 0;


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

        // NEW: REGISTRATION FEE
        ["Registration Fee", formatRegistrationFee(event)],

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


    // REGISTRATION BUTTONS

    const auth = getAuthData();

    const registrationButtonText =

        auth.isLoggedIn

            ? "Register Now →"

            : "Register to Login →";


    modalRegister.hidden = !canRegister;

    modalRegister.href =

        `login.html?event=${encodeURIComponent(event.id)}`;

    modalRegister.textContent = registrationButtonText;


    modalRegisterTop.hidden = !canRegister;

    modalRegisterTop.textContent = registrationButtonText;


    updateModalSaveButton();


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
   Managed by auth-header.js
========================================= */


/* =========================================
   24. EVENT LISTENERS
========================================= */

// SEARCH

searchInput.addEventListener("input", () => {

    visibleLimit = 12;

    renderEvents();

});


// CLEAR SEARCH

clearSearch.addEventListener("click", () => {

    searchInput.value = "";

    searchInput.focus();

    visibleLimit = 12;

    renderEvents();

});


// DATE, AVAILABILITY, ORGANIZER AND SORTING FILTERS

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


// ADVANCED FILTERS PANEL

filterToggle.addEventListener("click", () => {

    filtersPanel.hidden = !filtersPanel.hidden;


    filterToggle.setAttribute(

        "aria-expanded",

        String(!filtersPanel.hidden)

    );

});


// RESET FILTERS

$("#resetFilters").addEventListener("click", resetFilters);

$("#emptyReset").addEventListener("click", resetFilters);


// LOAD MORE

loadMore.addEventListener("click", () => {

    visibleLimit += 12;

    renderEvents();

});


// GRID / LIST VIEW

viewToggle.addEventListener("click", () => {

    listView = !listView;

    renderEvents();

});


/* =========================================
   24A. ENTIRE EVENT CARD CLICKABLE
========================================= */

document.addEventListener("click", event => {


    const saveButton = event.target.closest("[data-save]");

    const detailsButton = event.target.closest("[data-details]");

    const eventCard = event.target.closest("[data-event-card]");


    // SAVE BUTTON

    if (saveButton) {

        toggleSavedEvent(Number(saveButton.dataset.save));

        return;
    }


    // VIEW DETAILS BUTTON

    if (detailsButton) {

        openEventModal(Number(detailsButton.dataset.details));

        return;
    }


    // ENTIRE EVENT CARD

    if (eventCard) {

        if (

            event.target.closest(

                "a, input, select, textarea, label, button"

            )

        ) {

            return;
        }


        openEventModal(Number(eventCard.dataset.eventCard));
    }

});


// KEYBOARD ACCESSIBILITY FOR EVENT CARDS

document.addEventListener("keydown", event => {

    const eventCard = event.target.closest("[data-event-card]");

    if (!eventCard || event.target !== eventCard) return;


    if (event.key === "Enter" || event.key === " ") {

        event.preventDefault();

        openEventModal(Number(eventCard.dataset.eventCard));

    }

});


// BOTTOM EVENT REGISTRATION BUTTON

modalRegister.addEventListener("click", event => {

    event.preventDefault();


    if (currentModalId !== null) {

        registerForEvent(currentModalId);
    }

});


// TOP EVENT REGISTRATION BUTTON

modalRegisterTop.addEventListener("click", () => {


    if (currentModalId !== null) {

        registerForEvent(currentModalId);
    }

});


// MODAL CLOSE

$("#modalClose").addEventListener("click", closeEventModal);


eventModal.addEventListener("click", event => {

    if (event.target === eventModal) {

        closeEventModal();
    }

});


// MODAL SAVE BUTTON

modalSave.addEventListener("click", () => {

    if (currentModalId !== null) {

        toggleSavedEvent(currentModalId);
    }

});


// FOOTER CATEGORY LINKS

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


// ESCAPE KEY - EVENT MODAL ONLY

document.addEventListener("keydown", event => {

    if (event.key === "Escape" && !eventModal.hidden) {

        closeEventModal();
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


        // NORMALIZE DATABASE EVENTS

        events = result.events

            .map(normalizeEvent)

            .filter(event =>

                Number.isInteger(event.id) &&

                event.startAt &&

                !Number.isNaN(new Date(event.startAt).getTime())

            );


        // REMOVE SAVED IDS FOR UNAVAILABLE EVENTS

        savedIds = savedIds.filter(id =>

            events.some(event => event.id === id)

        );


        persistSavedIds();


        // UPDATE STATISTICS

        const today = localDateString();


        $("#totalEvents").textContent = events.length;


        $("#upcomingCount").textContent = events.filter(event =>

            event.date >= today

        ).length;


        // CATEGORY CHIPS

        createCategoryChips();


        // ORGANIZER FILTER

        populateOrganizerFilter();


        // CATEGORY SELECTION

        updateCategoryChipSelection();


        // RENDER EVENTS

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


    // FOOTER YEAR

    $("#footerYear").textContent = new Date().getFullYear();


    // EVENT MODE IS NOT CURRENTLY PROVIDED BY THE API

    typeFilter.disabled = true;


    // AVAILABILITY FILTER IS SUPPORTED BY EVENTS API

    availabilityFilter.disabled = false;


    // CORRECT SORTING LABEL

    const seatsOption = sortFilter.querySelector(

        'option[value="seats"]'

    );


    if (seatsOption) {

        seatsOption.textContent = "Fewest seats remaining";
    }


    // DATE RANGE RESTRICTIONS

    const today = localDateString();


    fromDate.min = today;

    toDate.min = today;


    fromDate.addEventListener("change", () => {


        toDate.min = fromDate.value || today;


        if (

            toDate.value &&

            toDate.value < fromDate.value

        ) {

            toDate.value = fromDate.value;
        }

    });


    toDate.addEventListener("change", () => {

        fromDate.max = toDate.value || "";

    });


    // APPLY URL CATEGORY

    applyURLCategory();


    // LOAD DATABASE EVENTS

    await loadEvents();


    // AUTOMATICALLY REGISTER AFTER RETURNING FROM LOGIN

    await handlePendingEventRegistration();


    // REFRESH SHARED NAVIGATION

    window.CEMSAuthHeader?.refresh();

}


/* =========================================
   27. START APPLICATION
========================================= */

initializePage();
