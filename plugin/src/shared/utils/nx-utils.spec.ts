import { ensurePackage, installPackagesTask, NX_VERSION, Tree } from '@nx/devkit';
import { createInstallPackagesTask, ensureNxPackage, withMinReleaseAgeDisabled, withNpmConfig } from './nx-utils';

jest.mock('@nx/devkit', () => ({
  ...jest.requireActual('@nx/devkit'),
  ensurePackage: jest.fn(),
  installPackagesTask: jest.fn(),
}));

describe('withNpmConfig', () => {
  const key = 'npm_config_test_setting';
  const originalMinReleaseAge = process.env.npm_config_min_release_age;

  afterEach(() => {
    delete process.env[key];

    if (originalMinReleaseAge === undefined) {
      delete process.env.npm_config_min_release_age;
    } else {
      process.env.npm_config_min_release_age = originalMinReleaseAge;
    }
  });

  it('restores the previous value after a successful task', async () => {
    process.env[key] = '3';

    const result = await withNpmConfig(key, '0', async () => {
      expect(process.env[key]).toBe('0');

      return 'done';
    });

    expect(result).toBe('done');
    expect(process.env[key]).toBe('3');
  });

  it('restores the previous value when a synchronous task throws', async () => {
    process.env[key] = '3';

    await expect(
      withNpmConfig(key, '0', () => {
        throw new Error('failed');
      }),
    ).rejects.toThrow('failed');

    expect(process.env[key]).toBe('3');
  });

  it('restores the previous value when an asynchronous task rejects', async () => {
    process.env[key] = '3';

    await expect(
      withNpmConfig(key, '0', async () => {
        await Promise.resolve();
        expect(process.env[key]).toBe('0');
        throw new Error('failed');
      }),
    ).rejects.toThrow('failed');

    expect(process.env[key]).toBe('3');
  });

  it('deletes the variable when it was not set before', async () => {
    await withNpmConfig(key, '0', () => undefined);

    expect(process.env[key]).toBeUndefined();
  });

  it('restores npm_config_min_release_age when a task fails', async () => {
    process.env.npm_config_min_release_age = '3';

    await expect(withMinReleaseAgeDisabled(() => Promise.reject(new Error('install failed')))).rejects.toThrow(
      'install failed',
    );

    expect(process.env.npm_config_min_release_age).toBe('3');
  });
});

describe('createInstallPackagesTask', () => {
  const originalMinReleaseAge = process.env.npm_config_min_release_age;

  afterEach(() => {
    if (originalMinReleaseAge === undefined) {
      delete process.env.npm_config_min_release_age;
    } else {
      process.env.npm_config_min_release_age = originalMinReleaseAge;
    }
  });

  it('disables min-release-age only while installing and restores it afterwards', async () => {
    process.env.npm_config_min_release_age = '3';
    const tree = {} as Tree;

    jest.mocked(installPackagesTask).mockImplementationOnce(() => {
      expect(process.env.npm_config_min_release_age).toBe('0');
    });

    await createInstallPackagesTask(tree)();

    expect(installPackagesTask).toHaveBeenCalledWith(tree);
    expect(process.env.npm_config_min_release_age).toBe('3');
  });

  it('restores min-release-age when installation fails', async () => {
    process.env.npm_config_min_release_age = '3';

    jest.mocked(installPackagesTask).mockImplementationOnce(() => {
      throw new Error('install failed');
    });

    await expect(createInstallPackagesTask({} as Tree)()).rejects.toThrow('install failed');

    expect(process.env.npm_config_min_release_age).toBe('3');
  });
});

describe('ensureNxPackage', () => {
  const originalMinReleaseAge = process.env.npm_config_min_release_age;

  afterEach(() => {
    if (originalMinReleaseAge === undefined) {
      delete process.env.npm_config_min_release_age;
    } else {
      process.env.npm_config_min_release_age = originalMinReleaseAge;
    }
  });

  it('disables min-release-age while resolving the Nx package and restores it afterwards', async () => {
    process.env.npm_config_min_release_age = '3';
    const pkg = {};

    jest.mocked(ensurePackage).mockImplementationOnce((name, version) => {
      expect(process.env.npm_config_min_release_age).toBe('0');
      expect(name).toBe('@nx/react');
      expect(version).toBe(NX_VERSION);

      return pkg;
    });

    await expect(ensureNxPackage('@nx/react')).resolves.toBe(pkg);

    expect(process.env.npm_config_min_release_age).toBe('3');
  });
});
