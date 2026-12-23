import * as path from 'node:path';
import { names, NxJsonConfiguration, Tree, output, readJson, writeJson } from '@nx/devkit';
import { isEmpty, isEqual, omitBy } from 'lodash';
import { IndentationText, Project, QuoteKind, SyntaxKind } from 'ts-morph';

const constraintsConfigPath = 'eslint.constraints.json';
const eslintRonasitConfigPath = '.eslint.ronasit.cjs';

export const oxlintConfigPath = 'oxlint.config.mts';

export const isOxlintWorkspace = (tree: Tree): boolean => tree.exists(oxlintConfigPath);

export interface Constraint {
  sourceTag: string;
  onlyDependOnLibsWithTags: Array<string>;
}

export const readConstraints = (tree: Tree): Array<Constraint> => {
  if (!tree.exists(constraintsConfigPath)) {
    throw new Error(`Nx module boundaries constraints config not found: ${constraintsConfigPath}`);
  }

  const config = readJson(tree, constraintsConfigPath);

  return config as Array<Constraint>;
};

export const writeConstraints = (tree: Tree, constraints: Array<Constraint>): void => {
  writeJson(tree, constraintsConfigPath, constraints);
};

const getNpmScope = (tree: Tree): string | undefined => {
  const { name } = tree.exists('package.json') ? readJson<{ name?: string }>(tree, 'package.json') : { name: null };

  return name?.startsWith('@') ? name.split('/')[0].substring(1) : undefined;
};

export const addNxAppTag = (tree: Tree, appDirectory: string): void => {
  const constraints = readConstraints(tree);
  const doesTagExist = !!constraints.find((constraint) => constraint.sourceTag === `app:${appDirectory}`);

  if (doesTagExist) {
    return;
  }

  constraints.push({
    sourceTag: `app:${appDirectory}`,
    onlyDependOnLibsWithTags: [`app:${appDirectory}`, 'app:shared'],
  });

  writeConstraints(tree, constraints);
};

export const addNxScopeTag = (tree: Tree, scope: string): void => {
  const constraints = readConstraints(tree);
  const doesTagExist = !!constraints.find((constraint) => constraint.sourceTag === `scope:${scope}`);

  if (doesTagExist) {
    return;
  }

  constraints.push({ sourceTag: `scope:${scope}`, onlyDependOnLibsWithTags: [`scope:${scope}`, 'scope:shared'] });

  writeConstraints(tree, constraints);
};

export const getImportPathPrefix = (tree: Tree): string => {
  const npmScope = getNpmScope(tree);

  return npmScope ? `${npmScope === '@' ? '' : '@'}${npmScope}` : '';
};

export const getWorkspaceScope = (tree: Tree, name?: string): string => {
  const root = tree.root || process.cwd();
  const base = name || path.basename(root) || path.basename(process.cwd());

  return names(base).fileName;
};

export const getRootPackageName = (scope: string): string => `@${scope}/source`;

export const defaultRootPackageName = getRootPackageName('org');

export const verifyConstraintsConfig = (tree: Tree): void => {
  const isOxlint = isOxlintWorkspace(tree);
  let constraints: Array<Constraint> = [];

  try {
    constraints = readConstraints(tree);
  } catch {
    output.warn({
      title: output.bold('Nx module boundaries constraints config not found. Generating default rules...'),
    });

    constraints = require('../templates/config-template.json') as Array<Constraint>;

    writeConstraints(tree, constraints);

    if (isOxlint) {
      output.note({
        title: 'Configure Nx boundaries',
        bodyLines: [
          'In your Oxlint config, register @nx/oxlint/boundaries-plugin as a JavaScript plugin named @nx.',
          'Enable @nx/enforce-module-boundaries with depConstraints loaded from ./eslint.constraints.json.',
          'Refresh the project graph before linting: npx nx graph --file=.nx/project-graph.json',
        ],
      });
    } else {
      output.note({
        title: 'Configure Nx boundaries',
        bodyLines: [
          'To complete setup add the following changes in your ESLint config (eslint.config.cjs):',
          '```',
          output.bold(`const constraints = require('./eslint.constraints.json');`),
          '```',
          'module.exports = [',
          '```',
          `  {
          files: ['**/*.ts', '**/*.tsx', '**/*.js', '**/*.jsx'],
          rules: {
            '@nx/enforce-module-boundaries': [
              'error',
              {
                enforceBuildableLibDependency: true,
                allow: [],
                depConstraints: ${output.bold('constraints')},
              },
            ],
          },
        },`,
          '```',
        ],
      });
    }
  }

  const importantTags = [
    'app:shared',
    'scope:shared',
    'type:app',
    'type:data-access',
    'type:features',
    'type:ui',
    'type:utils',
  ];

  const tags = constraints.map((rule) => rule.sourceTag);
  const areRulesBroken = !importantTags.every((tag) => tags.includes(tag));

  if (areRulesBroken) {
    const defaultConstraints = require('../templates/config-template.json') as Array<Constraint>;

    writeConstraints(tree, defaultConstraints);

    output.warn({
      title: output.bold('Nx module boundaries constraints config is incorrect. Restoring default rules...'),
    });
  }
};

