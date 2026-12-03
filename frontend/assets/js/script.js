
/* =========================================
   1. MOBILE NAVIGATION DRAWER
========================================= */

document.addEventListener("DOMContentLoaded", () => {

    // DOM elements
    const menuToggle = document.getElementById("menuToggle");
    const mobileMenu = document.getElementById("mobileMenu");
    const menuOverlay = document.getElementById("menuOverlay");
    const menuClose = document.getElementById("menuClose");

    // Check required elements
    if (!menuToggle || !mobileMenu || !menuOverlay) {
        console.error("Navigation drawer elements not found.");
        return;
    }

    // OPEN MENU
    function openMenu() {

        mobileMenu.classList.add("open");
        menuOverlay.classList.add("visible");
        menuToggle.classList.add("active");

        menuToggle.setAttribute("aria-expanded", "true");
        menuToggle.setAttribute("aria-label", "Close navigation menu");

        mobileMenu.setAttribute("aria-hidden", "false");

        document.body.style.overflow = "hidden";

        if (menuClose) {
            menuClose.focus();
        }

    }

    // CLOSE MENU
    function closeMenu() {

        if (!mobileMenu.classList.contains("open")) return;

        menuToggle.focus();

        mobileMenu.classList.remove("open");
        menuOverlay.classList.remove("visible");
        menuToggle.classList.remove("active");

        menuToggle.setAttribute("aria-expanded", "false");
        menuToggle.setAttribute("aria-label", "Open navigation menu");

        mobileMenu.setAttribute("aria-hidden", "true");

        document.body.style.overflow = "";

    }

    // OPEN MENU BUTTON
    menuToggle.addEventListener("click", () => {

        if (mobileMenu.classList.contains("open")) {
            closeMenu();
        } else {
            openMenu();
        }

    });

    // CLOSE BUTTON
    if (menuClose) {
        menuClose.addEventListener("click", closeMenu);
    }

    // CLICK OUTSIDE MENU
    menuOverlay.addEventListener("click", closeMenu);

    // CLOSE USING ESCAPE
    document.addEventListener("keydown", (event) => {

        if (
            event.key === "Escape" &&
            mobileMenu.classList.contains("open")
        ) {
            closeMenu();
        }

    });

    // CLOSE AFTER CLICKING LINKS OR MENU ACTIONS
    // Event delegation also handles dynamically created account links.
    mobileMenu.addEventListener("click", (event) => {

        const clickedElement = event.target.closest(
            ".menu-links a, .account-links a, .menu-cta"
        );

        if (clickedElement) {
            closeMenu();
        }

    });

});


/* =========================================
   2. UPCOMING EVENTS FUNCTIONALITY
   Fetch upcoming published events from Flask
========================================= */

