import { app, BrowserWindow, dialog, ipcMain, safeStorage } from "electron";
import { randomBytes, randomUUID } from "node:crypto";
import {
  existsSync,
  readFileSync,
  renameSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const currentDirectory = path.dirname(fileURLToPath(import.meta.url));
const instanceLock = app.requestSingleInstanceLock();
let backendHandle;
let syncWorker;
let desktopBrokerToken;
let shuttingDown = false;
let mainWindow;

if (!instanceLock) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (!mainWindow) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  });

  app.whenReady()
    .then(startDesktop)
    .catch(async (error) => {
      dialog.showErrorBox(
        "Wereb Pharmacy could not start",
        error instanceof Error ? error.message : String(error),
      );
      await closeBackend();
      app.quit();
    });
}

app.on("activate", () => {
  if (BrowserWindow.getAllWindows().length === 0 && backendHandle) {
    createWindow();
  }
});

app.on("before-quit", (event) => {
  if (!backendHandle || shuttingDown) return;
  event.preventDefault();
  shuttingDown = true;
  closeBackend()
    .catch((error) => {
      dialog.showErrorBox(
        "Shutdown error",
        error instanceof Error ? error.message : String(error),
      );
    })
    .finally(() => app.quit());
});

ipcMain.handle("desktop:get-app-version", () => app.getVersion());
ipcMain.handle("desktop:sync-status", async (event, localToken) => {
  assertTrustedSender(event);
  await requireLocalAdmin(localToken);
  return syncWorker?.getStatus() || { status: "disconnected" };
});
ipcMain.handle("desktop:sync-now", async (event, localToken) => {
  assertTrustedSender(event);
  await requireLocalAdmin(localToken);
  await syncWorker?.runOnce();
  return syncWorker?.getStatus() || { status: "disconnected" };
});
ipcMain.handle("desktop:connect-cloud", async (event, credentials) => {
  assertTrustedSender(event);
  await requireLocalAdmin(credentials?.localToken);
  return connectCloud(credentials);
});
ipcMain.handle("desktop:authenticate-online", async (event, credentials) => {
  assertTrustedSender(event);
  return authenticateOnline(credentials);
});
ipcMain.handle("desktop:disconnect-cloud", async (event, localToken) => {
  assertTrustedSender(event);
  await requireLocalAdmin(localToken);
  return disconnectCloud();
});

async function startDesktop() {
  app.setName("Wereb Pharmacy");
  const backendDirectory = app.isPackaged
    ? path.join(process.resourcesPath, "backend")
    : path.resolve(app.getAppPath(), "..", "backend");
  const backendEntry = path.join(backendDirectory, "server.js");
  const { startServer } = await import(pathToFileURL(backendEntry).href);
  desktopBrokerToken = randomBytes(32).toString("base64url");
  backendHandle = await startServer({
    port: 5001,
    host: "127.0.0.1",
    mongoUri: "mongodb://127.0.0.1:27017/pharmacy_management",
    initializeReplicaSet: true,
    syncMode: "desktop",
    desktopBrokerToken,
    jwtSecret: getLocalJwtSecret(),
    clientDistDir: app.isPackaged
      ? path.join(app.getAppPath(), "dist")
      : undefined,
  });
  const { createDesktopSyncWorker } = await import(
    pathToFileURL(
      path.join(backendDirectory, "services", "desktopSyncWorker.js"),
    ).href
  );
  syncWorker = createDesktopSyncWorker({
    getCredentials: readCloudSyncConfig,
  });
  syncWorker.start();
  createWindow();
}

function getLocalJwtSecret() {
  if (!safeStorage.isEncryptionAvailable()) {
    throw new Error(
      "Windows secure storage is unavailable; local authentication cannot be started safely.",
    );
  }

  const secretPath = path.join(app.getPath("userData"), "local-auth-secret.bin");
  if (existsSync(secretPath)) {
    try {
      return safeStorage.decryptString(readFileSync(secretPath));
    } catch (error) {
      throw new Error(
        `Unable to decrypt the local authentication key: ${error.message}`,
      );
    }
  }

  const secret = randomBytes(48).toString("base64url");
  writeFileSync(secretPath, safeStorage.encryptString(secret), { mode: 0o600 });
  return secret;
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 850,
    minWidth: 360,
    minHeight: 600,
    title: "Wereb Pharmacy",
    icon: path.join(currentDirectory, "..", "public", "pharmacy.ico"),
    webPreferences: {
      preload: path.join(currentDirectory, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
    },
  });

  const appUrl = app.isPackaged
    ? "http://127.0.0.1:5001/"
    : process.env.VITE_DEV_SERVER_URL || "http://127.0.0.1:5173/";
  const allowedOrigin = new URL(appUrl).origin;
  mainWindow.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  mainWindow.webContents.on("will-navigate", (event, url) => {
    if (new URL(url).origin !== allowedOrigin) event.preventDefault();
  });
  mainWindow.on("closed", () => {
    mainWindow = undefined;
  });
  mainWindow.loadURL(appUrl);
}

