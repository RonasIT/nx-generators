import * as fs from 'node:fs';
import * as path from 'node:path';
import { createTreeWithEmptyWorkspace } from '@nx/devkit/testing';
import {
  askQuestionMock,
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

jest.mock('../../shared/utils', () => ({
  ...jest.requireActual('../../shared/utils'),
  selectProject: jest.fn(),
  getAppFrameworkName: jest.fn(),
}));

jest.mock('./utils', () => ({
  generateSentryNext: jest.fn(),
  generateSentryExpo: jest.fn(),
}));

describe('sentryGenerator', () => {
  let tree: ReturnType<typeof createTreeWithEmptyWorkspace>;
  const directory = 'apps/my-app';
  const templatesDir = path.join(__dirname, 'files');

  beforeEach(() => {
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

  it('selects project directory if not provided', async () => {
    jest.mocked(utils.selectProject).mockResolvedValue({ name: 'my-app', path: directory });
    jest.mocked(utils.getAppFrameworkName).mockReturnValue('next');

    jest.mocked(sentryUtils.generateSentryNext).mockImplementation((tree, _opts, dir) => {
      simulateGenerateFiles(tree, templatesDir, dir);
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

  it('keeps min-release-age enabled while installing dependencies', async () => {
    jest.mocked(utils.getAppFrameworkName).mockReturnValue('next');
    const previous = process.env.npm_config_min_release_age;
    process.env.npm_config_min_release_age = '3';

    try {
      const callback = await sentryGenerator(tree, { directory });

      installPackagesTaskMock.mockImplementationOnce(() => {
        expect(process.env.npm_config_min_release_age).toBe('3');
      });
      callback();

      expect(installPackagesTaskMock).toHaveBeenCalledWith(tree);
    } finally {
      if (previous === undefined) {
        delete process.env.npm_config_min_release_age;
      } else {
        process.env.npm_config_min_release_age = previous;
      }
    }
  });

  it('calls generateSentryNext when framework is next', async () => {
    jest.mocked(utils.getAppFrameworkName).mockReturnValue('next');

    jest.mocked(sentryUtils.generateSentryNext).mockImplementation((tree, _opts, dir) => {
      simulateGenerateFiles(tree, templatesDir, dir);
    });

    await sentryGenerator(tree, { directory });

    expect(sentryUtils.generateSentryNext).toHaveBeenCalledWith(tree, { directory }, directory);
    expect(sentryUtils.generateSentryExpo).not.toHaveBeenCalled();

    assertFirstLine(templatesDir, directory, tree);
  });

  it('uses placeholder dsn in non-interactive mode when dsn is omitted', async () => {
    jest.mocked(utils.getAppFrameworkName).mockReturnValue('next');
    jest.replaceProperty(process, 'env', { ...process.env, NX_NON_INTERACTIVE: 'true' });

    await sentryGenerator(tree, { directory });

    expect(sentryUtils.generateSentryNext).toHaveBeenCalledWith(tree, { directory, dsn: 'INSERT_DSN_HERE' }, directory);
  });

  it('asks for the dsn in a terminal when dsn is omitted', async () => {
    const { isTTY } = process.stdout;
    const { CI } = process.env;
    const dsn = 'https://examplePublicKey@o0.ingest.sentry.io/0';
    jest.mocked(utils.getAppFrameworkName).mockReturnValue('next');
    askQuestionMock.mockResolvedValue(dsn);
    process.stdout.isTTY = true;
    delete process.env.CI;

    try {
      await sentryGenerator(tree, { directory });
    } finally {
      process.stdout.isTTY = isTTY;

      if (CI !== undefined) {
        process.env.CI = CI;
      }
    }

    expect(askQuestionMock).toHaveBeenCalledWith('What is your Sentry DSN?');
    expect(sentryUtils.generateSentryNext).toHaveBeenCalledWith(tree, { directory, dsn }, directory);
  });

  it('calls generateSentryExpo when framework is expo', async () => {
    const expoDirectory = 'apps/my-expo-app';
    jest.mocked(utils.getAppFrameworkName).mockReturnValue('expo');

    jest.mocked(sentryUtils.generateSentryExpo).mockImplementation((tree, _opts, dir) => {
      simulateGenerateFiles(tree, templatesDir, dir);
    });

    await sentryGenerator(tree, { directory: expoDirectory });

    expect(sentryUtils.generateSentryExpo).toHaveBeenCalledWith(tree, { directory: expoDirectory }, expoDirectory);
    expect(sentryUtils.generateSentryNext).not.toHaveBeenCalled();

    assertFirstLine(templatesDir, expoDirectory, tree);
  });

  it('does nothing if framework is unknown', async () => {
    jest.mocked(utils.getAppFrameworkName).mockReturnValue(undefined);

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

  it('appends Sentry.init using Constants.expoConfig extra dsn to _layout.tsx', () => {
    const dsn = 'https://examplePublicKey@o0.ingest.sentry.io/0';

    generateSentryExpo(tree, { dsn }, projectRoot);

    const layout = tree.read(`${projectRoot}/app/_layout.tsx`, 'utf-8');

    expect(layout).toContain('Sentry.init({');
    expect(layout).toContain('dsn: Constants.expoConfig?.extra?.sentry?.dsn');

    const appConfig = tree.read(`${projectRoot}/app.config.ts`, 'utf-8');

    expect(appConfig).toContain(`dsn: "${dsn}"`);
    expect(appConfig).toContain('sentry:');
  });

  it('excludes @sentry/react-native from expo install version checks', () => {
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

  it('wraps next.config.js with withSentryConfig and generates templates with dsn', () => {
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

  it('wraps every module.exports assignment in conditional next.config.js', () => {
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
