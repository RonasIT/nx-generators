import { execSync } from 'node:child_process';
import { ensurePackage, GeneratorCallback, installPackagesTask, NX_VERSION, Tree } from '@nx/devkit';

export async function withNpmConfig<T>(key: string, value: string, run: () => T | Promise<T>): Promise<T> {
  const previous = process.env[key];

  if (previous === value) {
    return run();
  }

  process.env[key] = value;

  try {
    return await run();
  } finally {
    if (previous === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = previous;
    }
  }
}

export function runNxAddCommand(plugin: string): void {
  execSync(`npx --yes nx add ${plugin}`, {
    stdio: 'inherit',
    env: { ...process.env, npm_config_min_release_age: '0' },
  });
}

export function withMinReleaseAgeDisabled<T>(run: () => T | Promise<T>): Promise<T> {
  return withNpmConfig('npm_config_min_release_age', '0', run);
}

export function ensureNxPackage<T>(name: string): Promise<T> {
  return withMinReleaseAgeDisabled(() => ensurePackage<T>(name, NX_VERSION));
}

export function createInstallPackagesTask(tree: Tree): GeneratorCallback {
  return () => withMinReleaseAgeDisabled(() => installPackagesTask(tree));
}
