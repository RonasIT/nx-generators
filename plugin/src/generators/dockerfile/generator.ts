import * as path from 'node:path';
import { Tree, formatFiles, installPackagesTask, generateFiles } from '@nx/devkit';

export default async function (tree: Tree) {
  const projectRoot = `.`;
  const templateSource = path.join(__dirname, 'files');

  generateFiles(tree, templateSource, projectRoot, {
    tmpl: '',
  });

  await formatFiles(tree);

  return (): void => {
    installPackagesTask(tree);
  };
}
