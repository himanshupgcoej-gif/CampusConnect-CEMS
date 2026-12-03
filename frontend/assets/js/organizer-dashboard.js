
// =====================================================
// CAMPUSCONNECT - ORGANIZER DASHBOARD
// =====================================================

const API_BASE = String(window.CEMS_API_BASE_URL || "").replace(/\/$/, "");

let organizerUser = null;
let authToken = null;
let myEvents = [];
let selectedRegistrations = [];
let selectedCertificates = [];

// =====================================================
// HELPER FUNCTIONS
// =====================================================

function element(id) {
    return document.getElementById(id);
}

function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    })[char]);
}

function formatDate(value) {
    if (!value) return "N/A";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) return "N/A";

    return date.toLocaleString("en-IN", {
        dateStyle: "medium",
        timeStyle: "short"
    });
}

function showMessage(id, message, type = "success") {
    const box = element(id);
    if (!box) return;

    box.textContent = message;
    box.className = `message ${type}`;
    box.style.display = "block";
}

function clearMessage(id) {
    const box = element(id);
    if (!box) return;

    box.textContent = "";
    box.style.display = "none";
}

function showTableMessage(id, message, colspan = 5) {
    const tbody = element(id);
    if (!tbody) return;

    tbody.innerHTML = `
        <tr>
            <td colspan="${colspan}">${escapeHTML(message)}</td>
        </tr>
    `;
}

// =====================================================
// AUTHENTICATION DATA
// =====================================================

function getAuthData() {
    const token =
        sessionStorage.getItem("cemsToken") ||
        localStorage.getItem("cemsToken");

    const storedUser =
        sessionStorage.getItem("cemsUser") ||
        localStorage.getItem("cemsUser");

    if (!token || !storedUser) return null;

    try {
        return {
            token,
            user: JSON.parse(storedUser)
        };
    } catch (error) {
        console.error("Authentication data error:", error);
        return null;
    }
}

// =====================================================
// API REQUEST
// =====================================================

