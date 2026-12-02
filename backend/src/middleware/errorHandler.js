// Controllers report their own failures, so the safest way to stop internal
// error text (Mongo messages, stack hints, query details) reaching a client is
// to catch every 5xx response on its way out.
export const sanitizeErrors = (req, res, next) => {
  const json = res.json.bind(res);
  res.json = (body) => {
    if (res.statusCode >= 500) {
      console.error(`[ERROR] ${req.method} ${req.originalUrl} →`, body?.message || body);
      return json({ message: "Something went wrong on our side. Please try again." });
    }
    return json(body);
  };
  next();
};

// Lightweight access log: method, path, status and duration. Health checks and
// browser polling are still useful here, so nothing is filtered out.
export const requestLogger = (req, res, next) => {
  const started = process.hrtime.bigint();
  res.on("finish", () => {
    const ms = Number(process.hrtime.bigint() - started) / 1e6;
    console.log(`[HTTP] ${req.method} ${req.originalUrl} ${res.statusCode} ${ms.toFixed(0)}ms`);
  });
  next();
};

export const notFound = (req, res) =>
  res.status(404).json({ message: `No API route for ${req.method} ${req.originalUrl}` });

// Only reached for errors thrown outside a controller's own try/catch.
export const errorHandler = (err, req, res, next) => {
  if (res.headersSent) return next(err);
  console.error(`[UNHANDLED] ${req.method} ${req.originalUrl} →`, err);
  return res.status(500).json({ message: "Something went wrong on our side. Please try again." });
};
