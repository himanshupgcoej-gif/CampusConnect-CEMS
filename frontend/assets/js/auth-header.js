
/* =========================================
   CAMPUSCONNECT - SHARED AUTH HEADER
   Used by all public pages
========================================= */

"use strict";

(() => {

    // Prevent duplicate initialization.
    if (window.CEMSAuthHeader) return;

    const DASHBOARD_URLS = {
        student: "student-dashboard.html",
        organizer: "organizer-dashboard.html",
        admin: "admin-dashboard.html"
    };


    /* =========================================
       1. AUTHENTICATION
    ========================================= */

    function getAuthData() {

        const stores = [localStorage, sessionStorage];

        for (const store of stores) {

            const token = store.getItem("cemsToken");
            const userData = store.getItem("cemsUser");

            if (!token || !userData) continue;

            try {

                const user = JSON.parse(userData);
                const role = String(user.role || "").toLowerCase();

                return {
                    token,
                    user,
                    role,
                    isLoggedIn: true,
                    dashboardURL: DASHBOARD_URLS[role] || null
                };

            } catch (error) {

                console.warn(
                    "CampusConnect: Invalid stored user data."
                );

            }
        }

        return {
            token: null,
            user: null,
            role: "",
            isLoggedIn: false,
            dashboardURL: null
        };

    }


    function clearAuthData() {

        ["cemsToken", "cemsUser"].forEach(key => {

            localStorage.removeItem(key);
            sessionStorage.removeItem(key);

        });

    }


    function logout() {

        clearAuthData();

        window.location.replace("index.html");

    }


    /* =========================================
       2. HELPERS
    ========================================= */

    function setVisible(element, visible) {

        if (!element) return;

        element.hidden = !visible;
        element.style.display = visible ? "" : "none";

    }


    function createElement(tag, attributes = {}, text = "") {

        const element = document.createElement(tag);

        Object.entries(attributes).forEach(([key, value]) => {

            if (key === "className") {

                element.className = value;

            } else {

                element.setAttribute(key, value);

            }

        });

        if (text) {
            element.textContent = text;
        }

        return element;

    }


    function getUserName(user) {

        return user?.full_name || user?.name || "Account";

    }


    /* =========================================
       3. DESKTOP NAVIGATION
    ========================================= */

    function updateDesktopNavigation(auth) {

        document.querySelectorAll(".desktop-nav").forEach(nav => {

            // Login links.
            nav.querySelectorAll(".nav-login").forEach(link => {

                setVisible(link, !auth.isLoggedIn);

            });


            // Create Account links.
            nav.querySelectorAll(".nav-register").forEach(link => {

                setVisible(link, !auth.isLoggedIn);

            });


            // Find existing Dashboard elements.
            const dashboards = nav.querySelectorAll(
                "#headerDashboard, .nav-dashboard"
            );

            let dashboard = dashboards[0] || null;

            // Remove accidental duplicate Dashboard elements.
            dashboards.forEach((element, index) => {

                if (index > 0) element.remove();

            });


            // Find existing Logout elements.
            const logoutButtons = nav.querySelectorAll(
                "#headerLogout, .nav-logout"
            );

            let logoutButton = logoutButtons[0] || null;

            // Remove accidental duplicate Logout elements.
            logoutButtons.forEach((element, index) => {

                if (index > 0) element.remove();

            });


            // Create Dashboard only for authenticated users
            // with a recognized role.
            if (auth.isLoggedIn && auth.dashboardURL) {

                if (!dashboard) {

                    dashboard = createElement("a", {

                        id: "headerDashboard",
                        className: "nav-dashboard",
                        href: auth.dashboardURL

                    }, "Dashboard");

                    nav.appendChild(dashboard);

                }

                dashboard.href = auth.dashboardURL;

                setVisible(dashboard, true);

            } else if (dashboard) {

                setVisible(dashboard, false);

            }


            // Create Logout only for authenticated users.
            if (auth.isLoggedIn) {

                if (!logoutButton) {

                    logoutButton = createElement("button", {

                        id: "headerLogout",
                        type: "button",
                        className: "nav-logout",
                        "data-auth-logout": "true"

                    }, "Logout");

                    nav.appendChild(logoutButton);

                }

                setVisible(logoutButton, true);

            } else if (logoutButton) {

                setVisible(logoutButton, false);

            }

        });

    }


    /* =========================================
       4. MOBILE NAVIGATION
    ========================================= */

    function updateMobileNavigation(auth) {

        const mobileMenu = document.getElementById("mobileMenu");

        if (!mobileMenu) return;


        const loginLink = mobileMenu.querySelector("#mobileLogin");

        const registerLink = mobileMenu.querySelector("#mobileRegister");

        const dashboardLink = mobileMenu.querySelector("#mobileDashboard");

        const logoutLink = mobileMenu.querySelector("#mobileLogout");

        const welcome = mobileMenu.querySelector("#mobileWelcome");


        if (loginLink) {

            setVisible(loginLink, !auth.isLoggedIn);

        }


        if (registerLink) {

            setVisible(registerLink, !auth.isLoggedIn);

        }


        if (dashboardLink) {

            dashboardLink.href = auth.dashboardURL || "#";

            setVisible(
                dashboardLink,
                auth.isLoggedIn && Boolean(auth.dashboardURL)
            );

        }


        if (logoutLink) {

            setVisible(logoutLink, auth.isLoggedIn);

        }


        if (welcome) {

            welcome.textContent = auth.isLoggedIn
                ? `Welcome, ${getUserName(auth.user)}`
                : "";

            setVisible(welcome, auth.isLoggedIn);

        }

    }


    /* =========================================
       5. MOBILE DRAWER
    ========================================= */

    function openMenu() {

        const menu = document.getElementById("mobileMenu");

        const overlay = document.getElementById("menuOverlay");

        const toggle = document.getElementById("menuToggle");


        if (!menu || !toggle) return;


        menu.classList.add("open");

        overlay?.classList.add("visible");

        overlay?.classList.add("open");

        toggle.classList.add("active");


        document.body.classList.add("menu-open");


        menu.setAttribute("aria-hidden", "false");

        toggle.setAttribute("aria-expanded", "true");


        document.getElementById("menuClose")?.focus();

    }


    function closeMenu(returnFocus = false) {

        const menu = document.getElementById("mobileMenu");

        const overlay = document.getElementById("menuOverlay");

        const toggle = document.getElementById("menuToggle");


        if (!menu || !toggle) return;


        menu.classList.remove("open");

        overlay?.classList.remove("visible");

        overlay?.classList.remove("open");

        toggle.classList.remove("active");


        document.body.classList.remove("menu-open");


        menu.setAttribute("aria-hidden", "true");

        toggle.setAttribute("aria-expanded", "false");


        if (returnFocus) toggle.focus();

    }


    function initializeMobileMenu() {

        const toggle = document.getElementById("menuToggle");

        const closeButton = document.getElementById("menuClose");

        const overlay = document.getElementById("menuOverlay");

        const menu = document.getElementById("mobileMenu");


        if (!toggle || !menu || toggle.dataset.authMenuReady) return;


        toggle.dataset.authMenuReady = "true";


        toggle.addEventListener("click", () => {

            if (menu.classList.contains("open")) {

                closeMenu();

            } else {

                openMenu();

            }

        });


        closeButton?.addEventListener("click", () => {

            closeMenu(true);

        });


        overlay?.addEventListener("click", () => {

            closeMenu();

        });


        menu.addEventListener("click", event => {

            const link = event.target.closest("a");

            if (link && !link.hasAttribute("data-no-menu-close")) {

                closeMenu();

            }

        });


        document.addEventListener("keydown", event => {

            if (
                event.key === "Escape" &&
                menu.classList.contains("open")
            ) {

                closeMenu(true);

            }

        });


        menu.setAttribute("aria-hidden", "true");

        toggle.setAttribute("aria-expanded", "false");

    }


    /* =========================================
       6. LOGOUT HANDLER
    ========================================= */

    function initializeLogoutButtons() {

        if (document.documentElement.dataset.authLogoutReady) return;

        document.documentElement.dataset.authLogoutReady = "true";


        document.addEventListener("click", event => {

            const logoutButton = event.target.closest(
                "[data-auth-logout], #headerLogout, #mobileLogout"
            );


            if (!logoutButton) return;


            event.preventDefault();

            logout();

        });

    }


    /* =========================================
       7. REFRESH HEADER
    ========================================= */

    function refresh() {

        const auth = getAuthData();

        updateDesktopNavigation(auth);

        updateMobileNavigation(auth);

        return auth;

    }


    /* =========================================
       8. INITIALIZATION
    ========================================= */

    function initialize() {

        initializeMobileMenu();

        initializeLogoutButtons();

        refresh();


        window.addEventListener("pageshow", refresh);

        window.addEventListener("storage", refresh);

    }


    /* =========================================
       9. PUBLIC METHODS
    ========================================= */

    window.CEMSAuthHeader = {

        refresh,
        getAuthData,
        clear: clearAuthData,
        logout,
        openMenu,
        closeMenu

    };


    if (document.readyState === "loading") {

        document.addEventListener("DOMContentLoaded", initialize);

    } else {

        initialize();

    }

})();
