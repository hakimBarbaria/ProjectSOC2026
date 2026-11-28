import os from "node:os";

/**
 * Minimal Eureka client for Node services (Eureka REST protocol, no dependency):
 *  - registers the instance, then sends a heartbeat every 10 s
 *  - registers again if Eureka restarted or was unreachable
 *  - returns a function that removes the instance from the registry (call it on shutdown)
 *
 * Environment variables:
 *  EUREKA_URL     default http://localhost:8761/eureka
 *  INSTANCE_HOST  host name other services use to reach this one
 *                 (default "localhost"; in Docker Compose: the service name)
 */
export function registerWithEureka({ app, port, log = console.log }) {
  const eurekaUrl = (process.env.EUREKA_URL ?? "http://localhost:8761/eureka").replace(/\/+$/, "");
  const host = process.env.INSTANCE_HOST ?? "localhost";
  const appName = app.toUpperCase(); // Eureka stores application names in upper case
  const instanceId = `${host}:${app}:${port}`;
  const base = `http://${host}:${port}`;

  const instance = {
    instanceId,
    hostName: host,
    app: appName,
    ipAddr: firstIPv4(),
    vipAddress: app,
    secureVipAddress: app,
    status: "UP",
    port: { $: port, "@enabled": "true" },
    securePort: { $: 443, "@enabled": "false" },
    homePageUrl: `${base}/`,
    statusPageUrl: `${base}/`,
    healthCheckUrl: `${base}/`,
    leaseInfo: { renewalIntervalInSecs: 10, durationInSecs: 30 },
    dataCenterInfo: {
      "@class": "com.netflix.appinfo.InstanceInfo$DefaultDataCenterInfo",
      name: "MyOwn"
    }
  };

  let registered = false;
  let unreachableLogged = false;

  async function call(method, path, body) {
    const res = await fetch(`${eurekaUrl}${path}`, {
      method,
      headers: body ? { "Content-Type": "application/json", Accept: "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(5000)
    });
    return res.status;
  }

  async function register() {
    const status = await call("POST", `/apps/${appName}`, { instance });
    if (status !== 204 && status !== 200) throw new Error(`register -> HTTP ${status}`);
    registered = true;
    unreachableLogged = false;
    log(`[eureka] ${instanceId} enregistre sur ${eurekaUrl}`);
  }

  async function tick() {
    try {
      if (!registered) return await register();
      const status = await call("PUT", `/apps/${appName}/${instanceId}`);
      if (status === 404) {
        registered = false; // Eureka forgot us (restart): register again
        await register();
      }
    } catch (e) {
      registered = false;
      if (!unreachableLogged) {
        log(`[eureka] indisponible (${e.message}), nouvelle tentative toutes les 10 s`);
        unreachableLogged = true;
      }
    }
  }

  tick();
  const timer = setInterval(tick, 10_000);
  timer.unref(); // never keeps the process alive

  return async function deregister() {
    clearInterval(timer);
    try {
      await call("DELETE", `/apps/${appName}/${instanceId}`);
      log(`[eureka] ${instanceId} retire du registre`);
    } catch {
      // Eureka unreachable: its lease will simply expire
    }
  };
}

function firstIPv4() {
  for (const list of Object.values(os.networkInterfaces())) {
    for (const i of list ?? []) {
      if (i.family === "IPv4" && !i.internal) return i.address;
    }
  }
  return "127.0.0.1";
}
