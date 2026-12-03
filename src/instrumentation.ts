export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { getEnvironment } = await import("./config/env");
    getEnvironment();
    const { getAuthEnvironment } = await import("./config/auth-env");
    getAuthEnvironment();
  }
}