async function apiRequest(endpoint, options = {}) {
    if (!API_BASE) {
        throw new Error("API configuration is missing.");
    }

    const headers = {
        Authorization: `Bearer ${authToken}`,
        ...(options.headers || {})
    };

    if (options.body && !(options.body instanceof FormData)) {
        headers["Content-Type"] = "application/json";
    }

    const response = await fetch(`${API_BASE}${endpoint}`, {
        ...options,
        headers
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
        throw new Error(
            data.message ||
            data.error ||
            `Request failed (${response.status}).`
        );
    }

    return data;
}

// =====================================================
// AUTHENTICATION
// =====================================================

function initializeAuthentication() {
    const auth = getAuthData();

    if (!auth) {
        alert("Please login to access the Organizer Dashboard.");
        window.location.href = "login.html";
        return false;
    }

    organizerUser = auth.user;
    authToken = auth.token;

    if (organizerUser.role !== "Organizer") {
        alert("Access denied. Organizer account required.");
        window.location.href = "login.html";
        return false;
    }

    return true;
}

function logout() {
    sessionStorage.removeItem("cemsToken");
    sessionStorage.removeItem("cemsUser");

    localStorage.removeItem("cemsToken");
    localStorage.removeItem("cemsUser");

    window.location.href = "login.html";
}

function loadOrganizerProfile() {
    const name =
        organizerUser.full_name ||
        organizerUser.name ||
        "Organizer";

    if (element("header-user-name")) {
        element("header-user-name").textContent = name;
    }

    if (element("sidebar-user-name")) {
        element("sidebar-user-name").textContent = name;
    }

    if (element("welcome-name")) {
        element("welcome-name").textContent = name;
    }

    if (element("user-avatar")) {
        element("user-avatar").textContent =
            name.trim().charAt(0).toUpperCase();
    }

    if (element("footer-year")) {
        element("footer-year").textContent = new Date().getFullYear();
    }
}

// =====================================================
// EVENT CATEGORIES
// =====================================================

async function loadEventCategories() {
    const select = element("event-category");
    if (!select) return;

    try {
        const data = await apiRequest("/events/categories");

        select.innerHTML = `
            <option value="">Select Category</option>
        `;

        (data.categories || []).forEach(category => {
            const option = document.createElement("option");

            option.value = category.category_id;
            option.textContent = category.category_name;

            select.appendChild(option);
        });

    } catch (error) {
        console.error("Category loading error:", error);
        showMessage("create-event-message", error.message, "error");
    }
}

// =====================================================
// DASHBOARD STATISTICS
// =====================================================

async function loadDashboardStats() {
    try {
        const data = await apiRequest("/events/my");

        myEvents = data.events || [];

        const totalEvents = myEvents.length;

        const draftEvents = myEvents.filter(event =>
            String(event.status).toLowerCase() === "draft"
        ).length;

        let totalRegistrations = 0;
        let totalCertificates = 0;

        const certificateResults = await Promise.allSettled(
            myEvents.map(event =>
                apiRequest(`/certificates/events/${event.event_id}`)
            )
        );

        certificateResults.forEach(result => {
            if (result.status !== "fulfilled") return;

            const records = result.value.certificates || [];

            totalRegistrations += records.length;

            totalCertificates += records.filter(record =>
                record.certificate_issued === true
            ).length;
        });

        if (element("total-events")) {
            element("total-events").textContent = totalEvents;
        }

        if (element("draft-events")) {
            element("draft-events").textContent = draftEvents;
        }

        if (element("total-registrations")) {
            element("total-registrations").textContent = totalRegistrations;
        }

        if (element("total-certificates")) {
            element("total-certificates").textContent = totalCertificates;
        }

    } catch (error) {
        console.error("Dashboard statistics error:", error);
    }
}

// =====================================================
// MY EVENTS
// =====================================================

async function loadMyEvents() {
    clearMessage("events-message");

    const container = element("events-container");

    if (container) {
        container.innerHTML = `
            <p class="loading">Loading your events...</p>
        `;
    }

    try {
        const data = await apiRequest("/events/my");

        myEvents = data.events || [];

        renderMyEvents();
        populateEventFilters();

        updateExportButtonState();

    } catch (error) {
        console.error("Load events error:", error);

        if (container) {
            container.innerHTML = `
                <p class="loading">Unable to load events.</p>
            `;
        }

        showMessage("events-message", error.message, "error");
    }
}

// =====================================================
// RENDER MY EVENTS
// Desktop: Existing event cards
// Mobile: Single expandable list
// =====================================================

function renderMyEvents() {
    const container = element("events-container");
    if (!container) return;

    if (myEvents.length === 0) {
        container.innerHTML = `
            <p class="loading">You have not created any events yet.</p>
        `;
        return;
    }

    container.innerHTML = myEvents.map(event => {
        const status = String(event.status || "Draft");
        const isDraft = status.toLowerCase() === "draft";

        const isPaid =
            event.is_paid === true ||
            event.is_paid === 1 ||
            String(event.is_paid).toLowerCase() === "true";

        const registrationFee = Number(event.registration_fee || 0);

        return `
            <article class="event-card">

                <button
                    type="button"
                    class="event-card-header"
                    data-event-toggle
                    aria-expanded="false"
                >

                    <span class="event-card-title">
                        ${escapeHTML(event.event_title)}
                    </span>

                    <span class="event-card-dates">
                        <span>
                            Start: ${escapeHTML(formatDate(event.start_at))}
                        </span>

                        <span>
                            End: ${escapeHTML(formatDate(event.end_at))}
                        </span>
                    </span>

                    <span class="event-card-chevron" aria-hidden="true">
                        ⌄
                    </span>

                </button>

                <div class="event-card-details">

                    ${event.image_url
                ? `<img
                            src="${escapeHTML(event.image_url)}"
                            alt="${escapeHTML(event.event_title)}"
                            class="event-image"
                            onerror="this.style.display='none'"
                        >`
                : ""
            }

                    <div class="event-card-content">

                        <span class="event-status">
                            ${escapeHTML(status)}
                        </span>

                        <h3>${escapeHTML(event.event_title)}</h3>

                        <p>
                            ${escapeHTML(event.description || "")}
                        </p>

                        <p>
                            <strong>Category:</strong>
                            ${escapeHTML(event.category_name || "N/A")}
                        </p>

                        <p>
                            <strong>Venue:</strong>
                            ${escapeHTML(event.venue || "N/A")}
                        </p>

                        <p>
                            <strong>Start:</strong>
                            ${escapeHTML(formatDate(event.start_at))}
                        </p>

                        <p>
                            <strong>End:</strong>
                            ${escapeHTML(formatDate(event.end_at))}
                        </p>

                        <p>
                            <strong>Capacity:</strong>
                            ${escapeHTML(event.capacity)}
                        </p>

                        <p>
                            <strong>Registration Fee:</strong>
                            ${isPaid
                ? `₹${registrationFee.toFixed(2)}`
                : "Free"
            }
                        </p>

                        <div class="event-card-actions">

                            ${isDraft
                ? `<button
                                    type="button"
                                    class="primary-btn"
                                    data-action="publish"
                                    data-event-id="${Number(event.event_id)}"
                                >
                                    Publish Event
                                </button>`
                : ""
            }

                            <button
                                type="button"
                                class="secondary-btn"
                                data-action="registrations"
                                data-event-id="${Number(event.event_id)}"
                            >
                                View Registrations
                            </button>

                        </div>

                    </div>
                </div>

            </article>
        `;
    }).join("");
}

// =====================================================
// POPULATE EVENT FILTERS
// =====================================================

function populateEventFilters() {
    const filterIds = [
        "registration-event-filter",
        "attendance-event-filter",
        "certificate-event-filter"
    ];

    filterIds.forEach(id => {
        const select = element(id);
        if (!select) return;

        const previousValue = select.value;

        select.innerHTML = `
            <option value="">Select an event</option>
        `;

        myEvents.forEach(event => {
            const option = document.createElement("option");

            option.value = event.event_id;
            option.textContent = event.event_title;

            select.appendChild(option);
        });

        if (myEvents.some(event =>
            String(event.event_id) === previousValue
        )) {
            select.value = previousValue;
        }
    });

    updateExportButtonState();
}

// =====================================================
// PUBLISH EVENT
// =====================================================

async function publishEvent(eventId) {
    if (!confirm("Are you sure you want to publish this event?")) {
        return;
    }

    try {
        const data = await apiRequest(
            `/events/${eventId}/publish`,
            { method: "PATCH" }
        );

        showMessage(
            "events-message",
            data.message || "Event published successfully.",
            "success"
        );

        await loadMyEvents();
        await loadDashboardStats();

    } catch (error) {
        console.error("Publish event error:", error);
        showMessage("events-message", error.message, "error");
    }
}

// =====================================================
// EVENT PAYMENT TYPE
// =====================================================

function toggleRegistrationFeeField() {
    const paymentType = element("event-payment-type");
    const feeGroup = element("registration-fee-group");
    const feeInput = element("event-registration-fee");

    if (!paymentType || !feeGroup || !feeInput) return;

    const isPaid = paymentType.value === "true";

    feeGroup.hidden = !isPaid;
    feeInput.required = isPaid;
    feeInput.disabled = !isPaid;

    if (!isPaid) {
        feeInput.value = "";
    }
}

function initializeEventPaymentFields() {
    const paymentType = element("event-payment-type");
    const form = element("create-event-form");

    if (!paymentType || !form) return;

    paymentType.addEventListener(
        "change",
        toggleRegistrationFeeField
    );

    form.addEventListener("reset", () => {
        const feeGroup = element("registration-fee-group");
        const feeInput = element("event-registration-fee");

        if (feeGroup && feeInput) {
            feeGroup.hidden = true;
            feeInput.required = false;
            feeInput.disabled = true;
            feeInput.value = "";
        }
    });

    toggleRegistrationFeeField();
}

// =====================================================
// CREATE EVENT
// =====================================================

function toISOStringOrNull(value) {
    if (!value) return null;

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
        throw new Error("Please enter a valid date and time.");
    }

    return date.toISOString();
}

