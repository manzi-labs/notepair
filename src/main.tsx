import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import { loadSettings } from "./settings/settings";

// Settings first, so the first frame has the right theme.
loadSettings().then(() => {
  ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
    <React.StrictMode>
      <App />
    </React.StrictMode>,
  );
});
