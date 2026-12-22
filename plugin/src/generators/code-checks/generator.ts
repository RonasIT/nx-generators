import { execSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import * as path from 'node:path';
import {
  addDependenciesToPackageJson,
  formatFiles,
  generateFiles,
  installPackagesTask,
  readJson,
  Tree,
  writeJson,
} from '@nx/devkit';
import { devDependencies } from '../../shared/dependencies';
import { addGitignoreEntries, removeDefaultPluginOptions, runNxAddCommand } from '../../shared/utils';
import config from './config';
import { CodeChecksGeneratorSchema } from './schema';
import scripts from './scripts';

export async function codeChecksGenerator(tree: Tree, options: CodeChecksGeneratorSchema) {
  const projectRoot = '.';

  // Delete files
  tree.delete('.prettierrc');
  tree.delete('tsconfig.json');

  // Install eslint plugin
  runNxAddCommand('@nx/eslint');
  runNxAddCommand('@nx/eslint-plugin');

  // Configure pre-commit hook (husky requires a local .git directory)
  if (!existsSync(path.join(process.cwd(), '.git'))) {
    execSync('git init', { stdio: 'inherit' });
  }

  const packageJson = readJson(tree, 'package.json');
  packageJson['lint-staged'] = config['lint-staged'];
  packageJson.scripts = { ...scripts, ...packageJson.scripts };

  if (packageJson.scripts.prepare?.includes('husky install')) {
    packageJson.scripts.prepare = scripts.prepare;
  }

  // NOTE: @nx/eslint installs ESLint 10; remove entries so the pinned 9.x versions are applied.
  delete packageJson.devDependencies?.eslint;
  delete packageJson.devDependencies?.['@eslint/js'];
  delete packageJson.dependencies?.eslint;
  delete packageJson.dependencies?.['@eslint/js'];

  writeJson(tree, 'package.json', packageJson);

  tree.write('.husky/pre-commit', 'lint-staged\n');

  // Update tsconfig.base.json
  const tsconfigJson = readJson(tree, 'tsconfig.base.json');
  tsconfigJson.compilerOptions = { ...tsconfigJson.compilerOptions, ...config.tsconfig };

  tsconfigJson.compilerOptions.ignoreDeprecations ||= '6.0';
  tsconfigJson.exclude = [...config.tsConfigExclude];
  writeJson(tree, 'tsconfig.base.json', tsconfigJson);

  addGitignoreEntries(tree, config.gitIgnore);

  // Update .prettierignore
  const existingPrettierignore = tree.read('.prettierignore', 'utf-8');
  const prettierignoreEntries = '/output\n.yalc\n\n**/android\n**/ios\n**/node_modules\n';
  tree.write(
    '.prettierignore',
    existingPrettierignore ? `${existingPrettierignore}\n${prettierignoreEntries}` : prettierignoreEntries,
  );

  // Add files
  generateFiles(tree, path.join(__dirname, 'files'), projectRoot, options);

  // Install necessary dependencies
  addDependenciesToPackageJson(tree, {}, devDependencies['code-checks']);

  removeDefaultPluginOptions(tree);

  await formatFiles(tree);

  return (): void => {
    installPackagesTask(tree);
  };
}

export default codeChecksGenerator;
