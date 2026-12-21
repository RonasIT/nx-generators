/// <reference types="jest" />
import * as fs from 'node:fs';
import * as path from 'node:path';
import { createTreeWithEmptyWorkspace } from '@nx/devkit/testing';
import {
  assertFirstLine,
  expoAppConfigMinimal,
  expoMetroMinimal,
  expoRootLayoutMinimal,
  formatFilesMock,
  installPackagesTaskMock,
  nextConfigMinimal,
} from '../../shared/tests-utils';
import * as utils from '../../shared/utils';
import { sentryGenerator } from './generator';
import * as sentryUtils from './utils';
import { generateSentryExpo } from './utils/generate-sentry-expo';
import { generateSentryNext } from './utils/generate-sentry-next';

jest.mock('../../shared/utils', () => {
  const actual = jest.requireActual('../../shared/utils');

  return {
    ...actual,
    selectProject: jest.fn(),
    getAppFrameworkName: jest.fn(),
  };
});

jest.mock('./utils', () => ({
  generateSentryNext: jest.fn(),
  generateSentryExpo: jest.fn(),
}));

describe('sentryGenerator', () => {
  let tree: ReturnType<typeof createTreeWithEmptyWorkspace>;
  const directory = 'apps/my-app';
  const templatesDir = path.join(__dirname, 'files');

  beforeEach(() => {
    jest.clearAllMocks();
    tree = createTreeWithEmptyWorkspace();
  });

  const simulateGenerateFiles = (
    tree: ReturnType<typeof createTreeWithEmptyWorkspace>,
    templateDir: string,
    targetDir: string,
  ): void => {
    const entries = fs.readdirSync(templateDir, { withFileTypes: true });

    for (const entry of entries) {
      const templatePath = path.join(templateDir, entry.name);
      const targetPath = path.join(targetDir, entry.name.replace(/\.template$/, '')).replace(/\\/g, '/');

      if (entry.isDirectory()) {
        simulateGenerateFiles(tree, templatePath, path.join(targetDir, entry.name));
      } else {
        const content = fs.readFileSync(templatePath, 'utf8');
        tree.write(targetPath, content);
      }
    }
  };

  it('should select project directory if not provided', async () => {
    (utils.selectProject as jest.Mock).mockResolvedValue({ path: directory });
    (utils.getAppFrameworkName as jest.Mock).mockReturnValue('next');

    (sentryUtils.generateSentryNext as jest.Mock).mockImplementation((tree, _opts, dir) => {
      simulateGenerateFiles(tree, path.join(__dirname, 'files'), dir);
    });

    const callback = await sentryGenerator(tree, { directory: undefined });

    expect(utils.selectProject).toHaveBeenCalledWith(tree, 'application', 'Select the application: ', true);
    expect(utils.getAppFrameworkName).toHaveBeenCalledWith(tree, directory);
    expect(sentryUtils.generateSentryNext).toHaveBeenCalledWith(tree, { directory }, directory);
    expect(sentryUtils.generateSentryExpo).not.toHaveBeenCalled();
    expect(formatFilesMock).toHaveBeenCalledWith(tree);

    assertFirstLine(templatesDir, directory, tree);

    callback();
    expect(installPackagesTaskMock).toHaveBeenCalledWith(tree);
  });

  it('should call generateSentryNext when framework is next', async () => {
    (utils.getAppFrameworkName as jest.Mock).mockReturnValue('next');

    (sentryUtils.generateSentryNext as jest.Mock).mockImplementation((tree, _opts, dir) => {
      simulateGenerateFiles(tree, path.join(__dirname, 'files'), dir);
    });

    await sentryGenerator(tree, { directory });

    expect(sentryUtils.generateSentryNext).toHaveBeenCalledWith(tree, { directory }, directory);
    expect(sentryUtils.generateSentryExpo).not.toHaveBeenCalled();

    assertFirstLine(templatesDir, directory, tree);
  });

  it('should call generateSentryNext with empty dsn when dsn is omitted', async () => {
    (utils.getAppFrameworkName as jest.Mock).mockReturnValue('next');

    await sentryGenerator(tree, { directory });

    expect(sentryUtils.generateSentryNext).toHaveBeenCalledWith(tree, { directory }, directory);
  });

  it('should use placeholder dsn in non-interactive mode when dsn is omitted', async () => {
    (utils.getAppFrameworkName as jest.Mock).mockReturnValue('next');
    process.env.NX_NON_INTERACTIVE = 'true';

    await sentryGenerator(tree, { directory });

    expect(sentryUtils.generateSentryNext).toHaveBeenCalledWith(tree, { directory, dsn: 'INSERT_DSN_HERE' }, directory);

    delete process.env.NX_NON_INTERACTIVE;
  });

  it('should call generateSentryExpo when framework is expo', async () => {
    const expoDirectory = 'apps/my-expo-app';
    (utils.getAppFrameworkName as jest.Mock).mockReturnValue('expo');

    (sentryUtils.generateSentryExpo as jest.Mock).mockImplementation((tree, _opts, dir) => {
      simulateGenerateFiles(tree, path.join(__dirname, 'files'), dir);
    });

    await sentryGenerator(tree, { directory: expoDirectory });

    expect(sentryUtils.generateSentryExpo).toHaveBeenCalledWith(tree, { directory: expoDirectory }, expoDirectory);
    expect(sentryUtils.generateSentryNext).not.toHaveBeenCalled();

    assertFirstLine(templatesDir, expoDirectory, tree);
  });

  it('should do nothing if framework is unknown', async () => {
    (utils.getAppFrameworkName as jest.Mock).mockReturnValue('unknown');

    await sentryGenerator(tree, { directory: 'apps/unknown' });

    expect(sentryUtils.generateSentryNext).not.toHaveBeenCalled();
    expect(sentryUtils.generateSentryExpo).not.toHaveBeenCalled();
    expect(formatFilesMock).toHaveBeenCalledWith(tree);
  });
});

