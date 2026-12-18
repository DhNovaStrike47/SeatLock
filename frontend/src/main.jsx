import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App.jsx";
import "./index.css";
import "./light-theme.css"; // after index.css
import "./concerts.css"; // after light-theme.css
import "./landing.css"; // landing screen for guests
import "./background.css"; // page background without a photo
import "./tickets.css"; // QR code and USED / EXPIRED stamp on tickets
import "./footer.css"; // site footer
import "./info.css"; // About, Terms, Privacy and the other information pages
import "./green-otp.css"; // last: green action buttons and the OTP code field
import "./responsive.css"; // very last: layout for phones, tablets and large screens (delete this line to undo)

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);