async function closeBackend() {
  if (syncWorker) {
    await syncWorker.stop();
    syncWorker = undefined;
  }
  if (!backendHandle) return;
  const handle = backendHandle;
  backendHandle = undefined;
  await handle.close();
}

function assertTrustedSender(event) {
  const senderUrl = event.senderFrame?.url;
  if (!senderUrl) throw new Error("Untrusted application frame");
  const allowedOrigins = new Set([
    "http://127.0.0.1:5001",
    "http://localhost:5001",
    new URL(process.env.VITE_DEV_SERVER_URL || "http://127.0.0.1:5173").origin,
  ]);
  if (!allowedOrigins.has(new URL(senderUrl).origin)) {
    throw new Error("Untrusted application origin");
  }
}

async function requireLocalAdmin(token) {
  if (typeof token !== "string" || !token) {
    throw new Error("Admin sign-in is required");
  }
  const response = await fetch(
    "http://127.0.0.1:5001/api/sync/local/status",
    { headers: { Authorization: `Bearer ${token}` } },
  );
  if (!response.ok) throw new Error("Admin sign-in is required");
}

function getCloudConfigPath() {
  return path.join(app.getPath("userData"), "cloud-sync.bin");
}

function readCloudSyncConfig() {
  const configPath = getCloudConfigPath();
  if (!existsSync(configPath)) return null;
  if (!safeStorage.isEncryptionAvailable()) {
    throw new Error("Windows secure storage is unavailable");
  }
  return JSON.parse(
    safeStorage.decryptString(readFileSync(configPath)),
  );
}

function saveCloudSyncConfig(config) {
  if (!safeStorage.isEncryptionAvailable()) {
    throw new Error("Windows secure storage is unavailable");
  }
  const configPath = getCloudConfigPath();
  const temporaryPath = `${configPath}.${randomUUID()}.tmp`;
  try {
    writeFileSync(
      temporaryPath,
      safeStorage.encryptString(JSON.stringify(config)),
      { mode: 0o600 },
    );
    renameSync(temporaryPath, configPath);
  } catch (error) {
    if (existsSync(temporaryPath)) unlinkSync(temporaryPath);
    throw error;
  }
}

function normalizeApiBase(value) {
  if (typeof value !== "string" || value.length > 500) {
    throw new Error("Enter the trusted hosted API URL ending in /api");
  }
  const url = new URL(value.trim());
  const localHost = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if (
    (url.protocol !== "https:" && !(url.protocol === "http:" && localHost)) ||
    url.search ||
    url.hash
  ) {
    throw new Error("Use HTTPS for the hosted API URL");
  }
  const pathname = url.pathname.replace(/\/+$/, "");
  if (!pathname.endsWith("/api")) {
    throw new Error("The API URL must end in /api");
  }
  return `${url.origin}${pathname}`;
}

async function readJsonResponse(response) {
  try {
    return await response.json();
  } catch {
    throw new Error(`The server returned an invalid response (${response.status})`);
  }
}

