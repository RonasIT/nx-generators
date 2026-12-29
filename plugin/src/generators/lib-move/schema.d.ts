export interface LibMoveGeneratorSchema {
  srcLibName?: string;
  app?: string;
  scope?: string;
  type?: 'features' | 'ui' | 'data-access' | 'utils';
  name?: string;
}
