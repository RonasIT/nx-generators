import { getProjects, NX_VERSION, readJson, Tree, writeJson } from '@nx/devkit';
import { createTreeWithEmptyWorkspace } from '@nx/devkit/testing';
import { BaseGeneratorType } from '../../shared/enums';
import { runAuthGenerator } from '../../shared/generators/auth/generator';
import { runStoreGenerator } from '../../shared/generators/store/generator';
import { reactLibGenerator } from './generator';

describe('reactLibGenerator integration', () => {
  let tree: Tree;

  beforeEach(() => {
    tree = createTreeWithEmptyWorkspace();
    writeJson(tree, 'package.json', {
      name: '@proj/source',
      dependencies: {},
      devDependencies: { nx: NX_VERSION },
    });
    writeJson(tree, 'eslint.constraints.json', []);
    tree.write('oxlint.config.mts', 'export default {};');
  });

  it('adds @nx/react to a workspace that does not declare it', async () => {
    expect(readJson(tree, 'package.json').devDependencies['@nx/react']).toBeUndefined();

    await reactLibGenerator(tree, {
      app: 'web',
      scope: 'shared',
      type: 'ui',
      name: 'example',
      withComponent: false,
      skipFormat: true,
    });

    const packageJson = readJson(tree, 'package.json');

    expect(packageJson.devDependencies['@nx/react']).toBe(NX_VERSION);
    expect(Object.keys(packageJson.devDependencies).sort()).toEqual(['@nx/react', 'nx']);
    expect(packageJson.dependencies).toEqual({});
    expect(readJson(tree, 'libs/web/shared/ui/example/tsconfig.lib.json').compilerOptions.types).toContain(
      '@nx/react/typings/cssmodule.d.ts',
    );
  });

  it('makes generated projects and path aliases available to later generators on the same tree', async () => {
    await runStoreGenerator(tree, { directory: 'web', baseGeneratorType: BaseGeneratorType.NEXT_APP });
    await runAuthGenerator(tree, { directory: 'web', type: BaseGeneratorType.NEXT_APP });

    const projectNames = [...getProjects(tree).keys()];
    const paths = readJson(tree, 'tsconfig.base.json').compilerOptions.paths;

    for (const lib of ['store', 'api', 'auth', 'cookie']) {
      const projectName = `web/shared/data-access/${lib}`;

      expect(projectNames).toContain(projectName);
      expect(paths[`@proj/${projectName}`]).toEqual([`./libs/${projectName}/src/index.ts`]);
    }

    const store = tree.read('libs/web/shared/data-access/store/src/store.ts', 'utf-8');

    expect(store).toContain("from '@proj/web/shared/data-access/api'");
    expect(store).toContain("from '@proj/web/shared/data-access/auth'");
  });
});