async function createEvent(event) {
    event.preventDefault();

    clearMessage("create-event-message");

    const form = element("create-event-form");
    const button = element("create-event-btn");

    const startValue = element("event-start").value;
    const endValue = element("event-end").value;
    const deadlineValue = element("event-deadline").value;

    const paymentType = element("event-payment-type");
    const feeInput = element("event-registration-fee");

    if (!paymentType) {
        showMessage(
            "create-event-message",
            "Registration type field is missing. Please check the event form.",
            "error"
        );
        return;
    }

    const isPaid = paymentType.value === "true";

    const registrationFee = isPaid
        ? Number(feeInput?.value)
        : 0;

    if (!startValue || !endValue) {
        showMessage(
            "create-event-message",
            "Please enter the event start and end dates.",
            "error"
        );
        return;
    }

    const startDate = new Date(startValue);
    const endDate = new Date(endValue);

    if (endDate <= startDate) {
        showMessage(
            "create-event-message",
            "Event end date must be after the start date.",
            "error"
        );
        return;
    }

    if (
        deadlineValue &&
        new Date(deadlineValue) > startDate
    ) {
        showMessage(
            "create-event-message",
            "Registration deadline cannot be after the event start.",
            "error"
        );
        return;
    }

    if (isPaid) {
        if (
            !feeInput ||
            feeInput.value.trim() === "" ||
            !Number.isFinite(registrationFee) ||
            registrationFee <= 0 ||
            registrationFee > 99999999.99 ||
            !/^\d+(\.\d{1,2})?$/.test(feeInput.value.trim())
        ) {
            showMessage(
                "create-event-message",
                "Please enter a valid registration fee greater than ₹0, with a maximum of two decimal places.",
                "error"
            );
            return;
        }
    }

    const payload = {
        event_title: element("event-title").value.trim(),
        description: element("event-description").value.trim(),
        venue: element("event-venue").value.trim(),
        category_id: Number(element("event-category").value),
        start_at: toISOStringOrNull(startValue),
        end_at: toISOStringOrNull(endValue),
        registration_deadline: toISOStringOrNull(deadlineValue),
        capacity: Number(element("event-capacity").value),
        image_url: element("event-image").value.trim() || null,
        is_paid: isPaid,
        registration_fee: registrationFee
    };

    if (
        !payload.event_title ||
        !payload.description ||
        !payload.venue ||
        !payload.category_id ||
        !payload.capacity ||
        payload.capacity < 1
    ) {
        showMessage(
            "create-event-message",
            "Please complete all required fields correctly.",
            "error"
        );
        return;
    }

    try {
        if (button) {
            button.disabled = true;
            button.textContent = "Creating...";
        }

        console.log("Creating event with payload:", payload);

        const data = await apiRequest("/events", {
            method: "POST",
            body: JSON.stringify(payload)
        });

        showMessage(
            "create-event-message",
            data.message || "Event created successfully as Draft.",
            "success"
        );

        form.reset();

        await loadMyEvents();
        await loadDashboardStats();

    } catch (error) {
        console.error("Create event error:", error);

        showMessage(
            "create-event-message",
            error.message,
            "error"
        );

    } finally {
        if (button) {
            button.disabled = false;
            button.textContent = "Create Event";
        }
    }
}

