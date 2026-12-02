import { v2 as cloudinary } from "cloudinary";

const configured = !!(
  process.env.CLOUDINARY_CLOUD_NAME &&
  process.env.CLOUDINARY_API_KEY &&
  process.env.CLOUDINARY_API_SECRET
);

if (configured) {
  cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
  });
  console.log("[STORAGE] Cloudinary configured");
} else {
  console.log("[STORAGE] No Cloudinary keys → uploads stored on local disk (backend/uploads)");
}

export const isCloudinaryEnabled = () => configured;
export { cloudinary };
