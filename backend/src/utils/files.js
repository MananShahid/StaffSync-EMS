import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export const backendRoot = path.join(__dirname, "../..");
export const uploadsDir = path.join(backendRoot, "uploads");
// Pay slips are private salary documents: they live outside the public uploads
// folder and are only served by the authenticated download route.
export const payslipsDir = path.join(backendRoot, "data", "payslips");

for (const dir of [uploadsDir, payslipsDir]) {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

// Old pay slips were written into the static uploads folder. Move them once at
// boot so the public static route can no longer expose them.
export const migrateLegacyPayslips = () => {
  let moved = 0;
  try {
    for (const name of fs.readdirSync(uploadsDir)) {
      if (!/^payslip-.*\.pdf$/i.test(name)) continue;
      const from = path.join(uploadsDir, path.basename(name));
      const to = path.join(payslipsDir, path.basename(name));
      try {
        if (fs.existsSync(to)) fs.unlinkSync(from);
        else fs.renameSync(from, to);
        moved += 1;
      } catch {
        /* a locked file is retried on the next boot */
      }
    }
  } catch {
    /* uploads folder missing — nothing to migrate */
  }
  return moved;
};

// Best-effort removal of a file referenced by a /uploads/... URL.
export const removeUploadFile = (url) => {
  if (!url || typeof url !== "string" || !url.startsWith("/uploads/")) return;
  const file = path.join(uploadsDir, path.basename(url));
  fs.unlink(file, () => {});
};

// Best-effort removal of a generated pay slip (new or legacy location).
export const removePayslipFile = (payroll) => {
  const candidates = [];
  if (payroll?.pdfFile) candidates.push(path.join(payslipsDir, path.basename(payroll.pdfFile)));
  if (typeof payroll?.pdfUrl === "string" && payroll.pdfUrl.startsWith("/uploads/"))
    candidates.push(path.join(uploadsDir, path.basename(payroll.pdfUrl)));
  for (const file of candidates) fs.unlink(file, () => {});
};
