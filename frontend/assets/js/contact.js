
/* ========================================
   CEMS CONTACT PAGE JAVASCRIPT
   Image CAPTCHA Integration
======================================== */


/* ========================================
   1. FOOTER YEAR
======================================== */

const currentYear = document.getElementById("currentYear");

if (currentYear) {
    currentYear.textContent = new Date().getFullYear();
}


/* ========================================
   2. CONTACT FORM ELEMENTS
======================================== */

const contactForm = document.getElementById("contactForm");

const fullNameInput = document.getElementById("fullName");
const emailInput = document.getElementById("email");
const subjectInput = document.getElementById("subject");
const messageInput = document.getElementById("message");

const nameError = document.getElementById("nameError");
const emailError = document.getElementById("emailError");
const subjectError = document.getElementById("subjectError");
const messageError = document.getElementById("messageError");

const formFeedback = document.getElementById("formFeedback");
const charCount = document.getElementById("charCount");

const submitBtn = document.getElementById("submitBtn");


/* ========================================
   3. API CONFIGURATION
======================================== */

const API_BASE_URL = (
    window.CEMS_API_BASE_URL || ""
).replace(/\/+$/, "");


/* ========================================
   4. NUMBER IMAGE CAPTCHA
======================================== */

const captchaContainer =
    document.getElementById("contact-captcha");

let contactCaptcha = {
    id: null,
    loading: false
};

let captchaImage = null;
let captchaInput = null;
let captchaRefreshButton = null;
let captchaStatus = null;


/* CREATE CAPTCHA INTERFACE */

function setupContactCaptcha() {

    if (!captchaContainer) {
        console.error("Contact CAPTCHA container not found.");
        return;
    }

    captchaContainer.replaceChildren();

    const wrapper = document.createElement("div");
    wrapper.className = "number-captcha";

    // Image and refresh button
    const imageRow = document.createElement("div");
    imageRow.className = "captcha-image-row";

    captchaImage = document.createElement("img");
    captchaImage.className = "captcha-image";
    captchaImage.alt = "Five-digit security verification image";

    captchaRefreshButton = document.createElement("button");
    captchaRefreshButton.type = "button";
    captchaRefreshButton.className = "captcha-refresh";
    captchaRefreshButton.textContent = "↻";
    captchaRefreshButton.title = "Refresh CAPTCHA";
    captchaRefreshButton.setAttribute(
        "aria-label",
        "Refresh CAPTCHA image"
    );

    imageRow.appendChild(captchaImage);
    imageRow.appendChild(captchaRefreshButton);

    // Answer label
    const label = document.createElement("label");
    label.htmlFor = "contactCaptchaAnswer";
    label.textContent = "Enter the five digits shown above";

    // Answer input
    captchaInput = document.createElement("input");
    captchaInput.type = "text";
    captchaInput.id = "contactCaptchaAnswer";
    captchaInput.name = "captcha_answer";
    captchaInput.placeholder = "Enter 5 digits";
    captchaInput.inputMode = "numeric";
    captchaInput.autocomplete = "off";
    captchaInput.maxLength = 5;
    captchaInput.pattern = "[0-9]{5}";
    captchaInput.required = true;
    captchaInput.disabled = true;

    // Status message
    captchaStatus = document.createElement("small");
    captchaStatus.className = "captcha-status";
    captchaStatus.setAttribute("aria-live", "polite");

    wrapper.appendChild(imageRow);
    wrapper.appendChild(label);
    wrapper.appendChild(captchaInput);
    wrapper.appendChild(captchaStatus);

    captchaContainer.appendChild(wrapper);

    // Refresh CAPTCHA
    captchaRefreshButton.addEventListener("click", () => {
        refreshContactCaptcha();
    });

    // Allow only numeric characters
    captchaInput.addEventListener("input", () => {

        captchaInput.value = captchaInput.value
            .replace(/\D/g, "")
            .slice(0, 5);

        hideFormFeedback();
    });

    // Load initial CAPTCHA
    refreshContactCaptcha();
}


/* FETCH NEW CAPTCHA FROM BACKEND */

