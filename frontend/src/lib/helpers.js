// Shared frontend helpers. Keep small helpers here so they are easy to
// find and easy to undo. Pages earlier repeated the same two lines in
// every catch block; they now call toastError(e).

// Show an error to the user. The message is the same one the page showed
// before; if the error has no text, show a clear fallback line.
export const toastError = (toast, e) =>
  toast(
    (e && typeof e.message === "string" && e.message.trim()) || "Something went wrong. Please try again.",
    "error"
  );

// Text for an error shown without a toast (a form error line). Same
// fallback as toastError, so a blank message is never shown.
export const errorText = (e) =>
  (e && typeof e.message === "string" && e.message.trim()) || "Something went wrong. Please try again.";
