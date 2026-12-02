import {
  EnvironmentId,
  ProviderDriverKind,
  ProviderInstanceId,
  type ServerProvider,
} from "@t3tools/contracts";
import type { ContextWindowSnapshot } from "@t3tools/client-runtime/state/context-window";
import { describe, expect, it, vi } from "vite-plus/test";

import { render } from "../../../test/render";
import { ThreadDetailsContext, ThreadDetailsUsage } from "./ThreadDetailsUsage";

const environmentId = EnvironmentId.make("studio");
const instanceId = ProviderInstanceId.make("claudeAgent");
const MINUTE = 60_000;
const NOW = Date.parse("2026-11-01T12:00:00.000Z");
const fromNow = (ms: number) => new Date(NOW + ms).toISOString();

function clockAtNow() {
  vi.setSystemTime(NOW);
  return { [Symbol.dispose]: () => void vi.useRealTimers() };
}

const claude = (): ServerProvider => ({
  instanceId,
  driver: ProviderDriverKind.make("claudeAgent"),
  enabled: true,
  installed: true,
  version: null,
  status: "ready",
  auth: { status: "authenticated" },
  checkedAt: fromNow(0),
  models: [],
  slashCommands: [],
  skills: [],
  usageLimits: {
    checkedAt: fromNow(0),
    windows: [
      {
        id: "five_hour",
        kind: "session",
        label: "Session",
        usedPercent: 57,
        windowDurationMins: 300,
        resetsAt: fromNow(135 * MINUTE),
      },
    ],
  },
});

const contextWindow = {
  usedTokens: 90_000,
  maxTokens: 200_000,
  usedPercentage: 45,
  autoCompactThreshold: null,
} as ContextWindowSnapshot;

describe("ThreadDetailsUsage", () => {
  it("shows the time left until a limit window resets beside its room left", async () => {
    using _clock = clockAtNow();
    await using screen = await render(
      <ThreadDetailsUsage
        environmentId={environmentId}
        providerInstanceId={instanceId}
        model={null}
        providers={[claude()]}
        sources={[]}
      />,
    );
    await expect.element(screen.getByRole("link", { name: /Session: 43% left/ })).toBeVisible();
    expect(screen.container.textContent).toContain("43%2h 15m");
  });
});

describe("ThreadDetailsContext", () => {
  const withCache = (expiresAt: string) => (
    <ThreadDetailsContext
      environmentId={environmentId}
      usage={contextWindow}
      promptCache={{ promptCacheExpiresAt: expiresAt, promptCacheTtlMs: 60 * MINUTE }}
    />
  );

  it("counts the prompt cache down and reads cold once it expires", async () => {
    using _clock = clockAtNow();
    await using screen = await render(withCache(fromNow(42 * MINUTE)));
    expect(screen.container.textContent).toContain("Cache42m 0s");

    await screen.rerender(withCache(fromNow(-MINUTE)));
    expect(screen.container.textContent).toContain("CacheCold");
  });

  it("omits the cache row when the provider reports no expiry", async () => {
    using _clock = clockAtNow();
    await using screen = await render(
      <ThreadDetailsContext
        environmentId={environmentId}
        usage={contextWindow}
        promptCache={null}
      />,
    );
    expect(screen.container.textContent).not.toContain("Cache");
  });
});
