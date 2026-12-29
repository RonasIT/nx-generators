import { execSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { Tree, readJson, readNxJson, updateNxJson } from '@nx/devkit';
import { createTreeWithEmptyWorkspace } from '@nx/devkit/testing';
import config from './config';
import codeChecksGenerator from './generator';
import { CodeChecksGeneratorSchema } from './schema';

jest.mock('node:child_process', () => ({
  ...jest.requireActual('node:child_process'),
  execSync: jest.fn(),
}));

describe('codeChecksGenerator (integration)', () => {
  let tree: Tree;

  beforeEach(() => {
    tree = createTreeWithEmptyWorkspace();

    // Seed necessary files
    tree.write('package.json', JSON.stringify({ scripts: { build: 'echo "build"' } }, null, 2));
    tree.write('tsconfig.base.json', JSON.stringify({ compilerOptions: { target: 'esnext' } }, null, 2));
    tree.write('.gitignore', 'node_modules\n');
    tree.write('.prettierignore', 'dist\n');

    // Files to be deleted
    tree.write('.prettierrc', '{}');
    tree.write('eslint.config.cjs', '');
  });

  it('replaces the legacy configs, updates the workspace files and adds the linting configs', async () => {
    const options: CodeChecksGeneratorSchema = { name: 'my-app' };
    const installFn = await codeChecksGenerator(tree, options);

    // Deleted legacy config files
    expect(tree.exists('.prettierrc')).toBe(false);

    // Verify contents of the re-created eslint.config.cjs
    const eslintConfig = tree.read('eslint.config.cjs', 'utf-8');
    expect(eslintConfig).toContain('module.exports'); // or match actual known content

    // Updated package.json
    const pkg = readJson(tree, 'package.json');
    expect(pkg.scripts.lint).toContain('eslint');
    expect(pkg.scripts.prepare).toBe('husky');
    expect(pkg['lint-staged']).toEqual(expect.objectContaining(config['lint-staged']));

    // Husky pre-commit hook
    expect(tree.read('.husky/pre-commit', 'utf-8')).toBe('lint-staged\n');

    // Updated tsconfig.base.json
    const tsconfig = readJson(tree, 'tsconfig.base.json');
    expect(tsconfig.compilerOptions.allowSyntheticDefaultImports).toBe(true);
    expect(tsconfig.compilerOptions.ignoreDeprecations).toBe('6.0');

    // .gitignore should include .eslintcache
    const gitignore = tree.read('.gitignore', 'utf-8');
    expect(gitignore).toContain('.eslintcache');
    expect(gitignore).toContain('.yalc');

    // .prettierignore should include ignored paths
    const prettierignore = tree.read('.prettierignore', 'utf-8');
    expect(prettierignore).toContain('**/android');
    expect(prettierignore).toContain('**/ios');
    expect(prettierignore).toContain('**/node_modules');
    expect(prettierignore).toContain('.yalc');

    // Assert contents of other new files
    const eslintRonasit = tree.read('.eslint.ronasit.cjs', 'utf-8');
    expect(eslintRonasit).toContain('module.exports');
    expect(eslintRonasit).toContain('eslint-plugin-react-native');
    expect(eslintRonasit).toContain('eslint-plugin-react-native-unistyles');
    expect(eslintRonasit).toContain('react-native/no-raw-text');

    const prettierrc = tree.read('.prettierrc.js', 'utf-8');
    expect(prettierrc).toContain('module.exports');

    const constraints = tree.read('eslint.constraints.json', 'utf-8');
    expect(JSON.parse(constraints as string)).toEqual(expect.any(Object));

    const tsconfigJson = tree.read('tsconfig.json', 'utf-8');
    expect(tsconfigJson).toContain('"extends": "./tsconfig.base.json"');

    const types = tree.read('types.d.ts', 'utf-8');
    expect(types).toContain("declare module '*.scss'");

    const stylelintConfig = tree.read('stylelint.config.mjs', 'utf-8');
    expect(stylelintConfig).toContain('export default');

    // Callback should be a function
    expect(typeof installFn).toBe('function');
  });

  it('keeps an existing ignoreDeprecations value in tsconfig.base.json', async () => {
    tree.write(
      'tsconfig.base.json',
      JSON.stringify({ compilerOptions: { target: 'esnext', ignoreDeprecations: '5.0' } }, null, 2),
    );

    const options: CodeChecksGeneratorSchema = { name: 'my-app' };
    await codeChecksGenerator(tree, options);

    const tsconfig = readJson(tree, 'tsconfig.base.json');
    expect(tsconfig.compilerOptions.ignoreDeprecations).toBe('5.0');
  });

  it('removes default plugin options from nx.json', async () => {
    updateNxJson(tree, { plugins: [{ plugin: '@nx/eslint/plugin', options: { targetName: 'lint' } }] });

    await codeChecksGenerator(tree, { name: 'my-app' });

    expect(readNxJson(tree)?.plugins).toEqual(['@nx/eslint/plugin']);
  });

  describe('git repository', () => {
    let workspaceRoot: string;

    beforeEach(() => {
      jest.mocked(execSync).mockClear();
      workspaceRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'nx-gen-code-checks-'));
      Object.assign(tree, { root: workspaceRoot });
    });

    afterEach(() => {
      fs.rmSync(workspaceRoot, { recursive: true, force: true });
    });

    it('is created in the workspace root when missing', async () => {
      await codeChecksGenerator(tree, { name: 'my-app' });

      expect(execSync).toHaveBeenCalledWith('git init', { stdio: 'inherit', cwd: workspaceRoot });
    });

    it('is kept when the workspace root already has one', async () => {
      fs.mkdirSync(path.join(workspaceRoot, '.git'));

      await codeChecksGenerator(tree, { name: 'my-app' });

      expect(execSync).not.toHaveBeenCalledWith('git init', expect.anything());
    });
  });

  it('creates .prettierignore with only the ignored paths when the workspace has none', async () => {
    tree.delete('.prettierignore');

    await codeChecksGenerator(tree, { name: 'my-app' });

    expect(tree.read('.prettierignore', 'utf-8')).toBe('/output\n.yalc\n\n**/android\n**/ios\n**/node_modules\n');
  });
});
