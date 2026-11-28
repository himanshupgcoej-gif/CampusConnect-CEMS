
/* =====================================================
   CAMPUSCONNECT - SHARED AUTHENTICATION HEADER
   Supports:
   1. Homepage (.desktop-nav + #mobileMenu)
   2. Explore Events (.desktop-nav + #mobileMenu)
   3. About Us (.nav-links)
   4. Contact Us (.nav-links)
===================================================== */

(() => {
    "use strict";

    const DASHBOARD_URLS = {
        student: "student-dashboard.html",
        organizer: "organizer-dashboard.html",
        admin: "admin-dashboard.html"
    };

    // =========================================
    // GET AUTHENTICATION DATA
    // =========================================

    function getAuthData() {
        let token = null;
        let user = null;

        // Read token and user from the same storage.
        // This avoids mixing old localStorage data with
        // a new sessionStorage login.
        const storages = [localStorage, sessionStorage];

        for (const storage of storages) {
            const savedToken = storage.getItem("cemsToken");
            const rawUser = storage.getItem("cemsUser");

            if (savedToken && rawUser) {
                try {
                    const parsedUser = JSON.parse(rawUser);

                    if (parsedUser && parsedUser.role) {
                        token = savedToken;
                        user = parsedUser;
                        break;
                    }
                } catch (error) {
                    console.error(
                        "CampusConnect: Invalid saved user data.",
                        error
                    );
                }
            }
        }

        const role = user?.role
            ? String(user.role).toLowerCase()
            : "";

        return {
            token,
            user,
            role,
            isLoggedIn: Boolean(token && user && role),
            dashboardURL: DASHBOARD_URLS[role] || null
        };
    }


    // =========================================
    // VISIBILITY HELPER
    // =========================================

    function setHidden(element, shouldHide) {
        if (!element) return;

        element.hidden = shouldHide;
        element.style.display = shouldHide ? "none" : "";
    }


    // =========================================
    // CLEAR AUTHENTICATION DATA
    // =========================================

    function clearAuthData() {
        [localStorage, sessionStorage].forEach((storage) => {
            storage.removeItem("cemsToken");
            storage.removeItem("cemsUser");
        });
    }


    // =========================================
    // LOGOUT
    // =========================================

    function logout() {
        clearAuthData();
        window.location.replace("index.html");
    }


    // =========================================
    // CREATE HTML ELEMENT
    // =========================================

    function createElement(tag, attributes = {}, text = "") {
        const element = document.createElement(tag);

        Object.entries(attributes).forEach(([key, value]) => {
            if (key === "className") {
                element.className = value;
            } else if (key === "hidden") {
                element.hidden = Boolean(value);
            } else {
                element.setAttribute(key, value);
            }
        });

        if (text) {
            element.textContent = text;
        }

        return element;
    }


    // =========================================
    // UPDATE DESKTOP / RESPONSIVE NAVIGATION
    // Supports .desktop-nav AND .nav-links
    // =========================================

    function updateNavigationContainer(nav, auth) {
        if (!nav) return;

        // Hide Login and Get Started when logged in.
        nav.querySelectorAll(
            ".nav-login, .nav-register"
        ).forEach((link) => {
            setHidden(link, auth.isLoggedIn);
        });

        let dashboardLink =
            nav.querySelector("#headerDashboard");

        let logoutButton =
            nav.querySelector("#headerLogout");


        // Create Dashboard link if missing.
        if (!dashboardLink) {
            dashboardLink = createElement("a", {
                id: "headerDashboard",
                className: "nav-dashboard",
                href: "#",
                hidden: true
            }, "Dashboard");

            nav.appendChild(dashboardLink);
        }


        // Create Logout button if missing.
        if (!logoutButton) {
            logoutButton = createElement("button", {
                id: "headerLogout",
                type: "button",
                className: "nav-logout",
                hidden: true
            }, "Logout");

            nav.appendChild(logoutButton);
        }


        // Update Dashboard.
        setHidden(
            dashboardLink,
            !(auth.isLoggedIn && auth.dashboardURL)
        );

        if (auth.dashboardURL) {
            dashboardLink.href = auth.dashboardURL;
        }


        // Update Logout.
        setHidden(logoutButton, !auth.isLoggedIn);

        logoutButton.onclick = (event) => {
            event.preventDefault();
            logout();
        };
    }


    function updateAllNavigation(auth) {
        document.querySelectorAll(
            ".desktop-nav, .nav-links"
        ).forEach((nav) => {
            updateNavigationContainer(nav, auth);
        });
    }


    // =========================================
    // UPDATE HOMEPAGE MOBILE ACCOUNT SECTION
    // =========================================

    function updateHomepageMobileAccount(auth, mobileMenu) {
        const accountLinks =
            mobileMenu.querySelector(".account-links");

        if (!accountLinks) return false;

        accountLinks.replaceChildren();

        if (auth.isLoggedIn) {
            const displayName =
                auth.user.full_name ||
                auth.user.name ||
                "User";

            // Welcome message.
            accountLinks.appendChild(
                createElement(
                    "p",
                    { className: "account-welcome" },
                    `Welcome, ${displayName}!`
                )
            );

            // Student certificates.
            if (auth.role === "student") {
                accountLinks.appendChild(
                    createElement("a", {
                        href: "my-certificates.html",
                        className: "menu-cta"
                    }, "My Certificates")
                );
            }

            // Dashboard.
            if (auth.dashboardURL) {
                accountLinks.appendChild(
                    createElement("a", {
                        href: auth.dashboardURL,
                        className: "menu-cta"
                    }, "Dashboard")
                );
            }

            // Logout.
            const logoutButton = createElement("button", {
                type: "button",
                className: "menu-cta mobile-logout"
            }, "Logout");

            logoutButton.addEventListener("click", logout);

            accountLinks.appendChild(logoutButton);

        } else {
            accountLinks.appendChild(
                createElement(
                    "a",
                    { href: "login.html" },
                    "↪  Login"
                )
            );

            accountLinks.appendChild(
                createElement(
                    "a",
                    { href: "login.html" },
                    "♙  Create Account"
                )
            );
        }

        return true;
    }


    // =========================================
    // UPDATE STANDARD MOBILE MENU
    // Used by Explore Events and similar pages
    // =========================================

    function updateStandardMobileMenu(auth, mobileMenu) {
        const loginLink =
            mobileMenu.querySelector("#mobileLogin");

        const registerLink =
            mobileMenu.querySelector("#mobileRegister");

        let dashboardLink =
            mobileMenu.querySelector("#mobileDashboard");

        let logoutLink =
            mobileMenu.querySelector("#mobileLogout");

        const menuLinks =
            mobileMenu.querySelector(".menu-links");


        // Hide Login and Register.
        setHidden(loginLink, auth.isLoggedIn);
        setHidden(registerLink, auth.isLoggedIn);


        // Create Dashboard if missing.
        if (!dashboardLink && menuLinks) {
            dashboardLink = createElement("a", {
                id: "mobileDashboard",
                href: "#",
                hidden: true
            }, "♙  Dashboard");

            menuLinks.appendChild(dashboardLink);
        }


        // Create Logout if missing.
        if (!logoutLink && menuLinks) {
            logoutLink = createElement("a", {
                id: "mobileLogout",
                href: "#",
                hidden: true
            }, "↪  Logout");

            menuLinks.appendChild(logoutLink);
        }


        // Dashboard.
        if (dashboardLink) {
            setHidden(
                dashboardLink,
                !(auth.isLoggedIn && auth.dashboardURL)
            );

            if (auth.dashboardURL) {
                dashboardLink.href = auth.dashboardURL;
            }
        }


        // Logout.
        if (logoutLink) {
            setHidden(logoutLink, !auth.isLoggedIn);

            logoutLink.href = "#";

            logoutLink.onclick = (event) => {
                event.preventDefault();
                logout();
            };
        }


        // Welcome message.
        let welcome =
            mobileMenu.querySelector(".account-welcome");

        if (auth.isLoggedIn && menuLinks) {
            const displayName =
                auth.user.full_name ||
                auth.user.name ||
                "User";

            if (!welcome) {
                welcome = createElement(
                    "p",
                    { className: "account-welcome" },
                    `Welcome, ${displayName}`
                );

                menuLinks.appendChild(welcome);
            } else {
                welcome.textContent =
                    `Welcome, ${displayName}`;
            }

        } else if (welcome) {
            welcome.remove();
        }
    }


    // =========================================
    // MAIN HEADER UPDATE
    // =========================================

    function updateAuthHeader() {
        const auth = getAuthData();

        // Handles .desktop-nav and .nav-links.
        updateAllNavigation(auth);

        // Handles pages that use #mobileMenu.
        const mobileMenu =
            document.getElementById("mobileMenu");

        if (mobileMenu) {
            const hasHomepageAccountArea =
                updateHomepageMobileAccount(
                    auth,
                    mobileMenu
                );

            if (!hasHomepageAccountArea) {
                updateStandardMobileMenu(
                    auth,
                    mobileMenu
                );
            }
        }
    }


    // =========================================
    // INITIALIZE
    // =========================================

    function initialize() {
        updateAuthHeader();

        // Refresh when returning to a page.
        window.addEventListener(
            "pageshow",
            updateAuthHeader
        );

        // Refresh when authentication changes
        // in another browser tab.
        window.addEventListener(
            "storage",
            updateAuthHeader
        );
    }


    if (document.readyState === "loading") {
        document.addEventListener(
            "DOMContentLoaded",
            initialize,
            { once: true }
        );
    } else {
        initialize();
    }


    // =========================================
    // PUBLIC METHODS
    // =========================================

    window.CEMSAuthHeader = {
        refresh: updateAuthHeader,
        logout,
        getAuthData
    };

})();