document.addEventListener("DOMContentLoaded", () => {

    const section = document.querySelector("#upcoming-events");

    if (!section) return;

    const API_BASE = window.CEMS_API_BASE_URL;

    const eventsGrid = section.querySelector(".events-grid");
    const filterButtons = section.querySelectorAll(".filter-btn");
    const noEventsMessage = section.querySelector(".no-events");

    if (!eventsGrid || !noEventsMessage) return;

    // Keep the existing card structure and CSS classes.
    const originalCard = eventsGrid.querySelector(".event-card");

    if (!originalCard) {
        console.error("Event card template not found.");
        return;
    }

    const eventCardTemplate = originalCard.cloneNode(true);

    // Remove hardcoded cards. They will be replaced by API data.
    eventsGrid.replaceChildren();

    let allEvents = [];
    let selectedCategory = "all";


    // CATEGORY NORMALIZATION
    function getCategorySlug(categoryName) {

        const category = String(categoryName || "general")
            .trim()
            .toLowerCase();

        const aliases = {
            "technical": "technical",
            "cultural": "cultural",
            "sports": "sports",
            "sport": "sports",
            "workshop": "workshop",
            "seminar": "seminar",
            "other": "other",
            "general": "general"
        };

        return aliases[category] || category.replace(/\s+/g, "-");

    }


    // CATEGORY SYMBOLS
    function getCategorySymbol(category) {

        const symbols = {
            technical: "💻",
            cultural: "🎭",
            sports: "🏆",
            workshop: "🛠️",
            seminar: "🎓",
            other: "🎉",
            general: "🎉"
        };

        return symbols[category] || "🎉";

    }


    // FORMAT DATE
    function formatEventDate(dateValue) {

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


    // FORMAT DATE AND TIME FOR EVENT DETAILS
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


    // CREATE A DETAIL ROW SAFELY
    function createDetail(label, value) {

        const paragraph = document.createElement("p");

        const strong = document.createElement("strong");

        strong.textContent = `${label}: `;

        const span = document.createElement("span");

        span.textContent = value || "Not available";

        paragraph.append(strong, span);

        return paragraph;

    }


    // CREATE EVENT CARD
    function createEventCard(event) {

        const card = eventCardTemplate.cloneNode(true);

        const categoryName = event.category_name || "General";

        const category = getCategorySlug(categoryName);

        const eventDate = formatEventDate(event.start_at);

        card.dataset.category = category;

        card.hidden = false;

        // CATEGORY VISUAL
        const visual = card.querySelector(".event-visual");

        if (visual) {

            visual.classList.add(`${category}-visual`);

        }

        // CATEGORY NAME
        const categoryLabel = card.querySelector(".event-category");

        if (categoryLabel) {
            categoryLabel.textContent = categoryName;
        }

        // CATEGORY SYMBOL
        const symbol = card.querySelector(".event-symbol");

        if (symbol) {
            symbol.textContent = getCategorySymbol(category);
        }

        // EVENT DATE
        const dateContainer = card.querySelector(".event-date");

        if (dateContainer) {

            const day = dateContainer.querySelector("strong");

            if (day) {
                day.textContent = eventDate.day;
            }

            const month = dateContainer.querySelector("span");

            if (month) {
                month.textContent = eventDate.month;
            }

        }

        // EVENT TITLE
        const title = card.querySelector(".event-info h3");

        if (title) {
            title.textContent = event.event_title || "Untitled Event";
        }

        // EVENT DESCRIPTION
        const description = card.querySelector(".event-description");

        if (description) {

            description.textContent =
                event.description || "More information about this event will be available soon.";

        }

        // EVENT META / VENUE
        const meta = card.querySelector(".event-meta");

        if (meta) {
            meta.textContent = event.venue || "Venue to be announced";
        }

        // EVENT DETAILS
        const extraDetails = card.querySelector(".event-extra");

        if (extraDetails) {

            extraDetails.replaceChildren();

            extraDetails.append(
                createDetail("Venue", event.venue),
                createDetail("Starts", formatDateTime(event.start_at)),
                createDetail("Ends", formatDateTime(event.end_at)),
                createDetail("Registration Deadline", formatDateTime(event.registration_deadline)),
                createDetail(
                    "Available Capacity",
                    event.capacity !== null && event.capacity !== undefined
                        ? String(event.capacity)
                        : "Not specified"
                ),
                createDetail("Organizer", event.organizer_name)
            );

            extraDetails.hidden = true;

        }


        /* =========================================
           ENTIRE EVENT CARD CLICK FUNCTIONALITY
           Click anywhere on the card to show/hide
           event details.
        ========================================= */

        const detailsButton = card.querySelector(".details-btn");

        if (detailsButton && extraDetails) {

            const label = detailsButton.querySelector(".details-label");

            // INITIAL STATE
            detailsButton.setAttribute("aria-expanded", "false");

            extraDetails.hidden = true;

            card.classList.remove("details-open");

            if (label) {
                label.textContent = "View Details";
            }


            // TOGGLE EVENT DETAILS
            function toggleEventDetails() {

                const isExpanded =
                    detailsButton.getAttribute("aria-expanded") === "true";

                // Show or hide details
                extraDetails.hidden = isExpanded;

                // Update accessibility state
                detailsButton.setAttribute(
                    "aria-expanded",
                    String(!isExpanded)
                );

                // Update button label
                if (label) {

                    label.textContent = isExpanded
                        ? "View Details"
                        : "Hide Details";

                }

                // Update card appearance
                card.classList.toggle("details-open", !isExpanded);

            }


            // CLICK ANYWHERE ON THE EVENT CARD
            card.addEventListener("click", (clickEvent) => {

                // Ignore clicks on unrelated interactive elements.
                // The View Details button is intentionally not excluded.
                if (
                    clickEvent.target.closest(
                        "a, input, select, textarea"
                    )
                ) {
                    return;
                }

                toggleEventDetails();

            });

        }


        // OPTIONAL EVENT IMAGE
        // Existing category-themed CSS visuals remain the fallback.
        if (event.image_url && visual) {

            visual.style.backgroundImage =
                `url("${event.image_url.replace(/["\\]/g, "")}")`;

            visual.style.backgroundSize = "cover";
            visual.style.backgroundPosition = "center";

        }

        return card;

    }


    // APPLY CATEGORY FILTER
    function applyEventFilter() {

        const cards = eventsGrid.querySelectorAll(".event-card");

        let visibleCount = 0;

        cards.forEach(card => {

            const matchesCategory =
                selectedCategory === "all" ||
                card.dataset.category === selectedCategory;

            card.hidden = !matchesCategory;

            if (matchesCategory) {
                visibleCount++;
            }

        });

        if (noEventsMessage) {

            noEventsMessage.hidden = visibleCount !== 0;

            if (visibleCount === 0) {
                noEventsMessage.textContent =
                    "No upcoming events found in this category.";
            }

        }

    }


    // CATEGORY FILTER BUTTONS
    filterButtons.forEach(button => {

        button.addEventListener("click", () => {

            selectedCategory = button.dataset.filter || "all";

            filterButtons.forEach(filterButton => {

                const isActive = filterButton === button;

                filterButton.classList.toggle("active", isActive);

                filterButton.setAttribute(
                    "aria-pressed",
                    String(isActive)
                );

            });

            applyEventFilter();

        });

    });


    // LOAD UPCOMING EVENTS FROM BACKEND
    async function loadUpcomingEvents() {

        try {

            if (!API_BASE) {
                throw new Error("API base URL is not configured.");
            }

            noEventsMessage.hidden = false;

            noEventsMessage.textContent = "Loading upcoming events...";

            const response = await fetch(
                `${API_BASE}/events/upcoming`
            );

            if (!response.ok) {
                throw new Error("Unable to retrieve upcoming events.");
            }

            const result = await response.json();

            if (
                !result.success ||
                !Array.isArray(result.events)
            ) {
                throw new Error("Invalid events response from server.");
            }

            allEvents = result.events;

            // Show only the first four upcoming events on homepage.
            const homepageEvents = allEvents.slice(0, 4);

            eventsGrid.replaceChildren();

            if (homepageEvents.length === 0) {

                noEventsMessage.hidden = false;

                noEventsMessage.textContent =
                    "No upcoming events available right now. Please check back later.";

                return;

            }

            homepageEvents.forEach(event => {

                const card = createEventCard(event);

                eventsGrid.appendChild(card);

            });

            // Apply currently selected filter.
            applyEventFilter();

        } catch (error) {

            console.error("Upcoming events loading error:", error);

            eventsGrid.replaceChildren();

            noEventsMessage.hidden = false;

            noEventsMessage.textContent =
                "Unable to load upcoming events. Please try again later.";

        }

    }


    // LOAD EVENTS WHEN HOMEPAGE OPENS
    loadUpcomingEvents();

});


/* =========================================
   3. EVENT CATEGORIES SECTION
========================================= */

document.addEventListener("DOMContentLoaded", () => {

    const categoryCards = document.querySelectorAll(
        "#event-categories .category-card"
    );

    categoryCards.forEach((card) => {

        card.addEventListener("click", () => {

            const category = card.dataset.category;

            console.log("Selected event category:", category);

        });

    });

});


/* =========================================
   4. LIVE STUDENT TESTIMONIALS
   Fetch approved feedback from Flask API
========================================= */

document.addEventListener("DOMContentLoaded", () => {

    const API_BASE = window.CEMS_API_BASE_URL;

    const avatar = document.getElementById("student-avatar");
    const name = document.getElementById("student-name");
    const course = document.getElementById("student-course");
    const stars = document.getElementById("testimonial-stars");
    const feedback = document.getElementById("testimonial-text");
    const eventName = document.getElementById("testimonial-event-name");
    const card = document.getElementById("testimonial-card");
    const dotsContainer = document.getElementById("testimonial-dots");
    const counter = document.getElementById("testimonial-counter");
    const previousButton = document.getElementById("testimonial-prev");
    const nextButton = document.getElementById("testimonial-next");

    // Stop if testimonial section is not present.
    if (
        !avatar ||
        !name ||
        !course ||
        !stars ||
        !feedback ||
        !eventName ||
        !card ||
        !dotsContainer ||
        !counter ||
        !previousButton ||
        !nextButton
    ) {
        return;
    }

    let testimonials = [];
    let currentIndex = 0;


    // GENERATE INITIALS FROM STUDENT NAME
    function getInitials(studentName) {

        return String(studentName || "Student")
            .trim()
            .split(/\s+/)
            .slice(0, 2)
            .map(word => word.charAt(0).toUpperCase())
            .join("");

    }


    // SHOW A TESTIMONIAL
    function showTestimonial(index) {

        if (testimonials.length === 0) return;

        currentIndex =
            (index + testimonials.length) % testimonials.length;

        const student = testimonials[currentIndex];

        avatar.textContent = getInitials(student.student_name);

        name.textContent = student.student_name;

        course.textContent = "CampusConnect Student";

        stars.textContent =
            "★".repeat(student.rating) +
            "☆".repeat(5 - student.rating);

        stars.setAttribute(
            "aria-label",
            `${student.rating} out of 5 stars`
        );

        feedback.textContent = student.experience;

        eventName.textContent = "Student Experience";

        counter.textContent =
            `${currentIndex + 1} / ${testimonials.length}`;

        // UPDATE NAVIGATION DOTS
        const dots = dotsContainer.querySelectorAll(
            ".testimonial-dot"
        );

        dots.forEach((dot, dotIndex) => {

            const isActive = dotIndex === currentIndex;

            dot.classList.toggle("active", isActive);

            if (isActive) {
                dot.setAttribute("aria-current", "true");
            } else {
                dot.removeAttribute("aria-current");
            }

        });

        // REPLAY CARD ENTRANCE ANIMATION
        card.style.animation = "none";

        void card.offsetWidth;

        card.style.animation = "";

    }


    // CREATE NAVIGATION DOTS
    function createTestimonialDots() {

        dotsContainer.replaceChildren();

        testimonials.forEach((student, index) => {

            const dot = document.createElement("button");

            dot.type = "button";
            dot.className = "testimonial-dot";

            dot.setAttribute(
                "aria-label",
                `Show testimonial ${index + 1}: ${student.student_name}`
            );

            dot.addEventListener("click", () => {
                showTestimonial(index);
            });

            dotsContainer.appendChild(dot);

        });

    }


    // SHOW MESSAGE WHEN NO APPROVED TESTIMONIALS EXIST
    function showEmptyTestimonials() {

        avatar.textContent = "CC";

        name.textContent = "Be the First to Share";

        course.textContent = "Your experience matters";

        stars.textContent = "☆☆☆☆☆";

        stars.setAttribute("aria-label", "No ratings yet");

        feedback.textContent =
            "No approved student experiences are available yet. Share your experience and inspire others!";

        eventName.textContent = "Student Experiences";

        counter.textContent = "0 / 0";

        dotsContainer.replaceChildren();

        previousButton.disabled = true;

        nextButton.disabled = true;

    }


    // FETCH APPROVED TESTIMONIALS FROM BACKEND
    async function loadTestimonials() {

        try {

            if (!API_BASE) {
                throw new Error("API base URL is not configured.");
            }

            const response = await fetch(
                `${API_BASE}/feedback/approved`
            );

            if (!response.ok) {
                throw new Error("Unable to load student testimonials.");
            }

            const result = await response.json();

            if (
                !result.success ||
                !Array.isArray(result.testimonials)
            ) {
                throw new Error("Invalid testimonials response.");
            }

            // USE ONLY VALID APPROVED TESTIMONIAL DATA
            testimonials = result.testimonials.filter(student => {

                return (
                    typeof student.student_name === "string" &&
                    typeof student.experience === "string" &&
                    Number.isInteger(student.rating) &&
                    student.rating >= 1 &&
                    student.rating <= 5
                );

            });

            if (testimonials.length === 0) {

                showEmptyTestimonials();

                return;

            }

            previousButton.disabled = false;

            nextButton.disabled = false;

            createTestimonialDots();

            showTestimonial(0);

        } catch (error) {

            console.error("Testimonial loading error:", error);

            avatar.textContent = "CC";

            name.textContent = "Student Experiences";

            course.textContent = "CampusConnect";

            stars.textContent = "☆☆☆☆☆";

            stars.setAttribute(
                "aria-label",
                "Testimonials unavailable"
            );

            feedback.textContent =
                "Student experiences are temporarily unavailable. Please try again later.";

            eventName.textContent = "CampusConnect";

            counter.textContent = "—";

            dotsContainer.replaceChildren();

            previousButton.disabled = true;

            nextButton.disabled = true;

        }

    }


    // PREVIOUS TESTIMONIAL
    previousButton.addEventListener("click", () => {

        showTestimonial(currentIndex - 1);

    });


    // NEXT TESTIMONIAL
    nextButton.addEventListener("click", () => {

        showTestimonial(currentIndex + 1);

    });


    // LOAD TESTIMONIALS WHEN HOMEPAGE OPENS
    loadTestimonials();

});


/* =========================================
   5. WEBSITE FOOTER JAVASCRIPT
========================================= */

document.addEventListener("DOMContentLoaded", () => {

    // AUTOMATICALLY UPDATE COPYRIGHT YEAR
    const footerYear = document.getElementById("footer-year");

    if (footerYear) {
        footerYear.textContent = new Date().getFullYear();
    }


    // BACK-TO-TOP BUTTON
    const backToTopButton = document.getElementById("back-to-top");

    if (backToTopButton) {

        backToTopButton.addEventListener("click", () => {

            const prefersReducedMotion = window.matchMedia(
                "(prefers-reduced-motion: reduce)"
            ).matches;

            window.scrollTo({
                top: 0,
                behavior: prefersReducedMotion ? "auto" : "smooth"
            });

        });

    }

});