// =====================================================
// EVENT REGISTRATIONS
// =====================================================

async function loadRegistrations() {
    clearMessage("registrations-message");

    const eventId = element("registration-event-filter")?.value;
    updateExportButtonState();

    if (!eventId) {
        showTableMessage(
            "registrations-table",
            "Select an event to view registrations.",
            8
        );
        return;
    }

    showTableMessage(
        "registrations-table",
        "Loading registrations...",
        8
    );

    try {
        const data = await apiRequest(
            `/registrations/events/${eventId}`
        );

        selectedRegistrations = data.registrations || [];

        renderRegistrations();

    } catch (error) {
        console.error("Load registrations error:", error);

        showTableMessage(
            "registrations-table",
            "Unable to load registrations.",
            8
        );

        showMessage(
            "registrations-message",
            error.message,
            "error"
        );
    }
}

// =====================================================
// EXPORT EXCEL - BUTTON STATE
// =====================================================

function updateExportButtonState() {
    const button = element("export-registrations-btn");
    const filter = element("registration-event-filter");

    if (!button || !filter) return;

    button.disabled = !filter.value || button.dataset.downloading === "true";
}

// =====================================================
// EXPORT EXCEL - DOWNLOAD REPORT
// =====================================================

async function exportRegistrationsToExcel() {
    const button = element("export-registrations-btn");
    const eventFilter = element("registration-event-filter");

    if (!button || !eventFilter) return;

    const eventId = eventFilter.value;

    if (!eventId) {
        showMessage(
            "registrations-message",
            "Please select an event before exporting.",
            "error"
        );
        return;
    }

    if (!API_BASE || !authToken) {
        showMessage(
            "registrations-message",
            "API configuration or authentication is missing. Please login again.",
            "error"
        );
        return;
    }

    const selectedEvent = myEvents.find(
        event => String(event.event_id) === String(eventId)
    );

    const originalText = button.textContent;

    button.disabled = true;
    button.dataset.downloading = "true";
    button.textContent = "Generating Excel...";

    clearMessage("registrations-message");

    try {
        const response = await fetch(
            `${API_BASE}/registrations/events/${encodeURIComponent(eventId)}/export`,
            {
                method: "GET",
                headers: {
                    Authorization: `Bearer ${authToken}`
                }
            }
        );

        if (!response.ok) {
            const errorData = await response.json().catch(() => ({}));

            throw new Error(
                errorData.message ||
                errorData.error ||
                `Excel export failed (${response.status}).`
            );
        }

        const blob = await response.blob();

        if (!blob.size) {
            throw new Error("The Excel report is empty.");
        }

        // Read filename from Content-Disposition when available.
        const disposition = response.headers.get("Content-Disposition") || "";

        let filename = "";

        const utf8Match = disposition.match(
            /filename\*\s*=\s*UTF-8''([^;]+)/i
        );

        const normalMatch = disposition.match(
            /filename\s*=\s*"?([^";]+)"?/i
        );

        if (utf8Match) {
            try {
                filename = decodeURIComponent(utf8Match[1].trim());
            } catch {
                filename = utf8Match[1].trim();
            }
        } else if (normalMatch) {
            filename = normalMatch[1].trim();
        }

        if (!filename) {
            const eventTitle = selectedEvent?.event_title || "Event";
            const safeTitle = eventTitle
                .replace(/[^a-z0-9_-]/gi, "_")
                .replace(/_+/g, "_");

            filename = `CampusConnect_${safeTitle}_Registrations.xlsx`;
        }

        if (!filename.toLowerCase().endsWith(".xlsx")) {
            filename += ".xlsx";
        }

        // Create downloadable Excel file.
        const downloadUrl = URL.createObjectURL(blob);

        const link = document.createElement("a");
        link.href = downloadUrl;
        link.download = filename;

        document.body.appendChild(link);
        link.click();
        link.remove();

        URL.revokeObjectURL(downloadUrl);

        showMessage(
            "registrations-message",
            "Excel registration report downloaded successfully.",
            "success"
        );

    } catch (error) {
        console.error("Excel export error:", error);

        showMessage(
            "registrations-message",
            error.message || "Unable to download the Excel report.",
            "error"
        );

    } finally {
        button.dataset.downloading = "false";
        button.textContent = originalText;

        updateExportButtonState();
    }
}