export const addGitignoreEntries = (tree: Tree, entries: Array<string>): void => {
  const gitignorePath = '.gitignore';
  const content = tree.exists(gitignorePath) ? (tree.read(gitignorePath, 'utf-8') ?? '') : '';
  const existingEntries = new Set(content.split(/\r?\n/));
  const missingEntries = [...new Set(entries)].filter((entry) => !existingEntries.has(entry));

  if (!missingEntries.length) {
    return;
  }

  const lineEnding = content.includes('\r\n') ? '\r\n' : '\n';
  const separator = content && !content.endsWith('\n') ? lineEnding : '';

  tree.write(gitignorePath, `${content}${separator}${missingEntries.join(lineEnding)}${lineEnding}`);
};

const baseCompilerOptions = [
  'allowJs',
  'allowSyntheticDefaultImports',
  'esModuleInterop',
  'jsx',
  'module',
  'moduleResolution',
  'noEmit',
  'skipLibCheck',
  'strict',
];

export const removeInheritedCompilerOptions = (tree: Tree, tsconfigPath: string): void => {
  const basePath = 'tsconfig.base.json';

  if (!tree.exists(tsconfigPath) || !tree.exists(basePath)) {
    return;
  }

  const tsconfigJson = readJson(tree, tsconfigPath);
  const baseJson = readJson(tree, basePath);
  const extendsBase =
    typeof tsconfigJson.extends === 'string' &&
    path.posix.join(path.posix.dirname(tsconfigPath), tsconfigJson.extends) === basePath;

  if (!extendsBase || baseJson.extends || !tsconfigJson.compilerOptions || !baseJson.compilerOptions) {
    return;
  }

  const { compilerOptions } = tsconfigJson;
  const inheritedKeys = baseCompilerOptions.filter(
    (key) => key in compilerOptions && isEqual(compilerOptions[key], baseJson.compilerOptions[key]),
  );

  if (!inheritedKeys.length) {
    return;
  }

  inheritedKeys.forEach((key) => delete compilerOptions[key]);
  writeJson(tree, tsconfigPath, tsconfigJson);
};

export const removeEmptyInclude = (tree: Tree, tsconfigPath: string): void => {
  const basePath = 'tsconfig.base.json';

  if (!tree.exists(tsconfigPath) || !tree.exists(basePath)) {
    return;
  }

  const { include, ...tsconfigJson } = readJson(tree, tsconfigPath);
  const baseJson = readJson(tree, basePath);
  const extendsBase =
    typeof tsconfigJson.extends === 'string' &&
    path.posix.join(path.posix.dirname(tsconfigPath), tsconfigJson.extends) === basePath;

  // An empty include still overrides the one inherited from the base config
  if (!extendsBase || baseJson.extends || baseJson.include || !tsconfigJson.files || !isEqual(include, [])) {
    return;
  }

  writeJson(tree, tsconfigPath, tsconfigJson);
};

const jestConfigFiles = ['jest.config.ts', 'jest.config.cts'];

export const removeMissingJestConfigExcludes = (tree: Tree, tsconfigPath: string): void => {
  if (!tree.exists(tsconfigPath)) {
    return;
  }

  const tsconfigJson = readJson(tree, tsconfigPath);

  if (!Array.isArray(tsconfigJson.exclude)) {
    return;
  }

  const projectRoot = path.posix.dirname(tsconfigPath);
  const exclude = tsconfigJson.exclude.filter(
    (entry: string) => !jestConfigFiles.includes(entry) || tree.exists(path.posix.join(projectRoot, entry)),
  );

  if (exclude.length === tsconfigJson.exclude.length) {
    return;
  }

  writeJson(tree, tsconfigPath, { ...tsconfigJson, exclude });
};

const assetTypings = ['@nx/react/typings/cssmodule.d.ts', '@nx/react/typings/image.d.ts'];

export const removeAssetTypings = (tree: Tree, tsconfigPath: string): void => {
  if (!tree.exists(tsconfigPath)) {
    return;
  }

  const tsconfigJson = readJson(tree, tsconfigPath);
  const currentTypes = tsconfigJson.compilerOptions?.types;

  if (!Array.isArray(currentTypes)) {
    return;
  }

  const types = currentTypes.filter((entry: string) => !assetTypings.includes(entry));

  if (types.length === currentTypes.length) {
    return;
  }

  writeJson(tree, tsconfigPath, { ...tsconfigJson, compilerOptions: { ...tsconfigJson.compilerOptions, types } });
};