describe('generateSentryExpo', () => {
  let tree: ReturnType<typeof createTreeWithEmptyWorkspace>;
  const projectRoot = 'apps/my-expo-app';

  beforeEach(() => {
    tree = createTreeWithEmptyWorkspace();
    tree.write(`${projectRoot}/package.json`, JSON.stringify({ name: 'my-expo-app' }, null, 2));
    tree.write(`${projectRoot}/app/_layout.tsx`, expoRootLayoutMinimal);
    tree.write(`${projectRoot}/app.config.ts`, expoAppConfigMinimal);
    tree.write(`${projectRoot}/metro.config.js`, expoMetroMinimal);
  });

  it('should append Sentry.init using Constants.expoConfig extra dsn to _layout.tsx', () => {
    const dsn = 'https://examplePublicKey@o0.ingest.sentry.io/0';

    generateSentryExpo(tree, { dsn }, projectRoot);

    const layout = tree.read(`${projectRoot}/app/_layout.tsx`, 'utf-8');

    expect(layout).toContain('Sentry.init({');
    expect(layout).toContain('dsn: Constants.expoConfig?.extra?.sentry?.dsn');

    const appConfig = tree.read(`${projectRoot}/app.config.ts`, 'utf-8');

    expect(appConfig).toContain(`dsn: "${dsn}"`);
    expect(appConfig).toContain('sentry:');
  });

  it('should exclude @sentry/react-native from expo install version checks', () => {
    tree.write('package.json', JSON.stringify({ name: 'workspace' }, null, 2));
    tree.write(
      `${projectRoot}/package.json`,
      JSON.stringify({ name: 'my-expo-app', expo: { install: { exclude: ['other-package'] } } }, null, 2),
    );

    generateSentryExpo(tree, { dsn: 'https://examplePublicKey@o0.ingest.sentry.io/0' }, projectRoot);

    const rootPackage = JSON.parse(tree.read('package.json', 'utf-8') as string);
    const appPackage = JSON.parse(tree.read(`${projectRoot}/package.json`, 'utf-8') as string);

    expect(rootPackage.expo.install.exclude).toEqual(['@sentry/react-native']);
    expect(appPackage.expo.install.exclude).toEqual(['other-package', '@sentry/react-native']);
  });
});

describe('generateSentryNext', () => {
  let tree: ReturnType<typeof createTreeWithEmptyWorkspace>;
  const projectRoot = 'apps/my-next-app';

  beforeEach(() => {
    tree = createTreeWithEmptyWorkspace();
    tree.write(`${projectRoot}/package.json`, JSON.stringify({ name: 'my-next-app' }, null, 2));
    tree.write(`${projectRoot}/next.config.js`, nextConfigMinimal);
    tree.write(`${projectRoot}/.env`, '');
    tree.write(`${projectRoot}/.env.development`, '');
    tree.write(`${projectRoot}/.env.production`, '');
  });

  it('should wrap next.config.js with withSentryConfig and generate templates with dsn', () => {
    const dsn = 'https://examplePublicKey@o0.ingest.sentry.io/0';

    generateSentryNext(tree, { directory: projectRoot, dsn }, projectRoot);

    const nextConfigContent = tree.read(`${projectRoot}/next.config.js`, 'utf-8');

    expect(nextConfigContent).toContain('withSentryConfig');
    expect(nextConfigContent?.startsWith("const { withSentryConfig } = require('@sentry/nextjs/config');")).toBe(true);
    expect(nextConfigContent).toContain('withSentryConfig(withNextIntl(nextConfig), sentryOptions)');
    expect(nextConfigContent).toContain('widenClientFileUpload: true');
    expect(nextConfigContent).not.toContain('transpileClientSDK');

    const instrumentationClient = tree.read(`${projectRoot}/instrumentation-client.ts`, 'utf-8');

    expect(instrumentationClient).toContain(dsn);

    expect(tree.read(`${projectRoot}/.env`, 'utf-8')).toContain('SENTRY_AUTH_TOKEN=');
  });

  it('should wrap every module.exports assignment in conditional next.config.js', () => {
    tree.write(
      `${projectRoot}/next.config.js`,
      `const nextConfig = {};
if (process.env.NODE_ENV === 'production') {
  module.exports = nextConfig;
} else {
  module.exports = { ...nextConfig, reactStrictMode: true };
}
`,
    );

    generateSentryNext(tree, { directory: projectRoot }, projectRoot);

    const nextConfigContent = tree.read(`${projectRoot}/next.config.js`, 'utf-8') as string;

    expect(nextConfigContent.match(/withSentryConfig\(/g)).toHaveLength(2);
    expect(nextConfigContent.match(/const sentryOptions =/g)).toHaveLength(1);
    expect(nextConfigContent).toContain('module.exports = withSentryConfig(nextConfig, sentryOptions)');
    expect(nextConfigContent).toContain('withSentryConfig({ ...nextConfig, reactStrictMode: true }, sentryOptions)');
    expect(nextConfigContent.indexOf('const sentryOptions')).toBeLessThan(nextConfigContent.indexOf('if (process.env'));
  });
});