// =====================================================
// RENDER REGISTRATIONS AND PAYMENT DETAILS
// =====================================================

function renderRegistrations() {
    const tbody = element("registrations-table");
    if (!tbody) return;

    if (selectedRegistrations.length === 0) {
        showTableMessage(
            "registrations-table",
            "No students have registered for this event.",
            8
        );
        return;
    }

    tbody.innerHTML = selectedRegistrations.map(registration => {

        const registrationId = Number(registration.registration_id);

        const approvalStatus =
            registration.approval_status || "Pending";

        const paymentStatus =
            registration.payment_status || "Not Required";

        const isPaid = paymentStatus !== "Not Required";
        const isPending = approvalStatus === "Pending";

        const paymentAmount = isPaid
            ? `₹${Number(registration.payment_amount || 0).toFixed(2)}`
            : "Free";

        let paymentMethodContent = "";

        if (isPaid && isPending && paymentStatus !== "Received") {

            paymentMethodContent = `
                <div class="payment-controls">

                    <select
                        class="payment-method-select"
                        data-payment-method="${registrationId}"
                    >
                        <option value="">Select Method</option>
                        <option value="UPI">UPI</option>
                        <option value="Cash">Cash</option>
                        <option value="Bank Transfer">Bank Transfer</option>
                        <option value="Other">Other</option>
                    </select>

                    <input
                        type="text"
                        class="payment-notes-input"
                        data-payment-notes="${registrationId}"
                        placeholder="Payment notes (optional)"
                    >

                    <button
                        type="button"
                        class="primary-btn"
                        data-payment-action="Received"
                        data-registration-id="${registrationId}"
                    >
                        Mark Received
                    </button>

                    <button
                        type="button"
                        class="secondary-btn"
                        data-payment-action="Rejected"
                        data-registration-id="${registrationId}"
                    >
                        Reject Payment
                    </button>

                </div>
            `;

        } else if (paymentStatus === "Received") {

            paymentMethodContent = `
                <span>
                    ${escapeHTML(registration.payment_method || "N/A")}
                </span>
                <small>Verified</small>
            `;

        } else if (paymentStatus === "Rejected") {

            paymentMethodContent = `
                <span>
                    ${escapeHTML(registration.payment_method || "N/A")}
                </span>
                <small>Payment rejected</small>
            `;

        } else {

            paymentMethodContent = "Not Required";
        }

        let registrationActions = "";

        if (isPending && (!isPaid || paymentStatus === "Received")) {

            registrationActions = `
                <button
                    type="button"
                    class="primary-btn"
                    data-registration-action="Approved"
                    data-registration-id="${registrationId}"
                >
                    Approve
                </button>

                <button
                    type="button"
                    class="secondary-btn"
                    data-registration-action="Rejected"
                    data-registration-id="${registrationId}"
                >
                    Reject
                </button>
            `;

        } else if (isPending && isPaid) {

            registrationActions = `
                <span>Verify payment first</span>
            `;

        } else {

            registrationActions = escapeHTML(approvalStatus);
        }

        return `
            <tr>

                <td>
                    ${escapeHTML(registration.student?.full_name)}
                </td>

                <td>
                    ${escapeHTML(registration.student?.email)}
                </td>

                <td>
                    ${escapeHTML(formatDate(registration.registration_date))}
                </td>

                <td>
                    ${escapeHTML(paymentAmount)}
                </td>

                <td>
                    ${escapeHTML(paymentStatus)}
                </td>

                <td>
                    ${paymentMethodContent}
                </td>

                <td>
                    ${escapeHTML(approvalStatus)}
                </td>

                <td>
                    ${registrationActions}
                </td>

            </tr>
        `;
    }).join("");
}

// =====================================================
// UPDATE REGISTRATION APPROVAL STATUS
// =====================================================

async function updateRegistrationStatus(registrationId, status) {
    const action = status === "Approved" ? "approve" : "reject";

    if (!confirm(`Are you sure you want to ${action} this registration?`)) {
        return;
    }

    try {
        const data = await apiRequest(
            `/registrations/${registrationId}/status`,
            {
                method: "PATCH",
                body: JSON.stringify({
                    approval_status: status
                })
            }
        );

        showMessage(
            "registrations-message",
            data.message || `Registration ${action}d successfully.`,
            "success"
        );

        await loadRegistrations();
        await loadDashboardStats();

    } catch (error) {
        console.error("Registration update error:", error);

        showMessage(
            "registrations-message",
            error.message,
            "error"
        );
    }
}

