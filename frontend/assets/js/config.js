
// =====================================
// CAMPUSCONNECT - API CONFIGURATION
// =====================================

const isLocalEnvironment = [
    "localhost",
    "127.0.0.1"
].includes(window.location.hostname);

const DEFAULT_API_URL = isLocalEnvironment
    ? "http://127.0.0.1:5000/api"
    : "https://campusconnect-cems-api.onrender.com/api";

window.CEMS_API_BASE_URL =
    window.CEMS_API_URL || DEFAULT_API_URL;
