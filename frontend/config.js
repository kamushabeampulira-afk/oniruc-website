// API endpoint configuration.
// Local development uses localhost; deployed site uses the Render API service.
// If you rename the Render web service, update the production URL below.
window.ONIRUC_API_URL =
  window.location.hostname === "localhost" ||
  window.location.hostname === "127.0.0.1"
    ? "http://localhost:5001"
    : "https://oniruc-api.onrender.com";