// =====================================================
// OFFLINE PAYMENT VERIFICATION
// =====================================================

async function updateRegistrationPayment(registrationId, paymentStatus) {

    const methodSelect = document.querySelector(
        `[data-payment-method="${registrationId}"]`
    );

    const notesInput = document.querySelector(
        `[data-payment-notes="${registrationId}"]`
    );

    const paymentMethod = methodSelect?.value || "";
    const paymentNotes = notesInput?.value.trim() || "";

    if (!paymentMethod) {
        showMessage(
            "registrations-message",
            "Please select the payment method first.",
            "error"
        );
        return;
    }

    const actionText = paymentStatus === "Received"
        ? "mark this payment as received"
        : "reject this payment";

    if (!confirm(`Are you sure you want to ${actionText}?`)) {
        return;
    }

    try {
        const data = await apiRequest(
            `/registrations/${registrationId}/payment`,
            {
                method: "PATCH",
                body: JSON.stringify({
                    payment_status: paymentStatus,
                    payment_method: paymentMethod,
                    payment_notes: paymentNotes
                })
            }
        );

        showMessage(
            "registrations-message",
            data.message || `Payment marked ${paymentStatus}.`,
            "success"
        );

        await loadRegistrations();
        await loadDashboardStats();

    } catch (error) {
        console.error("Payment verification error:", error);

        showMessage(
            "registrations-message",
            error.message,
            "error"
        );
    }
}

// =====================================================
// ATTENDANCE MANAGEMENT
// =====================================================

async function loadAttendance() {
    clearMessage("attendance-message");

    const eventId = element("attendance-event-filter").value;

    if (!eventId) {
        showTableMessage(
            "attendance-table",
            "Select an event to manage attendance."
        );
        return;
    }

    showTableMessage("attendance-table", "Loading attendance...");

    try {
        const data = await apiRequest(
            `/registrations/events/${eventId}`
        );

        selectedRegistrations = data.registrations || [];

        renderAttendance();

    } catch (error) {
        console.error("Load attendance error:", error);

        showTableMessage(
            "attendance-table",
            "Unable to load attendance."
        );

        showMessage(
            "attendance-message",
            error.message,
            "error"
        );
    }
}

function renderAttendance() {
    const tbody = element("attendance-table");
    if (!tbody) return;

    const approved = selectedRegistrations.filter(
        registration => registration.approval_status === "Approved"
    );

    if (approved.length === 0) {
        showTableMessage(
            "attendance-table",
            "No approved registrations found."
        );
        return;
    }

    tbody.innerHTML = approved.map(registration => {
        const attendance = registration.attendance_status || "Not Marked";

        return `
            <tr>

                <td>
                    ${escapeHTML(registration.student?.full_name)}
                </td>

                <td>
                    ${escapeHTML(registration.student?.email)}
                </td>

                <td>
                    ${escapeHTML(formatDate(registration.registration_date))}
                </td>

                <td>Approved</td>

                <td>
                    ${escapeHTML(attendance)}
                </td>

                <td>
                    <button
                        type="button"
                        class="primary-btn"
                        data-attendance-action="Present"
                        data-registration-id="${Number(registration.registration_id)}"
                    >
                        Present
                    </button>

                    <button
                        type="button"
                        class="secondary-btn"
                        data-attendance-action="Absent"
                        data-registration-id="${Number(registration.registration_id)}"
                    >
                        Absent
                    </button>
                </td>

            </tr>
        `;
    }).join("");
}

async function updateAttendance(registrationId, status) {
    if (!confirm(`Mark this student as ${status}?`)) return;

    try {
        const data = await apiRequest(
            `/registrations/${registrationId}/attendance`,
            {
                method: "PATCH",
                body: JSON.stringify({
                    attendance_status: status
                })
            }
        );

        showMessage(
            "attendance-message",
            data.message || `Attendance marked ${status}.`,
            "success"
        );

        await loadAttendance();
        await loadCertificatesForSelectedEvent();
        await loadDashboardStats();

    } catch (error) {
        console.error("Attendance update error:", error);

        showMessage(
            "attendance-message",
            error.message,
            "error"
        );
    }
}

// =====================================================
// CERTIFICATE MANAGEMENT
// =====================================================