export const removeJsxOption = (tree: Tree, tsconfigPath: string): void => {
  if (!tree.exists(tsconfigPath)) {
    return;
  }

  const tsconfigJson = readJson(tree, tsconfigPath);

  if (!tsconfigJson.compilerOptions?.jsx) {
    return;
  }

  delete tsconfigJson.compilerOptions.jsx;
  writeJson(tree, tsconfigPath, tsconfigJson);
};

const isJsPattern = (entry: string): boolean => /\*\.(?:(?:spec|test)\.)?jsx?$/.test(entry);

export const removeJsPatterns = (tree: Tree, projectRoot: string): void => {
  const tsconfigPath = `${projectRoot}/tsconfig.json`;
  const libTsconfigPath = `${projectRoot}/tsconfig.lib.json`;

  if (!tree.exists(tsconfigPath) || !tree.exists(libTsconfigPath)) {
    return;
  }

  const libTsconfigJson = readJson(tree, libTsconfigPath);
  const allowJs = libTsconfigJson.compilerOptions?.allowJs ?? readJson(tree, tsconfigPath).compilerOptions?.allowJs;

  if (allowJs !== false) {
    return;
  }

  const patternKeys = ['include', 'exclude'].filter(
    (key) => Array.isArray(libTsconfigJson[key]) && libTsconfigJson[key].some(isJsPattern),
  );

  if (!patternKeys.length) {
    return;
  }

  patternKeys.forEach((key) => {
    libTsconfigJson[key] = libTsconfigJson[key].filter((entry: string) => !isJsPattern(entry));
  });
  writeJson(tree, libTsconfigPath, libTsconfigJson);
};

const defaultPluginOptions: Record<string, Record<string, string>> = {
  '@nx/eslint/plugin': { targetName: 'lint' },
  '@nx/expo/plugin': {
    startTargetName: 'start',
    buildTargetName: 'build',
    prebuildTargetName: 'prebuild',
    serveTargetName: 'serve',
    installTargetName: 'install',
    exportTargetName: 'export',
    submitTargetName: 'submit',
    runIosTargetName: 'run-ios',
    runAndroidTargetName: 'run-android',
    buildDepsTargetName: 'build-deps',
    watchDepsTargetName: 'watch-deps',
  },
  '@nx/next/plugin': {
    startTargetName: 'start',
    buildTargetName: 'build',
    devTargetName: 'dev',
    serveStaticTargetName: 'serve-static',
    buildDepsTargetName: 'build-deps',
    watchDepsTargetName: 'watch-deps',
  },
};

export const removeDefaultPluginOptions = (tree: Tree): void => {
  const nxJson = readJson<NxJsonConfiguration>(tree, 'nx.json');

  const plugins = nxJson.plugins?.map((entry) => {
    if (typeof entry === 'string' || !entry.options || !defaultPluginOptions[entry.plugin]) {
      return entry;
    }

    const { options: currentOptions, ...registration } = entry;
    const options = omitBy(currentOptions, (value, key) => value === defaultPluginOptions[entry.plugin][key]);

    if (!isEmpty(options)) {
      return { ...registration, options };
    }

    return isEqual(registration, { plugin: entry.plugin }) ? entry.plugin : registration;
  });

  if (isEqual(plugins, nxJson.plugins)) {
    return;
  }

  writeJson(tree, 'nx.json', { ...nxJson, plugins });
};

export const addEslintRulesOverride = (
  tree: Tree,
  {
    files,
    rules,
    configPath = eslintRonasitConfigPath,
  }: { files: Array<string>; rules: Record<string, unknown>; configPath?: string },
): void => {
  if (isOxlintWorkspace(tree)) {
    return;
  }

  const content = tree.read(configPath, 'utf-8');

  if (!content) {
    return;
  }

  const ruleLines = Object.entries(rules).map(
    ([name, value]) => `'${name}': ${JSON.stringify(value).replace(/"/g, "'")}`,
  );
  const override = `{
    files: [${files.map((file) => `'${file}'`).join(', ')}],
    rules: { ${ruleLines.join(', ')} },
  }`;
  const normalize = (text: string): string => text.replace(/[\s,]/g, '');

  if (normalize(content).includes(normalize(override))) {
    return;
  }

  const project = new Project({
    useInMemoryFileSystem: true,
    manipulationSettings: { indentationText: IndentationText.TwoSpaces, quoteKind: QuoteKind.Single },
  });
  const file = project.createSourceFile('eslint.config.js', content);
  const configs = file
    .getDescendantsOfKind(SyntaxKind.BinaryExpression)
    .find((expression) => expression.getLeft().getText() === 'module.exports')
    ?.getRight()
    .asKind(SyntaxKind.ArrayLiteralExpression);

  configs?.addElement(override);

  tree.write(configPath, file.getFullText());
};
