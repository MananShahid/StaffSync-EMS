import crypto from "crypto";

export const PASSWORD_MIN_LENGTH = 8;

// A short deny-list catches the passwords people reach for first without
// pretending to be a real breach-checking service.
const COMMON_PASSWORDS = new Set([
  "password",
  "password1",
  "password123",
  "12345678",
  "123456789",
  "qwerty123",
  "letmein1",
  "admin123",
  "welcome1",
  "iloveyou",
]);

// Returns an error message, or null when the password is acceptable.
export const validatePassword = (password) => {
  if (typeof password !== "string" || !password)
    return "Password is required";
  if (password.length < PASSWORD_MIN_LENGTH)
    return `Password must be at least ${PASSWORD_MIN_LENGTH} characters`;
  if (password.length > 128)
    return "Password must be 128 characters or fewer";
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password))
    return "Password must include at least one letter and one number";
  if (COMMON_PASSWORDS.has(password.toLowerCase()))
    return "That password is too common. Choose something less predictable.";
  return null;
};

// Generated passwords always satisfy the policy: letters from the prefix, a
// random hex block and a guaranteed digit, long enough to resist guessing.
export const generateTempPassword = () => {
  for (let i = 0; i < 10; i += 1) {
    const random = crypto.randomBytes(5).toString("hex");
    const digit = crypto.randomInt(0, 10);
    const candidate = `Tmp${random}${digit}`;
    if (!validatePassword(candidate)) return candidate;
  }
  // Unreachable in practice; keeps the signature total if crypto ever fails.
  return `Tmp${Date.now()}${crypto.randomInt(0, 10)}`;
};