async function connectCloud(credentials = {}, verifiedCloudToken) {
  const baseUrl = normalizeApiBase(credentials.apiBaseUrl);
  const email = String(credentials.email || "").trim();
  const password = credentials.password;
  if (!email || typeof password !== "string" || !password) {
    throw new Error("Enter the cloud admin email and password");
  }

  const loginData = verifiedCloudToken
    ? { user: { role: "admin" }, token: verifiedCloudToken }
    : await authenticateCloudAdmin(baseUrl, email, password);

  const previous = readCloudSyncConfig();
  const deviceId =
    previous?.baseUrl === baseUrl && previous.deviceId
      ? previous.deviceId
      : randomUUID();
  const registrationResponse = await fetch(
    `${baseUrl}/sync/devices/register`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${loginData.token}`,
      },
      body: JSON.stringify({ deviceId }),
    },
  );
  const registration = await readJsonResponse(registrationResponse);
  if (!registrationResponse.ok) {
    throw new Error(registration.message || "Unable to register this desktop");
  }
  if (typeof registration.token !== "string") {
    throw new Error("Cloud registration did not return a sync token");
  }

  try {
    await refreshOfflineGrants(
      baseUrl,
      registration.token,
      credentials.localToken,
    );
    saveCloudSyncConfig({
      baseUrl,
      deviceId,
      token: registration.token,
      expiresAt: registration.expiresAt,
    });
  } catch (error) {
    await fetch(`${baseUrl}/sync/devices/revoke`, {
      method: "POST",
      headers: { Authorization: `Bearer ${registration.token}` },
    }).catch(() => undefined);
    throw error;
  }
  await syncWorker?.runOnce();
  return { message: "Cloud sync connected", expiresAt: registration.expiresAt };
}

async function authenticateCloudAdmin(baseUrl, email, password) {
  const response = await fetch(`${baseUrl}/users/admin`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  const data = await readJsonResponse(response);
  if (!response.ok) {
    throw new Error(data.message || "Cloud admin sign-in failed");
  }
  if (data.user?.role !== "admin" || typeof data.token !== "string") {
    throw new Error("The cloud account must have admin access");
  }
  return data;
}

async function authenticateOnline(credentials = {}) {
  const baseUrl = normalizeApiBase(credentials.apiBaseUrl);
  const role = credentials.role;
  const email = String(credentials.email || "").trim();
  const password = credentials.password;
  if (
    !["admin", "seller"].includes(role) ||
    !email ||
    typeof password !== "string" ||
    !password
  ) {
    throw new Error("Hosted API URL, email, and password are required");
  }
  const endpoint = role === "admin" ? "admin" : "login";
  const cloudResponse = await fetch(`${baseUrl}/users/${endpoint}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  const cloudData = await readJsonResponse(cloudResponse);
  if (!cloudResponse.ok) {
    throw new Error(cloudData.message || "Hosted sign-in failed");
  }
  if (
    cloudData.user?.role !== role ||
    typeof cloudData.token !== "string"
  ) {
    throw new Error("The hosted account does not have the requested role");
  }

  const localResponse = await fetch(
    "http://127.0.0.1:5001/api/users/desktop/authorize",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Desktop-Broker-Token": desktopBrokerToken,
      },
      body: JSON.stringify({
        email,
        password,
        cloudUser: cloudData.user,
      }),
    },
  );
  const localData = await readJsonResponse(localResponse);
  if (!localResponse.ok) {
    throw new Error(localData.message || "Unable to authorize this desktop account");
  }

  let syncWarning = "";
  if (role === "admin") {
    try {
      await connectCloud(
        {
          apiBaseUrl: baseUrl,
          email,
          password,
          localToken: localData.token,
        },
        cloudData.token,
      );
    } catch (error) {
      syncWarning = `Signed in, but cloud synchronization could not connect: ${error.message}`;
    }
  }
  return { ...localData, syncWarning };
}

async function refreshOfflineGrants(baseUrl, deviceToken, localToken) {
  const catalogResponse = await fetch(`${baseUrl}/sync/catalog`, {
    headers: { Authorization: `Bearer ${deviceToken}` },
  });
  const catalog = await readJsonResponse(catalogResponse);
  if (!catalogResponse.ok || !Array.isArray(catalog.users)) {
    throw new Error(catalog.message || "Unable to load authorized cloud accounts");
  }
  const grantResponse = await fetch(
    "http://127.0.0.1:5001/api/users/desktop/offline-authorize",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${localToken}`,
      },
      body: JSON.stringify({
        accounts: catalog.users.map(({ email, role }) => ({ email, role })),
      }),
    },
  );
  const grant = await readJsonResponse(grantResponse);
  if (!grantResponse.ok) {
    throw new Error(grant.message || "Unable to refresh local offline access");
  }
}

async function disconnectCloud() {
  const config = readCloudSyncConfig();
  if (!config) return { message: "Cloud sync is already disconnected" };
  const response = await fetch(`${config.baseUrl}/sync/devices/revoke`, {
    method: "POST",
    headers: { Authorization: `Bearer ${config.token}` },
  });
  const data = await readJsonResponse(response);
  if (!response.ok) {
    throw new Error(
      data.message || "Unable to revoke this device. Check the internet connection.",
    );
  }
  unlinkSync(getCloudConfigPath());
  await syncWorker?.runOnce();
  return { message: "Cloud sync disconnected" };
}
