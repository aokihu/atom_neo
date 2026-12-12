import { z } from "zod";
import { redactProviderApiKey } from "@atom-neo/shared";

interface ConfigRuntimeLike {
  appConfig: Record<string, unknown>;
  updateRuntimeConfig?(patch: unknown): Record<string, unknown>;
  resetRuntimeConfig?(): Record<string, unknown>;
}

export { isAdminRequest } from "@atom-neo/shared";

const configResponse = (config: Record<string, unknown>): Response => {
  const providers = config.providers;
  if (!providers || typeof providers !== "object") return Response.json(config);
  const safeProviders = Object.fromEntries(Object.entries(providers).map(([id, provider]) => {
    const apiKeyEnv = redactProviderApiKey(provider?.apiKeyEnv);
    return [id, apiKeyEnv === undefined ? provider : { ...provider, apiKeyEnv }];
  }));
  return Response.json({ ...config, providers: safeProviders });
};

export function configGetHandler(runtime: ConfigRuntimeLike): Response {
  return configResponse(runtime.appConfig);
}

export async function configPatchHandler(runtime: ConfigRuntimeLike, req: Request): Promise<Response> {
  if (!runtime.updateRuntimeConfig) return Response.json({ error: "Runtime config updates unavailable" }, { status: 501 });
  const body = await req.json().catch(() => null);
  if (body === null || typeof body !== "object") {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }
  try {
    return configResponse(runtime.updateRuntimeConfig(body));
  } catch (err) {
    if (err instanceof z.ZodError) {
      return Response.json({
        error: "Invalid config patch",
        issues: err.issues.map(i => ({ path: i.path.join("."), message: i.message })),
      }, { status: 400 });
    }
    return Response.json({ error: String(err) }, { status: 400 });
  }
}

export function configResetHandler(runtime: ConfigRuntimeLike): Response {
  if (!runtime.resetRuntimeConfig) return Response.json({ error: "Runtime config resets unavailable" }, { status: 501 });
  return configResponse(runtime.resetRuntimeConfig());
}
