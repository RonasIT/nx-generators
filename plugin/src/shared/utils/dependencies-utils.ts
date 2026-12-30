import { addDependenciesToPackageJson, Tree } from '@nx/devkit';

export const addRootAndAppDependencies = (
  tree: Tree,
  appRoot: string,
  dependencies: Record<string, string>,
  devDependencies: Record<string, string> = {},
): void => {
  const appPackagePath = `${appRoot}/package.json`;

  addDependenciesToPackageJson(tree, dependencies, devDependencies);

  if (tree.exists(appPackagePath)) {
    addDependenciesToPackageJson(tree, dependencies, devDependencies, appPackagePath);
  }
};
