import { Tree } from '@nx/devkit';
import { removeGenerator } from '@nx/workspace';
import { askQuestion, selectProject } from '../../shared/utils';
import { LibRemoveGeneratorSchema } from './schema';

export async function libRemoveGenerator(tree: Tree, options: LibRemoveGeneratorSchema): Promise<void> {
  const libraryName = options.libName || (await selectProject(tree, 'library', 'Select the library to remove: ')).name;

  if (!libraryName) {
    throw new Error('No library found!');
  }

  const isConfirmed = await askQuestion(`Are you sure you want to remove ${libraryName}? (y/n)`);

  if (!['y', 'yes'].includes(isConfirmed.trim().toLowerCase())) {
    return;
  }

  await removeGenerator(tree, { projectName: libraryName, forceRemove: false, skipFormat: false });
}

export default libRemoveGenerator;