async function loadCertificatesForSelectedEvent() {
    clearMessage("certificates-message");

    const eventId = element("certificate-event-filter").value;

    if (!eventId) {
        showTableMessage(
            "certificates-table",
            "Select an event to manage certificates."
        );
        return;
    }

    showTableMessage("certificates-table", "Loading certificates...");

    try {
        const data = await apiRequest(
            `/certificates/events/${eventId}`
        );

        selectedCertificates = data.certificates || [];

        renderCertificates();

    } catch (error) {
        console.error("Load certificates error:", error);

        showTableMessage(
            "certificates-table",
            "Unable to load certificate records."
        );

        showMessage(
            "certificates-message",
            error.message,
            "error"
        );
    }
}

function renderCertificates() {
    const tbody = element("certificates-table");
    if (!tbody) return;

    if (selectedCertificates.length === 0) {
        showTableMessage(
            "certificates-table",
            "No registrations found for this event."
        );
        return;
    }

    tbody.innerHTML = selectedCertificates.map(record => {
        const issued = record.certificate_issued === true;
        const certificateStatus = record.certificate_status || "Not Issued";

        let action = "";

        if (
            record.approval_status === "Approved" &&
            record.attendance_status === "Present" &&
            !issued
        ) {
            action = `
                <button
                    type="button"
                    class="primary-btn"
                    data-certificate-action="issue"
                    data-registration-id="${Number(record.registration_id)}"
                >
                    Issue Certificate
                </button>
            `;

        } else if (
            issued &&
            certificateStatus === "Active"
        ) {
            action = `
                <button
                    type="button"
                    class="primary-btn"
                    data-certificate-action="download"
                    data-certificate-id="${Number(record.certificate_id)}"
                >
                    Download
                </button>
            `;

        } else if (issued) {
            action = escapeHTML(certificateStatus);

        } else if (record.attendance_status !== "Present") {
            action = "Attendance required";

        } else {
            action = "Approval required";
        }

        return `
            <tr>

                <td>
                    ${escapeHTML(record.student_name)}
                </td>

                <td>
                    ${escapeHTML(record.email)}
                </td>

                <td>
                    ${escapeHTML(record.attendance_status || "Not Marked")}
                </td>

                <td>
                    ${escapeHTML(certificateStatus)}
                </td>

                <td>${action}</td>

            </tr>
        `;
    }).join("");
}

async function issueCertificate(registrationId) {
    if (!confirm("Issue a certificate to this student?")) return;

    try {
        const data = await apiRequest(
            `/certificates/registrations/${registrationId}/issue`,
            { method: "POST" }
        );

        showMessage(
            "certificates-message",
            data.message || "Certificate issued successfully.",
            "success"
        );

        await loadCertificatesForSelectedEvent();
        await loadDashboardStats();

    } catch (error) {
        console.error("Issue certificate error:", error);

        showMessage(
            "certificates-message",
            error.message,
            "error"
        );
    }
}

// =====================================================
// DOWNLOAD CERTIFICATE PDF
// =====================================================

async function downloadCertificate(certificateId) {
    try {
        const response = await fetch(
            `${API_BASE}/certificates/${certificateId}/download`,
            {
                method: "GET",
                headers: {
                    Authorization: `Bearer ${authToken}`
                }
            }
        );

        if (!response.ok) {
            const errorData = await response.json().catch(() => ({}));

            throw new Error(
                errorData.message ||
                errorData.error ||
                "Certificate download failed."
            );
        }

        const blob = await response.blob();

        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");

        link.href = url;
        link.download = `Certificate-${certificateId}.pdf`;

        document.body.appendChild(link);
        link.click();
        link.remove();

        URL.revokeObjectURL(url);

    } catch (error) {
        console.error("Certificate download error:", error);

        showMessage(
            "certificates-message",
            error.message,
            "error"
        );
    }
}

// =====================================================
// EVENT LISTENERS
// =====================================================

