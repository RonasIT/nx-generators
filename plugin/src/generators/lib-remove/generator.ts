import { execSync } from 'node:child_process';
import { Tree } from '@nx/devkit';
import { askQuestion, getLibraryDetailsByName, isInteractive } from '../../shared/utils';
import { LibRemoveGeneratorSchema } from './schema';

export async function libRemoveGenerator(tree: Tree, options: LibRemoveGeneratorSchema): Promise<void> {
  if (!isInteractive() && (!options.libName || !options.confirm)) {
    throw new Error('Removing a library in non-interactive mode requires both --libName and --confirm.');
  }

  const { name: libraryName } = await getLibraryDetailsByName(tree, options.libName, 'libName');

  if (!options.confirm) {
    const confirmationAnswer = await askQuestion(`Are you sure you want to remove ${libraryName}? (y/n)`);

    if (!['y', 'yes'].includes(confirmationAnswer.trim().toLowerCase())) {
      return;
    }
  }

  execSync(`npx nx g rm --project=${libraryName}`, { stdio: 'inherit' });
}

export default libRemoveGenerator;
