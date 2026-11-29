import {
  addDependenciesToPackageJson,
  GeneratorCallback,
  NxJsonConfiguration,
  output,
  readJson,
  Tree,
  writeJson,
} from '@nx/devkit';
import { findMatchingConfigFiles } from '@nx/devkit/internal';
import { devDependencies } from '../../dependencies';

export type TestSuite = 'unit' | 'browser' | 'e2e';

const defaults = devDependencies['next-tests'];

export const configExtensions = ['js', 'cjs', 'mjs', 'ts', 'cts', 'mts'];

interface PackageJson {
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  optionalDependencies?: Record<string, string>;
  peerDependencies?: Record<string, string>;
}

type PluginEntry = NonNullable<NxJsonConfiguration['plugins']>[number];
type PluginRegistration = Exclude<PluginEntry, string>;

function declaredVersions(tree: Tree): Record<string, string> {
  const pkg = tree.exists('package.json') ? readJson<PackageJson>(tree, 'package.json') : {};

  return { ...pkg.peerDependencies, ...pkg.dependencies, ...pkg.optionalDependencies, ...pkg.devDependencies };
}

function findPlugin(nx: NxJsonConfiguration, plugin: string, config?: string): PluginRegistration | undefined {
  return (nx.plugins ?? [])
    .map((entry): PluginRegistration => (typeof entry === 'string' ? { plugin: entry } : entry))
    .find(
      (entry) =>
        entry.plugin === plugin &&
        (!config || findMatchingConfigFiles([config], entry.include ?? [], entry.exclude ?? []).length > 0),
    );
}

function pluginName(suite: TestSuite): string {
  return suite === 'e2e' ? '@nx/playwright/plugin' : '@nx/vitest';
}

export function getTestTarget(tree: Tree, suite: TestSuite, config: string): string {
  const nx = readJson<NxJsonConfiguration>(tree, 'nx.json');
  const plugin = pluginName(suite);
  const registration = findPlugin(nx, plugin, config);

  if (!registration && findPlugin(nx, plugin)) {
    return '';
  }

  const options = registration?.options as { targetName?: string; testTargetName?: string } | undefined;

  return suite === 'e2e' ? (options?.targetName ?? 'e2e') : (options?.testTargetName ?? 'test');
}

export function configureTestWorkspace(tree: Tree, suites: Array<TestSuite>): GeneratorCallback | undefined {
  const unique = [...new Set(suites)];

  if (!unique.length) {
    return undefined;
  }

  const declared = declaredVersions(tree);
  const nx = readJson<NxJsonConfiguration>(tree, 'nx.json');
  const additions: Record<string, string> = {};
  const registrations = new Map<string, PluginEntry>();
  const nxVersion = declared.nx;

  const add = (name: string, version: string): void => {
    if (!declared[name] && !additions[name]) {
      additions[name] = version;
    }
  };

  const addNx = (name: string): void => {
    if (!declared[name]) {
      if (!nxVersion) {
        throw new Error('Cannot resolve the Nx version from package.json. Install workspace dependencies first.');
      }

      add(name, nxVersion);
    }
  };

  const vitestVersion = declared.vitest ?? defaults.vitest;
  const playwrightVersion = declared['@playwright/test'] ?? declared.playwright ?? defaults.playwright;

  for (const suite of unique) {
    const plugin = pluginName(suite);

    if (!findPlugin(nx, plugin) && !registrations.has(plugin)) {
      registrations.set(plugin, suite === 'e2e' ? { plugin, options: { ciTargetName: '' } } : plugin);
    }

    if (suite !== 'e2e') {
      addNx('@nx/vitest');
      add('vitest', vitestVersion);
      add('vite', defaults.vite);
      add('@vitejs/plugin-react', defaults['@vitejs/plugin-react']);
    }

    if (suite === 'unit') {
      add('jsdom', defaults.jsdom);
      add('@testing-library/react', defaults['@testing-library/react']);
      add('@testing-library/dom', defaults['@testing-library/dom']);
    } else if (suite === 'browser') {
      add('@playwright/test', playwrightVersion);
      add('playwright', playwrightVersion);
      add('@vitest/browser-playwright', vitestVersion);
      add('vitest-browser-react', defaults['vitest-browser-react']);
      add('sass', defaults.sass);
    } else {
      addNx('@nx/playwright');
      add('@playwright/test', playwrightVersion);
    }
  }

  if (registrations.size) {
    nx.plugins = [...(nx.plugins ?? []), ...registrations.values()];
    writeJson(tree, 'nx.json', nx);
  }

  if (unique.some((suite) => suite !== 'e2e')) {
    const runners = ['vite', 'vitest']
      .flatMap((runner) => configExtensions.map((extension) => `${runner}.config.${extension}`))
      .filter((file) => tree.exists(file));

    if (runners.length) {
      output.log({ title: 'Keeping the existing root test runner config:', bodyLines: runners });
    } else {
      tree.write(
        'vitest.config.mts',
        `import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    projects: ['{apps,libs}/**/{vite,vitest}.config.{js,cjs,mjs,ts,cts,mts}'],
  },
});
`,
      );
    }
  }

  return Object.keys(additions).length ? addDependenciesToPackageJson(tree, {}, additions) : undefined;
}