function setupEventListeners() {

    // Logout
    element("logout-btn")?.addEventListener("click", logout);
    element("sidebar-logout-btn")?.addEventListener("click", logout);

    // Create event and payment settings
    initializeEventPaymentFields();

    element("create-event-form")?.addEventListener(
        "submit",
        createEvent
    );

    // Refresh events
    element("refresh-events")?.addEventListener(
        "click",
        loadMyEvents
    );

    // Event accordion and event actions
    element("events-container")?.addEventListener("click", event => {

        const toggle = event.target.closest("[data-event-toggle]");

        if (toggle) {
            const card = toggle.closest(".event-card");
            if (!card) return;

            const expanded = card.classList.toggle("expanded");

            toggle.setAttribute(
                "aria-expanded",
                String(expanded)
            );

            return;
        }

        const button = event.target.closest("button[data-action]");
        if (!button) return;

        const eventId = Number(button.dataset.eventId);

        if (button.dataset.action === "publish") {
            publishEvent(eventId);
        }

        if (button.dataset.action === "registrations") {
            const filter = element("registration-event-filter");

            if (filter) {
                filter.value = eventId;
            }

            updateExportButtonState();

            document.getElementById("registrations")
                ?.scrollIntoView({ behavior: "smooth" });

            loadRegistrations();
        }
    });

    // Registrations filter
    element("registration-event-filter")?.addEventListener(
        "change",
        loadRegistrations
    );

    // Refresh registrations
    element("refresh-registrations")?.addEventListener(
        "click",
        loadRegistrations
    );

    // Export Excel
    element("export-registrations-btn")?.addEventListener(
        "click",
        exportRegistrationsToExcel
    );

    // Initial export button state
    updateExportButtonState();

    // Registration and payment actions
    element("registrations-table")?.addEventListener("click", event => {

        const paymentButton = event.target.closest(
            "button[data-payment-action]"
        );

        if (paymentButton) {
            updateRegistrationPayment(
                Number(paymentButton.dataset.registrationId),
                paymentButton.dataset.paymentAction
            );
            return;
        }

        const registrationButton = event.target.closest(
            "button[data-registration-action]"
        );

        if (!registrationButton) return;

        updateRegistrationStatus(
            Number(registrationButton.dataset.registrationId),
            registrationButton.dataset.registrationAction
        );
    });

    // Attendance filter
    element("attendance-event-filter")?.addEventListener(
        "change",
        loadAttendance
    );

    // Refresh attendance
    element("refresh-attendance")?.addEventListener(
        "click",
        loadAttendance
    );

    // Attendance actions
    element("attendance-table")?.addEventListener("click", event => {

        const button = event.target.closest(
            "button[data-attendance-action]"
        );

        if (!button) return;

        updateAttendance(
            Number(button.dataset.registrationId),
            button.dataset.attendanceAction
        );
    });

    // Certificates filter
    element("certificate-event-filter")?.addEventListener(
        "change",
        loadCertificatesForSelectedEvent
    );

    // Certificate actions
    element("certificates-table")?.addEventListener("click", event => {

        const button = event.target.closest(
            "button[data-certificate-action]"
        );

        if (!button) return;

        const action = button.dataset.certificateAction;

        if (action === "issue") {
            issueCertificate(
                Number(button.dataset.registrationId)
            );
        }

        if (action === "download") {
            downloadCertificate(
                Number(button.dataset.certificateId)
            );
        }
    });

    // Sidebar navigation active state
    document.querySelectorAll(".nav-link[href^='#']").forEach(link => {

        link.addEventListener("click", () => {

            document.querySelectorAll(".nav-link").forEach(item => {
                item.classList.remove("active");
            });

            link.classList.add("active");
        });
    });
}

// =====================================================
// INITIALIZE ORGANIZER DASHBOARD
// =====================================================

async function initializeDashboard() {
    if (!initializeAuthentication()) return;

    loadOrganizerProfile();
    setupEventListeners();

    await Promise.all([
        loadEventCategories(),
        loadMyEvents()
    ]);

    await loadDashboardStats();
}

// Start dashboard
document.addEventListener("DOMContentLoaded", initializeDashboard);

// =====================================================
// MOBILE NAVIGATION DRAWER
// =====================================================

const menuToggle = document.getElementById("menu-toggle");
const organizerSidebar = document.getElementById("organizer-sidebar");
const drawerOverlay = document.getElementById("drawer-overlay");

function openOrganizerDrawer() {
    if (!organizerSidebar || !drawerOverlay || !menuToggle) return;

    organizerSidebar.classList.add("active");
    drawerOverlay.classList.add("active");
    document.body.classList.add("drawer-active");

    menuToggle.textContent = "✕";

    menuToggle.setAttribute("aria-expanded", "true");
    menuToggle.setAttribute("aria-label", "Close navigation menu");
}

function closeOrganizerDrawer() {
    if (!organizerSidebar || !drawerOverlay || !menuToggle) return;

    organizerSidebar.classList.remove("active");
    drawerOverlay.classList.remove("active");
    document.body.classList.remove("drawer-active");

    menuToggle.textContent = "☰";

    menuToggle.setAttribute("aria-expanded", "false");
    menuToggle.setAttribute("aria-label", "Open navigation menu");
}

if (menuToggle && organizerSidebar && drawerOverlay) {

    menuToggle.addEventListener("click", () => {

        if (organizerSidebar.classList.contains("active")) {
            closeOrganizerDrawer();
        } else {
            openOrganizerDrawer();
        }
    });

    drawerOverlay.addEventListener("click", closeOrganizerDrawer);

    organizerSidebar.querySelectorAll(".sidebar-nav a").forEach(link => {
        link.addEventListener("click", closeOrganizerDrawer);
    });

    document.addEventListener("keydown", event => {
        if (event.key === "Escape") {
            closeOrganizerDrawer();
        }
    });

    window.addEventListener("resize", () => {
        if (window.innerWidth > 650) {
            closeOrganizerDrawer();
        }
    });
}
