export interface EnvironmentOptions {
  interactive?: boolean;
  ci?: string;
  isTTY?: boolean;
}

const stdout = process.stdout as { isTTY?: boolean };

export function setEnvironment({ interactive = true, ci, isTTY = true }: EnvironmentOptions = {}): void {
  const environment: NodeJS.ProcessEnv = {
    ...process.env,
    NX_INTERACTIVE: String(interactive),
  };

  if (ci === undefined) {
    delete environment.CI;
  } else {
    environment.CI = ci;
  }

  jest.replaceProperty(process, 'env', environment);

  if (!Object.prototype.hasOwnProperty.call(stdout, 'isTTY')) {
    Object.defineProperty(stdout, 'isTTY', { value: undefined, configurable: true, writable: true });
  }

  jest.replaceProperty(stdout, 'isTTY', isTTY);
}
