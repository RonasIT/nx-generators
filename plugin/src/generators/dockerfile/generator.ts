import * as path from 'node:path';
import { Tree, formatFiles, generateFiles } from '@nx/devkit';

export default async function (tree: Tree): Promise<void> {
  const projectRoot = `.`;
  const templateSource = path.join(__dirname, 'files');

  generateFiles(tree, templateSource, projectRoot, {
    tmpl: '',
  });

  await formatFiles(tree);
}
