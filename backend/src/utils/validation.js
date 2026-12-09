// A Mongoose validation failure is the client's mistake, not a server fault.
// Controllers turn it into a 400 that names the field, so the form can say what
// to fix instead of showing the generic \"something went wrong\" message.

const describe = (field, error) => {
  const props = error.properties || {};
  if (error.kind === "enum")
    return `${field} must be one of: ${(props.enumValues || []).join(", ")}`;
  if (error.kind === "required") return `${field} is required`;
  if (error.kind === "min") return `${field} must be at least ${props.min}`;
  if (error.kind === "max") return `${field} must be at most ${props.max}`;
  if (error.kind === "minlength") return `${field} must be at least ${props.minlength} characters`;
  if (error.kind === "maxlength") return `${field} must be at most ${props.maxlength} characters`;
  return `${field} is not valid`;
};

// Returns a 400-style message, or null when the error is not a validation error.
export const validationMessage = (err) => {
  if (err?.name !== "ValidationError") return null;
  const parts = Object.entries(err.errors || {}).map(([field, error]) => describe(field, error));
  return parts.length ? parts.join("; ") : "Invalid request";
};
