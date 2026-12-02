import mongoose from "mongoose";
import path from "path";
import { mkdir, unlink } from "fs/promises";
import { fileURLToPath } from "url";
import { execSync } from "child_process";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// All demo data belongs to this project only. Keeping both the database name
// and the WiredTiger files scoped here prevents another app on this machine
// from sharing this project's collections or data directory.
const DB_NAME = "ems";
const PROJECT_DB_PATH = path.join(__dirname, "../../data/ems/mongodb");

let projectMongo = null;

// Kills any leftover mongod.exe process from an abrupt Windows watcher restart
// and removes stale lock files if present.
const cleanupStaleMongo = async () => {
  if (process.platform === "win32") {
    try {
      execSync("taskkill /F /IM mongod.exe /T", { stdio: "ignore" });
    } catch {
      // No lingering mongod.exe process was found
    }
  }

  try {
    await unlink(path.join(PROJECT_DB_PATH, "mongod.lock"));
  } catch {
    // Lock file didn't exist or was already removed
  }
};

const connectDB = async () => {
  // Leave MONGO_URI unset to use the project-local persistent store. A real
  // external URI is still supported for deployments, but it is always pinned
  // to this project's database name.
  if (!process.env.MONGO_URI) {
    const { MongoMemoryServer } = await import("mongodb-memory-server");

    await mkdir(PROJECT_DB_PATH, { recursive: true });
    await cleanupStaleMongo();

    projectMongo = await MongoMemoryServer.create({
      instance: {
        dbPath: PROJECT_DB_PATH,
        storageEngine: "wiredTiger",
      },
    });

    process.env.MONGO_URI = projectMongo.getUri(DB_NAME);
    console.log(`[DB] Project-local MongoDB files → ${PROJECT_DB_PATH} (database: ${DB_NAME})`);
  }

  await mongoose.connect(process.env.MONGO_URI, { dbName: DB_NAME });
  console.log(`[DB] MongoDB connected → ${mongoose.connection.name}`);
};

export const closeDB = async () => {
  try {
    await mongoose.disconnect();
    if (projectMongo) {
      // Keep the data directory: only the mongod process is stopped.
      await projectMongo.stop({ doCleanup: false });
      projectMongo = null;
    }
  } catch (err) {
    console.error("[DB] Error closing MongoDB:", err);
  }
};

// Ensure clean shutdown when stopping or restarting the server
const handleShutdown = async () => {
  await closeDB();
  process.exit(0);
};

process.on("SIGINT", handleShutdown);
process.on("SIGTERM", handleShutdown);
process.once("SIGUSR2", handleShutdown);

export default connectDB;