async function refreshContactCaptcha() {

    if (contactCaptcha.loading) return;

    if (!API_BASE_URL) {

        if (captchaStatus) {
            captchaStatus.textContent =
                "API configuration is missing.";
        }

        return;
    }

    contactCaptcha.loading = true;
    contactCaptcha.id = null;

    if (captchaInput) {
        captchaInput.value = "";
        captchaInput.disabled = true;
    }

    if (captchaRefreshButton) {
        captchaRefreshButton.disabled = true;
    }

    if (captchaStatus) {
        captchaStatus.textContent = "Loading CAPTCHA...";
    }

    if (captchaImage) {
        captchaImage.removeAttribute("src");
    }

    try {

        const response = await fetch(
            `${API_BASE_URL}/auth/captcha`,
            {
                method: "GET",
                cache: "no-store"
            }
        );

        const result = await response.json();

        if (!response.ok || !result.success) {

            throw new Error(
                result.message || "Unable to load CAPTCHA."
            );
        }

        if (
            !result.captcha_id ||
            !result.captcha_image
        ) {
            throw new Error("Invalid CAPTCHA response.");
        }

        contactCaptcha.id = result.captcha_id;

        captchaImage.src = result.captcha_image;

        captchaImage.onload = () => {
            if (captchaInput) {
                captchaInput.disabled = false;
            }

            if (captchaStatus) {
                captchaStatus.textContent =
                    "Enter all five digits.";
            }
        };

        captchaImage.onerror = () => {

            contactCaptcha.id = null;

            if (captchaStatus) {
                captchaStatus.textContent =
                    "Unable to display CAPTCHA. Please refresh.";
            }

            if (captchaInput) {
                captchaInput.disabled = true;
            }
        };

    } catch (error) {

        console.error(
            "Contact CAPTCHA loading error:",
            error
        );

        contactCaptcha.id = null;

        if (captchaStatus) {
            captchaStatus.textContent =
                "CAPTCHA loading failed. Please try refreshing.";
        }

    } finally {

        contactCaptcha.loading = false;

        if (captchaRefreshButton) {
            captchaRefreshButton.disabled = false;
        }
    }
}


/* INITIALIZE CAPTCHA */

setupContactCaptcha();


/* ========================================
   5. ERROR HELPERS
======================================== */

function showFieldError(input, errorElement, message) {

    if (!input || !errorElement) return;

    errorElement.textContent = message;

    input.classList.toggle("invalid", Boolean(message));

    input.setAttribute(
        "aria-invalid",
        message ? "true" : "false"
    );
}


function clearFieldError(input, errorElement) {

    showFieldError(input, errorElement, "");
}


function showFormFeedback(message, type) {

    if (!formFeedback) return;

    formFeedback.textContent = message;

    formFeedback.className = `form-feedback ${type}`;

    formFeedback.hidden = false;
}


function hideFormFeedback() {

    if (!formFeedback) return;

    formFeedback.hidden = true;

    formFeedback.textContent = "";

    formFeedback.className = "form-feedback";
}


/* ========================================
   6. INDIVIDUAL FIELD VALIDATION
======================================== */

function validateName() {

    const value = fullNameInput.value.trim();

    if (!value) {

        showFieldError(
            fullNameInput,
            nameError,
            "Please enter your name."
        );

        return false;
    }

    if (value.length < 2) {

        showFieldError(
            fullNameInput,
            nameError,
            "Name must contain at least 2 characters."
        );

        return false;
    }

    if (value.length > 80) {

        showFieldError(
            fullNameInput,
            nameError,
            "Name cannot exceed 80 characters."
        );

        return false;
    }

    if (!/^[\p{L}\p{M}][\p{L}\p{M}\s.'’-]*$/u.test(value)) {

        showFieldError(
            fullNameInput,
            nameError,
            "Please enter a valid name."
        );

        return false;
    }

    clearFieldError(fullNameInput, nameError);

    return true;
}


function validateEmail() {

    const value = emailInput.value.trim();

    const emailPattern =
        /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!value) {

        showFieldError(
            emailInput,
            emailError,
            "Please enter your email address."
        );

        return false;
    }

    if (value.length > 254 || !emailPattern.test(value)) {

        showFieldError(
            emailInput,
            emailError,
            "Please enter a valid email address."
        );

        return false;
    }

    clearFieldError(emailInput, emailError);

    return true;
}


