import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "./App.jsx";
import { AuthProvider } from "./context/AuthContext.jsx";
import { DataContextProvider } from "./context/DataContext.jsx";
import { initTheme } from "./hooks/useTheme.js";
import "./styles/index.css";

// Applied before the first render so the app paints in the saved theme instead
// of flashing the light canvas first.
initTheme();

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <AuthProvider>
        <DataContextProvider>
          <App />
        </DataContextProvider>
      </AuthProvider>
    </BrowserRouter>
  </React.StrictMode>
);

// Backwards-compatible exports
export { DataContextProvider, DataContextProviderDefault } from "./context/DataContext.jsx";
export default DataContextProvider;
