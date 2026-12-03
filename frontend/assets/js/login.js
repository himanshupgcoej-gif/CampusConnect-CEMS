
document.addEventListener("DOMContentLoaded", () => {

    // ==========================================
    // CONFIGURATION
    // ==========================================

    const API_BASE_URL = window.CEMS_API_BASE_URL;

    const DASHBOARD_URLS = {
        Student: "student-dashboard.html",
        Organizer: "organizer-dashboard.html",
        Admin: "admin-dashboard.html"
    };

    // ==========================================
    // DOM ELEMENTS
    // ==========================================

    const loginForm = document.getElementById("login-form");
    const registerForm = document.getElementById("register-form");

    const loginTab = document.getElementById("login-tab");
    const registerTab = document.getElementById("register-tab");

    const formMessage = document.getElementById("form-message");

    const authTitle = document.getElementById("auth-title");
    const authSubtitle = document.getElementById("auth-subtitle");

    const forgotPassword = document.getElementById("forgot-password");

    const accountTypeRadios = document.querySelectorAll(
        'input[name="accountType"]'
    );

    const studentFields = document.getElementById("student-fields");
    const organizerFields = document.getElementById("organizer-fields");

    const studentPRN = document.getElementById("register-student-id");
    const department = document.getElementById("register-department");

    const organizationName = document.getElementById(
        "register-organization-name"
    );

    const designation = document.getElementById(
        "register-designation"
    );

    // ==========================================
    // MESSAGE FUNCTIONS
    // ==========================================

    function showMessage(message, type = "error") {

        if (!formMessage) return;

        formMessage.textContent = message;
        formMessage.className = `form-message ${type}`;
        formMessage.hidden = false;
        formMessage.style.display = "block";
    }

    function clearMessage() {

        if (!formMessage) return;

        formMessage.textContent = "";
        formMessage.style.display = "none";
        formMessage.hidden = true;
    }

    // ==========================================
    // IMAGE CAPTCHA
    // ==========================================

    const captchaStates = {
        login: {
            id: null,
            image: null,
            loading: false
        },
        register: {
            id: null,
            image: null,
            loading: false
        }
    };

    // Create CAPTCHA interface inside existing containers.
    function setupCaptcha(containerId, type) {

        const container = document.getElementById(containerId);

        if (!container) {
            console.error("CAPTCHA container not found:", containerId);
            return;
        }

        container.replaceChildren();

        const wrapper = document.createElement("div");
        wrapper.className = "number-captcha";

        const label = document.createElement("label");
        label.textContent = "Enter the five digits shown below";
        label.setAttribute("for", `${type}-captcha-answer`);

        const imageRow = document.createElement("div");
        imageRow.className = "captcha-image-row";

        const image = document.createElement("img");
        image.id = `${type}-captcha-image`;
        image.alt = "Five-digit security CAPTCHA";
        image.width = 220;
        image.height = 75;

        const refreshButton = document.createElement("button");
        refreshButton.type = "button";
        refreshButton.className = "captcha-refresh";
        refreshButton.textContent = "↻ Refresh";
        refreshButton.setAttribute("aria-label", "Refresh CAPTCHA");

        const answer = document.createElement("input");
        answer.type = "text";
        answer.id = `${type}-captcha-answer`;
        answer.name = "captcha_answer";
        answer.placeholder = "Enter 5 digits";
        answer.inputMode = "numeric";
        answer.autocomplete = "off";
        answer.maxLength = 5;
        answer.pattern = "[0-9]{5}";
        answer.required = true;

        answer.addEventListener("input", () => {
            answer.value = answer.value.replace(/\D/g, "").slice(0, 5);
        });

        refreshButton.addEventListener("click", () => {
            refreshCaptcha(type);
        });

        imageRow.append(image, refreshButton);
        wrapper.append(label, imageRow, answer);
        container.appendChild(wrapper);
    }

    // Load a new CAPTCHA from the backend.
    async function refreshCaptcha(type) {

        const state = captchaStates[type];

        if (!state || state.loading) return;

        const image = document.getElementById(
            `${type}-captcha-image`
        );

        const answer = document.getElementById(
            `${type}-captcha-answer`
        );

        if (!image || !answer) return;

        if (!API_BASE_URL) {
            showMessage("API configuration is missing.");
            return;
        }

        state.loading = true;
        state.id = null;
        state.image = null;

        answer.value = "";
        answer.disabled = true;

        image.removeAttribute("src");
        image.alt = "Loading CAPTCHA...";

        try {

            const response = await fetch(
                `${API_BASE_URL}/auth/captcha`,
                {
                    method: "GET",
                    cache: "no-store"
                }
            );

            const data = await readResponse(response);

            if (!data.captcha_id || !data.captcha_image) {
                throw new Error("Invalid CAPTCHA response from server.");
            }

            state.id = data.captcha_id;
            state.image = data.captcha_image;

            image.src = data.captcha_image;
            image.alt = "Five-digit CAPTCHA image";

            answer.disabled = false;

        } catch (error) {

            console.error("CAPTCHA loading error:", error);

            image.alt = "CAPTCHA could not be loaded";

            showMessage(
                "Unable to load CAPTCHA. Please refresh and try again."
            );

        } finally {

            state.loading = false;

        }
    }

    // Read CAPTCHA details before submitting a form.
    function getCaptchaData(type) {

        const state = captchaStates[type];

        const answer = document.getElementById(
            `${type}-captcha-answer`
        );

        if (!state || !state.id || !answer) {
            showMessage("Please wait for the CAPTCHA image to load.");
            return null;
        }

        const captchaAnswer = answer.value.trim();

        if (!/^\d{5}$/.test(captchaAnswer)) {
            showMessage("Please enter all five CAPTCHA digits.");
            answer.focus();
            return null;
        }

        return {
            captcha_id: state.id,
            captcha_answer: captchaAnswer
        };
    }

    // Initialize both CAPTCHA interfaces.
    setupCaptcha("login-captcha", "login");
    setupCaptcha("register-captcha", "register");

    // ==========================================
    // CURRENT YEAR
    // ==========================================

    const currentYear = document.getElementById("current-year");

    if (currentYear) {
        currentYear.textContent = new Date().getFullYear();
    }

    // ==========================================
    // API RESPONSE HANDLER
    // ==========================================

    async function readResponse(response) {

        let data;

        try {
            data = await response.json();
        } catch (error) {
            throw new Error("Invalid response from server.");
        }

        if (!response.ok || data.success === false) {
            throw new Error(
                data.message || "Something went wrong. Please try again."
            );
        }

        return data;
    }

    // ==========================================
    // FIELD ERROR FUNCTIONS
    // ==========================================

    function clearFieldErrors() {

        document.querySelectorAll(".field-error").forEach(error => {
            error.textContent = "";
        });
    }

    // ==========================================
    // TAB SWITCHING
    // ==========================================

    function showLoginForm() {

        clearMessage();

        loginForm.classList.add("active");
        loginForm.hidden = false;

        registerForm.classList.remove("active");
        registerForm.hidden = true;

        loginTab.classList.add("active");
        loginTab.setAttribute("aria-selected", "true");

        registerTab.classList.remove("active");
        registerTab.setAttribute("aria-selected", "false");

        authTitle.innerHTML = 'Welcome <span>Back!</span>';

        authSubtitle.textContent =
            "Login to continue exploring campus events.";

        refreshCaptcha("login");
    }

    function showRegisterForm() {

        clearMessage();

        registerForm.classList.add("active");
        registerForm.hidden = false;

        loginForm.classList.remove("active");
        loginForm.hidden = true;

        registerTab.classList.add("active");
        registerTab.setAttribute("aria-selected", "true");

        loginTab.classList.remove("active");
        loginTab.setAttribute("aria-selected", "false");

        authTitle.innerHTML = 'Create Your <span>Account</span>';

        authSubtitle.textContent =
            "Register to participate in college events.";

        updateAccountTypeFields();

        refreshCaptcha("register");
    }

    if (loginTab) {
        loginTab.addEventListener("click", showLoginForm);
    }

    if (registerTab) {
        registerTab.addEventListener("click", showRegisterForm);
    }

    // ==========================================
    // INLINE LOGIN / REGISTER SWITCH
    // ==========================================

    document.querySelectorAll("[data-switch]").forEach(button => {

        button.addEventListener("click", () => {

            if (button.dataset.switch === "login") {
                showLoginForm();
            }

            if (button.dataset.switch === "register") {
                showRegisterForm();
            }
        });
    });

    // ==========================================
    // ACCOUNT TYPE SWITCHING
    // ==========================================

    function updateAccountTypeFields() {

        const selectedRole = document.querySelector(
            'input[name="accountType"]:checked'
        );

        if (!selectedRole) return;

        const selectedType = selectedRole.value;
        const isStudent = selectedType === "Student";

        studentFields.hidden = !isStudent;
        organizerFields.hidden = isStudent;

        studentPRN.required = isStudent;
        department.required = isStudent;

        organizationName.required = !isStudent;
        designation.required = !isStudent;
    }

    accountTypeRadios.forEach(radio => {

        radio.addEventListener("change", () => {

            updateAccountTypeFields();

            if (studentPRN) studentPRN.value = "";
            if (department) department.value = "";

            if (organizationName) organizationName.value = "";
            if (designation) designation.value = "";

            clearFieldErrors();
            clearMessage();
        });
    });

    // ==========================================
    // PASSWORD VISIBILITY
    // ==========================================

    document.querySelectorAll(".password-toggle").forEach(button => {

        button.addEventListener("click", () => {

            const targetId = button.dataset.target;
            const passwordInput = document.getElementById(targetId);

            if (!passwordInput) return;

            const isPassword = passwordInput.type === "password";

            passwordInput.type = isPassword ? "text" : "password";

            button.textContent = isPassword ? "Hide" : "Show";

            button.setAttribute(
                "aria-label",
                isPassword ? "Hide password" : "Show password"
            );

            button.setAttribute(
                "aria-pressed",
                String(isPassword)
            );
        });
    });

    // ==========================================
    // LOGIN FUNCTIONALITY
    // ==========================================

    if (loginForm) {

        loginForm.addEventListener("submit", async (event) => {

            event.preventDefault();

            clearMessage();

            const email =
                document.getElementById("login-email").value.trim();

            const password =
                document.getElementById("login-password").value;

            const rememberMe =
                document.getElementById("remember-me").checked;

            if (!email || !password) {
                showMessage("Please enter your email and password.");
                return;
            }

            if (!API_BASE_URL) {
                showMessage("API configuration is missing.");
                return;
            }

            const captchaData = getCaptchaData("login");

            if (!captchaData) return;

            const submitButton = loginForm.querySelector(
                'button[type="submit"]'
            );

            const originalButtonText = submitButton.textContent;

            submitButton.disabled = true;
            submitButton.textContent = "Logging in...";

            try {

                const response = await fetch(
                    `${API_BASE_URL}/auth/login`,
                    {
                        method: "POST",
                        headers: {
                            "Content-Type": "application/json"
                        },
                        body: JSON.stringify({
                            email,
                            password,
                            ...captchaData
                        })
                    }
                );

                const data = await readResponse(response);

                if (!data.token || !data.user) {
                    throw new Error(
                        "Login response is missing user or token information."
                    );
                }

                const role = data.user.role;
                const dashboardURL = DASHBOARD_URLS[role];

                if (!dashboardURL) {
                    throw new Error(
                        "Your account has an unsupported role."
                    );
                }

                localStorage.removeItem("cemsToken");
                localStorage.removeItem("cemsUser");

                sessionStorage.removeItem("cemsToken");
                sessionStorage.removeItem("cemsUser");

                const storage = rememberMe
                    ? localStorage
                    : sessionStorage;

                storage.setItem("cemsToken", data.token);

                storage.setItem(
                    "cemsUser",
                    JSON.stringify(data.user)
                );

                showMessage(
                    "Login successful! Redirecting...",
                    "success"
                );

                const params = new URLSearchParams(
                    window.location.search
                );

                const eventId = params.get("event");

                if (eventId && role === "Student") {

                    window.location.replace(
                        `event.html?register_event=${encodeURIComponent(eventId)}`
                    );

                } else {

                    window.location.replace(dashboardURL);
                }

            } catch (error) {

                console.error("Login error:", error);

                showMessage(error.message, "error");

            } finally {

                // CAPTCHA challenges are single-use.
                await refreshCaptcha("login");

                submitButton.disabled = false;
                submitButton.textContent = originalButtonText;
            }
        });
    }

    // ==========================================
    // REGISTRATION FUNCTIONALITY
    // ==========================================

    if (registerForm) {

        registerForm.addEventListener("submit", async (event) => {

            event.preventDefault();

            clearMessage();
            clearFieldErrors();

            const selectedRole = document.querySelector(
                'input[name="accountType"]:checked'
            );

            if (!selectedRole) {
                showMessage("Please select an account type.");
                return;
            }

            const selectedType = selectedRole.value;

            const fullName =
                document.getElementById("register-name").value.trim();

            const email =
                document.getElementById("register-email").value.trim();

            const password =
                document.getElementById("register-password").value;

            const confirmPassword =
                document.getElementById("register-confirm-password").value;

            const acceptTerms =
                document.getElementById("accept-terms").checked;

            const prn = studentPRN.value.trim();
            const studentDepartment = department.value;

            const organization = organizationName.value.trim();
            const organizerDesignation = designation.value.trim();

            // Common validation

            if (!fullName || !email || !password || !confirmPassword) {
                showMessage("Please fill in all required fields.");
                return;
            }

            if (password.length < 8) {
                showMessage(
                    "Password must contain at least 8 characters."
                );
                return;
            }

            if (password !== confirmPassword) {
                showMessage("Passwords do not match.");
                return;
            }

            if (!acceptTerms) {
                showMessage(
                    "Please accept the terms and conditions."
                );
                return;
            }

            // Student validation

            if (selectedType === "Student") {

                if (!prn || !studentDepartment) {
                    showMessage(
                        "Please enter your PRN and select your department."
                    );
                    return;
                }
            }

            // Organizer validation

            if (selectedType === "Organizer") {

                if (!organization || !organizerDesignation) {
                    showMessage(
                        "Please enter your organization name and designation."
                    );
                    return;
                }
            }

            if (!API_BASE_URL) {
                showMessage("API configuration is missing.");
                return;
            }

            const captchaData = getCaptchaData("register");

            if (!captchaData) return;

            // Prepare request

            let endpoint;
            let requestBody;

            if (selectedType === "Student") {

                endpoint = `${API_BASE_URL}/auth/register`;

                requestBody = {
                    full_name: fullName,
                    email,
                    password,
                    prn,
                    department: studentDepartment,
                    ...captchaData
                };

            } else if (selectedType === "Organizer") {

                endpoint = `${API_BASE_URL}/auth/organizer-register`;

                requestBody = {
                    full_name: fullName,
                    email,
                    password,
                    organization_name: organization,
                    designation: organizerDesignation,
                    ...captchaData
                };

            } else {

                showMessage("Please select a valid account type.");
                return;
            }

            const submitButton = registerForm.querySelector(
                'button[type="submit"]'
            );

            const originalButtonText = submitButton.textContent;

            submitButton.disabled = true;

            submitButton.textContent = selectedType === "Organizer"
                ? "Submitting Request..."
                : "Creating Account...";

            try {

                const response = await fetch(endpoint, {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify(requestBody)
                });

                const data = await readResponse(response);

                // Organizer registration success

                if (selectedType === "Organizer") {

                    registerForm.reset();

                    updateAccountTypeFields();

                    showMessage(
                        data.message ||
                        "Organizer registration submitted successfully. Your account is pending Admin approval. You can login after approval.",
                        "success"
                    );

                    return;
                }

                // Student registration success

                registerForm.reset();

                updateAccountTypeFields();

                showMessage(
                    data.message ||
                    "Student account created successfully. Please login.",
                    "success"
                );

                setTimeout(() => {

                    showLoginForm();

                    const loginEmail =
                        document.getElementById("login-email");

                    if (loginEmail) {
                        loginEmail.value = email;
                    }

                    showMessage(
                        "Account created successfully. Please login.",
                        "success"
                    );

                }, 1200);

            } catch (error) {

                console.error("Registration error:", error);

                showMessage(error.message, "error");

            } finally {

                await refreshCaptcha("register");

                submitButton.disabled = false;
                submitButton.textContent = originalButtonText;
            }
        });
    }

    // ==========================================
    // FORGOT PASSWORD
    // ==========================================

    if (forgotPassword) {

        forgotPassword.addEventListener("click", (event) => {

            event.preventDefault();

            showMessage(
                "Forgot password functionality is not available yet.",
                "error"
            );
        });
    }

    // ==========================================
    // INITIAL PAGE STATE
    // ==========================================

    updateAccountTypeFields();

    // Open Registration form by default.
    showRegisterForm();

});
