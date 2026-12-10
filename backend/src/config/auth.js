// Read at request time so dotenv has already populated process.env.
// Every project should use its own cookie name; never the generic "token".
export const authCookieName = () => process.env.COOKIE_NAME || "ems_token";

// One place reads JWT_SECRET. A real secret always wins. In demo mode
// (the mock database, or StackBlitz) a fixed demo value is used so login
// works with no secret file. Outside demo mode a missing secret stays a
// hard failure: a real deployment must not sign tokens without one.
export const DEMO_JWT_SECRET = "staff-sync-stackblitz-demo-only";

export const isDemoMode = () =>
  (process.env.DB_DRIVER || "").toLowerCase() === "mock" ||
  process.env.STACKBLITZ === "true" ||
  process.env.STACKBLITZ === "1";

let demoSecretWarned = false;

export const jwtSecret = () => {
  if (process.env.JWT_SECRET) return process.env.JWT_SECRET;
  if (isDemoMode()) {
    if (!demoSecretWarned) {
      demoSecretWarned = true;
      console.warn(
        "JWT_SECRET is not set. Using the demo secret. Do not use this outside StackBlitz."
      );
    }
    return DEMO_JWT_SECRET;
  }
  throw new Error(
    "JWT_SECRET is not set. Set JWT_SECRET in backend/.env (see backend/.env.example)."
  );
};

// Called once at startup, after dotenv has loaded. Outside demo mode a
// missing secret stops the app at once with the message above, instead of
// failing later at sign-in.
export const assertJwtSecret = () => {
  jwtSecret();
};
