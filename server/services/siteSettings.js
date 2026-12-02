// In-memory site settings, editable by admins. They reset when the server
// restarts; persist them in MongoDB if they ever need to survive deploys.
const settings = {
  siteName: "MyPOV",
  allowRegistrations: true,
}

export function getSettings() {
  return { ...settings }
}

export function updateSettings(patch = {}) {
  if (typeof patch.siteName === "string" && patch.siteName.trim()) {
    settings.siteName = patch.siteName.trim().slice(0, 60)
  }
  if (typeof patch.allowRegistrations === "boolean") {
    settings.allowRegistrations = patch.allowRegistrations
  }
  return getSettings()
}