function validateSubject() {

    if (!subjectInput.value) {

        showFieldError(
            subjectInput,
            subjectError,
            "Please select a subject."
        );

        return false;
    }

    clearFieldError(subjectInput, subjectError);

    return true;
}


function validateMessage() {

    const value = messageInput.value.trim();

    if (!value) {

        showFieldError(
            messageInput,
            messageError,
            "Please enter your message."
        );

        return false;
    }

    if (value.length < 10) {

        showFieldError(
            messageInput,
            messageError,
            "Message must contain at least 10 characters."
        );

        return false;
    }

    if (value.length > 2000) {

        showFieldError(
            messageInput,
            messageError,
            "Message cannot exceed 2000 characters."
        );

        return false;
    }

    clearFieldError(messageInput, messageError);

    return true;
}


/* ========================================
   7. LIVE CHARACTER COUNTER
======================================== */

if (messageInput && charCount) {

    const updateCharacterCount = () => {
        charCount.textContent = messageInput.value.length;
    };

    messageInput.addEventListener("input", () => {

        updateCharacterCount();

        hideFormFeedback();

        if (messageInput.classList.contains("invalid")) {
            validateMessage();
        }
    });

    updateCharacterCount();
}


/* ========================================
   8. LIVE FIELD VALIDATION
======================================== */

if (fullNameInput) {

    fullNameInput.addEventListener("input", () => {

        hideFormFeedback();

        if (fullNameInput.classList.contains("invalid")) {
            validateName();
        }
    });

    fullNameInput.addEventListener("blur", () => {

        if (fullNameInput.value.trim()) {
            validateName();
        }
    });
}


if (emailInput) {

    emailInput.addEventListener("input", () => {

        hideFormFeedback();

        if (emailInput.classList.contains("invalid")) {
            validateEmail();
        }
    });

    emailInput.addEventListener("blur", () => {

        if (emailInput.value.trim()) {
            validateEmail();
        }
    });
}


if (subjectInput) {

    subjectInput.addEventListener("change", () => {

        hideFormFeedback();

        if (subjectInput.classList.contains("invalid")) {
            validateSubject();
        }
    });
}


/* ========================================
   9. CONTACT FORM SUBMISSION
======================================== */

