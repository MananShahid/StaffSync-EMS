// Read at request time so dotenv has already populated process.env.
// Every project should use its own cookie name; never the generic "token".
export const authCookieName = () => process.env.COOKIE_NAME || "ems_token";