if (contactForm) {

    contactForm.addEventListener("submit", async event => {

        event.preventDefault();

        hideFormFeedback();

        // STEP 1: Validate form fields

        const isNameValid = validateName();
        const isEmailValid = validateEmail();
        const isSubjectValid = validateSubject();
        const isMessageValid = validateMessage();

        const isFormValid =
            isNameValid &&
            isEmailValid &&
            isSubjectValid &&
            isMessageValid;

        if (!isFormValid) {

            showFormFeedback(
                "Please correct the highlighted fields and try again.",
                "error"
            );

            const firstInvalidField =
                contactForm.querySelector(".invalid");

            if (firstInvalidField) {
                firstInvalidField.focus();
            }

            return;
        }


        // STEP 2: Check CAPTCHA availability

        if (
            !contactCaptcha.id ||
            !captchaInput ||
            captchaInput.disabled
        ) {

            showFormFeedback(
                "CAPTCHA is not ready. Please refresh and try again.",
                "error"
            );

            return;
        }


        // STEP 3: Validate CAPTCHA answer

        const captchaAnswer = captchaInput.value.trim();

        if (!/^\d{5}$/.test(captchaAnswer)) {

            showFormFeedback(
                "Please enter all five CAPTCHA digits.",
                "error"
            );

            captchaInput.focus();

            return;
        }


        // STEP 4: Check API configuration

        if (!API_BASE_URL) {

            showFormFeedback(
                "API configuration is missing. Please try again later.",
                "error"
            );

            return;
        }


        // STEP 5: Prepare request data

        const formData = {

            full_name: fullNameInput.value.trim(),

            email: emailInput.value.trim(),

            subject: subjectInput.value.trim(),

            message: messageInput.value.trim(),

            captcha_id: contactCaptcha.id,

            captcha_answer: captchaAnswer

        };


        // STEP 6: Disable duplicate submissions

        const originalButtonHTML = submitBtn
            ? submitBtn.innerHTML
            : "";

        if (submitBtn) {

            submitBtn.disabled = true;

            submitBtn.textContent = "Sending...";
        }


        try {

            // STEP 7: Submit to Flask backend

            const response = await fetch(
                `${API_BASE_URL}/contact`,
                {
                    method: "POST",

                    headers: {
                        "Content-Type": "application/json"
                    },

                    body: JSON.stringify(formData)
                }
            );

            const result = await response.json();

            if (!response.ok || !result.success) {

                throw new Error(
                    result.message ||
                    "Unable to submit your message."
                );
            }


            // STEP 8: Successful submission

            contactForm.reset();

            if (charCount) {
                charCount.textContent = "0";
            }

            clearFieldError(fullNameInput, nameError);
            clearFieldError(emailInput, emailError);
            clearFieldError(subjectInput, subjectError);
            clearFieldError(messageInput, messageError);

            showFormFeedback(
                result.message ||
                "Your message has been submitted successfully!",
                "success"
            );

        } catch (error) {

            console.error(
                "Contact form submission error:",
                error
            );

            showFormFeedback(
                error.message ||
                "Unable to submit your message. Please try again.",
                "error"
            );

        } finally {

            // CAPTCHA challenges are single-use.
            // Always request a fresh challenge after submission.

            await refreshContactCaptcha();

            if (submitBtn) {

                submitBtn.disabled = false;

                submitBtn.innerHTML = originalButtonHTML;
            }
        }

    });

}


/* ========================================
   10. FAQ ACCORDION
======================================== */

const faqItems = document.querySelectorAll(".faq-item");

faqItems.forEach(item => {

    const question = item.querySelector(".faq-question");

    const answer = item.querySelector(".faq-answer");

    if (!question || !answer) return;

    question.addEventListener("click", () => {

        const isExpanded =
            question.getAttribute("aria-expanded") === "true";

        // Close other FAQ answers

        faqItems.forEach(otherItem => {

            const otherQuestion =
                otherItem.querySelector(".faq-question");

            const otherAnswer =
                otherItem.querySelector(".faq-answer");

            if (otherQuestion && otherAnswer) {

                otherQuestion.setAttribute(
                    "aria-expanded",
                    "false"
                );

                otherAnswer.hidden = true;
            }
        });

        // Toggle selected answer

        if (!isExpanded) {

            question.setAttribute(
                "aria-expanded",
                "true"
            );

            answer.hidden = false;
        }

    });

});


/* ========================================
   11. SCROLL REVEAL ANIMATIONS
======================================== */

const revealElements = document.querySelectorAll(".reveal");

const prefersReducedMotion = window.matchMedia(
    "(prefers-reduced-motion: reduce)"
).matches;


if (
    prefersReducedMotion ||
    !("IntersectionObserver" in window)
) {

    revealElements.forEach(element => {
        element.classList.add("visible");
    });

} else {

    const revealObserver = new IntersectionObserver(
        (entries, observer) => {

            entries.forEach(entry => {

                if (entry.isIntersecting) {

                    entry.target.classList.add("visible");

                    observer.unobserve(entry.target);
                }

            });

        },
        {
            threshold: 0.12,
            rootMargin: "0px 0px -30px 0px"
        }
    );

    revealElements.forEach(element => {
        revealObserver.observe(element);
    });

}


/* ========================================
   12. BACK TO TOP
======================================== */

const backToTop = document.getElementById("backToTop");

if (backToTop) {

    backToTop.addEventListener("click", event => {

        event.preventDefault();

        window.scrollTo({
            top: 0,
            behavior: prefersReducedMotion ? "auto" : "smooth"
        });

    });

}


/* ========================================
   CONTACT PAGE INITIALIZATION
======================================== */

console.log("CampusConnect Contact Page Initialized.");
